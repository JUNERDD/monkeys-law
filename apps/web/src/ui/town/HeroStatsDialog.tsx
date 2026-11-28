import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ModalFrame } from '../primitives.js';
import { HeroStatsPanel } from '../worldMap/HeroStatsPanel.js';
import type { HeroStatsPanelProps } from '../worldMap/HeroStatsPanel.js';

export function HeroStatsDialog({
  onClose,
  ...props
}: HeroStatsPanelProps & { onClose: () => void }): JSX.Element {
  const { messages } = useI18n();
  return (
    <ModalFrame
      title={messages.pve.heroStatsTitle}
      maxWidth="lg"
      zIndex="top"
      onClose={onClose}
      testId="town-hero-stats-dialog"
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="va-btn-brawler-utility inline-flex h-9 w-9 items-center justify-center rounded-lg"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div className="[&>section]:w-full">
        <HeroStatsPanel {...props} />
      </div>
    </ModalFrame>
  );
}
