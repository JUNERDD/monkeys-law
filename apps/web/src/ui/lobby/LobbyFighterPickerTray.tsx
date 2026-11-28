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
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../shared/fighterUnlockHelpers.js';
import { useModalEscape } from '../shared/modalStack.js';
import { LobbyFighterCard } from './LobbyFighterCard.js';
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
          bottom: `calc(env(safe-area-inset-bottom, 0px) + ${compactLandscape ? 6 : 10}px)`,
          left: `calc(env(safe-area-inset-left, 0px) + ${compactLandscape ? 6 : 12}px)`,
          right: `calc(env(safe-area-inset-right, 0px) + ${compactLandscape ? 6 : 12}px)`,
          maxHeight: `calc(100dvh - ${compactLandscape ? 12 : 20}px - env(safe-area-inset-top, 0px) - env(safe-area-inset-bottom, 0px))`,
        }}
        className={`va-medieval-panel va-pop-in va-scrollbar pointer-events-auto fixed z-45 mx-auto overflow-y-auto rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45 ${
          compactLandscape ? 'max-w-none p-2' : 'max-w-5xl p-3'
        }`}
      >
        <div
          className={`flex items-center justify-between gap-2 border-b-2 border-[#181412]/70 ${
            compactLandscape ? 'pb-1.5' : 'pb-2'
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
                compactLandscape ? 'text-[11px]' : 'va-text-sm mt-0.5'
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
            className="va-btn-brawler-utility inline-flex h-10 w-10 min-h-10 min-w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.lobby.fighterRosterAria}
          className={
            compactLandscape
              ? 'mt-1.5 grid grid-cols-5 gap-1.5'
              : 'mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5'
          }
        >
          {FIGHTER_CATALOG.map((fighter) => {
            const status = getFighterRosterStatus(
              fighter.id,
              locale,
              unlockProgress,
              effectiveEpoch,
            );
            return (
              <LobbyFighterCard
                key={fighter.id}
                fighter={fighter}
                selected={fighter.id === activeFighterId}
                inspected={fighter.id === inspectedFighterId}
                status={status}
                compactLandscape={compactLandscape}
                onSelect={() => {
                  if (status.unlocked) {
                    setPreviewFighterId(null);
                    onSelectFighter(fighter.id);
                  } else {
                    setPreviewFighterId(fighter.id);
                  }
                }}
              />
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
