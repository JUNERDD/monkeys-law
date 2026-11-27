import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { getNextCameraMode } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';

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
        ? 'inline-flex h-11 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] px-2 text-[11px] font-bold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:gap-1.5 2xl:px-2.5 2xl:text-[12px]'
        : 'inline-flex h-9 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] px-2 text-[11px] font-bold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:h-10 2xl:gap-1.5 2xl:px-2.5 2xl:text-[12px]';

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
        className="shrink-0 text-[var(--tone-info)]"
      />
      <span>{messages.camera.modes[cameraMode].shortLabel}</span>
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
        ? 'va-text-sm inline-flex h-11 w-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:w-auto 2xl:px-3'
        : 'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:h-10 2xl:w-10';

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
        size={variant === 'toolbar' ? 17 : variant === 'rail' ? 15 : 16}
        className={effectiveMusicOff ? 'text-[var(--ink-muted)]' : 'text-[var(--tone-warning)]'}
      />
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
}: MuteToggleButtonProps): JSX.Element {
  const { messages } = useI18n();
  const label = muted ? messages.common.unmuteTitle : messages.common.muteTitle;

  const className =
    variant === 'toolbar'
      ? 'inline-flex h-10 w-9 cursor-pointer items-center justify-center transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:w-10'
      : variant === 'rail'
        ? 'va-text-sm inline-flex h-11 w-9 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:w-auto 2xl:px-3'
        : variant === 'mobileFab'
          ? 'fixed bottom-3 left-3 z-35 inline-flex h-12 w-12 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] md:hidden'
          : 'inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] 2xl:h-10 2xl:w-10';

  const iconSize =
    variant === 'mobileFab' ? 18 : variant === 'toolbar' ? 17 : variant === 'rail' ? 15 : 16;

  return (
    <button
      type="button"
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
        className={muted ? 'text-[var(--ink-muted)]' : 'text-[var(--tone-info)]'}
      />
      {variant === 'rail' && (
        <span className="hidden 2xl:inline">
          {muted ? messages.common.muted : messages.common.soundOn}
        </span>
      )}
    </button>
  );
}
