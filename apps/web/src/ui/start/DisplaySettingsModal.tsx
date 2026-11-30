import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import { ArenaIcon } from '../icons.js';
import { ModalFrame } from '../primitives.js';
import { GraphicsSettingsPanel } from '../shared/GraphicsSettingsPanel.js';
import { TouchControlsSettingsSection } from '../touch/TouchControlsSettingsSection.js';
import { DesktopUpdateControls } from './DesktopUpdateControls.js';
import type { DesktopUpdates } from './useDesktopUpdates.js';

export const DISPLAY_SETTINGS_MODAL_TITLE_ID = 'start-display-settings-title';

export interface DisplaySettingsModalProps {
  readonly desktopUpdates?: DesktopUpdates | null;
  readonly settings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly onChangeSettings: (next: GraphicsSettings) => void;
  readonly onClose: () => void;
}

export function DisplaySettingsModal({
  desktopUpdates,
  settings,
  autoEffectiveTier,
  detectedHardwareTier,
  onChangeSettings,
  onClose,
}: DisplaySettingsModalProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <ModalFrame
      title={desktopUpdates ? messages.desktopUpdates.settings : messages.graphics.modalTitle}
      titleId={DISPLAY_SETTINGS_MODAL_TITLE_ID}
      subtitle={desktopUpdates ? undefined : messages.graphics.modalSubtitle}
      maxWidth="lg"
      zIndex="top"
      onClose={onClose}
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div className="space-y-5">
        {desktopUpdates && <DesktopUpdateControls updates={desktopUpdates} location="settings" />}
        <GraphicsSettingsPanel
          settings={settings}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          onChangeSettings={onChangeSettings}
        />
        <div className="border-t-2 border-[#181412] pt-4">
          <TouchControlsSettingsSection compact />
        </div>
      </div>
    </ModalFrame>
  );
}
