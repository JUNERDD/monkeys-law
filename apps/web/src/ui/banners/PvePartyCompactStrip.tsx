import { memo } from 'react';
import type { JSX } from 'react';
import { PvePartyHudCards } from './PvePartyHudCards.js';
import type { PvePartyHudCardsProps } from './PvePartyHudCards.js';

export type PvePartyCompactStripProps = Omit<PvePartyHudCardsProps, 'compact'>;

export const PvePartyCompactStrip = memo(function PvePartyCompactStrip(
  props: PvePartyCompactStripProps,
): JSX.Element {
  return <PvePartyHudCards {...props} compact />;
});
