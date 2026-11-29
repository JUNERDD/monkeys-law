import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { PvePartyCompactStrip } from './PvePartyCompactStrip.js';
import {
  ActiveItemMedallion,
  GoldCoinPouchIcon,
  PortraitCornerFiligree,
  PveHeroPortrait,
} from './PvePartyHudParts.js';
import {
  SLOT_ACCENT_FALLBACKS,
  pveHeroCardSignature,
  resolveHeroMedallion,
} from './pvePartyHudHelpers.js';

export interface PvePartyHeroCardProps {
  readonly player: PackedPlayer;
  readonly slotNumber: number;
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
}

function PvePartyHeroCardInner({
  player: p,
  slotNumber,
  pveState,
  resolvedLocalId,
}: PvePartyHeroCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const isLocal = resolvedLocalId !== null && p.id === resolvedLocalId;
  const heroProg = pveState?.heroProgress?.[p.id];

  const maxHp = Math.max(1, Math.round(p.maxHp ?? 100));
  const hp = Math.max(0, Math.min(maxHp, Math.round(p.hp ?? maxHp)));
  const maxMana = Math.max(1, Math.round(p.maxMana ?? 100));
  const mana = Math.max(0, Math.min(maxMana, Math.round(p.mana ?? maxMana)));
  const level = p.level ?? heroProg?.level ?? 1;
  const potions = p.potions ?? heroProg?.potions ?? 0;
  const tonics = p.tonics ?? heroProg?.tonics ?? 0;
  const gold = pveState?.partyGold ?? 0;
  const isTitan = (p.titanTicks ?? 0) > 0;

  const reviveProgress = p.downedReviveProgress ?? 0;
  const isDownedPve = p.lifecycle === 'ELIMINATED' || reviveProgress > 0;
  const isEliminated = p.lifecycle === 'ELIMINATED' || p.lifecycle === 'SPECTATOR_QUEUED';
  const ultPct = Math.min(100, Math.max(0, Math.round(p.ultimateCharge ?? 0)));
  const ultReady = ultPct >= 100 && !isEliminated;
  const xpRatio = heroProg
    ? Math.min(1, Math.max(0, heroProg.xp / Math.max(1, heroProg.xpToNext)))
    : ultPct / 100;

  const slotAccent =
    p.color || SLOT_ACCENT_FALLBACKS[(slotNumber - 1) % SLOT_ACCENT_FALLBACKS.length] || '#F59E0B';

  const medallion = resolveHeroMedallion(p, pveState, locale, potions, tonics, isTitan);
  const xpAriaLabel = heroProg
    ? `XP ${heroProg.xp}/${heroProg.xpToNext} · ${
        ultReady
          ? messages.phaseBanners.ultimateReady
          : messages.phaseBanners.ultimateCharging(ultPct)
      }`
    : ultReady
      ? messages.phaseBanners.ultimateReady
      : messages.phaseBanners.ultimateCharging(ultPct);

  const isLowHp = hp > 0 && hp / maxHp <= 0.25 && !isDownedPve && !isEliminated;

  return (
    <div
      data-testid={`pve-hero-card-${p.id}`}
      className={`relative flex min-w-0 flex-col overflow-visible rounded-xl border-[2.5px] border-[#181412] bg-[#131d17] px-2 pb-1.5 pt-1 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/32 select-none transition-opacity duration-200 ${
        isEliminated && !isDownedPve ? 'opacity-50 grayscale' : isDownedPve ? 'opacity-90' : ''
      }`}
    >
      {/* Top Name Row: crisp uppercase arcade name + player slot <1..4> */}
      <div className="mb-[3px] flex items-center gap-1.5 pl-[10px]">
        <span
          className="va-cel-ink-text truncate text-[12px] font-black uppercase leading-none tracking-[0.02em] sm:text-[13px]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {p.name} &lt;{slotNumber}&gt;
        </span>
        {isTitan && (
          <span className="inline-flex shrink-0 animate-pulse items-center gap-0.5 rounded border-[1.5px] border-[#181412] bg-[#EA580C] px-1 py-0.5 text-[8.5px] font-black leading-none text-[#FFFDF5] shadow-[0_1.5px_0_#141110]">
            <ArenaIcon name="tonic" size={9} />
            <span>{messages.pve.titanActiveBadge}</span>
          </span>
        )}
      </div>

      {/* Portrait Frame + Right Stacked Opaque Inked Bars */}
      <div className="flex items-start gap-2">
        <div className="relative h-[54px] w-[54px] shrink-0">
          <div
            data-testid="pve-hero-portrait-frame"
            className={`relative ml-[6px] mt-[2px] h-[48px] w-[48px] rounded-[6px] border-[3px] border-[#181412] bg-[#2A221C] shadow-[0_3px_0_#141110,0_5px_0_1px_rgba(0,0,0,0.23),0_7px_0_2px_rgba(0,0,0,0.10)] ${
              ultReady && isLocal ? 'va-ult-ready-pulse' : ''
            }`}
          >
            <div className="h-full w-full overflow-hidden rounded-[3px]">
              <PveHeroPortrait
                fighterId={p.fighterId}
                {...(p.enemyKind ? { enemyKind: p.enemyKind } : {})}
                accentColor={slotAccent}
                name={p.name}
                eliminated={isDownedPve || isEliminated}
              />
            </div>
            <PortraitCornerFiligree />
          </div>

          <div
            data-testid="pve-hero-level-badge"
            title={messages.pve.levelShort(level)}
            aria-label={messages.pve.levelShort(level)}
            className="absolute -left-1 -top-1 z-20 flex h-[22px] w-[22px] items-center justify-center rounded-full border-[2.5px] border-[#181412] shadow-[0_2px_0_#141110]"
            style={{ backgroundColor: slotAccent }}
          >
            <span className="va-cel-ink-text-sm text-[10px] font-black leading-none tabular-nums text-[#FFFDF5]">
              {level}
            </span>
          </div>

          <ActiveItemMedallion
            kind={medallion.kind}
            accentColor={slotAccent}
            count={medallion.count}
            companionEmoji={medallion.companionEmoji}
            label={medallion.summaryLabel}
          />
        </div>

        {/* Right Stacked Opaque Inked Bars */}
        <div className="flex min-w-0 flex-1 flex-col gap-[4px] pt-[3px]">
          {isDownedPve ? (
            <>
              <div className="va-cel-ink-text-sm text-[10px] font-black leading-none text-[#6EE7B7]">
                {reviveProgress > 0
                  ? messages.pve.revivingBadge(reviveProgress * 100)
                  : messages.pve.downedBadge}
              </div>
              <div
                role="progressbar"
                aria-valuenow={Math.round(reviveProgress * 100)}
                aria-valuemax={100}
                aria-label={
                  reviveProgress > 0
                    ? messages.pve.revivingBadge(reviveProgress * 100)
                    : messages.pve.downedBadge
                }
                className="relative h-[11px] w-full overflow-hidden rounded-[3px] border-[2.5px] border-[#181412] bg-[#141110] shadow-[0_2px_0_rgba(20,17,16,0.75)]"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#34D399] transition-[width] duration-150 ease-out"
                  style={{ width: `${Math.min(1, Math.max(0, reviveProgress)) * 100}%` }}
                >
                  <div className="h-[3px] w-full bg-[#A7F3D0]/90" />
                </div>
              </div>
            </>
          ) : (
            <>
              <div
                data-testid="pve-hero-hp-bar"
                role="progressbar"
                aria-valuenow={hp}
                aria-valuemax={maxHp}
                aria-label={`${messages.pve.hpLabel} ${hp}/${maxHp}`}
                title={`${messages.pve.hpLabel}: ${hp}/${maxHp}`}
                className={`relative h-[11px] w-full overflow-hidden rounded-[3px] border-[2.5px] border-[#181412] bg-[#1b1412] shadow-[0_2px_0_rgba(20,17,16,0.72)] ${
                  isLowHp ? 'animate-pulse ring-1 ring-[#FF4D4F]' : ''
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#E53935] transition-[width] duration-150 ease-out"
                  style={{ width: `${(hp / maxHp) * 100}%` }}
                >
                  <div className="h-[3px] w-full bg-[#FF8A80]/92" />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/4 w-px bg-[#181412]/45"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/2 w-px bg-[#181412]/55"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-3/4 w-px bg-[#181412]/45"
                />
              </div>

              <div
                data-testid="pve-hero-mp-bar"
                role="progressbar"
                aria-valuenow={mana}
                aria-valuemax={maxMana}
                aria-label={`${messages.pve.manaLabel} ${mana}/${maxMana}`}
                title={`${messages.pve.manaLabel}: ${mana}/${maxMana}`}
                className="relative h-[9px] w-[90%] overflow-hidden rounded-[3px] border-[2.5px] border-[#181412] bg-[#14191e] shadow-[0_2px_0_rgba(20,17,16,0.72)]"
              >
                <div
                  className="absolute inset-y-0 left-0 bg-[#29B6F6] transition-[width] duration-150 ease-out"
                  style={{ width: `${(mana / maxMana) * 100}%` }}
                >
                  <div className="h-[2.5px] w-full bg-[#81D4FA]/95" />
                </div>
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-[#181412]/45"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-[#181412]/45"
                />
              </div>
            </>
          )}

          <div className="flex items-center gap-1.5 pr-2">
            <span
              className={`va-cel-ink-text-sm shrink-0 text-[9.5px] font-black leading-none tracking-tight ${
                ultReady ? 'text-[#FFD54F]' : 'text-[#E1BEE7]'
              }`}
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {ultReady ? messages.phaseBanners.ultShort : 'XP'}
            </span>
            <div
              data-testid="pve-hero-xp-bar"
              role="progressbar"
              aria-valuenow={ultReady ? 100 : Math.round(xpRatio * 100)}
              aria-valuemax={100}
              aria-label={xpAriaLabel}
              title={xpAriaLabel}
              className={`relative h-[6px] flex-1 overflow-hidden rounded-[2px] border-[2px] border-[#181412] bg-[#1a141c] ${
                ultReady ? 'va-ult-ready-pulse' : ''
              }`}
            >
              <div
                className="absolute inset-y-0 left-0 transition-[width] duration-150 ease-out"
                style={{
                  width: `${ultReady ? 100 : xpRatio * 100}%`,
                  backgroundColor: ultReady || !heroProg ? '#FFD54F' : '#BA68C8',
                }}
              >
                <div
                  className="h-[1.5px] w-full"
                  style={{ backgroundColor: ultReady || !heroProg ? '#FFF9C4' : '#F3E5F5' }}
                />
              </div>
            </div>
          </div>

          <div
            data-testid="pve-hero-gold-row"
            className="flex items-center gap-1 pt-[1px]"
            title={`${messages.pve.partyGoldLabel}: ${gold}G`}
          >
            <GoldCoinPouchIcon />
            <span
              className="va-cel-ink-text text-[11px] font-black leading-none tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {gold}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export const PvePartyHeroCard = memo(
  PvePartyHeroCardInner,
  (prev, next) =>
    prev.resolvedLocalId === next.resolvedLocalId &&
    prev.slotNumber === next.slotNumber &&
    pveHeroCardSignature(prev.player, prev.pveState) ===
      pveHeroCardSignature(next.player, next.pveState),
);

export interface PvePartyHudCardsProps {
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
  readonly compact?: boolean;
}

export const PvePartyHudCards = memo(function PvePartyHudCards({
  heroDockPlayers,
  pveState,
  resolvedLocalId,
  compact = false,
}: PvePartyHudCardsProps): JSX.Element {
  if (compact) {
    return (
      <PvePartyCompactStrip
        heroDockPlayers={heroDockPlayers}
        pveState={pveState}
        resolvedLocalId={resolvedLocalId}
      />
    );
  }
  const gridColsClass =
    heroDockPlayers.length > 4
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6'
      : 'grid-cols-2 sm:grid-cols-4';

  return (
    <div
      data-testid="pve-party-hud-cards"
      className={`mx-auto grid w-full max-w-[1280px] items-start gap-x-4 gap-y-2 sm:gap-x-5 lg:gap-x-7 ${gridColsClass}`}
    >
      {heroDockPlayers.map((player, index) => (
        <PvePartyHeroCard
          key={player.id}
          player={player}
          slotNumber={index + 1}
          pveState={pveState}
          resolvedLocalId={resolvedLocalId}
        />
      ))}
    </div>
  );
});
