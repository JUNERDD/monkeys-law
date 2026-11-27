import { getCampaignRelic } from '@monkeys-law/shared';
import type { CampaignRelicId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';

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
      className={`shrink-0 rounded-full text-[10px] font-extrabold ${
        compact ? 'px-1.5 py-0.5' : 'px-2 py-0.5 tracking-wide'
      } ${
        highlighted
          ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
          : isLegendary
            ? 'bg-[#f4c430]/20 text-[#f4c430]'
            : 'bg-[var(--surface-panel)] text-[var(--ink-muted)]'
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
  const name = pickBilingualText(relic.name, relic.nameZh, locale);
  const title = includeDescriptionInTitle
    ? `${name}: ${pickBilingualText(relic.description, relic.descriptionZh, locale)}`
    : name;

  return (
    <span
      title={title}
      className={`${interactivePointer ? 'pointer-events-auto ' : ''}inline-flex items-center justify-center border border-[var(--border-hairline)] leading-none ${
        size === 'sm'
          ? 'h-6 w-6 rounded-md bg-[var(--surface-elevated)] text-xs'
          : 'h-7 w-7 rounded-lg bg-[var(--surface-input)] text-sm'
      }`}
    >
      {relic.iconEmoji}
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
      className={`mt-1 inline-flex items-center gap-1 font-bold text-[#f4c430] ${
        size === 'md'
          ? 'rounded-md border border-[#f4c430]/40 bg-[#2a210c]/75 px-2 py-0.5 text-[11px]'
          : 'rounded bg-[#2a210c] px-1.5 py-0.5 text-[10px]'
      }`}
    >
      <span>{relic.iconEmoji}</span>
      <span>{pickBilingualText(relic.name, relic.nameZh, locale)}</span>
    </div>
  );
}
