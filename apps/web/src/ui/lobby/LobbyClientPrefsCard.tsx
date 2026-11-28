import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import { CAMERA_MODES } from '../cameraMode.js';
import type { CameraMode } from '../cameraMode.js';
import { ArenaIcon } from '../icons.js';
import { LanguageToggle } from '../LanguageToggle.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { useInputMode } from '../mobile/useMobileShellEffects.js';
import { ToggleSwitch } from '../primitives.js';
import { GraphicsSettingsPanel } from '../shared/GraphicsSettingsPanel.js';
import { TouchControlsSettingsSection } from '../touch/TouchControlsSettingsSection.js';

export interface LobbyClientPrefsCardProps {
  readonly cameraMode: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly graphicsSettings?: GraphicsSettings;
  readonly autoEffectiveTier?: GraphicsQualityTier;
  readonly detectedHardwareTier?: GraphicsQualityTier;
  readonly onChangeGraphicsSettings?: (next: GraphicsSettings) => void;
  readonly muted?: boolean;
  readonly musicMuted?: boolean;
  readonly onToggleMute?: () => void;
  readonly onToggleMusic?: () => void;
}

export function LobbyClientPrefsCard({
  cameraMode,
  onChangeCameraMode,
  graphicsSettings,
  autoEffectiveTier = 'high',
  detectedHardwareTier = 'high',
  onChangeGraphicsSettings,
  muted = false,
  musicMuted = false,
  onToggleMute,
  onToggleMusic,
}: LobbyClientPrefsCardProps): JSX.Element {
  const { messages } = useI18n();
  const { hasTouch, isTouchPrimary } = useDeviceCapabilities();
  const activeInputMode = useInputMode();
  const showTouchSettings = hasTouch || isTouchPrimary || activeInputMode === 'touch';
  const sfxEnabled = !muted;
  const musicEnabled = !musicMuted && !muted;

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="va-text-sm inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <ArenaIcon name="eye" size={15} className="shrink-0 text-[var(--tone-info)]" />
            <span>{messages.camera.label}</span>
          </span>
          <span className="text-[12px] font-bold text-[var(--tone-info)]">
            {messages.camera.modes[cameraMode].label}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.camera.ariaLabel}
          className="grid grid-cols-3 gap-1.5 rounded-xl border-2 border-[#181412] bg-[#0d1611] p-1 shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)]"
        >
          {CAMERA_MODES.map((mode) => {
            const selected = cameraMode === mode;
            const modeText = messages.camera.modes[mode];
            return (
              <button
                key={mode}
                type="button"
                role="radio"
                aria-checked={selected}
                title={modeText.description}
                onClick={(ev) => {
                  onChangeCameraMode?.(mode);
                  ev.currentTarget.blur();
                }}
                className={`cursor-pointer rounded-lg px-2 py-1.5 text-[12px] font-extrabold transition-[background-color,color,border-color] duration-150 ${
                  selected
                    ? 'border-[1.5px] border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e,inset_0_1px_0_rgba(255,253,244,0.28)]'
                    : 'border-[1.5px] border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {modeText.label}
              </button>
            );
          })}
        </div>

        <p className="text-[12px] leading-snug text-[var(--ink-muted)]">
          {messages.camera.modes[cameraMode].description}
        </p>
      </div>

      {graphicsSettings && onChangeGraphicsSettings && (
        <div className="space-y-3 border-t-2 border-[#181412] pt-5">
          <h3 className="va-text-sm font-extrabold text-[#e2d4b7]">
            {messages.graphics.sectionTitle}
          </h3>
          <GraphicsSettingsPanel
            settings={graphicsSettings}
            autoEffectiveTier={autoEffectiveTier}
            detectedHardwareTier={detectedHardwareTier}
            onChangeSettings={onChangeGraphicsSettings}
          />
        </div>
      )}

      {showTouchSettings && (
        <div data-testid="lobby-touch-settings" className="border-t-2 border-[#181412] pt-5">
          <TouchControlsSettingsSection compact />
        </div>
      )}

      {(onToggleMute || onToggleMusic) && (
        <div className="space-y-3.5 border-t-2 border-[#181412] pt-5">
          {onToggleMute && (
            <ToggleSwitch
              label={messages.settings.soundEffectsLabel}
              description={messages.settings.soundEffectsDesc}
              checked={sfxEnabled}
              onChange={() => onToggleMute()}
            />
          )}

          {onToggleMusic && (
            <ToggleSwitch
              label={messages.settings.backgroundMusicLabel}
              description={
                muted ? messages.settings.audioMutedNote : messages.settings.backgroundMusicDesc
              }
              checked={musicEnabled}
              disabled={muted}
              onChange={() => onToggleMusic()}
            />
          )}
        </div>
      )}

      <div className="flex items-center justify-between gap-3 border-t-2 border-[#181412] pt-5">
        <span className="va-text-sm inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
          <ArenaIcon name="globe" size={15} className="shrink-0 text-[var(--tone-info)]" />
          <span>{messages.common.languageLabel}</span>
        </span>
        <LanguageToggle variant="segmented" size="sm" />
      </div>
    </div>
  );
}
