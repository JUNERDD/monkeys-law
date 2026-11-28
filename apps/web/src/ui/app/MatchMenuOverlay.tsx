import type { GamePhase } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX, ReactNode } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { MatchMenuModal } from '../MatchMenuModal.js';
import type { MobileDiagnosticsSnapshot } from '../mobile/mobileDiagnostics.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';

export function isBlockingMatchModalPhase(phase: GamePhase): boolean {
  return (
    phase === 'STORY_BRIEFING' ||
    phase === 'CHAPTER_COMPLETE' ||
    phase === 'WISH_PHASE' ||
    phase === 'COMPILING' ||
    phase === 'CARD_REVEAL' ||
    phase === 'MATCH_AWARDS' ||
    phase === 'CAMPAIGN_VICTORY' ||
    phase === 'CAMPAIGN_DEFEAT'
  );
}

export interface MatchMenuOverlayProps {
  readonly roomCode: string;
  readonly activePhase: GamePhase;
  readonly isHost: boolean;
  readonly matchMenuOpen: boolean;
  readonly isPlayableSetpiece?: boolean;
  readonly suppressFloatingTrigger?: boolean;
  readonly onOpenMatchMenu: () => void;
  readonly onCloseMatchMenu: () => void;
  readonly onAbortMatch: () => void;
  readonly onLeaveRoom: () => void;
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode: (mode: CameraMode) => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly graphicsSettings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly onChangeGraphicsSettings: (next: GraphicsSettings) => void;
  readonly inputMode?: InputMode;
  readonly touchSettingsSlot?: ReactNode;
  readonly getDiagnosticsSnapshot?: () => MobileDiagnosticsSnapshot;
}

function MatchMenuOverlayInner({
  roomCode,
  activePhase,
  isHost,
  matchMenuOpen,
  isPlayableSetpiece = false,
  suppressFloatingTrigger = false,
  onOpenMatchMenu,
  onCloseMatchMenu,
  onAbortMatch,
  onLeaveRoom,
  cameraMode,
  onChangeCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  graphicsSettings,
  autoEffectiveTier,
  detectedHardwareTier,
  onChangeGraphicsSettings,
  inputMode,
  touchSettingsSlot,
  getDiagnosticsSnapshot,
}: MatchMenuOverlayProps): JSX.Element | null {
  const { messages } = useI18n();
  const activeInputMode = useInputMode(inputMode);
  if (activePhase === 'LOBBY_WARMUP') {
    return null;
  }

  const triggerKeycap =
    activeInputMode === 'keyboard' ? 'Esc' : activeInputMode === 'gamepad' ? 'Start' : null;
  const triggerTitle =
    activeInputMode === 'touch' ? messages.matchMenu.buttonLabel : messages.matchMenu.buttonTitle;

  const dockTriggerTopLeft = isPlayableSetpiece && activeInputMode === 'touch';

  return (
    <>
      {!matchMenuOpen &&
        !suppressFloatingTrigger &&
        activePhase !== 'PVE_CROSSROADS' &&
        isBlockingMatchModalPhase(activePhase) && (
          <button
            type="button"
            data-testid="floating-match-menu-trigger"
            data-input-mode={activeInputMode}
            onClick={(ev) => {
              onOpenMatchMenu();
              ev.currentTarget.blur();
            }}
            title={triggerTitle}
            aria-label={triggerTitle}
            className={`va-hardware-switch pointer-events-auto fixed left-[calc(0.75rem+var(--sal))] z-[48] inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-black tracking-wide ${
              dockTriggerTopLeft
                ? 'top-[calc(0.5rem+var(--sat))]'
                : 'bottom-[calc(0.75rem+var(--sab))]'
            }`}
          >
            <ArenaIcon name="menu" size={15} className="shrink-0 text-[#F4C430]" />
            <span>{messages.matchMenu.buttonLabel}</span>
            {triggerKeycap && (
              <span className="hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#121915] px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#F4D474] shadow-[inset_0_1px_0_rgba(244,196,48,0.2)] sm:inline">
                {triggerKeycap}
              </span>
            )}
          </button>
        )}

      {matchMenuOpen && (
        <MatchMenuModal
          roomCode={roomCode}
          activePhase={activePhase}
          isHost={isHost}
          onClose={onCloseMatchMenu}
          onAbortMatch={onAbortMatch}
          onLeaveRoom={onLeaveRoom}
          cameraMode={cameraMode}
          onChangeCameraMode={onChangeCameraMode}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusic={onToggleMusic}
          graphicsSettings={graphicsSettings}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          onChangeGraphicsSettings={onChangeGraphicsSettings}
          inputMode={activeInputMode}
          {...(touchSettingsSlot !== undefined ? { touchSettingsSlot } : {})}
          {...(getDiagnosticsSnapshot ? { getDiagnosticsSnapshot } : {})}
        />
      )}
    </>
  );
}

export const MatchMenuOverlay = memo(MatchMenuOverlayInner);
