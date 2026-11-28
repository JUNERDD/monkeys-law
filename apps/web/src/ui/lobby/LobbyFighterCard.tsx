import type { FighterDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';
import type { FighterRosterStatus } from '../shared/fighterUnlockHelpers.js';

export interface LobbyFighterCardProps {
  readonly fighter: FighterDef;
  readonly selected: boolean;
  readonly inspected: boolean;
  readonly status: FighterRosterStatus;
  readonly compactLandscape: boolean;
  readonly onSelect: () => void;
}

export function LobbyFighterCard({
  fighter,
  selected,
  inspected,
  status,
  compactLandscape,
  onSelect,
}: LobbyFighterCardProps): JSX.Element {
  const { messages } = useI18n();
  const fText = messages.fighters[fighter.id];
  const { weightPct, speedPct, totalJumps } = computeFighterStatBars(fighter);

  return (
    <button
      type="button"
      data-game-initial={selected || undefined}
      role="radio"
      data-testid={`lobby-fighter-${fighter.id}`}
      aria-checked={selected}
      aria-description={status.unlockSummary ?? undefined}
      onClick={(ev) => {
        onSelect();
        ev.currentTarget.blur();
      }}
      className={`group relative flex cursor-pointer overflow-hidden rounded-xl border-[2.5px] text-left transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
        compactLandscape ? 'min-h-[62px] flex-row items-center gap-1.5 p-1.5' : 'flex-col p-1.5'
      } ${
        selected
          ? 'border-[#f4c430] bg-[var(--surface-elevated)] shadow-[0_4px_0_#12100e] ring-2 ring-[#181412]'
          : inspected
            ? 'border-[#38bdf8] bg-[var(--surface-elevated)] shadow-[0_3px_0_#12100e]'
            : 'border-[#181412] bg-[var(--surface-input)]/95 shadow-[0_3px_0_#12100e] hover:border-[#d4a44a]/75 hover:bg-[var(--surface-elevated)]'
      } ${!status.unlocked ? 'opacity-85' : ''}`}
    >
      <div
        data-testid={`lobby-fighter-portrait-${fighter.id}`}
        className={`relative shrink-0 overflow-hidden rounded-lg border-2 border-[#181412] ${
          compactLandscape ? 'h-11 w-11' : 'h-[86px] w-full'
        }`}
        style={{
          background: `radial-gradient(circle at 50% 30%, ${fighter.color}42 0%, #192d22 62%, #0c1710 100%)`,
          boxShadow: selected
            ? 'inset 0 1px 0 rgba(255,253,244,0.34), 0 0 0 1px rgba(244,196,48,0.55)'
            : 'inset 0 1px 0 rgba(255,253,244,0.14)',
        }}
      >
        <ArtImage
          src={fighter.portraitPath}
          alt={fText.name}
          aspectClassName={`h-full w-full ${!status.unlocked ? 'grayscale-[45%]' : ''}`}
          imgClassName={compactLandscape ? 'object-cover' : 'object-cover object-[50%_22%]'}
          fallback={
            <div
              className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#111c15]"
              style={{ backgroundColor: fighter.color }}
            >
              {fText.name.slice(0, 2)}
            </div>
          }
        />
        {!compactLandscape && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[#0c1710]/45 to-transparent"
          />
        )}
        {status.isChallenger && (
          <span
            data-testid={`fighter-challenger-badge-${fighter.id}`}
            className={`absolute z-10 inline-flex items-center gap-0.5 rounded-[5px] border border-[#181412] font-black shadow-[0_1.5px_0_#12100e] ${
              compactLandscape
                ? 'bottom-0.5 right-0.5 px-1 py-0 text-[8px]'
                : 'right-1 top-1 px-1.5 py-[1px] text-[9px]'
            } ${status.unlocked ? 'bg-[#123322] text-[#5ee08d]' : 'bg-[#2a1d0b] text-[#f4c430]'}`}
          >
            <ArenaIcon name={status.unlocked ? 'star' : 'lock'} size={8} />
            {!compactLandscape && (
              <span>
                {status.unlocked
                  ? messages.loreExpansion.challengers.challengerBadge
                  : messages.loreExpansion.challengers.lockedBadge}
              </span>
            )}
          </span>
        )}
      </div>

      {compactLandscape ? (
        <div className="min-w-0 flex-1">
          <div className="truncate text-[11px] font-extrabold leading-tight text-[var(--ink-primary)]">
            {fText.name}
          </div>
          <div className="text-[8.5px] font-semibold leading-[1.15] text-[var(--ink-muted)]">
            {fText.title}
          </div>
          <div className="mt-1 flex items-center gap-1 text-[8.5px] font-bold">
            <div
              data-testid="compact-stat-weight"
              title={`${messages.lobby.weightStat}: ${weightPct}%`}
              className="h-1.5 flex-1 overflow-hidden rounded-[2px] border border-[#181412] bg-[var(--surface-panel)]"
            >
              <div className="h-full bg-[#e68a2e]" style={{ width: `${weightPct}%` }} />
            </div>
            <div
              data-testid="compact-stat-speed"
              title={`${messages.lobby.speedStat}: ${speedPct}%`}
              className="h-1.5 flex-1 overflow-hidden rounded-[2px] border border-[#181412] bg-[var(--surface-panel)]"
            >
              <div className="h-full bg-[#38c7a3]" style={{ width: `${speedPct}%` }} />
            </div>
            <span className="shrink-0 tabular-nums text-[var(--tone-warning)]">×{totalJumps}</span>
          </div>
        </div>
      ) : (
        <>
          <div className="mt-1 min-w-0">
            <div className="truncate text-[12.5px] font-extrabold leading-tight text-[var(--ink-primary)]">
              {fText.name}
            </div>
            <div className="line-clamp-1 text-[10px] font-semibold leading-tight text-[var(--ink-muted)]">
              {fText.title}
            </div>
          </div>

          <div className="mt-1 space-y-0.5 text-[10px] font-bold text-[var(--ink-muted)]">
            <div className="flex items-center justify-between gap-1.5">
              <span>{messages.lobby.weightStat}</span>
              <div className="h-1.5 w-12 overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[var(--surface-panel)]">
                <div className="h-full bg-[#e68a2e]" style={{ width: `${weightPct}%` }}>
                  <div className="h-[1.5px] w-full bg-[#ffd28a]/85" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-1.5">
              <span>{messages.lobby.speedStat}</span>
              <div className="h-1.5 w-12 overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[var(--surface-panel)]">
                <div className="h-full bg-[#38c7a3]" style={{ width: `${speedPct}%` }}>
                  <div className="h-[1.5px] w-full bg-[#a7f3e0]/85" />
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between gap-1.5">
              <span>{messages.lobby.jumpsStat}</span>
              <span className="tabular-nums text-[var(--tone-warning)]">×{totalJumps}</span>
            </div>
          </div>
        </>
      )}
    </button>
  );
}
