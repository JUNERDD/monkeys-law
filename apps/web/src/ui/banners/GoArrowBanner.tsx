import type { PveScrollBounds } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import './combatNotices.css';

const ARROWS = { left: '←', right: '→', up: '↑', down: '↓' } as const;
export type RoadObjectiveDirection = keyof typeof ARROWS;

export interface GoArrowBannerProps {
  readonly pointLeft?: boolean;
  readonly scrollBounds: PveScrollBounds;
  readonly actionLabel?: string;
  readonly actionDirection?: RoadObjectiveDirection;
}

function GoArrowBannerInner({
  scrollBounds,
  pointLeft = false,
  actionLabel,
  actionDirection,
}: GoArrowBannerProps): JSX.Element | null {
  const { messages } = useI18n();
  if (!scrollBounds.goArrow && !actionLabel) return null;
  const direction = actionLabel ? actionDirection : pointLeft ? 'left' : 'right';

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid={actionLabel ? 'road-objective-banner' : 'go-arrow-banner'}
      data-direction={direction}
      data-road-action={actionLabel ? 'true' : undefined}
      className="va-field-direction"
    >
      <div className="va-direction-sign">
        {!actionLabel && (
          <span>
            {messages.pve.zoneCounter(
              Math.min(scrollBounds.totalZones, scrollBounds.zoneIndex + 1),
              scrollBounds.totalZones,
            )}
          </span>
        )}
        <strong>
          {actionLabel ?? (pointLeft ? messages.pve.goArrowBannerLeft : messages.pve.goArrowBanner)}
        </strong>
        {actionLabel && direction && <b aria-hidden="true">{ARROWS[direction]}</b>}
      </div>
      {!actionLabel && <p>{pointLeft ? messages.pve.goArrowSubLeft : messages.pve.goArrowSub}</p>}
    </div>
  );
}

export const GoArrowBanner = memo(GoArrowBannerInner);
