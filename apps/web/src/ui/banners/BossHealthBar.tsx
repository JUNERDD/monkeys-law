import { ENEMY_ARCHETYPES } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { BossPortrait } from './PveBossBarParts.js';
import './bossBar.css';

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

  const dock = compactTop ? 'compact' : isBeltScrollHud ? 'belt' : 'arena';
  const placement = compactTop
    ? ''
    : isBeltScrollHud
      ? 'fixed inset-x-0 bottom-3 z-35'
      : 'fixed inset-x-0 top-[56px] z-35';

  return (
    <section
      aria-label={bossName}
      data-testid={
        compactTop
          ? 'touch-hud-boss-bar'
          : isBeltScrollHud
            ? 'boss-health-bar-belt'
            : 'boss-health-bar-top'
      }
      data-dock={dock}
      className={`va-hud-contain va-boss-anchor ${placement}`}
    >
      <div className="va-boss-ledger" data-enraged={activeBoss.bossEnraged || undefined}>
        <BossPortrait
          portraitSrc={bossPortraitSrc}
          bossName={bossName}
          accentColor={bossArchetype?.primaryColor ?? '#b78753'}
        />
        <div className="va-boss-entry">
          <div className="va-boss-heading">
            <span className="va-boss-role">
              {activeBoss.role === 'miniboss' ? messages.pve.minibossLabel : messages.pve.bossLabel}
            </span>
            <strong className="va-boss-name" title={bossName} dir="auto">
              {bossName}
            </strong>
            {!compactTop && !isBeltScrollHud && bossSubtitle && (
              <span className="va-boss-subtitle" title={bossSubtitle}>
                {bossSubtitle}
              </span>
            )}
            <div className="va-boss-state">
              {activeBoss.bossEnraged && (
                <span className="va-boss-rage">
                  <ArenaIcon name="bolt" size={11} />
                  {messages.pve.enragedBadge}
                </span>
              )}
              {bossMaxPhases > 1 && (
                <span>{messages.pve.bossPhaseBadge(bossCurrentPhase, bossMaxPhases)}</span>
              )}
            </div>
          </div>
          <div className="va-boss-vitals">
            <div
              role="progressbar"
              aria-valuenow={bossHp}
              aria-valuemin={0}
              aria-valuemax={Math.round(bossMaxHp)}
              aria-label={`${bossName} ${bossHp} / ${Math.round(bossMaxHp)}`}
              className="va-boss-track"
            >
              <div
                className="va-boss-health-fill"
                style={{ transform: `scaleX(${bossHpRatio})` }}
              />
              {bossNotches.map((pct) => (
                <span
                  key={pct}
                  aria-hidden="true"
                  className="va-boss-notch"
                  style={{ left: `${pct}%` }}
                />
              ))}
            </div>
            <span className="va-boss-count" dir="ltr">
              {bossHp} / {Math.round(bossMaxHp)}
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

export const BossHealthBar = memo(BossHealthBarInner);
