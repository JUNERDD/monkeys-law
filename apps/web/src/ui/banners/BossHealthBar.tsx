import { ENEMY_ARCHETYPES } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { AngryBossMedallion, BossBarRightFiligree } from './PveBossBarParts.js';

/**
 * Finds the highest-priority live Boss or Mini-Boss currently on-stage for the dedicated Boss Health Bar.
 */
export function findActiveBoss(packedPlayers: readonly PackedPlayer[]): PackedPlayer | null {
  let miniboss: PackedPlayer | null = null;
  for (const p of packedPlayers) {
    if (p.lifecycle === 'ELIMINATED') continue;
    if (p.hp !== undefined && p.hp <= 0) continue;
    if (p.role === 'boss') {
      return p;
    }
    if (p.role === 'miniboss' && !miniboss) {
      miniboss = p;
    }
  }
  return miniboss;
}

/**
 * Returns true strictly when a live Chapter or Side-Quest Boss (`role === 'boss'`) is on-stage.
 * Mini-bosses (`role === 'miniboss'`) still show the Boss Health Bar via `findActiveBoss`,
 * while keeping normal battle BGM so dramatic `bgm-boss` is reserved for true Boss encounters.
 */
export function hasActiveChapterBoss(packedPlayers: readonly PackedPlayer[]): boolean {
  for (const p of packedPlayers) {
    if (p.lifecycle === 'ELIMINATED') continue;
    if (p.hp !== undefined && p.hp <= 0) continue;
    if (p.role === 'boss') {
      return true;
    }
  }
  return false;
}

export interface BossHealthBarProps {
  readonly activeBoss: PackedPlayer;
  readonly isBeltScrollHud?: boolean;
  /** Docks a slim cel-vector boss bar directly into `TouchHudHeader` (never colliding with `bottom-3` touch controls). */
  readonly compactTop?: boolean;
}

function BossHealthBarInner({
  activeBoss,
  isBeltScrollHud = false,
  compactTop = false,
}: BossHealthBarProps): JSX.Element {
  const { locale, messages } = useI18n();
  const bossArchetype = activeBoss.enemyKind ? ENEMY_ARCHETYPES[activeBoss.enemyKind] : null;
  const bossMaxHp = activeBoss.maxHp ?? bossArchetype?.baseHp ?? 100;
  const bossHp = Math.min(bossMaxHp, Math.max(0, Math.round(activeBoss.hp ?? bossMaxHp)));
  const bossHpRatio = bossMaxHp > 0 ? Math.min(1, Math.max(0, bossHp / bossMaxHp)) : 0;
  const bossMaxPhases = bossArchetype?.bossPhases ?? (activeBoss.role === 'boss' ? 2 : 1);
  const bossCurrentPhase = activeBoss.bossPhase ?? 1;
  const bossNotches: readonly number[] =
    bossMaxPhases >= 3 ? [33.33, 66.66] : bossMaxPhases === 2 ? [50] : [];

  const bossName = bossArchetype
    ? pickBilingualText(bossArchetype.name, bossArchetype.nameZh, locale)
    : activeBoss.name;
  const bossSubtitle = bossArchetype
    ? pickBilingualText(bossArchetype.title, bossArchetype.titleZh, locale)
    : null;
  const bossPortraitSrc = bossArchetype?.portraitPath ?? '/art/referee-forge-medallion.webp';

  if (compactTop) {
    return (
      <section
        aria-label={bossName}
        data-testid="touch-hud-boss-bar"
        className="va-hud-contain pointer-events-none flex w-full justify-center px-2 pt-0.5"
      >
        <div className="flex w-full max-w-[460px] items-center gap-1.5 rounded-lg border-[2px] border-[#181412] bg-[#1a1111]/95 px-2 py-0.5 shadow-[0_2px_0_#12100e]">
          <span className="shrink-0 rounded border-[1.5px] border-[#181412] bg-[#D32F2F] px-1 py-[1px] text-[8.5px] font-black uppercase leading-none text-[#FFFDF5]">
            {activeBoss.role === 'miniboss' ? messages.pve.minibossLabel : messages.pve.bossLabel}
          </span>
          <span
            className="va-cel-ink-text-sm max-w-[116px] shrink-0 truncate text-[10.5px] font-black uppercase leading-none text-[#FFFDF5]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {bossName}
          </span>
          <div
            role="progressbar"
            aria-valuenow={bossHp}
            aria-valuemax={Math.round(bossMaxHp)}
            aria-label={`${bossName} ${bossHp} / ${Math.round(bossMaxHp)}`}
            className="relative h-[13px] min-w-[90px] flex-1 overflow-hidden rounded-[4px] border-[2px] border-[#181412] bg-[#1e1212]"
          >
            <div
              className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
              style={{
                transform: `scaleX(${bossHpRatio})`,
                background: activeBoss.bossEnraged
                  ? 'linear-gradient(90deg, #B71C1C, #E53935, #FB8C00)'
                  : 'linear-gradient(90deg, #B71C1C, #E53935)',
              }}
            >
              <div className="h-[2.5px] w-full bg-[#FF8A80]/90" />
            </div>
            {bossNotches.map((pct) => (
              <span
                key={pct}
                aria-hidden="true"
                style={{ left: `${pct}%` }}
                className="pointer-events-none absolute inset-y-0 w-[2px] bg-[#181412]"
              />
            ))}
            <div className="va-cel-ink-text-sm absolute inset-0 flex items-center justify-end px-1.5 text-[9px] font-black tabular-nums text-[#FFFDF5]">
              {bossHp} / {Math.round(bossMaxHp)}
            </div>
          </div>
          {activeBoss.bossEnraged && (
            <span className="inline-flex shrink-0 animate-pulse items-center gap-0.5 rounded-full border-[1.5px] border-[#181412] bg-[#EA580C] px-1.5 py-[1px] text-[8.5px] font-black leading-none text-[#FEF08A]">
              <ArenaIcon name="bolt" size={9} />
              <span>{messages.pve.enragedBadge}</span>
            </span>
          )}
          {bossMaxPhases > 1 && (
            <span className="va-cel-ink-text-sm shrink-0 text-[9px] font-black leading-none tabular-nums text-[#FFD54F]">
              {messages.pve.bossPhaseBadge(bossCurrentPhase, bossMaxPhases)}
            </span>
          )}
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label={bossName}
      data-testid={isBeltScrollHud ? 'boss-health-bar-belt' : 'boss-health-bar-top'}
      className={`va-hud-contain pointer-events-none fixed inset-x-0 z-35 flex justify-center px-4 ${
        isBeltScrollHud ? 'bottom-3' : 'top-[56px]'
      }`}
    >
      <div
        className={`va-pop-in flex w-full items-center ${
          isBeltScrollHud ? 'max-w-[540px]' : 'max-w-2xl'
        }`}
      >
        <AngryBossMedallion
          enraged={Boolean(activeBoss.bossEnraged)}
          portraitSrc={bossPortraitSrc}
          bossName={bossName}
          accentColor={bossArchetype?.primaryColor ?? '#D97706'}
        />

        <div className="-ml-3 min-w-0 flex-1 pl-1">
          {/* Boss Name + Phase / Enraged crest strip above the inked bar */}
          <div className="mb-1 flex items-center justify-between gap-2 pl-4 pr-7">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 rounded border-[2px] border-[#181412] bg-[#D32F2F] px-1.5 py-0.5 text-[9.5px] font-black uppercase leading-none tracking-wider text-[#FFFDF5] shadow-[0_1.5px_0_#141110]">
                {activeBoss.role === 'miniboss'
                  ? messages.pve.minibossLabel
                  : messages.pve.bossLabel}
              </span>
              <span
                className="va-cel-ink-text truncate text-[13px] font-black uppercase leading-none tracking-[0.02em] sm:text-[14px]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {bossName}
              </span>
              {!isBeltScrollHud && bossSubtitle && (
                <span className="va-cel-ink-text-sm hidden truncate text-[11px] font-bold text-[#FDE68A] sm:inline">
                  — {bossSubtitle}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {activeBoss.bossEnraged && (
                <span className="inline-flex animate-pulse items-center gap-0.5 rounded-full border-[2px] border-[#181412] bg-[#EA580C] px-2 py-0.5 text-[9.5px] font-black leading-none text-[#FEF08A] shadow-[0_1.5px_0_#141110]">
                  <ArenaIcon name="bolt" size={10} />
                  <span>{messages.pve.enragedBadge}</span>
                </span>
              )}
              {bossMaxPhases > 1 && (
                <span className="va-cel-ink-text-sm text-[10px] font-black leading-none tabular-nums text-[#FFD54F]">
                  {messages.pve.bossPhaseBadge(bossCurrentPhase, bossMaxPhases)}
                </span>
              )}
            </div>
          </div>

          {/* Chunky crimson inked Boss HP Bar with wrought-iron right filigree */}
          <div className="flex items-center">
            <div
              role="progressbar"
              aria-valuenow={bossHp}
              aria-valuemax={Math.round(bossMaxHp)}
              aria-label={`${bossName} ${bossHp} / ${Math.round(bossMaxHp)}`}
              className="relative h-[18px] flex-1 overflow-hidden rounded-r-[5px] border-[3px] border-[#181412] bg-[#1e1212]/90 shadow-[0_4px_0_#141110,0_6px_14px_rgba(0,0,0,0.5)]"
            >
              <div
                className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
                style={{
                  transform: `scaleX(${bossHpRatio})`,
                  background: activeBoss.bossEnraged
                    ? 'linear-gradient(90deg, #B71C1C, #E53935, #FB8C00)'
                    : 'linear-gradient(90deg, #B71C1C, #E53935)',
                }}
              >
                <div className="h-[4px] w-full bg-[#FF8A80]/90" />
              </div>
              {bossNotches.map((pct) => (
                <span
                  key={pct}
                  aria-hidden="true"
                  style={{ left: `${pct}%` }}
                  className="pointer-events-none absolute inset-y-0 w-[2.5px] bg-[#181412]"
                />
              ))}
              <div className="va-cel-ink-text-sm absolute inset-0 flex items-center justify-end px-2 text-[10px] font-black tabular-nums text-[#FFFDF5]">
                {bossHp} / {Math.round(bossMaxHp)}
              </div>
            </div>
            <BossBarRightFiligree />
          </div>
        </div>
      </div>
    </section>
  );
}

export const BossHealthBar = memo(BossHealthBarInner);
