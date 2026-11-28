import type { GamePhase } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { MatchMenuModal } from '../MatchMenuModal.js';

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
}

function MatchMenuOverlayInner({
  roomCode,
  activePhase,
  isHost,
  matchMenuOpen,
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
}: MatchMenuOverlayProps): JSX.Element | null {
  const { messages } = useI18n();
  if (activePhase === 'LOBBY_WARMUP') {
    return null;
  }

  return (
    <>
      {!matchMenuOpen && isBlockingMatchModalPhase(activePhase) && (
        <button
          type="button"
          data-testid="floating-match-menu-trigger"
          onClick={(ev) => {
            onOpenMatchMenu();
            ev.currentTarget.blur();
          }}
          title={messages.matchMenu.buttonTitle}
          aria-label={messages.matchMenu.buttonTitle}
          className="va-hardware-switch pointer-events-auto fixed bottom-[calc(0.75rem+var(--sab))] left-[calc(0.75rem+var(--sal))] z-[48] inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-[11px] px-3 text-[12px] font-black tracking-wide"
        >
          <ArenaIcon name="menu" size={15} className="shrink-0 text-[#F4C430]" />
          <span>{messages.matchMenu.buttonLabel}</span>
          <span className="hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#121915] px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#F4D474] shadow-[inset_0_1px_0_rgba(244,196,48,0.2)] sm:inline">
            Esc
          </span>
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
        />
      )}
    </>
  );
}

export const MatchMenuOverlay = memo(MatchMenuOverlayInner);
