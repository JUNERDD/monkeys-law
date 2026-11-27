import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { ControlsLegend } from '../shared/ControlsLegend.js';
import {
  CameraCycleButton,
  MusicToggleButton,
  MuteToggleButton,
} from '../shared/MediaControlButtons.js';

export interface BottomUtilityRailProps {
  readonly isLobbyPhase: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly controlsOpen: boolean;
  readonly onToggleControls: () => void;
  readonly isSpectatorQueued: boolean;
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly onOpenMatchMenu?: () => void;
}

function BottomUtilityRailInner({
  isLobbyPhase,
  isBeltScrollHud = false,
  controlsOpen,
  onToggleControls,
  isSpectatorQueued,
  cameraMode,
  onChangeCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  onOpenMatchMenu,
}: BottomUtilityRailProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <>
      {controlsOpen && !isLobbyPhase && <ControlsLegend variant="strip" />}

      {isLobbyPhase && (
        <MuteToggleButton muted={muted} onToggleMute={onToggleMute} variant="mobileFab" />
      )}

      {!isLobbyPhase && (
        <div
          data-testid="bottom-utility-rail"
          className={`pointer-events-none fixed z-35 flex items-center gap-1 [&>button]:pointer-events-auto ${
            isBeltScrollHud
              ? 'bottom-1.5 left-2 h-8 origin-bottom-left scale-90 opacity-50 transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100'
              : 'bottom-2.5 left-2.5 h-10 2xl:left-3 2xl:h-11 2xl:gap-1.5'
          }`}
        >
          {onOpenMatchMenu && (
            <button
              type="button"
              data-testid="hud-match-menu-btn"
              onClick={(ev) => {
                onOpenMatchMenu();
                ev.currentTarget.blur();
              }}
              title={messages.matchMenu.buttonTitle}
              aria-label={messages.matchMenu.buttonTitle}
              className="pointer-events-auto inline-flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] px-2.5 text-[12px] font-extrabold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[border-color,background-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:h-10 2xl:px-3"
            >
              <ArenaIcon name="menu" size={15} className="shrink-0 text-[var(--tone-warning)]" />
              <span>{messages.matchMenu.buttonLabel}</span>
              <span className="hidden rounded border border-[var(--border-hairline)] bg-[var(--surface-input)] px-1 py-0.5 text-[10px] font-bold leading-none text-[var(--ink-muted)] sm:inline">
                Esc
              </span>
            </button>
          )}

          <MuteToggleButton muted={muted} onToggleMute={onToggleMute} variant="compact" />

          <MusicToggleButton
            muted={muted}
            musicMuted={musicMuted}
            onToggleMusic={onToggleMusic}
            variant="compact"
          />

          <CameraCycleButton
            cameraMode={cameraMode}
            onCycle={(next) => onChangeCameraMode?.(next)}
            variant="compact"
          />

          <button
            type="button"
            aria-pressed={controlsOpen}
            onClick={(ev) => {
              onToggleControls();
              ev.currentTarget.blur();
            }}
            title={messages.controls.toggleControls}
            aria-label={messages.controls.toggleControls}
            className={`pointer-events-auto hidden h-9 w-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border text-[12px] font-bold shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] sm:inline-flex 2xl:h-10 2xl:w-auto 2xl:px-2.5 ${
              controlsOpen
                ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] text-[var(--ink-primary)]'
                : 'border-[var(--border-strong)] bg-[var(--surface-panel-glass)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
            }`}
          >
            <ArenaIcon name="keyboard" size={15} />
            <span className="hidden 2xl:inline">{messages.controls.toggleControls}</span>
          </button>

          {isSpectatorQueued && (
            <div className="pointer-events-none va-text-sm inline-flex h-10 items-center gap-2 rounded-xl border border-[var(--border-strong)] border-l-4 border-l-[var(--tone-info)] bg-[var(--surface-panel-glass)] px-3 font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]">
              <ArenaIcon name="eye" size={15} className="shrink-0 text-[var(--tone-info)]" />
              <span>{messages.phaseBanners.spectatingNotice}</span>
            </div>
          )}
        </div>
      )}
    </>
  );
}

export const BottomUtilityRail = memo(BottomUtilityRailInner);
