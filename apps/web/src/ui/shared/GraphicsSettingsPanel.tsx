import { GRAPHICS_PRESETS, isMobileGraphicsDevice } from '../../render/graphicsSettings.js';
import type {
  GraphicsPreset,
  GraphicsQualityTier,
  GraphicsSettings,
} from '../../render/graphicsSettings.js';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ToggleSwitch } from '../primitives.js';

export interface GraphicsSettingsPanelProps {
  readonly settings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly onChangeSettings: (next: GraphicsSettings) => void;
  readonly compact?: boolean;
  readonly showHighRefreshToggle?: boolean;
}

export function GraphicsSettingsPanel({
  settings,
  autoEffectiveTier,
  detectedHardwareTier,
  onChangeSettings,
  compact = false,
  showHighRefreshToggle,
}: GraphicsSettingsPanelProps): JSX.Element {
  const { messages } = useI18n();
  const g = messages.graphics;
  const mg = messages.mobile.graphics;
  const displayHighRefreshToggle = showHighRefreshToggle ?? isMobileGraphicsDevice();

  const activeBadge =
    settings.preset === 'auto' ? g.autoBadge(g.tiers[autoEffectiveTier]) : g.tiers[settings.preset];

  const handlePresetChange = (preset: GraphicsPreset) => {
    if (preset === settings.preset) return;
    onChangeSettings({ ...settings, preset });
  };

  return (
    <div data-testid="graphics-settings-panel" className={compact ? 'space-y-3.5' : 'space-y-4'}>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="va-text-sm inline-flex items-center gap-1.5 font-semibold text-[var(--ink-primary)]">
            <ArenaIcon name="sliders" size={15} className="shrink-0 text-[var(--tone-info)]" />
            <span>{g.presetLabel}</span>
          </span>
          <span
            data-testid="graphics-active-badge"
            className="rounded-md border border-[#181412] bg-[var(--surface-elevated)] px-2 py-0.5 text-[11px] font-extrabold text-[var(--tone-info)] shadow-[0_1.5px_0_#0c0e0c]"
          >
            {activeBadge}
          </span>
        </div>

        <div
          role="radiogroup"
          aria-label={g.presetAria}
          className="grid grid-cols-4 gap-1.5 rounded-xl border-[2px] border-[#181412] bg-[var(--surface-input)] p-1 shadow-[inset_0_1px_2px_rgba(0,0,0,0.45),0_2px_0_#0c0e0c] ring-1 ring-inset ring-[#d4a44a]/25"
        >
          {GRAPHICS_PRESETS.map((preset) => {
            const selected = settings.preset === preset;
            return (
              <button
                key={preset}
                type="button"
                role="radio"
                aria-checked={selected}
                data-graphics-preset={preset}
                onClick={(ev) => {
                  handlePresetChange(preset);
                  ev.currentTarget.blur();
                }}
                className={`cursor-pointer rounded-lg px-2 py-1.5 text-[12px] font-extrabold transition-[background-color,color,transform] duration-150 ${
                  selected
                    ? 'border border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e]'
                    : 'border border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {g.presets[preset]}
              </button>
            );
          })}
        </div>

        {settings.preset === 'auto' && (
          <p className="text-[12px] leading-snug text-[var(--ink-muted)]">
            {g.autoHint(g.tiers[detectedHardwareTier])}
          </p>
        )}
      </div>

      <div className={compact ? 'space-y-2.5' : 'space-y-3'}>
        <ToggleSwitch
          label={g.particlesLabel}
          description={compact ? undefined : g.particlesDesc}
          checked={settings.particles}
          onChange={(particles) => onChangeSettings({ ...settings, particles })}
        />

        <ToggleSwitch
          label={g.backdropEffectsLabel}
          description={compact ? undefined : g.backdropEffectsDesc}
          checked={settings.backdropEffects}
          onChange={(backdropEffects) => onChangeSettings({ ...settings, backdropEffects })}
        />

        <ToggleSwitch
          label={g.screenShakeLabel}
          description={compact ? undefined : g.screenShakeDesc}
          checked={settings.screenShake}
          onChange={(screenShake) => onChangeSettings({ ...settings, screenShake })}
        />

        <ToggleSwitch
          label={g.minimapLabel}
          description={compact ? undefined : g.minimapDesc}
          checked={settings.showMinimap}
          onChange={(showMinimap) => onChangeSettings({ ...settings, showMinimap })}
        />

        <ToggleSwitch
          label={g.showFpsLabel}
          description={compact ? undefined : g.showFpsDesc}
          checked={settings.showFps}
          onChange={(showFps) => onChangeSettings({ ...settings, showFps })}
        />

        <ToggleSwitch
          label={g.showPacketLossLabel}
          description={compact ? undefined : g.showPacketLossDesc}
          checked={settings.showPacketLoss}
          onChange={(showPacketLoss) => onChangeSettings({ ...settings, showPacketLoss })}
        />

        {displayHighRefreshToggle && (
          <ToggleSwitch
            label={mg.highRefreshLabel}
            description={compact ? undefined : mg.highRefreshDesc}
            checked={Boolean(settings.highRefreshMode)}
            onChange={(highRefreshMode) => onChangeSettings({ ...settings, highRefreshMode })}
          />
        )}
      </div>
    </div>
  );
}
