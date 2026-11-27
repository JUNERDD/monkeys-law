import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ModalFrame } from '../primitives.js';
import { ControlsLegend } from '../shared/ControlsLegend.js';

export const CONTROLS_MODAL_TITLE_ID = 'start-controls-manual-title';

export interface ControlsManualModalProps {
  readonly onClose: () => void;
}

export function ControlsManualModal({ onClose }: ControlsManualModalProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <ModalFrame
      title={messages.startScreen.controlsModalTitle}
      titleId={CONTROLS_MODAL_TITLE_ID}
      subtitle={messages.startScreen.controlsModalSubtitle}
      maxWidth="xl"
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
      <ControlsLegend variant="manual" />
    </ModalFrame>
  );
}
