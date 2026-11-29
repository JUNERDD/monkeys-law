import { memo, useState } from 'react';
import type { CSSProperties, JSX } from 'react';
import { resolveAssetImgProps } from '../../render/assetUrl.js';

interface BossPortraitProps {
  readonly portraitSrc: string;
  readonly bossName: string;
  readonly accentColor: string;
}

function BossPortraitInner({ portraitSrc, bossName, accentColor }: BossPortraitProps): JSX.Element {
  const [failedSource, setFailedSource] = useState<string>();
  return (
    <div
      data-testid="pve-boss-medallion"
      className="va-boss-portrait"
      style={{ '--boss-heraldry': accentColor } as CSSProperties}
    >
      {failedSource !== portraitSrc ? (
        <img
          {...resolveAssetImgProps(portraitSrc)}
          alt={bossName}
          onError={() => setFailedSource(portraitSrc)}
        />
      ) : (
        <svg role="img" aria-label={bossName} viewBox="0 0 40 40">
          <path
            fill="#65594b"
            stroke="#2a231f"
            strokeWidth="2"
            strokeLinejoin="round"
            d="m7 10 8 4 5-8 5 8 8-4-2 17-11 8L9 27z"
          />
          <path fill="#d2b990" d="m11 17 7 3-1 3-6-3zm18 0-7 3 1 3 6-3z" />
          <path fill="#aa906e" d="m20 13 2 12-2 6-2-6z" />
        </svg>
      )}
    </div>
  );
}

export const BossPortrait = memo(BossPortraitInner);
