import { ENEMY_ARCHETYPES } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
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
}

function BossHealthBarInner({
  activeBoss,
  isBeltScrollHud = false,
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

  if (isBeltScrollHud) {
    return (
      <section
        aria-label={bossName}
        data-testid="boss-health-bar-belt"
        className="pointer-events-none fixed inset-x-0 bottom-3 z-35 flex justify-center px-4"
      >
        <div className="va-pop-in flex w-full max-w-[540px] items-center">
          <AngryBossMedallion enraged={Boolean(activeBoss.bossEnraged)} />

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
                className="relative h-[18px] flex-1 overflow-hidden rounded-r-[5px] border-[3px] border-[#181412] bg-[#1e1212]/88 shadow-[0_4px_0_#141110,0_6px_14px_rgba(0,0,0,0.5)]"
              >
                <div
                  className="relative h-full w-full origin-left transition-transform duration-150 ease-out"
                  style={{
                    transform: `scaleX(${bossHpRatio})`,
                    background: activeBoss.bossEnraged
                      ? 'linear-gradient(90deg, #B71C1C, #E53935, #FB8C00)'
                      : '#E53935',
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

  return (
    <section
      aria-label={bossName}
      className="pointer-events-none fixed inset-x-0 top-[56px] z-35 flex justify-center px-3"
    >
      <div className="va-pop-in flex w-full max-w-2xl items-center gap-3 rounded-2xl border-2 border-[#dc2626]/85 bg-[#1b0b0e]/92 px-3.5 py-2 shadow-[0_8px_28px_rgba(0,0,0,0.65)] ring-1 ring-[#f4c430]/50">
        <ArtImage
          src={bossArchetype?.portraitPath ?? '/art/referee-forge-medallion.jpg'}
          alt={bossName}
          aspectClassName="h-12 w-12 shrink-0 aspect-square rounded-xl"
          className={`border-2 bg-[#120709] ${
            activeBoss.bossEnraged ? 'border-[#f97316] animate-pulse' : 'border-[#f4c430]'
          }`}
          fallback={
            <div
              className="flex h-full w-full items-center justify-center text-sm font-extrabold text-white"
              style={{ backgroundColor: bossArchetype?.primaryColor ?? '#991b1b' }}
            >
              <ArenaIcon name="crown" size={20} />
            </div>
          }
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 rounded bg-[#dc2626] px-1.5 py-0.5 text-[10px] font-extrabold tracking-wider text-white">
                {activeBoss.role === 'miniboss'
                  ? messages.pve.minibossLabel
                  : messages.pve.bossLabel}
              </span>
              <span className="va-text-body truncate font-extrabold text-[#fff7ed]">
                {bossName}
              </span>
              {bossArchetype && (
                <span className="hidden truncate text-[11px] font-semibold text-[#fca5a5]/85 sm:inline">
                  — {pickBilingualText(bossArchetype.title, bossArchetype.titleZh, locale)}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {activeBoss.bossEnraged && (
                <span className="inline-flex animate-pulse items-center gap-1 rounded-full border border-[#fb923c] bg-[#7c2d12] px-2 py-0.5 text-[10px] font-extrabold text-[#fde047]">
                  <ArenaIcon name="bolt" size={11} />
                  <span>{messages.pve.enragedBadge}</span>
                </span>
              )}
              {bossMaxPhases > 1 && (
                <span className="rounded bg-[#2a1216] px-1.5 py-0.5 text-[10px] font-bold tabular-nums text-[#fcd34d]">
                  {messages.pve.bossPhaseBadge(bossCurrentPhase, bossMaxPhases)}
                </span>
              )}
            </div>
          </div>

          <div className="relative mt-1.5 h-4 w-full overflow-hidden rounded-lg border border-[#09120c] bg-[#0d0507]">
            <div
              className="h-full origin-left transition-transform duration-150 ease-out"
              style={{
                transform: `scaleX(${bossHpRatio})`,
                background: activeBoss.bossEnraged
                  ? 'linear-gradient(90deg, #991b1b, #ea580c, #facc15)'
                  : 'linear-gradient(90deg, #991b1b, #dc2626, #f59e0b)',
              }}
            />
            {bossNotches.map((pct) => (
              <span
                key={pct}
                aria-hidden="true"
                style={{ left: `${pct}%` }}
                className="pointer-events-none absolute inset-y-0 w-0.5 bg-[#fff7ed]/80 shadow-[0_0_4px_#000]"
              />
            ))}
            <div className="absolute inset-0 flex items-center justify-end px-2 text-[10px] font-extrabold tabular-nums text-white drop-shadow-[0_1px_1px_#000]">
              {bossHp} / {Math.round(bossMaxHp)}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export const BossHealthBar = memo(BossHealthBarInner);
