import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';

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
      className={`pointer-events-none fixed right-3 z-30 ${topClass}`}
    >
      <div
        key={`combo-${combo.count}`}
        className={`va-arcade-combo-badge va-pop-in flex min-w-[144px] flex-col gap-1 rounded-2xl border-2 border-[#09120c] px-3 py-2 text-right shadow-[0_4px_0_#09120c,0_12px_22px_rgba(4,10,6,0.5)] ${
          combo.count >= 10
            ? 'bg-gradient-to-br from-[#6d28d9] via-[#a855f7] to-[#f4c430]'
            : combo.count >= 6
              ? 'bg-gradient-to-br from-[#b91c1c] via-[#ea580c] to-[#facc15]'
              : 'bg-gradient-to-br from-[#9a3412] via-[#d97706] to-[#fde047]'
        }`}
      >
        <div className="flex items-baseline justify-end gap-1.5 leading-none">
          <span
            className="text-[28px] font-black tabular-nums text-[#fffdf4] [text-shadow:0_2px_0_#09120c]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {combo.count}×
          </span>
          <span className="text-[11px] font-black uppercase tracking-wider text-[#111c15]">
            {pickBilingualText('COMBO!', '连击风暴！', locale)}
          </span>
        </div>
        {!combo.isLocalOwner && combo.ownerName && (
          <div className="truncate text-[10px] font-extrabold text-[#111c15]/90">
            {combo.ownerName}
          </div>
        )}
        {isPveActive && localHeroProg && (
          <div className="mt-0.5 rounded-lg bg-[#09120c]/65 px-2 py-1 text-left">
            <div className="flex items-center justify-between gap-2 text-[9px] font-extrabold tabular-nums text-[#fef08a]">
              <span>{messages.pve.levelShort(localHeroProg.level)}</span>
              <span>
                XP {localHeroProg.xp}/{localHeroProg.xpToNext}
              </span>
            </div>
            <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-[#09120c]">
              <div
                className="h-full origin-left bg-gradient-to-r from-[#f59e0b] to-[#fef08a]"
                style={{
                  transform: `scaleX(${Math.min(1, Math.max(0, localHeroProg.xp / Math.max(1, localHeroProg.xpToNext)))})`,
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
