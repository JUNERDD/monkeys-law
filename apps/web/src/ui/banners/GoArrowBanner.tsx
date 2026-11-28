import type { PveScrollBounds } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';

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
      className={`va-hud-contain pointer-events-none fixed top-[98px] z-35 flex flex-col gap-0.5 sm:top-[104px] ${pointLeft ? 'left-5 items-start' : 'right-5 items-end'}`}
    >
      <div className="va-cel-go-pulse relative flex items-center justify-center will-change-transform">
        <svg
          aria-hidden="true"
          viewBox="0 0 184 78"
          className={`h-[62px] w-[150px] sm:h-[70px] sm:w-[172px] ${pointLeft ? '-scale-x-100' : ''}`}
        >
          <defs>
            <linearGradient id="cel-go-arrow-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFF176" />
              <stop offset="52%" stopColor="#FFD54F" />
              <stop offset="100%" stopColor="#F59E0B" />
            </linearGradient>
          </defs>
          {/* Compositor-safe hard warm-ink offset shadow (zero CSS filter: drop-shadow!) */}
          <path
            d="M12 21 L118 21 L118 10 L176 41 L118 72 L118 61 L12 61 Q6 61 6 55 L6 27 Q6 21 12 21 Z"
            fill="#141110"
            stroke="#141110"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          {/* Hand-inked cel-shaded yellow directional arrow sign */}
          <path
            d="M12 16 L118 16 L118 5 L176 36 L118 67 L118 56 L12 56 Q6 56 6 50 L6 22 Q6 16 12 16 Z"
            fill="url(#cel-go-arrow-fill)"
            stroke="#181412"
            strokeWidth="5"
            strokeLinejoin="round"
          />
          {/* Top cel-shading specular highlight */}
          <path
            d="M14 21 L122 21 L122 13 L163 35"
            fill="none"
            stroke="#FFFDE7"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeOpacity="0.82"
          />
        </svg>

        <span
          className={`va-cel-ink-text absolute inset-0 flex items-center justify-center pb-1 text-[20px] font-black tracking-wider text-[#FFFDF5] sm:text-[23px] ${pointLeft ? 'pl-5' : 'pr-5'}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {pointLeft ? messages.pve.goArrowBannerLeft : messages.pve.goArrowBanner}
        </span>
      </div>

      <div className="va-cel-ink-text-sm pr-1.5 text-[11px] font-black tracking-wide text-[#FEF08A]">
        {messages.pve.zoneCounter(
          Math.min(scrollBounds.totalZones, scrollBounds.zoneIndex + 1),
          scrollBounds.totalZones,
        )}
        {' · '}
        {pointLeft ? messages.pve.goArrowSubLeft : messages.pve.goArrowSub}
      </div>
    </div>
  );
}

export const GoArrowBanner = memo(GoArrowBannerInner);
