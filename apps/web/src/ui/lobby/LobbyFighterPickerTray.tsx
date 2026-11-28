import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { ConservedEpochState, FighterId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';
import { ArenaIcon } from '../icons.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../shared/fighterUnlockHelpers.js';
import { useModalEscape } from '../shared/modalStack.js';

export interface LobbyFighterPickerTrayProps {
  readonly activeFighterId: FighterId;
  readonly campaignProgress?: LocalCampaignProgress;
  readonly epochState?: ConservedEpochState;
  readonly isPve?: boolean;
  readonly sketchBrawlMatches?: number;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly onClose: () => void;
  readonly inputMode?: InputMode;
}

export function LobbyFighterPickerTray({
  activeFighterId,
  campaignProgress,
  epochState,
  isPve = false,
  sketchBrawlMatches,
  onSelectFighter,
  onClose,
  inputMode,
}: LobbyFighterPickerTrayProps): JSX.Element {
  const { locale, messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  const [previewFighterId, setPreviewFighterId] = useState<FighterId | null>(null);
  const unlockProgress = buildChallengerUnlockProgress(
    campaignProgress,
    epochState,
    sketchBrawlMatches,
  );
  const effectiveEpoch = epochState ?? campaignProgress?.epochState;
  const inspectedFighterId = previewFighterId ?? activeFighterId;
  const activeFighterText = messages.fighters[inspectedFighterId];
  const inspectedStatus = getFighterRosterStatus(
    inspectedFighterId,
    locale,
    unlockProgress,
    effectiveEpoch,
  );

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

  useModalEscape(true, 'modal', onClose);

  return (
    <>
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-40 bg-[var(--surface-scrim-matte)]"
      />
      <section
        aria-label={messages.lobby.fighterRosterAria}
        style={{
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          left: 'calc(env(safe-area-inset-left, 0px) + 12px)',
          right: 'calc(env(safe-area-inset-right, 0px) + 12px)',
          maxHeight:
            'calc(100dvh - 24px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))',
        }}
        className="va-medieval-panel va-pop-in va-scrollbar pointer-events-auto fixed z-45 mx-auto max-w-5xl overflow-y-auto rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)] p-4 shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#181412]/70 pb-3">
          <div className="min-w-0">
            <h3 className="va-text-heading text-[var(--ink-primary)]">
              {messages.lobby.chooseFighter}
            </h3>
            <p className="va-text-sm mt-0.5 flex flex-wrap items-center gap-1.5 font-semibold text-[#f4d474]">
              <span>
                {activeFighterText.name} · {activeFighterText.title}
              </span>
              {isPve && (
                <span
                  style={{ borderColor: inspectedStatus.rimStrokeHex }}
                  className="inline-flex items-center gap-1 rounded-full border bg-[#1b150b] px-2 py-0.5 text-[10px] font-extrabold text-[#fde047]"
                >
                  <ArenaIcon name="spark" size={10} />
                  <span>{inspectedStatus.resonanceTitle}</span>
                </span>
              )}
            </p>
          </div>
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={onClose}
            className="va-btn-brawler-utility inline-flex min-h-10 min-w-10 h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.lobby.fighterRosterAria}
          className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5"
        >
          {FIGHTER_CATALOG.map((fighter) => {
            const selected = fighter.id === activeFighterId;
            const inspected = fighter.id === inspectedFighterId;
            const fText = messages.fighters[fighter.id];
            const status = getFighterRosterStatus(
              fighter.id,
              locale,
              unlockProgress,
              effectiveEpoch,
            );
            const { weightPct, speedPct, totalJumps } = computeFighterStatBars(fighter);

            return (
              <button
                key={fighter.id}
                type="button"
                role="radio"
                data-testid={`lobby-fighter-${fighter.id}`}
                aria-checked={selected}
                aria-description={status.unlockSummary ?? undefined}
                onClick={(ev) => {
                  if (status.unlocked) {
                    setPreviewFighterId(null);
                    onSelectFighter(fighter.id);
                  } else {
                    setPreviewFighterId(fighter.id);
                  }
                  ev.currentTarget.blur();
                }}
                className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border-[2.5px] p-2 text-left transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                  selected
                    ? 'border-[#f4c430] bg-[var(--surface-elevated)] shadow-[0_4px_0_#12100e] ring-2 ring-[#181412]'
                    : inspected
                      ? 'border-[#38bdf8] bg-[var(--surface-elevated)] shadow-[0_3px_0_#12100e]'
                      : 'border-[#181412] bg-[var(--surface-input)]/95 shadow-[0_3px_0_#12100e] hover:border-[#d4a44a]/75 hover:bg-[var(--surface-elevated)]'
                } ${!status.unlocked ? 'opacity-85' : ''}`}
              >
                {status.isChallenger && (
                  <span
                    data-testid={`fighter-challenger-badge-${fighter.id}`}
                    className={`absolute right-2 top-2 z-10 inline-flex items-center gap-0.5 rounded-[5px] border border-[#181412] px-1.5 py-[1px] text-[9px] font-black shadow-[0_1.5px_0_#12100e] ${
                      status.unlocked
                        ? 'bg-[#123322] text-[#5ee08d]'
                        : 'bg-[#2a1d0b] text-[#f4c430]'
                    }`}
                  >
                    <ArenaIcon name={status.unlocked ? 'star' : 'lock'} size={9} />
                    <span>
                      {status.unlocked
                        ? messages.loreExpansion.challengers.challengerBadge
                        : messages.loreExpansion.challengers.lockedBadge}
                    </span>
                  </span>
                )}
                <div
                  className="w-full overflow-hidden rounded-lg border-2 border-[#181412]"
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
                    aspectClassName={`w-full aspect-square ${!status.unlocked ? 'grayscale-[45%]' : ''}`}
                    fallback={
                      <div
                        className="flex h-full w-full items-center justify-center text-lg font-extrabold text-[#111c15]"
                        style={{ backgroundColor: fighter.color }}
                      >
                        {fText.name.slice(0, 2)}
                      </div>
                    }
                  />
                </div>
                <div className="mt-1.5 min-w-0">
                  <div className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                    {fText.name}
                  </div>
                  <div className="line-clamp-1 text-[10.5px] leading-tight font-semibold text-[var(--ink-muted)]">
                    {fText.title}
                  </div>
                </div>

                <div className="mt-1.5 space-y-1 text-[10px] font-bold text-[var(--ink-muted)]">
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.weightStat}</span>
                    <div className="h-2 w-12 overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[var(--surface-panel)]">
                      <div className="h-full bg-[#e68a2e]" style={{ width: `${weightPct}%` }}>
                        <div className="h-[2px] w-full bg-[#ffd28a]/85" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.speedStat}</span>
                    <div className="h-2 w-12 overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[var(--surface-panel)]">
                      <div className="h-full bg-[#38c7a3]" style={{ width: `${speedPct}%` }}>
                        <div className="h-[2px] w-full bg-[#a7f3e0]/85" />
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.jumpsStat}</span>
                    <span className="tabular-nums text-[var(--tone-warning)]">×{totalJumps}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Unlock Condition & Sovereign Awakening Resonance Strip */}
        <div
          data-testid="fighter-awakening-strip"
          className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-[#181412] bg-[#141c17] px-3 py-2 text-[11px]"
        >
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-extrabold text-[#f4c430]">
                {messages.loreExpansion.challengers.awakeningHeading}:
              </span>
              <span className="font-black text-[#fffdf5]">{inspectedStatus.resonanceTitle}</span>
              <span className="text-[var(--ink-muted)]">· {inspectedStatus.passiveName}</span>
            </div>
            <p className="mt-0.5 text-[10.5px] text-[var(--ink-muted)]">
              “{inspectedStatus.creed}”
              {!isPve ? ` · ${messages.loreExpansion.challengers.pvpFairnessNote}` : ''}
            </p>
          </div>
          {inspectedStatus.isChallenger && inspectedStatus.unlockSummary && (
            <div
              data-testid="fighter-unlock-condition"
              className="rounded-lg border border-[#d4a44a]/45 bg-[#20190a] px-2.5 py-1 text-[10.5px]"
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
          className="mt-3 grid grid-cols-1 gap-2 border-t-2 border-[#181412]/70 pt-3 sm:grid-cols-2 lg:grid-cols-4"
        >
          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-2.5 shadow-[0_2.5px_0_#12100e]">
            <div className="text-[11px] font-extrabold text-[var(--tone-info)]">
              {skillLabels.special}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.specialName}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.specialDesc}
            </p>
          </div>

          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-2.5 shadow-[0_2.5px_0_#12100e]">
            <div className="text-[11px] font-extrabold text-[var(--tone-success)]">
              {skillLabels.recovery}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.upSpecialName}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.upSpecialDesc}
            </p>
          </div>

          <div className="rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-2.5 shadow-[0_2.5px_0_#12100e]">
            <div className="text-[11px] font-extrabold text-[var(--cat-chaos)]">
              {skillLabels.downSpecial}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.downSpecialName}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.downSpecialDesc}
            </p>
          </div>

          <div className="rounded-xl border-2 border-[#f4c430]/75 bg-[#2a210c]/92 p-2.5 shadow-[0_2.5px_0_#12100e] ring-1 ring-[#181412]">
            <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#f4c430]">
              <ArenaIcon name="spark" size={12} className="shrink-0" />
              <span>{skillLabels.ultimate}</span>
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.ultimateName}
            </div>
            <p className="mt-1 text-[11px] leading-snug text-[#f5e7b8]/92">
              {activeFighterText.ultimateDesc}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
