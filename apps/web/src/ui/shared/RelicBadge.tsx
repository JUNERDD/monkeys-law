import { getCampaignRelic } from '@monkeys-law/shared';
import type { CampaignRelicId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { RelicGlyph } from '../icons/cardEmblems.js';

export interface RelicRarityPillProps {
  readonly isLegendary: boolean;
  readonly highlighted?: boolean;
  readonly highlightedLabel?: string;
  readonly compact?: boolean;
}

export function RelicRarityPill({
  isLegendary,
  highlighted = false,
  highlightedLabel,
  compact = false,
}: RelicRarityPillProps): JSX.Element {
  const { messages } = useI18n();
  const label = highlighted
    ? (highlightedLabel ?? messages.pve.activeInRunBadge)
    : isLegendary
      ? messages.pve.legendaryRelicBadge
      : messages.pve.standardRelicBadge;

  return (
    <span
      className={`shrink-0 rounded-[6px] border-[1.5px] border-[#181412] text-[10px] font-extrabold shadow-[0_2px_0_#0d0a08] ${
        compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5 tracking-wide'
      } ${
        highlighted
          ? 'bg-gradient-to-b from-[#ee5329] to-[#bd2f0f] text-[#fffdf5] ring-1 ring-inset ring-[#fef08a]/55'
          : isLegendary
            ? 'bg-gradient-to-b from-[#4f3912] to-[#2c1f09] text-[#fde68a] ring-1 ring-inset ring-[#f4c430]/60'
            : 'bg-gradient-to-b from-[#27362c] to-[#17221b] text-[#cddbd1] ring-1 ring-inset ring-[#d4a44a]/25'
      }`}
    >
      {label}
    </span>
  );
}

export interface RelicIconTileProps {
  readonly relicId: CampaignRelicId;
  readonly size?: 'sm' | 'md';
  readonly includeDescriptionInTitle?: boolean;
  readonly interactivePointer?: boolean;
}

export function RelicIconTile({
  relicId,
  size = 'md',
  includeDescriptionInTitle = false,
  interactivePointer = false,
}: RelicIconTileProps): JSX.Element {
  const { locale } = useI18n();
  const relic = getCampaignRelic(relicId);
  const isLegendary = relic.rarity === 'legendary';
  const name = pickBilingualText(relic.name, relic.nameZh, locale);
  const title = includeDescriptionInTitle
    ? `${name}: ${pickBilingualText(relic.description, relic.descriptionZh, locale)}`
    : name;

  return (
    <span
      title={title}
      className={`${interactivePointer ? 'pointer-events-auto ' : ''}inline-flex items-center justify-center border-2 border-[#181412] bg-gradient-to-b from-[#282017] to-[#15110d] leading-none shadow-[0_2px_0_#0d0a08] ${
        isLegendary ? 'ring-1 ring-inset ring-[#f4c430]/65' : 'ring-1 ring-inset ring-[#d4a44a]/32'
      } ${size === 'sm' ? 'h-6 w-6 rounded-md' : 'h-7 w-7 rounded-lg'}`}
    >
      <RelicGlyph relicId={relicId} size={size === 'sm' ? 16 : 20} />
    </span>
  );
}

export interface GuaranteedRelicTagProps {
  readonly relicId: CampaignRelicId;
  readonly size?: 'sm' | 'md';
}

export function GuaranteedRelicTag({ relicId, size = 'sm' }: GuaranteedRelicTagProps): JSX.Element {
  const { locale } = useI18n();
  const relic = getCampaignRelic(relicId);
  return (
    <div
      className={`mt-1 inline-flex items-center gap-1.5 border-[1.5px] border-[#181412] bg-gradient-to-b from-[#3d2d11] to-[#231909] font-extrabold text-[#fde68a] shadow-[0_2px_0_#0d0a08] ring-1 ring-inset ring-[#f4c430]/50 ${
        size === 'md'
          ? 'rounded-lg px-2 py-0.5 text-[11px]'
          : 'rounded-md px-1.5 py-0.5 text-[10px]'
      }`}
    >
      <RelicGlyph relicId={relicId} size={size === 'md' ? 15 : 13} className="shrink-0" />
      <span>{pickBilingualText(relic.name, relic.nameZh, locale)}</span>
    </div>
  );
}
