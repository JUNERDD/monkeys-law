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
  readonly touchHudActive?: boolean;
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
  touchHudActive = false,
}: BottomUtilityRailProps): JSX.Element | null {
  const { messages } = useI18n();

  // During touch combat, bottom-left belongs exclusively to the virtual joystick; Match Menu,
  // camera toggle, and spectator banner are rendered inside `TouchHudHeader`.
  if (touchHudActive && !isLobbyPhase) {
    return null;
  }

  return (
    <>
      {controlsOpen && !isLobbyPhase && <ControlsLegend variant="strip" />}

      {isLobbyPhase && (
        <MuteToggleButton muted={muted} onToggleMute={onToggleMute} variant="mobileFab" />
      )}

      {!isLobbyPhase && (
        <div
          data-testid="bottom-utility-rail"
          className={`pointer-events-none fixed z-35 flex items-center gap-[3px] 2xl:gap-1.5 [&>button]:pointer-events-auto ${
            isBeltScrollHud
              ? 'bottom-[calc(0.375rem+var(--sab))] left-[calc(0.5rem+var(--sal))] h-9 origin-bottom-left scale-95 rounded-xl border border-[#181412]/85 bg-[#0e1712]/82 px-1 py-0.5 opacity-85 shadow-[0_2px_10px_rgba(0,0,0,0.48)] ring-1 ring-inset ring-[#d4a44a]/22 transition-opacity duration-200 hover:opacity-100 focus-within:opacity-100'
              : 'bottom-[calc(0.625rem+var(--sab))] left-[calc(0.5rem+var(--sal))] h-8 2xl:left-[calc(0.75rem+var(--sal))] 2xl:h-11'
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
              className="va-hardware-switch pointer-events-auto inline-flex h-8 cursor-pointer items-center justify-center gap-1 rounded-[10px] px-1.5 text-[11px] font-black 2xl:h-10 2xl:gap-1.5 2xl:rounded-[11px] 2xl:px-3 2xl:text-[12px] 2xl:tracking-wide"
            >
              <ArenaIcon name="menu" size={13} className="shrink-0 text-[#F4C430]" />
              <span>{messages.matchMenu.buttonLabel}</span>
              <span className="hidden rounded-[4px] border-[1.5px] border-[#181412] bg-[#121915] px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#F4D474] shadow-[inset_0_1px_0_rgba(244,196,48,0.2)] 2xl:inline">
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
            className={`pointer-events-auto relative hidden h-8 w-[29px] cursor-pointer items-center justify-center gap-1.5 rounded-[10px] text-[12px] font-extrabold sm:inline-flex 2xl:h-10 2xl:w-auto 2xl:rounded-[11px] 2xl:px-2.5 ${
              controlsOpen ? 'va-hardware-switch-active' : 'va-hardware-switch text-[#D1DEC8]'
            }`}
          >
            <ArenaIcon
              name="keyboard"
              size={14}
              className={controlsOpen ? 'text-[#F4C430]' : 'text-[#D4A44A]'}
            />
            <span className="hidden 2xl:inline">{messages.controls.toggleControls}</span>
            <span
              aria-hidden="true"
              className={`absolute right-[3px] top-[3px] h-[5px] w-[5px] rounded-full border border-[#181412] 2xl:right-1 2xl:top-1 2xl:h-1.5 2xl:w-1.5 ${
                controlsOpen ? 'bg-[#F4C430]' : 'bg-[#36493d]'
              }`}
            />
          </button>

          {isSpectatorQueued && (
            <div className="va-crest-plaque pointer-events-none va-text-sm inline-flex h-10 items-center gap-2 rounded-[11px] border-l-4 border-l-[var(--tone-info)] px-3 font-bold text-[var(--ink-primary)]">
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
