import type { CampaignRelicId } from '@monkeys-law/shared';
import { createElement } from 'react';
import type { JSX } from 'react';

const INK = '#181412';

export const VIBE_EMOJIS = ['😂', '🔥', '💀', '🤯', '👑', '🍌'] as const;
export type VibeEmoji = (typeof VIBE_EMOJIS)[number];

type CelShape =
  | readonly ['p', string, string, string?, number?]
  | readonly ['l', string, string, number]
  | readonly ['c', number, number, number, string, string?, number?, number?, string?]
  | readonly ['e', number, number, number, number, string, string?, number?, number?, string?]
  | readonly ['r', number, number, number, number, number, string, string?, number?];

function renderCelShapes(shapes: readonly CelShape[]): readonly JSX.Element[] {
  return shapes.map((sh, key) => {
    const t = sh[0];
    if (t === 'p' || t === 'l') {
      const stroke = t === 'l' ? sh[2] : sh[3];
      const strokeWidth = t === 'l' ? sh[3] : sh[4];
      return createElement('path', {
        key,
        d: sh[1],
        fill: t === 'l' ? 'none' : sh[2],
        stroke,
        strokeWidth,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
      });
    }
    if (t === 'c') {
      const [, cx, cy, r, fill, stroke, strokeWidth, fillOpacity, strokeDasharray] = sh;
      return createElement('circle', {
        key,
        cx,
        cy,
        r,
        fill,
        stroke,
        strokeWidth,
        fillOpacity,
        strokeDasharray,
      });
    }
    if (t === 'e') {
      const [, cx, cy, rx, ry, fill, stroke, strokeWidth, fillOpacity, transform] = sh;
      return createElement('ellipse', {
        key,
        cx,
        cy,
        rx,
        ry,
        fill,
        stroke,
        strokeWidth,
        fillOpacity,
        transform,
      });
    }
    const [, x, y, width, height, rx, fill, stroke, strokeWidth] = sh;
    return createElement('rect', { key, x, y, width, height, rx, fill, stroke, strokeWidth });
  });
}

const RELIC_SHAPES: Readonly<Record<CampaignRelicId, readonly CelShape[]>> = {
  relic_titan_heart: [
    ['p', 'M14 25 5 16C2 13 3 8 6 6c3-2 6-1 8 2 2-3 5-4 8-2 3 2 4 7 1 10Z', '#EF4444', INK, 2.1],
    ['p', 'M14 8v16l8-8c2-2 2-6-1-8-2-1-5-1-7 0Z', '#B91C1C'],
    ['l', 'M6 14h16M14 8v15', '#F4C430', 2.2],
    ['c', 14, 14, 2.7, '#FEF08A', INK, 1.6],
    ['e', 9.2, 9.4, 2.1, 1.2, '#FFF', undefined, undefined, 0.65, 'rotate(-28 9 9)'],
  ],
  relic_vamp_fang: [
    ['p', 'M7 5.5h14l-3.4 9.5L14 24l-3.6-9L7 5.5Z', '#FFF7EB', INK, 2.1],
    ['p', 'M14 5.5h7l-3.4 9.5L14 24V5.5Z', '#D8CEBE'],
    ['p', 'M11 16.5 14 24l3-7.5c-2 1-4 1-6 0Z', '#E11D48', INK, 1.4],
    ['p', 'M21 16c2 2.5 3 4 3 5.3a2.8 2.8 0 1 1-5.6 0c0-1.3.7-2.8 2.6-5.3Z', '#F43F5E', INK, 1.7],
    ['c', 20.1, 21, 0.8, '#FFF', undefined, undefined, 0.7],
  ],
  relic_volt_tempo: [
    ['c', 14, 14, 10.5, '#0B2E46', INK, 2.1],
    ['c', 14, 14, 8, '#0EA5E9', '#38BDF8', 1.4, 0.28, '3 2.5'],
    ['p', 'M16 3.5 6.8 15h6.4L12 24.5 21.2 13h-6.4L16 3.5Z', '#FACC15', INK, 2],
    ['p', 'M15.4 6 10 13.5h3.2L15.4 6Z', '#FEF9C3'],
  ],
  relic_iron_guard: [
    ['p', 'M14 3 23 7v7c0 5.3-3.7 9.2-9 11-5.3-1.8-9-5.7-9-11V7Z', '#94A3B8', INK, 2.1],
    ['p', 'M14 4.8 21.5 7.8v6.2c0 4.3-3 7.4-7.5 9.3V4.8Z', '#475569'],
    ['l', 'M14 7.5v12.2M8.8 12.5h10.4', '#F4C430', 2.6],
    ['c', 14, 12.5, 2.2, '#FEF08A', INK, 1.5],
  ],
  relic_crit_edge: [
    ['p', 'M23.5 4.5 21.6 10.6 11.4 20.8 7.2 16.6 17.4 6.4Z', '#FEF08A', INK, 2],
    ['p', 'M23.5 4.5 11.4 20.8 9.2 18.6 21.6 6.4Z', '#F59E0B'],
    ['l', 'M5.5 14.4 13.6 22.5', '#D97706', 3.2],
    ['l', 'M5.5 14.4 13.6 22.5', INK, 1.3],
    ['l', 'M4.8 23.2 8.8 19.2', '#78350F', 3.2],
    ['c', 4.5, 23.5, 2, '#F4C430', INK, 1.6],
  ],
  relic_sky_feather: [
    [
      'p',
      'M23 5C15 5 8.5 10 6.5 19.6c4 .3 9-1.2 12-4.6l-3-1.2 4.5-2.2-2.5-1.4Z',
      '#38BDF8',
      INK,
      2,
    ],
    ['p', 'M22 6c-5.8 1.2-10.6 5-13.5 12 3.7-2 7.4-4.3 10.5-7.6', '#BAE6FD'],
    ['l', 'M4.8 23.2 19.5 8.5', '#F4C430', 2.1],
    ['l', 'M4.8 23.2 7.8 20.2', INK, 2.4],
  ],
  relic_item_smith: [
    ['p', 'M11 4h6v4l5 7a5.4 5.4 0 0 1-4.5 8.5h-7A5.4 5.4 0 0 1 6 15l5-7Z', '#F59E0B', INK, 2.1],
    ['p', 'M7.8 17.6h12.4c.7 2.5-1 5.2-3.6 5.2h-5.2c-2.6 0-4.3-2.7-3.6-5.2Z', '#B45309'],
    ['r', 9.5, 3.2, 9, 3, 1.2, '#D4A44A', INK, 1.7],
    ['c', 11.6, 14.5, 1.4, '#FEF9C3'],
    ['c', 16.2, 19.2, 1.1, '#FDE68A'],
  ],
  relic_revive_spark: [
    [
      'p',
      'M15 3c2 4 6.5 7 6.5 12a7.5 7.5 0 0 1-15 0c0-3.3 2-6 4-7.6-.2 2 .8 3.4 2 4-.8-3.4.3-6.5 2.5-8.4Z',
      '#FB7185',
      INK,
      2.1,
    ],
    [
      'p',
      'M14 11c1.5 2 3.8 4 3.8 6.5a3.8 3.8 0 0 1-7.6 0c0-2 1.2-3.4 2.4-4.5.3 1 1 1.6 1.6 1.8Z',
      '#FEF08A',
      INK,
      1.4,
    ],
    ['c', 7.2, 6.4, 1.4, '#FDE047', INK, 1],
    ['c', 21.4, 7.2, 1.2, '#FDE047', INK, 1],
  ],
  relic_canopy_grace: [
    ['c', 14, 14, 10.8, '#0B3B28', '#F4C430', 1.6],
    ['p', 'M21.8 6.6C14 6.6 7.8 10.5 7.4 20.6c7.6-.2 13.8-4.7 14.4-14Z', '#10B981', INK, 2],
    ['l', 'M10 18.6c2.8-4.6 6.6-7.8 10.4-10.2', '#A7F3D0', 1.8],
    ['l', 'M7.4 20.6 5.2 23', '#F4C430', 2.2],
    ['c', 19.8, 19.6, 2, '#FDE047', INK, 1.3],
  ],
  relic_molten_edge: [
    ['p', 'M23 4c.5 5.8-2.3 11.4-8.5 16.2L9.2 15C13.6 9.7 17.8 6 23 4Z', '#431407', INK, 2.1],
    ['p', 'M22.2 5.4c-.6 4.6-2.9 8.8-7.4 12.7l-2.1-2.1c3.8-4.2 6.5-7.4 9.5-10.6Z', '#F97316'],
    ['l', 'M14.5 14.5 19.6 9.4', '#FEF08A', 1.9],
    ['l', 'M7.2 13.2 14.8 20.8', '#F4C430', 3],
    ['l', 'M4.8 23.2 9.4 18.6', '#9A3412', 3.2],
  ],
  relic_paw_blessing: [
    ['c', 14, 14, 10.8, '#2E1065', '#F4C430', 1.7],
    ['e', 14, 17.2, 5.4, 4.4, '#F4C430', INK, 1.8],
    ['c', 8.6, 11.4, 2.2, '#FDE047', INK, 1.6],
    ['c', 12.2, 8.8, 2.2, '#FDE047', INK, 1.6],
    ['c', 16.2, 8.8, 2.2, '#FDE047', INK, 1.6],
    ['c', 19.6, 11.6, 2.1, '#FDE047', INK, 1.6],
    ['c', 14, 17, 1.8, '#A855F7', INK, 1.2],
  ],
  relic_astral_aegis: [
    [
      'p',
      'M14 2.8 23.4 7.4v7.2c0 5.5-4 9.3-9.4 11-5.4-1.7-9.4-5.5-9.4-11V7.4Z',
      '#312E81',
      '#F4C430',
      2.1,
    ],
    ['p', 'M14 5.2 20.8 8.6v5.8c0 4-2.8 7-6.8 8.5-4-1.5-6.8-4.4-6.8-8.5V8.6Z', '#4338CA', INK, 1.5],
    [
      'p',
      'M14 8 15.6 12.2 20 13.8 15.6 15.4 14 19.6 12.4 15.4 8 13.8 12.4 12.2Z',
      '#FEF08A',
      INK,
      1.3,
    ],
  ],
  relic_sunspire_compass: [
    ['c', 14, 14, 10.6, '#451A03', '#F4C430', 1.9],
    ['c', 14, 14, 8, '#78350F', INK, 1.5],
    ['p', 'M14 4.8 16.5 12.5 14 14 11.5 12.5Z', '#F59E0B', INK, 1.4],
    ['p', 'M14 23.2 16.5 15.5 14 14 11.5 15.5Z', '#FEF08A', INK, 1.4],
    ['p', 'M23.2 14 15.5 11.5 14 14 15.5 16.5Z', '#06B6D4', INK, 1.3],
    ['p', 'M4.8 14 12.5 11.5 14 14 12.5 16.5Z', '#06B6D4', INK, 1.3],
    ['c', 14, 14, 2.2, '#FFFBEB', INK, 1.4],
  ],
  relic_brass_chronometer: [
    ['r', 11.2, 2.4, 5.6, 3.2, 1.2, '#F4C430', INK, 1.6],
    ['c', 14, 15.2, 9.6, '#134E4A', '#F4C430', 2],
    ['c', 14, 15.2, 7.2, '#0F172A', INK, 1.5],
    ['l', 'M14 15.2V10M14 15.2l3.8 2.2', '#2DD4BF', 2.1],
    ['c', 14, 15.2, 1.9, '#FEF08A', INK, 1.3],
  ],
};

const VIBE_SHAPES: Readonly<Record<VibeEmoji, readonly CelShape[]>> = {
  '😂': [
    ['c', 14, 14, 10.4, '#FACC15', INK, 2.1],
    ['p', 'M14 3.6a10.4 10.4 0 0 1 0 20.8c3.6-1.5 6.4-5.2 6.4-10.4S17.6 5.1 14 3.6Z', '#EAB308'],
    ['l', 'M8.5 11.4 11.4 10 9 8.6M19.5 11.4 16.6 10 19 8.6', INK, 2],
    ['p', 'M8.8 15.4h10.4c-.4 3.4-2.4 5.4-5.2 5.4s-4.8-2-5.2-5.4Z', '#7F1D1D', INK, 1.8],
    ['r', 10.4, 16.4, 7.2, 1.6, 0.4, '#FFFDF5'],
    ['p', 'M4.8 12.6c-1.5 1.8-2 3-1.4 4a2 2 0 0 0 3.3.2c.6-1 0-2.5-1.9-4.2Z', '#38BDF8', INK, 1.5],
    ['p', 'M23.2 12.6c1.5 1.8 2 3 1.4 4a2 2 0 0 1-3.3.2c-.6-1 0-2.5 1.9-4.2Z', '#38BDF8', INK, 1.5],
  ],
  '🔥': [
    [
      'p',
      'M15 3c2.4 4 7.4 7 7.4 12.8a8.4 8.4 0 0 1-16.8 0c0-3.4 2-6.4 4-8.4-.2 2.4.9 3.8 2.2 4.3-.9-3.6.5-7 3.2-8.7Z',
      '#F97316',
      INK,
      2.1,
    ],
    [
      'p',
      'M14.6 11c1.8 2.4 4 4.3 4 7a4.4 4.4 0 0 1-8.8 0c0-2 1.3-3.5 2.8-4.8.3 1.2 1 1.8 1.8 2Z',
      '#FEF08A',
      INK,
      1.5,
    ],
  ],
  '💀': [
    [
      'p',
      'M14 4c5.4 0 9.4 3.8 9.4 8.8 0 3.3-1.7 5.8-4.2 7.2v3.6H8.8V20C6.3 18.6 4.6 16 4.6 12.8 4.6 7.8 8.6 4 14 4Z',
      '#F5F1E6',
      INK,
      2.1,
    ],
    ['p', 'M14 4c5.4 0 9.4 3.8 9.4 8.8 0 3.3-1.7 5.8-4.2 7.2v3.6H14V4Z', '#DCD4C2'],
    ['c', 10.4, 13.2, 2.5, INK],
    ['c', 17.6, 13.2, 2.5, INK],
    ['p', 'M14 16 12.7 18.4h2.6L14 16Z', INK],
    ['l', 'M11.6 20.5v3M14 20.5v3M16.4 20.5v3', INK, 1.7],
  ],
  '🤯': [
    [
      'p',
      'M6.4 11.2c-1.8-2.2-.8-5.4 1.8-5.6 1-2.2 4.2-3.2 5.8-1.4 1.8-1.8 4.9-.8 5.8 1.4 2.6.2 3.6 3.4 1.8 5.6Z',
      '#FF7A3D',
      INK,
      2,
    ],
    ['p', 'M9.6 9.8c0-2 2.2-3.2 4.4-2.2 2.2-1 4.4.2 4.4 2.2H9.6Z', '#FEF08A'],
    ['p', 'M6.2 12.2h15.6v3.2a7.8 7.8 0 0 1-15.6 0v-3.2Z', '#FACC15', INK, 2.1],
    ['c', 10.8, 15.4, 1.5, INK],
    ['c', 17.2, 15.4, 1.5, INK],
    ['e', 14, 19.8, 2.3, 1.8, '#7F1D1D', INK, 1.5],
  ],
  '👑': [
    ['p', 'M4.2 20.4 3 8.8l6.2 4.8L14 6.2l4.8 7.4L25 8.8l-1.2 11.6H4.2Z', '#F4C430', INK, 2.1],
    ['p', 'M14 6.2 18.8 13.6 25 8.8l-1.2 11.6H14V6.2Z', '#D99416'],
    ['r', 4.6, 19.6, 18.8, 3.6, 1.4, '#FDE047', INK, 1.9],
    ['c', 14, 15.2, 2, '#EF4444', INK, 1.3],
    ['c', 8.6, 16.4, 1.4, '#10B981', INK, 1.2],
    ['c', 19.4, 16.4, 1.4, '#38BDF8', INK, 1.2],
  ],
  '🍌': [
    [
      'p',
      'M21.4 5.2c1.2 6.8-1.5 13.4-7.6 16.8-3.2 1.8-7.4 1.6-9.8-.6 4.8-.6 9.6-4.2 12.6-10.2 1-2 1.5-4 1.6-6Z',
      '#FDE047',
      INK,
      2.1,
    ],
    [
      'p',
      'M20.4 9.5c-.4 5-2.8 9.2-7.2 11.6-2 1.1-4.2 1.5-6.4 1.3 4.4-.2 8.2-3 11.2-7.6 1.2-1.8 1.9-3.6 2.4-5.3Z',
      '#EAB308',
    ],
    ['r', 17.8, 3.5, 3.8, 3, 0.9, '#78350F', INK, 1.6],
    ['l', 'M16.2 11.6c-1.8 3.2-4.4 5.8-7.6 7.4', '#FFFDF5', 1.6],
  ],
};

const FALLBACK_VIBE: readonly CelShape[] = [
  ['p', 'M14 4 16.8 11.2 24 14l-7.2 2.8L14 24l-2.8-7.2L4 14l7.2-2.8Z', '#F4C430', INK, 2],
];

export interface RelicGlyphProps {
  readonly relicId: CampaignRelicId;
  readonly size?: number;
  readonly className?: string;
}

/** Hand-inked 2D cel-vector SVG emblems for all 12 persistent Squad Relics. */
export function RelicGlyph({ relicId, size = 24, className }: RelicGlyphProps): JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {renderCelShapes(RELIC_SHAPES[relicId])}
    </svg>
  );
}

export interface VibeEmoteGlyphProps {
  readonly emoji: VibeEmoji | string;
  readonly size?: number;
  readonly className?: string;
}

/** Hand-inked 2D cel-vector arcade reaction medallions replacing raw system emojis in WishModal. */
export function VibeEmoteGlyph({ emoji, size = 24, className }: VibeEmoteGlyphProps): JSX.Element {
  const shapes = (VIBE_SHAPES as Readonly<Partial<Record<string, readonly CelShape[]>>>)[emoji];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {renderCelShapes(shapes ?? FALLBACK_VIBE)}
    </svg>
  );
}
