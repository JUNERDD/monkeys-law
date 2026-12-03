import { isP2pRoomCode } from '@monkeys-law/shared';
import { useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { VESPER_SKETCH_BRAWL_MATCHES_REQUIRED } from '../../storage.js';
import { ArenaIcon } from '../icons.js';
import { useP2pUiStatus } from '../lobby/p2pStatusStore.js';
import { ModalFrame } from '../primitives.js';

export interface RiftCrucibleGateModalProps {
  readonly isHost: boolean;
  readonly isRoomHost?: boolean;
  readonly canLaunchDeck?: boolean;
  readonly isLocalSolo?: boolean;
  readonly sketchBrawlMatches?: number;
  readonly onEnterPvpMode: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay: (deckId: string) => void;
  readonly onReturnWorldMap: () => void;
  readonly onClose: () => void;
}

function isCurrentRouteP2pRoom(): boolean {
  if (typeof window === 'undefined') return false;
  const pathname = window.location?.pathname ?? '';
  const match = /^\/room\/([^/?#]+)/i.exec(pathname);
  if (!match?.[1]) return false;
  try {
    return isP2pRoomCode(decodeURIComponent(match[1]));
  } catch {
    return false;
  }
}

export function RiftCrucibleGateModal({
  isHost,
  isRoomHost,
  canLaunchDeck,
  isLocalSolo = false,
  sketchBrawlMatches = 0,
  onEnterPvpMode,
  onOpenDeckReplay,
  onReturnWorldMap,
  onClose,
}: RiftCrucibleGateModalProps): JSX.Element {
  const { messages } = useI18n();
  const p2pStatus = useP2pUiStatus();
  const [deckInput, setDeckInput] = useState('');
  const text = messages.loreExpansion.riftGate;
  const isWebRtcGuest = p2pStatus.pathMode === 'direct' || p2pStatus.pathMode === 'relay';
  const isUnwiredRouteP2pGuest =
    canLaunchDeck === undefined &&
    isRoomHost === undefined &&
    isCurrentRouteP2pRoom() &&
    p2pStatus.pathMode !== 'host_local' &&
    p2pStatus.hostedRoomCode === null;
  const canSubmitDeck =
    !isLocalSolo &&
    !isWebRtcGuest &&
    !isUnwiredRouteP2pGuest &&
    (canLaunchDeck ?? isRoomHost ?? isHost);

  const handleDeckSubmit = (ev: FormEvent) => {
    ev.preventDefault();
    if (!canSubmitDeck) return;
    const cleaned =
      deckInput
        .trim()
        .replace(/^.*[?&]deck=/i, '')
        .split('&')[0]
        ?.trim() ?? '';
    if (!cleaned) return;
    onOpenDeckReplay(cleaned);
    onClose();
  };

  return (
    <ModalFrame
      maxWidth="xl"
      zIndex="top"
      onClose={onClose}
      title={text.modalTitle}
      subtitle={text.modalSubtitle}
      headerRight={
        <button
          type="button"
          onClick={onClose}
          aria-label={messages.common.close}
          className="va-hardware-switch inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={16} />
        </button>
      }
    >
      <div data-testid="rift-crucible-gate-modal" className="mt-3 space-y-3">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {/* Standard PvP Crucible */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#181412] bg-[#16221b] p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/35">
            <div>
              <div className="flex items-center gap-2 text-[14px] font-black text-[#fde047]">
                <ArenaIcon name="sword" size={16} />
                <span>{text.standardPvpTitle}</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-[var(--ink-muted)]">
                {text.standardPvpDesc}
              </p>
            </div>
            <button
              type="button"
              data-testid="rift-gate-standard-pvp-btn"
              disabled={!isHost}
              onClick={() => {
                onEnterPvpMode('standard');
                onClose();
              }}
              className="va-btn-brawler-gold inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-black disabled:cursor-default disabled:opacity-45"
            >
              <ArenaIcon name="play" size={14} />
              <span>{text.standardPvpAction}</span>
            </button>
          </div>

          {/* Ink Forge Sketch Brawl */}
          <div className="flex flex-col justify-between gap-3 rounded-2xl border-2 border-[#181412] bg-[#121e2b] p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#38bdf8]/45">
            <div>
              <div className="flex items-center gap-2 text-[14px] font-black text-[#7dd3fc]">
                <ArenaIcon name="spark" size={16} />
                <span>{text.sketchBrawlTitle}</span>
              </div>
              <p className="mt-1.5 text-[12px] leading-snug text-[#bae6fd]/85">
                {text.sketchBrawlDesc}
              </p>
              <div className="mt-2 inline-flex items-center gap-1 rounded-md border border-[#38bdf8]/40 bg-[#0b1724] px-2 py-0.5 text-[10.5px] font-extrabold text-[#fde047]">
                <ArenaIcon name="star" size={11} />
                <span>
                  {text.vesperProgressHint(
                    sketchBrawlMatches,
                    VESPER_SKETCH_BRAWL_MATCHES_REQUIRED,
                  )}
                </span>
              </div>
            </div>
            <button
              type="button"
              data-testid="rift-gate-sketch-brawl-btn"
              disabled={!isHost}
              onClick={() => {
                onEnterPvpMode('sketch_brawl');
                onClose();
              }}
              className="va-btn-brawler-slate inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[12.5px] font-black text-[#7dd3fc] disabled:cursor-default disabled:opacity-45"
            >
              <ArenaIcon name="bolt" size={14} />
              <span>{text.sketchBrawlAction}</span>
            </button>
          </div>
        </div>

        {/* Crystallized Rule Deck Replay (/?deck=) */}
        <form
          onSubmit={handleDeckSubmit}
          className="rounded-2xl border-2 border-[#181412] bg-[#1b1525] p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#a855f7]/40"
        >
          <div className="flex items-center gap-2 text-[13px] font-black text-[#e9d5ff]">
            <ArenaIcon name="paw" size={15} className="text-[#f4c430]" />
            <span>{text.deckReplayTitle}</span>
          </div>
          <p className="mt-1 text-[11.5px] text-[var(--ink-muted)]">{text.deckReplayDesc}</p>
          <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              data-testid="rift-gate-deck-input"
              disabled={!canSubmitDeck}
              value={deckInput}
              onChange={(ev) => setDeckInput(ev.target.value)}
              placeholder={text.deckInputPlaceholder}
              className="min-w-0 flex-1 rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] px-3.5 py-2 text-[12.5px] font-bold text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#a855f7] focus:outline-none disabled:opacity-55"
            />
            <button
              type="submit"
              data-testid="rift-gate-deck-submit-btn"
              disabled={!canSubmitDeck || deckInput.trim().length === 0}
              className="va-btn-brawler-gold inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-black disabled:cursor-default disabled:opacity-45"
            >
              <ArenaIcon name="chevronRight" size={14} />
              <span>{text.deckReplayAction}</span>
            </button>
          </div>
        </form>

        {/* Return to World Map */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-[#181412] bg-[#141d17] p-3.5">
          <div className="min-w-0">
            <div className="text-[13px] font-black text-[var(--ink-primary)]">
              {text.worldMapTitle}
            </div>
            <p className="text-[11px] text-[var(--ink-muted)]">{text.worldMapDesc}</p>
          </div>
          <button
            type="button"
            data-testid="rift-gate-world-map-btn"
            disabled={!isHost}
            onClick={() => {
              onReturnWorldMap();
              onClose();
            }}
            className="va-btn-start-brawl inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 text-[12px] font-black disabled:cursor-default disabled:opacity-45"
          >
            <ArenaIcon name="map" size={14} />
            <span>{text.worldMapAction}</span>
          </button>
        </div>
      </div>
    </ModalFrame>
  );
}
