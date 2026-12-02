import { WEAPON_BY_ID } from '@monkeys-law/shared';
import type { ActiveRuleSlot, PackedPlayer } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { createPortal } from 'react-dom';
import { localizeRuleCard, useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon, CategoryGlyph } from '../icons.js';
import { CATEGORY_META, ModalFrame } from '../primitives.js';

function getDamageToneClass(damagePct: number): string {
  if (damagePct >= 150) return 'text-[#FF4D4F]';
  if (damagePct >= 100) return 'text-[#FF7A2F]';
  if (damagePct >= 50) return 'text-[#FFD54F]';
  return 'text-[#FFFDF5]';
}

export interface TouchChalkBarProps {
  readonly chalkPct: number;
}

/** Compact 0–100 Ink Forge chalk meter docked inside `TouchHudHeader`. */
export function TouchChalkBar({ chalkPct }: TouchChalkBarProps): JSX.Element {
  const { messages } = useI18n();
  const clamped = Number.isFinite(chalkPct) ? Math.min(100, Math.max(0, Math.round(chalkPct))) : 0;

  return (
    <div
      data-testid="touch-hud-chalk-meter"
      role="progressbar"
      aria-valuenow={clamped}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`${messages.phaseBanners.chalkShort} ${clamped}/100`}
      className="relative flex h-6 w-[74px] shrink-0 items-center overflow-hidden rounded-[6px] border-[2px] border-[#181412] bg-[#0c1519] shadow-[0_2px_0_#12100e] min-[900px]:w-[84px]"
    >
      <div
        className="h-full w-full origin-left transition-transform duration-100 ease-out"
        style={{
          transform: `scaleX(${clamped / 100})`,
          background: 'linear-gradient(90deg, #0284C7 0%, #38BDF8 60%, #E0F2FE 100%)',
        }}
      />
      <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[8.5px] font-black leading-none text-[#FFFDF5]">
        <span className="va-cel-ink-text-sm">{messages.phaseBanners.chalkShort}</span>
        <span className="va-cel-ink-text-sm tabular-nums">{clamped}/100</span>
      </div>
    </div>
  );
}

export interface TouchPvpCombatStripProps {
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly resolvedLocalId: string | null;
  readonly maxStocks: number;
}

/**
 * Compact PvP / platform-combat status strip for `TouchHudHeader`:
 * shows local + opponent stocks/damage%, 0–99%/100% ultimate charge badge,
 * weapon ammo pips, and skill cooldown readiness dots.
 */
export function TouchPvpCombatStrip({
  heroDockPlayers,
  resolvedLocalId,
  maxStocks,
}: TouchPvpCombatStripProps): JSX.Element {
  const { messages } = useI18n();
  const local =
    resolvedLocalId !== null
      ? (heroDockPlayers.find((p) => p.id === resolvedLocalId) ?? heroDockPlayers[0] ?? null)
      : (heroDockPlayers[0] ?? null);
  const opponents = local ? heroDockPlayers.filter((p) => p.id !== local.id).slice(0, 3) : [];

  if (!local) {
    return <div data-testid="touch-hud-pvp-roster" className="min-w-0 flex-1" />;
  }

  const localEliminated =
    local.lifecycle === 'ELIMINATED' || local.lifecycle === 'SPECTATOR_QUEUED';
  const localDmg = Math.round(local.damagePct);
  const localStocks = Math.max(0, local.stocks);
  const displayStocks = Math.min(Math.max(maxStocks, localStocks), 5);
  const ultPct = Math.min(100, Math.max(0, Math.round(local.ultimateCharge ?? 0)));
  const ultReady = ultPct >= 100 && !localEliminated;
  const hasLocalArmor = !localEliminated && local.maxArmorHp !== undefined && local.maxArmorHp > 0;
  const localArmorMax = hasLocalArmor ? local.maxArmorHp! : 0;
  const localArmorHp = hasLocalArmor ? Math.max(0, Math.min(localArmorMax, local.armorHp ?? 0)) : 0;
  const localArmorBroken = hasLocalArmor && (local.armorBroken === true || localArmorHp <= 0);
  const localArmorDisplayHp = localArmorBroken ? 0 : Math.max(1, Math.round(localArmorHp));

  const heldWeapon = local.heldItem ? WEAPON_BY_ID[local.heldItem] : null;
  const weaponName = local.heldItem ? messages.items[local.heldItem] : '';
  const weaponMaxUses = heldWeapon
    ? Math.max(local.heldItemMaxUses ?? heldWeapon.uses, local.heldItemUses, 1)
    : 0;
  const skillReadiness = [
    { id: 'sp', ready: local.abilityCooldownRatio <= 0.02, color: '#38BDF8' },
    { id: 'up', ready: (local.upSpecialCooldownRatio ?? 0) <= 0.02, color: '#5EE08D' },
    { id: 'dn', ready: (local.downSpecialCooldownRatio ?? 0) <= 0.02, color: '#D19EFF' },
  ] as const;

  return (
    <div
      data-testid="touch-hud-pvp-roster"
      className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[640px]:gap-1.5"
    >
      {/* Local Player Primary Readout */}
      <div
        data-testid="touch-hud-local-stats"
        className={`flex min-w-0 shrink-0 items-center gap-1 rounded-lg border-[2px] border-[#181412] bg-[#1a2920] px-1.5 py-0.5 shadow-[0_2px_0_#12100e] min-[480px]:gap-1.5 min-[480px]:px-2 ${
          ultReady ? 'ring-1 ring-[#F4C430]' : ''
        } ${localEliminated ? 'opacity-60 grayscale' : ''}`}
      >
        <span
          aria-hidden="true"
          className="h-2 w-2 shrink-0 rounded-full border-[1.5px] border-[#181412] min-[480px]:h-2.5 min-[480px]:w-2.5"
          style={{ backgroundColor: local.color }}
        />

        <span
          className={`va-cel-ink-text-sm tabular-nums text-[11.5px] font-black leading-none min-[480px]:text-[12.5px] ${getDamageToneClass(localDmg)}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {localDmg}%
        </span>

        <div
          aria-label={messages.phaseBanners.stocksAria(localStocks)}
          className="flex items-center gap-0.5"
        >
          {Array.from({ length: displayStocks }, (_, idx) => {
            const alivePip = idx < localStocks && !localEliminated;
            return (
              <span
                key={idx}
                className="h-2 w-2 rounded-full border border-[#181412]"
                style={{ backgroundColor: alivePip ? local.color : '#222b25' }}
              />
            );
          })}
        </div>

        {/* Compact PvP Armor Status Pill */}
        {hasLocalArmor && (
          <span
            data-testid="touch-hud-armor-badge"
            data-armor-state={localArmorBroken ? 'broken' : 'intact'}
            aria-label={messages.phaseBanners.armorAria(
              localArmorDisplayHp,
              localArmorMax,
              localArmorBroken,
            )}
            className={`inline-flex shrink-0 items-center gap-0.5 whitespace-nowrap rounded-[5px] border-[1.5px] border-[#181412] px-1 py-[1px] text-[8.5px] font-black leading-none tabular-nums min-[480px]:text-[9px] ${
              localArmorBroken
                ? 'animate-pulse bg-[#7F1D1D] text-[#FFE4E6]'
                : 'bg-[#0e222b] text-[#7DD3FC]'
            }`}
          >
            <ArenaIcon
              name={localArmorBroken ? 'alert' : 'shield'}
              size={9}
              className={localArmorBroken ? 'shrink-0 text-[#FDE047]' : 'shrink-0 text-[#F4C430]'}
            />
            <span>
              {localArmorBroken
                ? messages.phaseBanners.armorBrokenShort
                : messages.phaseBanners.armorShort(localArmorDisplayHp, localArmorMax)}
            </span>
          </span>
        )}

        {/* 0-99% / 100% Ultimate Charge Badge */}
        <span
          data-testid="touch-hud-ult-badge"
          className={`shrink-0 whitespace-nowrap rounded-[5px] border-[1.5px] border-[#181412] px-1 py-[1px] text-[8.5px] font-black leading-none tabular-nums min-[480px]:px-1.5 min-[480px]:text-[9px] ${
            ultReady
              ? 'va-ult-ready-pulse bg-[#F4C430] text-[#181412]'
              : 'bg-[#281b0c] text-[#FDE68A]'
          }`}
        >
          <span className="min-[430px]:hidden">{ultReady ? '★100%' : `⚡${ultPct}%`}</span>
          <span className="hidden min-[430px]:inline">
            {ultReady
              ? `★ ${messages.phaseBanners.ultShort}`
              : messages.phaseBanners.ultimateCharging(ultPct)}
          </span>
        </span>

        {/* Weapon Ammo Indicator */}
        {heldWeapon && !localEliminated && (
          <span
            data-testid="touch-hud-weapon-ammo"
            title={weaponName}
            aria-label={messages.phaseBanners.weaponAmmoAria(
              weaponName,
              local.heldItemUses,
              weaponMaxUses,
            )}
            className="inline-flex items-center gap-1 rounded-[5px] border-[1.5px] border-[#181412] bg-[#121a15] px-1 py-[1px] text-[9px] font-black leading-none tabular-nums text-[#38BDF8]"
          >
            <ArenaIcon name="sword" size={9} className="shrink-0 text-[#F4C430]" />
            <span>
              {local.heldItemUses}/{weaponMaxUses}
            </span>
          </span>
        )}

        {/* Skill Cooldown Readiness Dots */}
        {!localEliminated && (
          <div
            data-testid="touch-hud-skill-cds"
            className="hidden items-center gap-0.5 min-[430px]:flex"
          >
            {skillReadiness.map((s) => (
              <span
                key={s.id}
                aria-hidden="true"
                className="h-2 w-2 rounded-[2px] border border-[#181412]"
                style={{ backgroundColor: s.ready ? s.color : '#28332c' }}
              />
            ))}
          </div>
        )}
      </div>

      {/* Opponent Compact Pills */}
      {opponents.map((opp) => {
        const oppElim = opp.lifecycle === 'ELIMINATED' || opp.lifecycle === 'SPECTATOR_QUEUED';
        const oppDmg = Math.round(opp.damagePct);
        return (
          <div
            key={opp.id}
            data-testid={`touch-hud-opponent-${opp.id}`}
            className={`hidden min-w-0 shrink items-center gap-1 rounded-lg border-[2px] border-[#181412] bg-[#131d17] px-1.5 py-0.5 text-[9.5px] font-black shadow-[0_2px_0_#12100e] min-[460px]:flex min-[900px]:text-[10px] ${
              oppElim ? 'opacity-45 grayscale' : ''
            }`}
          >
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full border border-[#181412]"
              style={{ backgroundColor: opp.color }}
            />
            <span className="max-w-[40px] truncate text-[#D1DEC8] min-[900px]:max-w-[54px]">
              {opp.name}
            </span>
            <span className={`shrink-0 tabular-nums ${getDamageToneClass(oppDmg)}`}>{oppDmg}%</span>
            {!oppElim && opp.armorBroken === true && (
              <span
                data-testid={`touch-hud-opponent-armor-broken-${opp.id}`}
                title={messages.phaseBanners.armorBroken}
                aria-label={messages.phaseBanners.armorBroken}
                className="inline-flex h-3.5 w-3.5 shrink-0 animate-pulse items-center justify-center rounded-full border border-[#181412] bg-[#DC2626] text-[8.5px] font-black leading-none text-[#FEF08A]"
              >
                !
              </span>
            )}
            <span
              aria-label={messages.phaseBanners.stocksAria(opp.stocks)}
              className="shrink-0 tabular-nums text-[9px] text-[#94A3B8]"
            >
              ×{Math.max(0, opp.stocks)}
            </span>
          </div>
        );
      })}
    </div>
  );
}

export interface TouchRulesDrawerProps {
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly onClose: () => void;
}

/** Expandable cel-vector rules list opened from the `TouchHudHeader` / collapsed `TopRuleBar` pill. */
export function TouchRulesDrawer({ activeRules, onClose }: TouchRulesDrawerProps): JSX.Element {
  const { locale, messages } = useI18n();

  const dialog = (
    <ModalFrame
      testId="touch-hud-rules-drawer"
      title={pickBilingualText("Monkey's Paw Laws", '猴爪法则', locale)}
      zIndex="top"
      onClose={onClose}
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="va-hardware-switch inline-flex h-9 w-9 items-center justify-center rounded-lg"
        >
          <ArenaIcon name="close" size={15} />
        </button>
      }
    >
      {activeRules.length === 0 ? (
        <p className="py-1 text-center text-[11px] font-bold text-[#c9b998]">
          {pickBilingualText("Monkey's Paw Laws: Clear", '猴爪法则：平静', locale)}
        </p>
      ) : (
        <ul className="max-h-[38vh] space-y-1.5 overflow-y-auto">
          {activeRules.map((slot) => {
            const localized = localizeRuleCard(slot.rule, locale);
            const meta = CATEGORY_META[localized.category];
            const isTripped = slot.status === 'DISABLED_BY_BREAKER';
            return (
              <li
                key={slot.rule.id}
                className={`relative overflow-hidden rounded-lg border-[2px] border-[#181412] bg-[#1c1611] py-1.5 pl-3 pr-2 text-left ${
                  isTripped ? 'opacity-65 line-through' : ''
                }`}
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[4px] border-r border-[#181412]"
                  style={{ backgroundColor: isTripped ? '#FF4D4F' : meta.bandHex }}
                />
                <div className="flex items-center gap-1.5 text-[11px] font-black text-[#FEF3C7]">
                  <CategoryGlyph
                    category={localized.category}
                    size={12}
                    className={`shrink-0 ${meta.inkOnPanelClass}`}
                  />
                  <span className="truncate">{localized.title}</span>
                </div>
                {localized.monkeyPawNote && (
                  <p className="mt-0.5 text-[10px] leading-snug font-semibold text-[#c9b998]">
                    {localized.monkeyPawNote}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </ModalFrame>
  );
  const root = typeof document === 'undefined' ? null : document.getElementById?.('root');
  return root ? createPortal(dialog, root) : dialog;
}
