import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { ConservedEpochState, FighterId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';
import { ArenaIcon } from '../icons.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../shared/fighterUnlockHelpers.js';
import { useModalEscape } from '../shared/modalStack.js';
import { LobbyFighterSkillStrip } from './LobbyFighterSkillStrip.js';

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
  const { isShortLandscape, viewportHeight } = useDeviceCapabilities();
  const compactLandscape = isShortLandscape || viewportHeight < 500;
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
        data-testid="lobby-fighter-picker-tray"
        data-compact-landscape={compactLandscape ? 'true' : 'false'}
        style={{
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${compactLandscape ? 8 : 12}px)`,
          left: `calc(env(safe-area-inset-left, 0px) + ${compactLandscape ? 10 : 12}px)`,
          right: `calc(env(safe-area-inset-right, 0px) + ${compactLandscape ? 10 : 12}px)`,
          maxHeight: `calc(100dvh - ${compactLandscape ? 16 : 24}px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))`,
        }}
        className={`va-medieval-panel va-pop-in va-scrollbar pointer-events-auto fixed z-45 mx-auto max-w-5xl overflow-y-auto rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45 ${
          compactLandscape ? 'p-2.5' : 'p-4'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 border-b-2 border-[#181412]/70 ${
            compactLandscape ? 'pb-1.5' : 'pb-3'
          }`}
        >
          <div
            className={compactLandscape ? 'flex min-w-0 flex-wrap items-center gap-2' : 'min-w-0'}
          >
            <h3
              className={`font-black text-[var(--ink-primary)] ${
                compactLandscape ? 'text-[14px]' : 'va-text-heading'
              }`}
            >
              {messages.lobby.chooseFighter}
            </h3>
            <p
              className={`flex flex-wrap items-center gap-1.5 font-semibold text-[#f4d474] ${
                compactLandscape ? 'text-[11.5px]' : 'va-text-sm mt-0.5'
              }`}
            >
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
            className={`va-btn-brawler-utility inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg ${
              compactLandscape ? 'h-9 w-9 min-h-9 min-w-9' : 'h-10 w-10 min-h-10 min-w-10'
            }`}
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.lobby.fighterRosterAria}
          className={
            compactLandscape
              ? 'mt-2 grid grid-cols-5 gap-1.5'
              : 'mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5'
          }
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
                className={`group relative flex cursor-pointer overflow-hidden rounded-xl border-[2.5px] text-left transition-[transform,border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                  compactLandscape
                    ? 'min-h-[60px] flex-row items-center gap-1.5 p-1.5'
                    : 'flex-col p-2'
                } ${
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
                    className={`absolute z-10 inline-flex items-center gap-0.5 rounded-[5px] border border-[#181412] font-black shadow-[0_1.5px_0_#12100e] ${
                      compactLandscape
                        ? 'right-1 top-1 px-1 py-0 text-[8px]'
                        : 'right-2 top-2 px-1.5 py-[1px] text-[9px]'
                    } ${
                      status.unlocked
                        ? 'bg-[#123322] text-[#5ee08d]'
                        : 'bg-[#2a1d0b] text-[#f4c430]'
                    }`}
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

                <div
                  className={`shrink-0 overflow-hidden rounded-lg border-2 border-[#181412] ${
                    compactLandscape ? 'h-11 w-11' : 'w-full'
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
                    aspectClassName={`w-full aspect-square ${!status.unlocked ? 'grayscale-[45%]' : ''}`}
                    fallback={
                      <div
                        className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#111c15]"
                        style={{ backgroundColor: fighter.color }}
                      >
                        {fText.name.slice(0, 2)}
                      </div>
                    }
                  />
                </div>

                {compactLandscape ? (
                  <div className="min-w-0 flex-1 pr-3">
                    <div className="truncate text-[11px] font-extrabold leading-tight text-[var(--ink-primary)]">
                      {fText.name}
                    </div>
                    <div className="truncate text-[9.5px] font-semibold leading-tight text-[var(--ink-muted)]">
                      {fText.title}
                    </div>
                    <div className="mt-1 flex items-center gap-1.5 text-[9px] font-bold">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-[2px] border border-[#181412] bg-[var(--surface-panel)]">
                        <div className="h-full bg-[#38c7a3]" style={{ width: `${speedPct}%` }} />
                      </div>
                      <span className="shrink-0 tabular-nums text-[var(--tone-warning)]">
                        ×{totalJumps}
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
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
                        <span className="tabular-nums text-[var(--tone-warning)]">
                          ×{totalJumps}
                        </span>
                      </div>
                    </div>
                  </>
                )}
              </button>
            );
          })}
        </div>

        <LobbyFighterSkillStrip
          inspectedFighterId={inspectedFighterId}
          inspectedStatus={inspectedStatus}
          activeInputMode={activeInputMode}
          isPve={isPve}
          compact={compactLandscape}
        />
      </section>
    </>
  );
}
