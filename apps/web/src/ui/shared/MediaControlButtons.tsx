import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { getNextCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';

export type MediaControlVariant = 'toolbar' | 'rail' | 'compact';

export interface CameraCycleButtonProps {
  readonly cameraMode: CameraMode;
  readonly onCycle: (nextMode: CameraMode) => void;
  readonly variant: MediaControlVariant;
}

export function CameraCycleButton({
  cameraMode,
  onCycle,
  variant,
}: CameraCycleButtonProps): JSX.Element {
  const { messages } = useI18n();
  const nextCameraMode = getNextCameraMode(cameraMode);
  const switchLabel = messages.camera.switchModeTitle(
    messages.camera.modes[cameraMode].label,
    messages.camera.modes[nextCameraMode].label,
  );

  const className =
    variant === 'toolbar'
      ? 'va-text-sm inline-flex h-10 cursor-pointer items-center gap-1.5 px-2.5 font-semibold text-[var(--ink-primary)] transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:px-3'
      : variant === 'rail'
        ? 'va-hardware-switch inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[11px] px-2.5 text-[11.5px] font-extrabold 2xl:px-3 2xl:text-[12px]'
        : 'va-hardware-switch inline-flex h-8 w-[29px] cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[10px] text-[11.5px] font-extrabold 2xl:h-10 2xl:w-auto 2xl:rounded-[11px] 2xl:px-3 2xl:text-[12px]';

  return (
    <button
      type="button"
      onClick={(ev) => {
        onCycle(nextCameraMode);
        ev.currentTarget.blur();
      }}
      aria-label={switchLabel}
      title={switchLabel}
      className={className}
    >
      <ArenaIcon
        name="eye"
        size={variant === 'toolbar' ? 16 : 14}
        className="shrink-0 text-[#5EE08D]"
      />
      <span className={variant === 'compact' ? 'hidden 2xl:inline' : undefined}>
        {messages.camera.modes[cameraMode].shortLabel}
      </span>
    </button>
  );
}

export interface MusicToggleButtonProps {
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMusic: () => void;
  readonly variant: MediaControlVariant;
}

export function MusicToggleButton({
  muted,
  musicMuted,
  onToggleMusic,
  variant,
}: MusicToggleButtonProps): JSX.Element {
  const { messages } = useI18n();
  const effectiveMusicOff = musicMuted || muted;
  const label = musicMuted ? messages.common.unmuteMusicTitle : messages.common.muteMusicTitle;

  const className =
    variant === 'toolbar'
      ? 'inline-flex h-10 w-9 cursor-pointer items-center justify-center transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:w-10'
      : variant === 'rail'
        ? `va-text-sm relative inline-flex h-10 w-10 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] font-extrabold 2xl:w-auto 2xl:px-3 ${
            effectiveMusicOff ? 'va-hardware-switch' : 'va-hardware-switch-active'
          }`
        : `relative inline-flex h-8 w-[29px] cursor-pointer items-center justify-center rounded-[10px] 2xl:h-10 2xl:w-10 2xl:rounded-[11px] ${
            effectiveMusicOff ? 'va-hardware-switch' : 'va-hardware-switch-active'
          }`;

  return (
    <button
      type="button"
      onClick={(ev) => {
        onToggleMusic();
        ev.currentTarget.blur();
      }}
      title={label}
      aria-label={label}
      {...(variant === 'toolbar' ? { 'aria-pressed': !effectiveMusicOff } : {})}
      className={className}
    >
      <ArenaIcon
        name={effectiveMusicOff ? 'musicOff' : 'musicOn'}
        size={variant === 'toolbar' ? 17 : variant === 'rail' ? 15 : 14}
        className={effectiveMusicOff ? 'text-[var(--ink-muted)]' : 'text-[#F4C430]'}
      />
      {variant !== 'toolbar' && (
        <span
          aria-hidden="true"
          className={`absolute rounded-full border border-[#181412] ${
            variant === 'compact'
              ? 'right-[3px] top-[3px] h-[5px] w-[5px] 2xl:right-1 2xl:top-1 2xl:h-1.5 2xl:w-1.5'
              : 'right-1 top-1 h-1.5 w-1.5'
          } ${effectiveMusicOff ? 'bg-[#3b4740]' : 'bg-[#F4C430]'}`}
        />
      )}
      {variant === 'rail' && (
        <span className="hidden 2xl:inline">
          {effectiveMusicOff ? messages.common.musicOff : messages.common.musicOn}
        </span>
      )}
    </button>
  );
}

export interface MuteToggleButtonProps {
  readonly muted: boolean;
  readonly onToggleMute: () => void;
  readonly variant: MediaControlVariant | 'mobileFab';
}

export function MuteToggleButton({
  muted,
  onToggleMute,
  variant,
}: MuteToggleButtonProps): JSX.Element | null {
  const { messages } = useI18n();
  const { isCompactViewport } = useDeviceCapabilities();

  if (variant === 'mobileFab' && !isCompactViewport) {
    return null;
  }

  const label = muted ? messages.common.unmuteTitle : messages.common.muteTitle;

  const className =
    variant === 'toolbar'
      ? 'inline-flex h-10 w-9 cursor-pointer items-center justify-center transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:w-10'
      : variant === 'rail'
        ? `va-text-sm relative inline-flex h-10 w-10 cursor-pointer items-center justify-center gap-1.5 rounded-[11px] font-extrabold 2xl:w-auto 2xl:px-3 ${
            muted ? 'va-hardware-switch' : 'va-hardware-switch-active'
          }`
        : variant === 'mobileFab'
          ? 'va-hardware-switch fixed z-35 inline-flex min-h-12 min-w-12 h-12 w-12 cursor-pointer items-center justify-center rounded-xl'
          : `relative inline-flex h-8 w-[29px] cursor-pointer items-center justify-center rounded-[10px] 2xl:h-10 2xl:w-10 2xl:rounded-[11px] ${
              muted ? 'va-hardware-switch' : 'va-hardware-switch-active'
            }`;

  const iconSize =
    variant === 'mobileFab' ? 18 : variant === 'toolbar' ? 17 : variant === 'rail' ? 15 : 14;

  const mobileFabStyle =
    variant === 'mobileFab'
      ? {
          bottom: 'calc(env(safe-area-inset-bottom, 0px) + 12px)',
          left: 'calc(env(safe-area-inset-left, 0px) + 12px)',
        }
      : undefined;

  return (
    <button
      type="button"
      data-testid={variant === 'mobileFab' ? 'mobile-mute-fab' : undefined}
      style={mobileFabStyle}
      onClick={(ev) => {
        onToggleMute();
        ev.currentTarget.blur();
      }}
      title={label}
      aria-label={label}
      {...(variant === 'toolbar' ? { 'aria-pressed': !muted } : {})}
      className={className}
    >
      <ArenaIcon
        name={muted ? 'soundOff' : 'soundOn'}
        size={iconSize}
        className={muted ? 'text-[var(--ink-muted)]' : 'text-[#5EE08D]'}
      />
      {variant !== 'toolbar' && variant !== 'mobileFab' && (
        <span
          aria-hidden="true"
          className={`absolute rounded-full border border-[#181412] ${
            variant === 'compact'
              ? 'right-[3px] top-[3px] h-[5px] w-[5px] 2xl:right-1 2xl:top-1 2xl:h-1.5 2xl:w-1.5'
              : 'right-1 top-1 h-1.5 w-1.5'
          } ${muted ? 'bg-[#3b4740]' : 'bg-[#5EE08D]'}`}
        />
      )}
      {variant === 'rail' && (
        <span className="hidden 2xl:inline">
          {muted ? messages.common.muted : messages.common.soundOn}
        </span>
      )}
    </button>
  );
}
