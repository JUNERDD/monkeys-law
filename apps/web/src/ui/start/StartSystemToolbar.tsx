import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import {
  CameraCycleButton,
  MusicToggleButton,
  MuteToggleButton,
} from '../shared/MediaControlButtons.js';

export interface StartSystemToolbarProps {
  readonly desktopSettings?: boolean;
  readonly canOpenServerProviders: boolean;
  readonly onOpenServerProviders: () => void;
  readonly onOpenDisplaySettings?: () => void;
  readonly cameraMode: CameraMode;
  readonly onCycleCameraMode: () => void;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly compactLandscape?: boolean;
}

export function StartSystemToolbar({
  desktopSettings = false,
  canOpenServerProviders,
  onOpenServerProviders,
  onOpenDisplaySettings,
  cameraMode,
  onCycleCameraMode,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  compactLandscape = false,
}: StartSystemToolbarProps): JSX.Element {
  const { locale, messages, toggleLocale, supportedLocales } = useI18n();
  const btnHeight = compactLandscape ? 'h-8' : 'h-10';
  const settingsTitle = desktopSettings
    ? messages.desktopUpdates.settings
    : messages.graphics.toolbarTitle;

  return (
    <div
      role="toolbar"
      aria-label={messages.startScreen.systemBarAria}
      className="pointer-events-auto flex w-fit max-w-full items-center self-end overflow-hidden rounded-xl border-[2.5px] border-[#181412] bg-[#132219]/96 shadow-[0_4px_0_#12100e,0_10px_22px_rgba(4,10,6,0.48)] ring-1 ring-inset ring-[#d4a44a]/30 lg:z-35"
    >
      {canOpenServerProviders && (
        <>
          <button
            type="button"
            onClick={(ev) => {
              onOpenServerProviders();
              ev.currentTarget.blur();
            }}
            title={messages.app.aiProvidersTitle}
            aria-label={messages.app.aiProvidersTitle}
            className={`va-text-sm inline-flex ${btnHeight} cursor-pointer items-center gap-1.5 px-2.5 font-semibold text-[var(--ink-muted)] transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] hover:text-[var(--ink-primary)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:px-3`}
          >
            <ArenaIcon name="server" size={15} className="shrink-0 text-[var(--ink-muted)]" />
            <span className="hidden sm:inline">{messages.app.aiProviders}</span>
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-[var(--border-hairline)]" />
        </>
      )}

      <button
        type="button"
        onClick={(ev) => {
          toggleLocale();
          ev.currentTarget.blur();
        }}
        aria-label={messages.common.switchLanguageAria}
        title={messages.common.switchLanguageAria}
        className={`va-text-sm inline-flex ${btnHeight} cursor-pointer items-center gap-1.5 px-2.5 font-semibold text-[var(--ink-primary)] transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:px-3`}
      >
        <ArenaIcon name="globe" size={15} className="shrink-0 text-[var(--tone-info)]" />
        <span className="inline-flex items-center gap-1">
          {supportedLocales.map((item, idx) => (
            <span key={item.code} className="inline-flex items-center gap-1">
              {idx > 0 && (
                <span aria-hidden="true" className="text-[var(--border-strong)]">
                  /
                </span>
              )}
              <span
                className={
                  locale === item.code
                    ? 'font-extrabold text-[var(--ink-primary)]'
                    : 'font-medium text-[var(--ink-muted)]'
                }
              >
                {item.shortLabel}
              </span>
            </span>
          ))}
        </span>
      </button>

      <span aria-hidden="true" className="h-5 w-px bg-[var(--border-hairline)]" />

      {onOpenDisplaySettings && (
        <>
          <button
            type="button"
            data-testid="start-display-settings-btn"
            onClick={(ev) => {
              onOpenDisplaySettings();
              ev.currentTarget.blur();
            }}
            title={settingsTitle}
            aria-label={settingsTitle}
            className={`va-text-sm inline-flex ${btnHeight} cursor-pointer items-center gap-1.5 px-2.5 font-semibold text-[var(--ink-primary)] transition-[background-color,color] duration-150 hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--accent-bright)] sm:px-3`}
          >
            <ArenaIcon name="sliders" size={15} className="shrink-0 text-[var(--tone-warning)]" />
            <span className="hidden sm:inline">
              {desktopSettings ? settingsTitle : messages.graphics.toolbarLabel}
            </span>
          </button>
          <span aria-hidden="true" className="h-5 w-px bg-[var(--border-hairline)]" />
        </>
      )}

      <CameraCycleButton
        cameraMode={cameraMode}
        onCycle={() => onCycleCameraMode()}
        variant="toolbar"
      />

      <span aria-hidden="true" className="h-5 w-px bg-[var(--border-hairline)]" />

      <MusicToggleButton
        muted={muted}
        musicMuted={musicMuted}
        onToggleMusic={onToggleMusic}
        variant="toolbar"
      />

      <span aria-hidden="true" className="h-5 w-px bg-[var(--border-hairline)]" />

      <MuteToggleButton muted={muted} onToggleMute={onToggleMute} variant="toolbar" />
    </div>
  );
}
