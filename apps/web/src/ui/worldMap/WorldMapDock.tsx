import type { PveWorldMapNodeDef } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

export interface WorldMapHeaderProps {
  readonly onOpenArmory: () => void;
  readonly onOpenCodex?: () => void;
  readonly onClose?: () => void;
}

export function WorldMapHeader({
  onOpenArmory,
  onOpenCodex,
  onClose,
}: WorldMapHeaderProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b-2 border-[#181412] pb-2">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#2a210a] text-[#f4c430] shadow-[0_2px_0_#12100e]">
            <ArenaIcon name="map" size={15} />
          </span>
          <h2 className="va-text-heading truncate text-[var(--ink-primary)]">
            {messages.pve.worldMapTitle}
          </h2>
          <span className="hidden text-[12px] font-semibold text-[var(--ink-muted)] xl:inline">
            · {messages.pve.worldMapSubtitle}
          </span>
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {onOpenCodex && (
          <button
            type="button"
            onClick={onOpenCodex}
            className="va-btn-brawler-slate va-text-sm inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 font-bold text-[#f4c430]"
          >
            <ArenaIcon name="star" size={14} className="shrink-0 text-[#f4c430]" />
            <span>{messages.pve.codexShort}</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenArmory}
          className="va-btn-brawler-gold va-text-sm inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-xl px-3 font-extrabold"
        >
          <ArenaIcon name="anvil" size={14} className="shrink-0" />
          <span>{messages.pve.armoryButton}</span>
        </button>
        {onClose && (
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={onClose}
            className="va-btn-brawler-utility inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-xl"
          >
            <ArenaIcon name="close" size={15} />
          </button>
        )}
      </div>
    </div>
  );
}

export interface WorldMapNodeDetailCardProps {
  readonly selectedNode: PveWorldMapNodeDef;
  readonly isHost: boolean;
  readonly isSelectedUnlocked: boolean;
  readonly isSelectedCompleted: boolean;
  readonly canMarchHere: boolean;
  readonly kindLabel: string;
  readonly enterLabel: string;
  readonly onMarchHere: () => void;
  readonly onEnterSelected: () => void;
}

export function WorldMapNodeDetailCard({
  selectedNode,
  isHost,
  isSelectedUnlocked,
  isSelectedCompleted,
  canMarchHere,
  kindLabel,
  enterLabel,
  onMarchHere,
  onEnterSelected,
}: WorldMapNodeDetailCardProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <section className="flex flex-col justify-between gap-2 rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-elevated)]/95 p-3 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="rounded-full border-[1.5px] border-[#181412] bg-[#2a210a] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#f4c430]">
            {kindLabel}
          </span>
          {isSelectedCompleted && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#181412] bg-[#0e3322] px-2 py-0.5 text-[10px] font-extrabold text-[#5ee08d]">
              <ArenaIcon name="check" size={10} />
              <span>{messages.pve.nodeCompleted}</span>
            </span>
          )}
          {!isSelectedUnlocked && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#181412] bg-[var(--surface-input)] px-2 py-0.5 text-[10px] font-bold text-[#cbd5e1]">
              <ArenaIcon name="lock" size={10} />
              <span>{messages.pve.nodeLocked}</span>
            </span>
          )}
        </div>
        <h3 className="va-text-body mt-1 truncate font-extrabold text-[var(--ink-primary)]">
          {pickBilingualText(selectedNode.title, selectedNode.titleZh, locale)}
        </h3>
        <p className="line-clamp-2 text-[12px] leading-snug text-[var(--ink-muted)]">
          {pickBilingualText(selectedNode.subtitle, selectedNode.subtitleZh, locale)}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
        {!isHost && selectedNode.kind !== 'shop' ? (
          <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
            {messages.pve.hostControlsMap}
          </span>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            {canMarchHere && (
              <button
                type="button"
                data-testid="world-map-march-btn"
                onClick={onMarchHere}
                className="va-btn-brawler-slate va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold"
              >
                <ArenaIcon name="flag" size={13} className="shrink-0 text-[#f4c430]" />
                <span>{messages.pve.marchHere}</span>
              </button>
            )}
            <button
              type="button"
              data-testid="world-map-enter-btn"
              disabled={!isSelectedUnlocked || (!isHost && selectedNode.kind !== 'shop')}
              onClick={onEnterSelected}
              className="va-btn-brawler-primary va-text-sm inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-1.5 font-extrabold disabled:cursor-default disabled:opacity-45"
            >
              <ArenaIcon name="play" size={13} />
              <span>{enterLabel}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
