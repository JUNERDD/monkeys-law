import type { PveScrollBounds } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import './combatNotices.css';

export interface GoArrowBannerProps {
  readonly pointLeft?: boolean;
  readonly scrollBounds: PveScrollBounds;
}

function GoArrowBannerInner({
  scrollBounds,
  pointLeft = false,
}: GoArrowBannerProps): JSX.Element | null {
  const { messages } = useI18n();
  if (!scrollBounds.goArrow) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="go-arrow-banner"
      data-direction={pointLeft ? 'left' : 'right'}
      className="va-field-direction"
    >
      <div className="va-direction-sign">
        <span>
          {messages.pve.zoneCounter(
            Math.min(scrollBounds.totalZones, scrollBounds.zoneIndex + 1),
            scrollBounds.totalZones,
          )}
        </span>
        <strong>{pointLeft ? messages.pve.goArrowBannerLeft : messages.pve.goArrowBanner}</strong>
      </div>
      <p>{pointLeft ? messages.pve.goArrowSubLeft : messages.pve.goArrowSub}</p>
    </div>
  );
}

export const GoArrowBanner = memo(GoArrowBannerInner);
