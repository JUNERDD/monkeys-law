import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import './comboBadge.css';

export interface ArcadeComboBadgeProps {
  readonly isPveActive: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly isMatchActivePhase: boolean;
  readonly hasOracleProphecy: boolean;
  readonly pveState: PackedPveState | null;
  readonly localPlayer: PackedPlayer | null;
  readonly heroDockPlayers?: readonly PackedPlayer[];
}

function resolveArcadeCombo(
  localPlayer: PackedPlayer | null,
  heroDockPlayers: readonly PackedPlayer[] | undefined,
  isPveActive: boolean,
): { readonly count: number; readonly ownerName: string | null; readonly isLocalOwner: boolean } {
  const localCombo =
    localPlayer && localPlayer.lifecycle === 'ALIVE' ? (localPlayer.comboCount ?? 0) : 0;
  if (localCombo >= 3) {
    return { count: localCombo, ownerName: localPlayer?.name ?? null, isLocalOwner: true };
  }
  if (!isPveActive || !heroDockPlayers) {
    return { count: 0, ownerName: null, isLocalOwner: false };
  }
  let bestCount = 0;
  let bestName: string | null = null;
  for (const hero of heroDockPlayers) {
    if (hero.lifecycle !== 'ALIVE') continue;
    const c = hero.comboCount ?? 0;
    if (c > bestCount) {
      bestCount = c;
      bestName = hero.name;
    }
  }
  return bestCount >= 3
    ? { count: bestCount, ownerName: bestName, isLocalOwner: false }
    : { count: 0, ownerName: null, isLocalOwner: false };
}

function ArcadeComboBadgeInner({
  isPveActive,
  isBeltScrollHud = false,
  isMatchActivePhase,
  hasOracleProphecy,
  pveState,
  localPlayer,
  heroDockPlayers,
}: ArcadeComboBadgeProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  if (!isMatchActivePhase) return null;

  const combo = resolveArcadeCombo(localPlayer, heroDockPlayers, isPveActive);
  if (combo.count < 3) return null;

  const localHeroProg =
    localPlayer && pveState?.heroProgress ? pveState.heroProgress[localPlayer.id] : undefined;
  const hasGoArrow = Boolean(pveState?.scrollBounds?.goArrow);
  const topClass = isBeltScrollHud
    ? hasGoArrow
      ? 'top-[196px]'
      : hasOracleProphecy
        ? 'top-[224px]'
        : 'top-[106px]'
    : hasOracleProphecy
      ? 'top-[224px]'
      : 'top-[148px]';

  return (
    <aside
      data-testid="arcade-combo-badge"
      aria-live="polite"
      className={`va-combat-combo pointer-events-none fixed right-3 z-30 ${topClass}`}
    >
      <div
        className="va-combo-card"
        data-combo-tier={combo.count >= 10 ? 'high' : combo.count >= 6 ? 'middle' : 'base'}
      >
        <div className="va-combo-line">
          <strong key={combo.count} className="va-combo-count">
            {combo.count}×
          </strong>
          <span>{pickBilingualText('COMBO!', '连击风暴！', locale)}</span>
        </div>
        {!combo.isLocalOwner && combo.ownerName && (
          <div className="va-combo-owner">{combo.ownerName}</div>
        )}
        {isPveActive && localHeroProg && (
          <div className="va-combo-level">
            <div className="flex items-center justify-between gap-2">
              <span>{messages.pve.levelShort(localHeroProg.level)}</span>
              <span>
                XP {localHeroProg.xp}/{localHeroProg.xpToNext}
              </span>
            </div>
            <div className="va-combo-xp">
              <div
                className="h-full bg-current"
                style={{
                  width: `${100 * Math.min(1, Math.max(0, localHeroProg.xp / Math.max(1, localHeroProg.xpToNext)))}%`,
                }}
              />
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

export const ArcadeComboBadge = memo(ArcadeComboBadgeInner);
