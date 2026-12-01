import { DM_THREAT_CONSTANTS } from '@monkeys-law/shared';
import type { PackedPveDmSummary, RoomSeatSummary } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface SpectatorDmBarProps {
  readonly dmState: PackedPveDmSummary | null;
  readonly dmSeat: RoomSeatSummary | null;
}

function outcomeToneClass(outcome: PackedPveDmSummary['matchOutcome']): string {
  if (outcome === 'heroes_victory') return 'bg-[#103224] text-[#6ee7b7]';
  if (outcome === 'dm_victory') return 'bg-[#3c1428] text-[#f5a3e0]';
  return 'bg-[#2a2110] text-[#f4d474]';
}

function SpectatorDmBarInner({ dmState, dmSeat }: SpectatorDmBarProps): JSX.Element | null {
  const { messages } = useI18n();
  const ag = messages.agentSpectator;

  if (!dmState?.active && !dmSeat) {
    return null;
  }

  const maxThreat = dmState?.maxThreat ?? DM_THREAT_CONSTANTS.maxThreat;
  const threat = Math.max(0, Math.min(maxThreat, Math.round(dmState?.threat ?? 0)));
  const threatPct = maxThreat > 0 ? Math.min(100, Math.max(0, (threat / maxThreat) * 100)) : 0;
  const eventCooldownSec = Math.ceil(dmState?.eventCooldownSec ?? 0);
  const curseRemainingSec = Math.ceil(dmState?.curseWindowRemainingSec ?? 0);
  const curseUsed = Boolean(dmState?.curseUsedThisChapter);
  const isActive = Boolean(dmState?.active);
  const matchOutcome = dmState?.matchOutcome ?? 'ongoing';

  return (
    <section
      aria-label={ag.dmBarAria}
      data-testid="spectator-dm-bar"
      className="pointer-events-auto flex w-full max-w-[332px] flex-col gap-1.5 rounded-xl border-[2.5px] border-[#181412] bg-[#1e1222]/94 px-3 py-2 text-[#fdf2f8] shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d946ef]/35"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] border-[#181412] bg-[#3b1530] text-[#f5a3e0]">
            <ArenaIcon name="crown" size={12} />
          </span>
          <span className="truncate text-[11.5px] font-black tracking-wide text-[#f5d0fe]">
            {dmSeat ? dmSeat.name : ag.dmTitle}
          </span>
          <span
            className={`shrink-0 rounded border border-[#181412] px-1.5 py-0.5 text-[9px] font-black ${
              isActive ? 'bg-[#3b1530] text-[#f5a3e0]' : 'bg-[#211b24] text-[#a394ad]'
            }`}
          >
            {isActive ? ag.dmActiveTag : ag.dmStandbyTag}
          </span>
        </div>

        <span
          data-testid="spectator-dm-outcome"
          className={`shrink-0 rounded-[6px] border-[1.5px] border-[#181412] px-1.5 py-0.5 text-[9.5px] font-black shadow-[0_1.5px_0_#12100e] ${outcomeToneClass(matchOutcome)}`}
        >
          {ag.dmMatchOutcomes[matchOutcome]}
        </span>
      </div>

      {/* Threat 0..100 bar */}
      <div className="flex items-center gap-2">
        <span className="shrink-0 text-[10px] font-black tracking-wider text-[#f0abfc]">
          {ag.dmThreatLabel}
        </span>
        <div
          role="progressbar"
          aria-label={ag.dmThreatLabel}
          aria-valuemin={0}
          aria-valuemax={maxThreat}
          aria-valuenow={threat}
          className="relative h-3 flex-1 overflow-hidden rounded-full border-[2px] border-[#181412] bg-[#120b16]"
        >
          <div
            style={{ width: `${threatPct}%` }}
            className="h-full bg-gradient-to-r from-[#c026d3] via-[#e11d48] to-[#f59e0b] transition-[width] duration-200"
          />
        </div>
        <span
          data-testid="spectator-dm-threat-value"
          className="w-11 shrink-0 text-right text-[11px] font-black tabular-nums text-[#fef08a]"
        >
          {threat}/{maxThreat}
        </span>
      </div>

      {/* Event cooldown, Boss Curse countdown, and Boss focus/aggression tags */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          data-testid="spectator-dm-event-cd"
          className={`rounded-[6px] border-[1.5px] border-[#181412] px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums ${
            eventCooldownSec > 0 ? 'bg-[#2a1b2e] text-[#d8b4fe]' : 'bg-[#123026] text-[#6ee7b7]'
          }`}
        >
          {eventCooldownSec > 0 ? ag.dmEventCooldown(eventCooldownSec) : ag.dmEventReady}
        </span>

        {curseRemainingSec > 0 ? (
          <span
            data-testid="spectator-dm-curse-window"
            className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#451a03] px-1.5 py-0.5 text-[10px] font-black tabular-nums text-[#fde047]"
          >
            {ag.dmCurseWindow(curseRemainingSec)}
          </span>
        ) : curseUsed ? (
          <span
            data-testid="spectator-dm-curse-spent"
            className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#241b26] px-1.5 py-0.5 text-[10px] font-bold text-[#a394ad]"
          >
            {ag.dmCurseSpent}
          </span>
        ) : null}

        {dmState?.bossFocusSlot && (
          <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#361614] px-1.5 py-0.5 text-[10px] font-extrabold text-[#fca5a5]">
            {ag.dmBossFocus(dmState.bossFocusSlot)}
          </span>
        )}

        {dmState?.bossAggression && (
          <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#2c210b] px-1.5 py-0.5 text-[10px] font-extrabold text-[#f4d474]">
            {ag.dmBossAggressions[dmState.bossAggression]}
          </span>
        )}
      </div>
    </section>
  );
}

export const SpectatorDmBar = memo(SpectatorDmBarInner);
