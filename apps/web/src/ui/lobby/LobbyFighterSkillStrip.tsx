import type { FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import { ArenaIcon } from '../icons.js';
import type { FighterRosterStatus } from '../shared/fighterUnlockHelpers.js';

export interface LobbyFighterSkillStripProps {
  readonly inspectedFighterId: FighterId;
  readonly inspectedStatus: FighterRosterStatus;
  readonly activeInputMode: InputMode;
  readonly isPve: boolean;
  readonly compact: boolean;
}

export function LobbyFighterSkillStrip({
  inspectedFighterId,
  inspectedStatus,
  activeInputMode,
  isPve,
  compact,
}: LobbyFighterSkillStripProps): JSX.Element {
  const { messages } = useI18n();
  const activeFighterText = messages.fighters[inspectedFighterId];

  const skillLabels =
    activeInputMode === 'gamepad'
      ? {
          special: messages.mobile.fighterSpecialGamepad,
          recovery: messages.mobile.fighterRecoveryGamepad,
          downSpecial: messages.mobile.fighterDownSpecialGamepad,
          ultimate: messages.mobile.fighterUltimateGamepad,
        }
      : activeInputMode === 'touch'
        ? {
            special: messages.mobile.fighterSpecialTouch,
            recovery: messages.mobile.fighterRecoveryTouch,
            downSpecial: messages.mobile.fighterDownSpecialTouch,
            ultimate: messages.mobile.fighterUltimateTouch,
          }
        : {
            special: messages.lobby.specialStatLabel,
            recovery: messages.lobby.recoveryStatLabel,
            downSpecial: messages.lobby.downSpecialStatLabel,
            ultimate: messages.lobby.ultimateStatLabel,
          };

  const cardPad = compact ? 'rounded-lg px-2 py-1.5' : 'rounded-xl px-2.5 py-2';
  const descClass = compact
    ? 'mt-0.5 text-[9.5px] leading-[1.28]'
    : 'mt-0.5 text-[10.5px] leading-snug';
  const skillTitleClass = compact
    ? 'mt-0.5 text-[11px] leading-tight font-extrabold text-[var(--ink-primary)]'
    : 'va-text-sm mt-0.5 truncate font-extrabold text-[var(--ink-primary)]';

  return (
    <>
      <div
        data-testid="fighter-awakening-strip"
        className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#181412] bg-[#141c17] ${
          compact ? 'mt-1.5 px-2.5 py-1.5 text-[10px]' : 'mt-2 px-3 py-1.5 text-[11px]'
        }`}
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-extrabold text-[#f4c430]">
              {messages.loreExpansion.challengers.awakeningHeading}:
            </span>
            <span className="font-black text-[#fffdf5]">{inspectedStatus.resonanceTitle}</span>
            <span className="text-[var(--ink-muted)]">· {inspectedStatus.passiveName}</span>
          </div>
          <p
            className={`mt-0.5 text-[var(--ink-muted)] ${
              compact ? 'text-[9.5px] leading-[1.28]' : 'text-[10.5px] leading-snug'
            }`}
          >
            “{inspectedStatus.creed}”
            {!isPve ? ` · ${messages.loreExpansion.challengers.pvpFairnessNote}` : ''}
          </p>
        </div>
        {inspectedStatus.isChallenger && inspectedStatus.unlockSummary && (
          <div
            data-testid="fighter-unlock-condition"
            className={`rounded-lg border border-[#d4a44a]/45 bg-[#20190a] ${
              compact ? 'px-2 py-1 text-[9.5px] leading-snug' : 'px-2.5 py-1 text-[10.5px]'
            }`}
          >
            <div className="flex items-center gap-1 font-extrabold text-[#f4c430]">
              <ArenaIcon name={inspectedStatus.unlocked ? 'check' : 'lock'} size={11} />
              <span>{messages.loreExpansion.challengers.unlockHeading}</span>
              {inspectedStatus.sketchBrawlRequired !== null && (
                <span className="ml-1 rounded bg-[#0c2738] px-1.5 py-0.2 text-[9.5px] text-[#7dd3fc]">
                  {messages.loreExpansion.challengers.sketchBrawlProgress(
                    inspectedStatus.sketchBrawlMatches,
                    inspectedStatus.sketchBrawlRequired,
                  )}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-[#f5e7b8]/90">{inspectedStatus.unlockSummary}</p>
          </div>
        )}
      </div>

      <div
        data-input-mode={activeInputMode}
        className={`grid border-t-2 border-[#181412]/70 ${
          compact
            ? 'mt-1.5 grid-cols-4 gap-1.5 pt-1.5'
            : 'mt-2 grid-cols-1 gap-2 pt-2 sm:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        <div
          className={`border-2 border-[#181412] bg-[var(--surface-input)] shadow-[0_2.5px_0_#12100e] ${cardPad}`}
        >
          <div className="text-[10px] font-extrabold text-[var(--tone-info)]">
            {skillLabels.special}
          </div>
          <div className={skillTitleClass}>{activeFighterText.specialName}</div>
          <p className={`${descClass} text-[var(--ink-muted)]`}>{activeFighterText.specialDesc}</p>
        </div>

        <div
          className={`border-2 border-[#181412] bg-[var(--surface-input)] shadow-[0_2.5px_0_#12100e] ${cardPad}`}
        >
          <div className="text-[10px] font-extrabold text-[var(--tone-success)]">
            {skillLabels.recovery}
          </div>
          <div className={skillTitleClass}>{activeFighterText.upSpecialName}</div>
          <p className={`${descClass} text-[var(--ink-muted)]`}>
            {activeFighterText.upSpecialDesc}
          </p>
        </div>

        <div
          className={`border-2 border-[#181412] bg-[var(--surface-input)] shadow-[0_2.5px_0_#12100e] ${cardPad}`}
        >
          <div className="text-[10px] font-extrabold text-[var(--cat-chaos)]">
            {skillLabels.downSpecial}
          </div>
          <div className={skillTitleClass}>{activeFighterText.downSpecialName}</div>
          <p className={`${descClass} text-[var(--ink-muted)]`}>
            {activeFighterText.downSpecialDesc}
          </p>
        </div>

        <div
          className={`border-2 border-[#f4c430]/75 bg-[#2a210c]/92 shadow-[0_2.5px_0_#12100e] ring-1 ring-[#181412] ${cardPad}`}
        >
          <div className="flex items-center gap-1 text-[10px] font-extrabold text-[#f4c430]">
            <ArenaIcon name="spark" size={11} className="shrink-0" />
            <span className="truncate">{skillLabels.ultimate}</span>
          </div>
          <div className={skillTitleClass}>{activeFighterText.ultimateName}</div>
          <p className={`${descClass} text-[#f5e7b8]/92`}>{activeFighterText.ultimateDesc}</p>
        </div>
      </div>
    </>
  );
}
