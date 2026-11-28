import type { GamePhase } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import {
  IOS_A2HS_DISMISSED_STORAGE_KEY,
  canRequestFullscreen,
  isIosSafariEnvironment,
  isStandaloneDisplayMode,
  persistIosInstallHintDismissed,
  readIosInstallHintDismissed,
  requestFullscreenSafe,
  shouldShowIosInstallHint,
} from './useMobileShellEffects.js';
import type {
  FullscreenEnv,
  IosInstallHintEnv,
  MobileShellEffectsState,
} from './useMobileShellEffects.js';

export {
  IOS_A2HS_DISMISSED_STORAGE_KEY,
  canRequestFullscreen,
  isIosSafariEnvironment,
  isStandaloneDisplayMode,
  persistIosInstallHintDismissed,
  readIosInstallHintDismissed,
  requestFullscreenSafe,
  shouldShowIosInstallHint,
};
export type { FullscreenEnv, IosInstallHintEnv };

export const COMBAT_ORIENTATION_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
  'ROUND_END',
]);

export function isCombatOrientationPhase(phase: GamePhase): boolean {
  return COMBAT_ORIENTATION_PHASES.has(phase);
}

export interface OrientationGuardCondition {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly isTouchPrimary: boolean;
  readonly isPortrait: boolean;
  readonly dismissed: boolean;
}

/**
 * Orientation guard triggers ONLY during active combat phases (`ROUND_INTRO`, `ROUND_ACTIVE`,
 * `WAVE_CLEAR`, `ROUND_END`) on portrait touch devices — NEVER on StartScreen, Lobby,
 * WorldMap, Town, WishModal, or MatchAwards.
 */
export function shouldShowOrientationGuard(cond: OrientationGuardCondition): boolean {
  return (
    cond.isInRoom &&
    !cond.dismissed &&
    cond.isTouchPrimary &&
    cond.isPortrait &&
    isCombatOrientationPhase(cond.activePhase)
  );
}

export interface OrientationGuardOverlayProps {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly isTouchPrimary: boolean;
  readonly isPortrait: boolean;
  readonly dismissed: boolean;
  readonly onContinuePortrait: () => void;
  readonly onRequestFullscreen?: () => void;
  readonly fullscreenAvailable?: boolean;
}

export function OrientationGuardOverlay({
  isInRoom,
  activePhase,
  isTouchPrimary,
  isPortrait,
  dismissed,
  onContinuePortrait,
  onRequestFullscreen,
  fullscreenAvailable,
}: OrientationGuardOverlayProps): JSX.Element | null {
  const { messages } = useI18n();

  if (
    !shouldShowOrientationGuard({
      isInRoom,
      activePhase,
      isTouchPrimary,
      isPortrait,
      dismissed,
    })
  ) {
    return null;
  }

  const showFullscreen = fullscreenAvailable ?? canRequestFullscreen();
  const handleFullscreen = () => {
    if (onRequestFullscreen) {
      onRequestFullscreen();
      return;
    }
    void requestFullscreenSafe();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={messages.mobile.rotateLandscapeTitle}
      data-testid="orientation-guard-overlay"
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#09120c]/92 p-5"
      style={{
        paddingTop: 'max(20px, var(--sat, env(safe-area-inset-top, 0px)))',
        paddingBottom: 'max(20px, var(--sab, env(safe-area-inset-bottom, 0px)))',
        paddingLeft: 'max(20px, var(--sal, env(safe-area-inset-left, 0px)))',
        paddingRight: 'max(20px, var(--sar, env(safe-area-inset-right, 0px)))',
      }}
    >
      <div className="va-medieval-panel va-pop-in flex w-full max-w-sm flex-col items-center gap-4 rounded-2xl border-[3px] border-[#181412] bg-[var(--surface-panel)] px-6 py-6 text-center shadow-[0_8px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/45">
        <div
          aria-hidden="true"
          className="flex h-16 w-16 items-center justify-center rounded-2xl border-[2.5px] border-[#181412] bg-[#16281d] text-[#f4c430] shadow-[0_4px_0_#12100e]"
        >
          <svg
            width="36"
            height="36"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <rect x="6" y="3" width="12" height="18" rx="2.5" />
            <path d="M12 17h.01" />
            <path d="M20 8a8 8 0 0 1 0 8" />
            <path d="m19 6 1.5 2.5L18 9" />
          </svg>
        </div>

        <div className="space-y-1.5">
          <h2 className="va-text-heading text-[var(--ink-primary)]">
            {messages.mobile.rotateLandscapeTitle}
          </h2>
          <p className="va-text-sm leading-relaxed text-[var(--ink-muted)]">
            {messages.mobile.rotateLandscapeDesc}
          </p>
        </div>

        <div className="flex w-full flex-col gap-2.5 pt-1">
          {showFullscreen && (
            <button
              type="button"
              data-testid="orientation-enter-fullscreen"
              onClick={handleFullscreen}
              className="va-btn-brawler-slate inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-extrabold text-[var(--ink-primary)]"
            >
              <ArenaIcon name="eye" size={16} className="shrink-0 text-[#f4c430]" />
              <span>{messages.mobile.enterFullscreen}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="orientation-continue-portrait"
            onClick={onContinuePortrait}
            className="va-btn-brawler-primary inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[14px] font-extrabold"
          >
            <ArenaIcon name="play" size={15} className="shrink-0" />
            <span>{messages.mobile.continuePortrait}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export interface IosInstallHintPillProps {
  readonly visible: boolean;
  readonly onDismiss: () => void;
}

export function IosInstallHintPill({
  visible,
  onDismiss,
}: IosInstallHintPillProps): JSX.Element | null {
  const { messages } = useI18n();
  if (!visible) return null;

  return (
    <div
      data-testid="ios-install-hint-banner"
      role="status"
      className="pointer-events-none fixed inset-x-0 z-40 flex justify-center px-3"
      style={{ bottom: 'calc(0.75rem + var(--sab, env(safe-area-inset-bottom, 0px)))' }}
    >
      <div className="va-pop-in pointer-events-auto flex max-w-md items-center gap-2.5 rounded-xl border-[2.5px] border-[#181412] bg-[#132219]/96 px-3.5 py-2 text-[12px] font-bold text-[#fffdf5] shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/40">
        <ArenaIcon name="share" size={15} className="shrink-0 text-[#f4c430]" />
        <span className="min-w-0 leading-snug">{messages.mobile.installHomeScreenHint}</span>
        <button
          type="button"
          data-testid="ios-install-hint-dismiss"
          aria-label={messages.common.dismiss}
          onClick={onDismiss}
          className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border-[1.5px] border-[#181412] bg-[#1f3326] text-[#e2d4b7]"
        >
          <ArenaIcon name="close" size={14} />
        </button>
      </div>
    </div>
  );
}

export interface MobileShellOverlaysProps {
  readonly isStartScreenVisible: boolean;
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly shell: MobileShellEffectsState;
}

export function MobileShellOverlays({
  isStartScreenVisible,
  isInRoom,
  activePhase,
  shell,
}: MobileShellOverlaysProps): JSX.Element {
  return (
    <>
      <OrientationGuardOverlay
        isInRoom={isInRoom}
        activePhase={activePhase}
        isTouchPrimary={shell.isTouchPrimary}
        isPortrait={shell.isPortrait}
        dismissed={shell.portraitDismissed}
        onContinuePortrait={shell.dismissPortraitGuard}
      />
      <IosInstallHintPill
        visible={isStartScreenVisible && shell.iosInstallHintVisible}
        onDismiss={shell.dismissIosInstallHint}
      />
    </>
  );
}
