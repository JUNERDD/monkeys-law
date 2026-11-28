import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import {
  TOUCH_BUTTON_SCALE_MAX,
  TOUCH_BUTTON_SCALE_MIN,
  TOUCH_OPACITY_MAX,
  TOUCH_OPACITY_MIN,
  readTouchMobileCopy,
  useTouchControlsSettings,
} from '../../input/touchSettings.js';
import type { TouchControlsSettings } from '../../input/touchSettings.js';
import { CEL_INK } from '../../render/mascot/celArtStyle.js';
import { ArenaIcon } from '../icons.js';
import { ToggleSwitch } from '../primitives.js';

export interface TouchControlsSettingsSectionProps {
  readonly settings?: TouchControlsSettings;
  readonly onChangeSettings?: (next: TouchControlsSettings) => void;
  readonly compact?: boolean;
}

/**
 * Cel-styled touch controls settings section editing floating joystick, left-handed mirror,
 * button scale (85%-125%), overlay opacity (35%-90%), and haptics.
 * High-refresh (120Hz) remains exclusively inside `GraphicsSettingsPanel.tsx`.
 */
export function TouchControlsSettingsSection({
  settings: controlledSettings,
  onChangeSettings,
  compact = false,
}: TouchControlsSettingsSectionProps): JSX.Element {
  const { locale, messages } = useI18n();
  const hook = useTouchControlsSettings();
  const settings = controlledSettings ?? hook.settings;

  const commit = (patch: Partial<TouchControlsSettings>) => {
    const next: TouchControlsSettings = { ...settings, ...patch };
    if (onChangeSettings) {
      onChangeSettings(next);
      return;
    }
    hook.updateSettings(patch);
  };

  const title = readTouchMobileCopy(messages, locale, 'touchSettingsTitle');
  const floatingLabel = readTouchMobileCopy(messages, locale, 'touchFloatingStick');
  const leftHandedLabel = readTouchMobileCopy(messages, locale, 'touchLeftHanded');
  const scaleLabel = readTouchMobileCopy(messages, locale, 'touchButtonScale');
  const opacityLabel = readTouchMobileCopy(messages, locale, 'touchButtonOpacity');
  const hapticsLabel = readTouchMobileCopy(messages, locale, 'touchHaptics');

  const scalePct = Math.round(settings.buttonScale * 100);
  const opacityPct = Math.round(settings.opacity * 100);

  return (
    <section
      data-testid="touch-controls-settings-section"
      aria-label={title}
      className={compact ? 'space-y-3' : 'space-y-3.5'}
    >
      <div className="flex items-center gap-2">
        <ArenaIcon name="sliders" size={15} className="shrink-0 text-[#F4C430]" />
        <h3 className="va-text-sm font-extrabold text-[#e2d4b7]">{title}</h3>
      </div>

      <div
        className="space-y-3 rounded-xl bg-[#111d16] p-3"
        style={{
          border: `2.5px solid ${CEL_INK}`,
          boxShadow: '0 3px 0 #0d0a08, inset 0 1px 0 rgba(244,196,48,0.16)',
        }}
      >
        <ToggleSwitch
          id="touch-setting-floating-stick"
          label={floatingLabel}
          checked={settings.floatingJoystick}
          onChange={(floatingJoystick) => commit({ floatingJoystick })}
        />

        <ToggleSwitch
          id="touch-setting-left-handed"
          label={leftHandedLabel}
          checked={settings.leftHandedMirror}
          onChange={(leftHandedMirror) => commit({ leftHandedMirror })}
        />

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="touch-setting-button-scale"
              className="va-text-sm font-bold text-[var(--ink-primary)]"
            >
              {scaleLabel}
            </label>
            <span
              data-testid="touch-setting-scale-value"
              className="rounded-md border-[1.5px] border-[#181412] bg-[#1e3125] px-2 py-0.5 text-[11px] font-black tabular-nums text-[#FEF08A] shadow-[0_1.5px_0_#0d0a08]"
            >
              {scalePct}%
            </span>
          </div>
          <input
            id="touch-setting-button-scale"
            data-testid="touch-setting-scale-slider"
            type="range"
            min={TOUCH_BUTTON_SCALE_MIN}
            max={TOUCH_BUTTON_SCALE_MAX}
            step={0.05}
            value={settings.buttonScale}
            aria-label={scaleLabel}
            onChange={(ev) => {
              const parsed = Number.parseFloat(ev.target.value);
              if (Number.isFinite(parsed)) {
                commit({ buttonScale: parsed });
              }
            }}
            className="h-2.5 w-full cursor-pointer accent-[#F4C430]"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="touch-setting-opacity"
              className="va-text-sm font-bold text-[var(--ink-primary)]"
            >
              {opacityLabel}
            </label>
            <span
              data-testid="touch-setting-opacity-value"
              className="rounded-md border-[1.5px] border-[#181412] bg-[#1e3125] px-2 py-0.5 text-[11px] font-black tabular-nums text-[#FEF08A] shadow-[0_1.5px_0_#0d0a08]"
            >
              {opacityPct}%
            </span>
          </div>
          <input
            id="touch-setting-opacity"
            data-testid="touch-setting-opacity-slider"
            type="range"
            min={TOUCH_OPACITY_MIN}
            max={TOUCH_OPACITY_MAX}
            step={0.05}
            value={settings.opacity}
            aria-label={opacityLabel}
            onChange={(ev) => {
              const parsed = Number.parseFloat(ev.target.value);
              if (Number.isFinite(parsed)) {
                commit({ opacity: parsed });
              }
            }}
            className="h-2.5 w-full cursor-pointer accent-[#F4C430]"
          />
        </div>

        <ToggleSwitch
          id="touch-setting-haptics"
          label={hapticsLabel}
          checked={settings.hapticsEnabled}
          onChange={(hapticsEnabled) => commit({ hapticsEnabled })}
        />
      </div>
    </section>
  );
}
