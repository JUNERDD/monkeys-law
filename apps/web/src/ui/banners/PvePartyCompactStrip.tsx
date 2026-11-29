import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { CompanionGlyph } from '../icons/hudEmblems.js';
import { GoldCoinPouchIcon, PveHeroPortrait } from './PvePartyHudParts.js';
import {
  SLOT_ACCENT_FALLBACKS,
  pveHeroCardSignature,
  resolveHeroMedallion,
} from './pvePartyHudHelpers.js';

interface CompactPveHeroPillProps {
  readonly player: PackedPlayer;
  readonly slotNumber: number;
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
}

const CompactPveHeroPill = memo(
  function CompactPveHeroPillInner({
    player: p,
    slotNumber,
    pveState,
    resolvedLocalId,
  }: CompactPveHeroPillProps): JSX.Element {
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
      p.color ||
      SLOT_ACCENT_FALLBACKS[(slotNumber - 1) % SLOT_ACCENT_FALLBACKS.length] ||
      '#F59E0B';
    const medallion = resolveHeroMedallion(p, pveState, locale, potions, tonics, isTitan);
    const hasCompanion = Boolean(medallion.companionId || medallion.companionEmoji);
    const xpAriaLabel = heroProg
      ? `XP ${heroProg.xp}/${heroProg.xpToNext} · ${
          ultReady
            ? messages.phaseBanners.ultimateReady
            : messages.phaseBanners.ultimateCharging(ultPct)
        }`
      : ultReady
        ? messages.phaseBanners.ultimateReady
        : messages.phaseBanners.ultimateCharging(ultPct);

    return (
      <div
        data-testid={`pve-hero-card-${p.id}`}
        className={`flex min-w-[126px] max-w-[186px] shrink-0 items-center gap-1.5 rounded-lg border-[2px] border-[#181412] bg-[#131d17] px-1.5 py-1 shadow-[0_2px_0_#12100e] ${
          isLocal ? 'ring-1 ring-[#F4C430]/75' : 'ring-1 ring-[#d4a44a]/25'
        } ${isEliminated && !isDownedPve ? 'opacity-55 grayscale' : ''}`}
      >
        <div className="relative h-7 w-7 shrink-0">
          <div
            data-testid="pve-hero-portrait-frame"
            className={`h-7 w-7 rounded-[5px] border-[2px] border-[#181412] bg-[#2A221C] ${
              ultReady && isLocal ? 'va-ult-ready-pulse' : ''
            }`}
          >
            <PveHeroPortrait
              compact
              fighterId={p.fighterId}
              {...(p.enemyKind ? { enemyKind: p.enemyKind } : {})}
              accentColor={slotAccent}
              name={p.name}
              eliminated={isDownedPve || isEliminated}
            />
          </div>
          <span
            data-testid="pve-hero-level-badge"
            title={messages.pve.levelShort(level)}
            aria-label={messages.pve.levelShort(level)}
            className="absolute -left-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full border-[1.5px] border-[#181412] px-0.5 text-[8.5px] font-black leading-none tabular-nums text-[#FFFDF5]"
            style={{ backgroundColor: slotAccent }}
          >
            {level}
          </span>
        </div>

        <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
          <div className="flex items-center justify-between gap-1">
            <span className="va-cel-ink-text-sm truncate text-[9.5px] font-black uppercase leading-none text-[#FFFDF5]">
              {p.name}
            </span>
            <div
              data-testid="pve-hero-medallion"
              title={medallion.summaryLabel}
              aria-label={medallion.summaryLabel}
              className="flex shrink-0 items-center gap-0.5 text-[8.5px] font-black tabular-nums leading-none"
            >
              {isTitan && (
                <span className="rounded border border-[#181412] bg-[#EA580C] px-1 py-[1px] text-[7.5px] text-[#FFFDF5]">
                  {messages.pve.titanActiveBadge}
                </span>
              )}
              {potions > 0 && (
                <span
                  data-testid={`pve-compact-potions-${p.id}`}
                  className="inline-flex items-center gap-0.5 rounded border border-[#181412] bg-[#3b1214] px-1 py-[1px] text-[#FCA5A5]"
                >
                  <span aria-hidden="true">●</span>
                  {potions}
                </span>
              )}
              {tonics > 0 && (
                <span
                  data-testid={`pve-compact-tonics-${p.id}`}
                  className="inline-flex items-center gap-0.5 rounded border border-[#181412] bg-[#431f0a] px-1 py-[1px] text-[#FDBA74]"
                >
                  <ArenaIcon name="tonic" size={8} />
                  {tonics}
                </span>
              )}
              {hasCompanion && (
                <span
                  data-testid={`pve-compact-companion-${p.id}`}
                  className="inline-flex items-center rounded border border-[#181412] bg-[#1a2b22] px-0.5 py-[1px]"
                >
                  <CompanionGlyph
                    companionId={medallion.companionId}
                    fallbackEmoji={medallion.companionEmoji}
                    size={10}
                    className="h-2.5 w-2.5"
                  />
                </span>
              )}
            </div>
          </div>

          {isDownedPve ? (
            <div className="flex flex-col gap-0.5">
              <span
                data-testid={`pve-compact-downed-${p.id}`}
                className="truncate text-[8.5px] font-black leading-none text-[#6EE7B7]"
              >
                {reviveProgress > 0
                  ? messages.pve.revivingBadge(reviveProgress * 100)
                  : messages.pve.downedBadge}
              </span>
              <div
                role="progressbar"
                aria-valuenow={Math.round(reviveProgress * 100)}
                aria-valuemax={100}
                className="relative h-[6px] w-full overflow-hidden rounded-[2px] border-[1.5px] border-[#181412] bg-[#141110]"
              >
                <div
                  className="h-full origin-left bg-[#34D399]"
                  style={{ transform: `scaleX(${Math.min(1, Math.max(0, reviveProgress))})` }}
                />
              </div>
            </div>
          ) : (
            <>
              <div
                data-testid="pve-hero-hp-bar"
                role="progressbar"
                aria-valuenow={hp}
                aria-valuemax={maxHp}
                aria-label={`${messages.pve.hpLabel} ${hp}/${maxHp}`}
                className="relative h-[6px] w-full overflow-hidden rounded-[2px] border-[1.5px] border-[#181412] bg-[#1b1412]"
              >
                <div
                  className="h-full w-full origin-left bg-[#E53935]"
                  style={{ transform: `scaleX(${hp / maxHp})` }}
                />
              </div>
              <div className="flex items-center gap-1">
                <div
                  data-testid="pve-hero-mp-bar"
                  role="progressbar"
                  aria-valuenow={mana}
                  aria-valuemax={maxMana}
                  aria-label={`${messages.pve.manaLabel} ${mana}/${maxMana}`}
                  className="relative h-[5px] flex-1 overflow-hidden rounded-[2px] border-[1.5px] border-[#181412] bg-[#14191e]"
                >
                  <div
                    className="h-full w-full origin-left bg-[#29B6F6]"
                    style={{ transform: `scaleX(${mana / maxMana})` }}
                  />
                </div>
                <div
                  data-testid="pve-hero-xp-bar"
                  role="progressbar"
                  aria-valuenow={ultReady ? 100 : Math.round(xpRatio * 100)}
                  aria-valuemax={100}
                  aria-label={xpAriaLabel}
                  className="relative h-[5px] w-9 shrink-0 overflow-hidden rounded-[2px] border-[1.5px] border-[#181412] bg-[#1a141c]"
                >
                  <div
                    className="h-full w-full origin-left"
                    style={{
                      transform: `scaleX(${ultReady ? 1 : xpRatio})`,
                      backgroundColor: ultReady || !heroProg ? '#FFD54F' : '#BA68C8',
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    );
  },
  (prev, next) =>
    prev.resolvedLocalId === next.resolvedLocalId &&
    prev.slotNumber === next.slotNumber &&
    pveHeroCardSignature(prev.player, prev.pveState) ===
      pveHeroCardSignature(next.player, next.pveState),
);

export interface PvePartyCompactStripProps {
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
}

/**
 * Compact horizontal 2.5D Belt-Scroll PvE party strip designed for `TouchHudHeader`.
 * Preserves HP, mana, level/XP, party gold, heal potions, titan tonics, spirit companion,
 * and downed/revive progress inside a slim top bar.
 */
export const PvePartyCompactStrip = memo(function PvePartyCompactStrip({
  heroDockPlayers,
  pveState,
  resolvedLocalId,
}: PvePartyCompactStripProps): JSX.Element {
  const { messages } = useI18n();
  const gold = pveState?.partyGold ?? 0;

  return (
    <div
      data-testid="pve-party-compact-strip"
      className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {heroDockPlayers.map((player, index) => (
        <CompactPveHeroPill
          key={player.id}
          player={player}
          slotNumber={index + 1}
          pveState={pveState}
          resolvedLocalId={resolvedLocalId}
        />
      ))}
      <div
        data-testid="pve-hero-gold-row"
        title={`${messages.pve.partyGoldLabel}: ${gold}G`}
        className="flex shrink-0 items-center gap-1 rounded-lg border-[2px] border-[#181412] bg-[#1c1610] px-1.5 py-1 shadow-[0_2px_0_#12100e]"
      >
        <GoldCoinPouchIcon />
        <span
          className="va-cel-ink-text-sm text-[10.5px] font-black leading-none tabular-nums text-[#FFD54F]"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {gold}
        </span>
      </div>
    </div>
  );
});
