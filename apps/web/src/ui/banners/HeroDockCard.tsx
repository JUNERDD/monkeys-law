import { WEAPON_BY_ID } from '@monkeys-law/shared';
import type { PackedPlayer, WeaponRarity } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { FighterAvatar } from '../icons.js';
import { ArtImage } from '../primitives.js';

const WEAPON_RARITY_STYLE: Readonly<
  Record<WeaponRarity, { readonly borderClass: string; readonly pipBg: string }>
> = {
  common: { borderClass: 'border-[#94A3B8]/85', pipBg: '#94A3B8' },
  rare: {
    borderClass: 'border-[#38BDF8] shadow-[0_0_8px_rgba(56,189,248,0.35)]',
    pipBg: '#38BDF8',
  },
  epic: {
    borderClass:
      'border-[#F4C430] ring-1 ring-[#A855F7]/70 shadow-[0_0_10px_rgba(244,196,48,0.45)]',
    pipBg: '#F4C430',
  },
};

function getDamageColorClass(damagePct: number): string {
  if (damagePct >= 150) return 'text-[#FF4D4F] animate-pulse';
  if (damagePct >= 100) return 'text-[#FF7A2F]';
  if (damagePct >= 50) return 'text-[#FFD15C]';
  return 'text-[#F5F7F0]';
}

export interface HeroDockCardProps {
  readonly player: PackedPlayer;
  readonly resolvedLocalId: string | null;
  readonly isPveActive: boolean;
  readonly topScore: number;
  readonly maxStocks: number;
}

function HeroDockCardInner({
  player: p,
  resolvedLocalId,
  isPveActive,
  topScore,
  maxStocks,
}: HeroDockCardProps): JSX.Element {
  const { messages } = useI18n();
  const isLocal = resolvedLocalId !== null && p.id === resolvedLocalId;
  const isLeader = !isPveActive && topScore > 0 && p.score === topScore;
  const isAlly = isPveActive && !isLocal && (p.team === 'heroes' || p.role === 'ally');
  const reviveProgress = p.downedReviveProgress ?? 0;
  const isDownedPve = isPveActive && (p.lifecycle === 'ELIMINATED' || reviveProgress > 0);
  const isEliminated = p.lifecycle === 'ELIMINATED' || p.lifecycle === 'SPECTATOR_QUEUED';
  const displayStocks = Math.max(maxStocks, p.stocks);
  const dmgRounded = Math.round(p.damagePct);

  const heldWeapon = p.heldItem ? WEAPON_BY_ID[p.heldItem] : null;
  const weaponName = p.heldItem ? messages.items[p.heldItem] : '';
  const weaponRarityStyle = heldWeapon ? WEAPON_RARITY_STYLE[heldWeapon.rarity] : null;
  const weaponMaxUses = heldWeapon
    ? Math.max(p.heldItemMaxUses ?? heldWeapon.uses, p.heldItemUses, 1)
    : 0;

  const ultPct = Math.min(100, Math.max(0, Math.round(p.ultimateCharge ?? 0)));
  const ultReady = ultPct >= 100 && !isEliminated;
  const comboCount = p.comboCount ?? 0;

  const fighterText = messages.fighters[p.fighterId];
  const skillSlots = [
    {
      keyLabel: messages.phaseBanners.skill1Short,
      cdRatio: p.abilityCooldownRatio,
      name: fighterText.specialName,
      accent: '#38BDF8',
    },
    {
      keyLabel: messages.phaseBanners.skill2Short,
      cdRatio: p.upSpecialCooldownRatio ?? 0,
      name: fighterText.upSpecialName,
      accent: '#5EE08D',
    },
    {
      keyLabel: messages.phaseBanners.skill3Short,
      cdRatio: p.downSpecialCooldownRatio ?? 0,
      name: fighterText.downSpecialName,
      accent: '#D19EFF',
    },
  ] as const;

  return (
    <div
      style={{ borderBottomColor: ultReady ? '#F4C430' : p.color }}
      className={`relative flex min-w-[162px] max-w-[218px] shrink-0 flex-col gap-1.5 rounded-2xl border border-b-4 bg-[var(--surface-panel-glass)] px-2.5 py-2 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-opacity duration-200 ${
        ultReady && isLocal
          ? 'va-ult-ready-pulse border-[#F4C430]'
          : isDownedPve
            ? 'border-[#34D399]/80'
            : isLocal
              ? 'border-[var(--ink-primary)]/75'
              : 'border-[var(--border-strong)]'
      } ${isEliminated && !isDownedPve ? 'opacity-45 grayscale' : isDownedPve ? 'opacity-85' : ''}`}
    >
      {comboCount >= 2 && !isEliminated && (
        <div
          key={`${p.id}:combo:${comboCount}`}
          className="va-pop-in absolute -top-3 right-2 z-10 rounded-full border border-[#09120c] bg-[#D43B18] px-2 py-0.5 text-[10px] font-extrabold leading-none tracking-wide text-[#F4C430] shadow-[0_2px_0_#09120c]"
        >
          {messages.phaseBanners.comboLabel(comboCount)}
        </div>
      )}

      <div className="flex items-center gap-2">
        <FighterAvatar
          color={p.color}
          name={p.name}
          fighterId={p.fighterId}
          size="md"
          isBot={p.isBot}
          isLeader={isLeader}
          isLocal={isLocal}
          eliminated={isEliminated}
        />

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span className="truncate text-[12px] font-bold text-[var(--ink-primary)]">
              {p.name}
            </span>
            {isLocal ? (
              <span className="shrink-0 rounded bg-[var(--accent-primary)] px-1 py-0.5 text-[9px] font-extrabold leading-none text-white">
                {messages.phaseBanners.youBadge}
              </span>
            ) : isAlly ? (
              <span className="shrink-0 rounded bg-[#047857] px-1 py-0.5 text-[9px] font-extrabold leading-none text-[#d1fae5]">
                {messages.pve.allyBadge}
              </span>
            ) : null}
          </div>

          <div className="mt-0.5 flex items-end justify-between gap-1.5">
            <div
              key={p.id}
              className={`tabular-nums font-extrabold leading-none tracking-tight ${
                dmgRounded > 0 ? 'va-dmg-shake' : ''
              } ${getDamageColorClass(dmgRounded)}`}
              style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem' }}
            >
              {dmgRounded}
              <span className="text-[0.8rem] font-bold opacity-85">%</span>
            </div>

            {heldWeapon && weaponRarityStyle && !isEliminated && (
              <div
                title={weaponName}
                aria-label={messages.phaseBanners.weaponAmmoAria(
                  weaponName,
                  p.heldItemUses,
                  weaponMaxUses,
                )}
                className="flex shrink-0 flex-col items-center gap-0.5"
              >
                <ArtImage
                  src={heldWeapon.iconPath}
                  alt={weaponName}
                  aspectClassName="h-7 w-7 aspect-square rounded-lg"
                  className={`border-2 bg-[#101d15] ${weaponRarityStyle.borderClass}`}
                  fallback={
                    <span
                      aria-hidden="true"
                      className="flex h-full w-full items-center justify-center bg-[#101d15] text-[14px] leading-none"
                    >
                      {heldWeapon.emoji}
                    </span>
                  }
                />
                <div className="flex items-center gap-0.5">
                  {Array.from({ length: Math.min(weaponMaxUses, 6) }, (_, idx) => {
                    const filled = idx < p.heldItemUses;
                    return (
                      <span
                        key={idx}
                        className="h-1 w-1.5 rounded-full"
                        style={{
                          backgroundColor: filled
                            ? weaponRarityStyle.pipBg
                            : 'rgba(255,255,255,0.18)',
                        }}
                      />
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {isDownedPve ? (
            <div className="mt-1">
              <div className="flex items-center justify-between text-[9px] font-extrabold text-[#6EE7B7]">
                <span>
                  {reviveProgress > 0
                    ? messages.pve.revivingBadge(reviveProgress * 100)
                    : messages.pve.downedBadge}
                </span>
              </div>
              <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09120c]">
                <div
                  className="h-full origin-left bg-[#34D399] transition-transform duration-150"
                  style={{
                    transform: `scaleX(${Math.min(1, Math.max(0, reviveProgress))})`,
                  }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-1 flex items-center justify-between gap-1.5">
              <div
                aria-label={messages.phaseBanners.stocksAria(p.stocks)}
                className="flex items-center gap-1"
              >
                {Array.from({ length: Math.min(displayStocks, 8) }, (_, idx) => {
                  const alivePip = idx < p.stocks && !isEliminated;
                  return (
                    <span
                      key={idx}
                      className="h-2.5 w-2.5 rounded-full border border-[#09120c] transition-colors duration-200"
                      style={{
                        backgroundColor: alivePip ? p.color : 'rgba(255, 255, 255, 0.14)',
                        boxShadow: alivePip ? `0 0 6px ${p.color}` : 'none',
                      }}
                    />
                  );
                })}
              </div>

              {!isEliminated && (
                <div className="flex items-center gap-1">
                  {skillSlots.map((skill) => {
                    const ready = skill.cdRatio <= 0.02;
                    const fillRatio = 1 - Math.min(1, Math.max(0, skill.cdRatio));
                    const fillPct = Math.round(fillRatio * 100);
                    return (
                      <div
                        key={skill.keyLabel}
                        title={`${skill.name} — ${
                          ready ? messages.phaseBanners.skillCooldownReady : `${fillPct}%`
                        }`}
                        className={`relative flex h-4 items-center justify-center overflow-hidden rounded border border-[#09120c] bg-[#0e1a13] ${
                          isLocal ? 'min-w-[18px] px-1' : 'w-3'
                        }`}
                      >
                        <div
                          className="absolute inset-0 origin-bottom transition-transform duration-150 will-change-transform"
                          style={{
                            transform: `scaleY(${fillRatio})`,
                            backgroundColor: skill.accent,
                            opacity: ready ? 0.34 : 0.18,
                          }}
                        />
                        {isLocal ? (
                          <span
                            className="relative z-10 text-[9px] font-extrabold leading-none"
                            style={{
                              color: ready ? skill.accent : 'rgba(169,194,177,0.55)',
                            }}
                          >
                            {skill.keyLabel}
                          </span>
                        ) : (
                          <span
                            className="relative z-10 h-1.5 w-1.5 rounded-full"
                            style={{
                              backgroundColor: ready ? skill.accent : 'rgba(169,194,177,0.3)',
                            }}
                          />
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="w-full">
        <div className="relative h-3.5 w-full overflow-hidden rounded-md border border-[#09120c] bg-[#0e1a13]">
          <div
            className="h-full origin-left transition-transform duration-150 ease-out"
            style={{
              transform: `scaleX(${ultPct / 100})`,
              background: ultReady
                ? 'linear-gradient(90deg, #D97706, #F4C430, #FEF08A)'
                : 'linear-gradient(90deg, #92400E, #F4C430)',
            }}
          />
          <div className="absolute inset-0 flex items-center justify-between px-1.5 text-[9px] font-extrabold leading-none tracking-wide">
            {ultReady && isLocal ? (
              <span className="w-full text-center text-[#111c15] drop-shadow-[0_1px_0_rgba(255,255,255,0.45)]">
                {messages.phaseBanners.ultimateReady}
              </span>
            ) : (
              <>
                <span className={ultReady ? 'text-[#111c15]' : 'text-[#f5f7f0]/90'}>
                  {ultReady
                    ? `★ ${messages.phaseBanners.ultShort}`
                    : messages.phaseBanners.ultimateCharging(ultPct)}
                </span>
                {ultReady && <span className="tabular-nums text-[#111c15]">100%</span>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function heroHudSignature(p: PackedPlayer): string {
  const cd1 = Math.round(p.abilityCooldownRatio * 100);
  const cd2 = Math.round((p.upSpecialCooldownRatio ?? 0) * 100);
  const cd3 = Math.round((p.downSpecialCooldownRatio ?? 0) * 100);
  const rev = Math.round((p.downedReviveProgress ?? 0) * 100);
  return `${p.id}|${p.name}|${p.color}|${p.fighterId}|${p.isBot ? 1 : 0}|${p.lifecycle}|${p.team ?? ''}|${p.role ?? ''}|${p.score}|${p.stocks}|${Math.round(p.damagePct)}|${p.heldItem ?? ''}|${p.heldItemUses}|${p.heldItemMaxUses ?? 0}|${Math.round(p.ultimateCharge ?? 0)}|${p.comboCount ?? 0}|${cd1}|${cd2}|${cd3}|${rev}`;
}

export function areHeroDockCardPropsEqual(
  prev: HeroDockCardProps,
  next: HeroDockCardProps,
): boolean {
  return (
    prev.resolvedLocalId === next.resolvedLocalId &&
    prev.isPveActive === next.isPveActive &&
    prev.topScore === next.topScore &&
    prev.maxStocks === next.maxStocks &&
    (prev.player === next.player || heroHudSignature(prev.player) === heroHudSignature(next.player))
  );
}

export const HeroDockCard = memo(HeroDockCardInner, areHeroDockCardPropsEqual);
