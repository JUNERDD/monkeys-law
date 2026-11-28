import { FIGHTER_AWAKENING_BY_ID, FIGHTER_BY_ID } from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from './ArenaIcon.js';

export interface FighterAvatarProps {
  readonly color: string;
  readonly name: string;
  readonly fighterId?: FighterId;
  readonly size?: 'sm' | 'md' | 'lg';
  readonly isBot?: boolean;
  readonly isLeader?: boolean;
  readonly isLocal?: boolean;
  readonly eliminated?: boolean;
  readonly awakenedTier?: 0 | 1 | 2;
  readonly className?: string;
}

const AVATAR_PIXEL_SIZE: Readonly<Record<'sm' | 'md' | 'lg', number>> = {
  sm: 28,
  md: 40,
  lg: 56,
};

export function FighterAvatar({
  color,
  name,
  fighterId,
  size = 'md',
  isBot = false,
  isLeader = false,
  isLocal = false,
  eliminated = false,
  awakenedTier = 0,
  className,
}: FighterAvatarProps): JSX.Element {
  const px = AVATAR_PIXEL_SIZE[size];
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const portraitSrc = fighterId ? FIGHTER_BY_ID[fighterId]?.portraitPath : undefined;
  const awakeningRim =
    awakenedTier > 0 && fighterId ? FIGHTER_AWAKENING_BY_ID[fighterId]?.rimStrokeHex : undefined;
  const imgFailed = Boolean(portraitSrc && failedSrc === portraitSrc);

  if (portraitSrc && !imgFailed) {
    return (
      <div
        data-awakened={awakenedTier > 0 ? 'true' : undefined}
        className={`relative shrink-0 ${eliminated ? 'opacity-45 grayscale' : ''} ${className ?? ''}`}
        style={{ width: px, height: px }}
      >
        <div
          className="h-full w-full overflow-hidden rounded-full"
          style={{
            background: `radial-gradient(circle at 32% 24%, ${color}5c 0%, #1c3125 60%, #0b1610 100%)`,
            border: `${size === 'sm' ? 2 : 2.5}px solid ${awakeningRim ?? color}`,
            boxShadow: awakeningRim
              ? `0 0 0 2px ${awakeningRim}, 0 0 10px ${awakeningRim}88, inset 0 1px 0 rgba(255,253,244,0.35)`
              : isLocal
                ? '0 0 0 2px #f4c430, inset 0 1px 0 rgba(255,253,244,0.3)'
                : 'inset 0 1px 0 rgba(255,253,244,0.2)',
          }}
        >
          <img
            {...resolveAssetImgProps(portraitSrc)}
            alt={name}
            onError={() => setFailedSrc(portraitSrc)}
            className="h-full w-full object-cover"
          />
        </div>
        {isLeader && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -top-2 left-1/2 flex h-4 w-4 -translate-x-1/2 items-center justify-center rounded-full border border-[#181412] bg-[#1a140c] text-[#f4c430]"
          >
            <ArenaIcon name="crown" size={size === 'sm' ? 10 : 12} />
          </span>
        )}
      </div>
    );
  }

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 40 40"
      role="img"
      aria-label={name}
      className={`shrink-0 ${eliminated ? 'opacity-50' : ''} ${className ?? ''}`}
    >
      {/* Crisp chalk local-player halo */}
      {isLocal && (
        <circle
          cx="20"
          cy="22"
          r="15.5"
          fill="none"
          stroke="#f5f7f0"
          strokeWidth="2"
          strokeOpacity="0.92"
        />
      )}

      {/* Bot antenna when isBot and not crowned */}
      {isBot && !isLeader && (
        <>
          <line x1="20" y1="7" x2="20" y2="3.5" stroke="#111c15" strokeWidth="2.5" />
          <circle cx="20" cy="3.2" r="2" fill="#5ee08d" stroke="#111c15" strokeWidth="1.5" />
        </>
      )}

      {/* Main glossy enamel body */}
      <circle cx="20" cy="22" r="13" fill={color} stroke="#111c15" strokeWidth="2.6" />

      {/* Lower-right cel shadow crescent */}
      <path
        d="M 11.5 30.5 A 12 12 0 0 0 30.8 16 A 12.2 12.2 0 0 1 11.5 30.5 Z"
        fill="#111c15"
        fillOpacity="0.22"
      />

      {/* Top-left glossy specular bean */}
      <ellipse
        cx="14.6"
        cy="15.4"
        rx="3.4"
        ry="1.8"
        transform="rotate(-28 14.6 15.4)"
        fill="#ffffff"
        fillOpacity="0.45"
      />

      {/* Face: eliminated X-eyes, bot visor, or expressive mascot eyes */}
      {eliminated ? (
        <g stroke="#111c15" strokeWidth="2.2" strokeLinecap="round">
          <path d="M13.5 19.5 17.5 23.5M17.5 19.5 13.5 23.5" />
          <path d="M22.5 19.5 26.5 23.5M26.5 19.5 22.5 23.5" />
        </g>
      ) : isBot ? (
        <g>
          <rect
            x="11"
            y="18"
            width="18"
            height="7"
            rx="3.5"
            fill="#18291f"
            stroke="#111c15"
            strokeWidth="1.8"
          />
          <rect x="14" y="20.4" width="4.2" height="2.2" rx="1" fill="#5ee08d" />
          <rect x="21.8" y="20.4" width="4.2" height="2.2" rx="1" fill="#5ee08d" />
        </g>
      ) : (
        <g>
          <circle cx="15.6" cy="21.4" r="3.2" fill="#ffffff" stroke="#111c15" strokeWidth="1.4" />
          <circle cx="24.4" cy="21.4" r="3.2" fill="#ffffff" stroke="#111c15" strokeWidth="1.4" />
          <circle cx="16.4" cy="21.4" r="1.5" fill="#111c15" />
          <circle cx="25.2" cy="21.4" r="1.5" fill="#111c15" />
          <circle cx="15.7" cy="20.6" r="0.6" fill="#ffffff" />
          <circle cx="24.5" cy="20.6" r="0.6" fill="#ffffff" />
        </g>
      )}

      {/* Gold 3-point leader crown */}
      {isLeader && (
        <path
          d="M12.5 10.5 14 4.2 17.8 7.5 20 3.2 22.2 7.5 26 4.2 27.5 10.5 Z"
          fill="#f4c430"
          stroke="#111c15"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
