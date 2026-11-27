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
          className="pointer-events-auto fixed bottom-3 left-3 z-[48] inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)]/95 px-3 text-[12px] font-extrabold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[border-color,background-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)]"
        >
          <ArenaIcon name="menu" size={15} className="shrink-0 text-[var(--tone-warning)]" />
          <span>{messages.matchMenu.buttonLabel}</span>
          <span className="hidden rounded border border-[var(--border-hairline)] bg-[var(--surface-input)] px-1 py-0.5 text-[10px] font-bold leading-none text-[var(--ink-muted)] sm:inline">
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
