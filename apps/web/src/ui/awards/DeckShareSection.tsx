import type { ActiveRuleSlot, CreateDeckResponse } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { localizeRuleCard, localizeServerError, useI18n } from '../../i18n/index.js';
import { ApiClientError } from '../../transport/GameTransport.js';
import { ArenaIcon } from '../icons.js';
import {
  canWriteClipboardItemPromise,
  shareOrCopyLink,
  shouldPreferNativeShare,
  useTimeoutRegistry,
} from '../shared/timeoutRegistry.js';

const SHARE_FEEDBACK_TIMER_KEY = 'awards_share_feedback';

export function buildDeckShareUrl(deckId: string): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  return `${origin}/?deck=${encodeURIComponent(deckId)}`;
}

export interface DeckShareSectionProps {
  readonly roomId: string;
  readonly matchId: string;
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly onSaveDeck: (roomId: string, matchId: string) => Promise<CreateDeckResponse>;
}

export function DeckShareSection({
  roomId,
  matchId,
  activeRules,
  onSaveDeck,
}: DeckShareSectionProps): JSX.Element {
  const { locale, messages } = useI18n();
  const [savingDeck, setSavingDeck] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [shareFeedback, setShareFeedback] = useState<'none' | 'copied' | 'shared'>('none');
  const [manualCopyHint, setManualCopyHint] = useState(false);
  const timers = useTimeoutRegistry();

  const canShareDeck = activeRules.length > 0;
  const preferNativeShare = shouldPreferNativeShare();

  const flashFeedback = (kind: 'copied' | 'shared', ms = 2200) => {
    setShareFeedback(kind);
    timers.scheduleReplacing(
      SHARE_FEEDBACK_TIMER_KEY,
      () => {
        setShareFeedback('none');
      },
      ms,
    );
  };

  const handleShareDeck = () => {
    if (!canShareDeck || savingDeck) return;
    setShareError(null);
    setManualCopyHint(false);

    // Step 2: URL already saved — run shareOrCopyLink synchronously within the click gesture
    if (shareUrl) {
      void shareOrCopyLink({
        url: shareUrl,
        title: messages.mobile.share.deckShareTitle,
        text: messages.mobile.share.deckShareText(activeRules.length),
      }).then((outcome) => {
        if (timers.isDisposed) return;
        if (outcome === 'shared') {
          flashFeedback('shared', 2200);
        } else if (outcome === 'copied') {
          flashFeedback('copied', 2200);
        } else if (outcome === 'fallback') {
          setManualCopyHint(true);
        }
      });
      return;
    }

    // Step 1: Save deck first. When not using native touch share and ClipboardItem is supported,
    // start clipboard.write synchronously with a Promise<Blob> so Safari/iOS activation survives.
    setSavingDeck(true);
    const urlPromise = onSaveDeck(roomId, matchId).then((res) => buildDeckShareUrl(res.deckId));
    let syncClipboardWrite: Promise<boolean> | null = null;
    if (!preferNativeShare && canWriteClipboardItemPromise() && navigator.clipboard?.write) {
      try {
        const blobPromise = urlPromise.then((url) => new Blob([url], { type: 'text/plain' }));
        syncClipboardWrite = navigator.clipboard
          .write([new ClipboardItem({ 'text/plain': blobPromise })])
          .then(
            () => true,
            () => false,
          );
      } catch {
        syncClipboardWrite = null;
      }
    }

    void urlPromise
      .then(async (fullUrl) => {
        if (timers.isDisposed) return;
        setShareUrl(fullUrl);
        if (syncClipboardWrite) {
          const copiedSync = await syncClipboardWrite;
          if (!timers.isDisposed && copiedSync) {
            flashFeedback('copied', 2400);
          }
        }
      })
      .catch((err: unknown) => {
        if (timers.isDisposed) return;
        const msg =
          err instanceof ApiClientError
            ? localizeServerError(err.code, err.message, locale)
            : err instanceof Error
              ? localizeServerError(undefined, err.message, locale)
              : messages.matchAwards.saveDeckFailed;
        setShareError(msg);
      })
      .finally(() => {
        if (!timers.isDisposed) {
          setSavingDeck(false);
        }
      });
  };

  const actionLabel = savingDeck
    ? messages.matchAwards.savingDeck
    : shareFeedback === 'shared'
      ? messages.mobile.share.sharedSuccess
      : shareFeedback === 'copied'
        ? messages.mobile.share.copiedSuccess
        : shareUrl
          ? preferNativeShare
            ? messages.mobile.share.shareDeckAction
            : messages.mobile.share.copyLinkAction
          : messages.mobile.share.saveDeckAction;

  return (
    <section
      data-testid="awards-share-deck-section"
      className="mt-5 rounded-xl border-2 border-[#181412] bg-gradient-to-b from-[#211a14] to-[#15110d] p-4 shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/32"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="va-text-body font-extrabold text-[#fff8e6]">
            {messages.matchAwards.shareDeckTitle(activeRules.length)}
          </h3>
          <p className="va-text-sm mt-0.5 text-[#cbb996]">{messages.matchAwards.shareDeckDesc}</p>
        </div>
        <button
          type="button"
          data-testid="awards-share-deck-btn"
          disabled={!canShareDeck || savingDeck}
          onClick={handleShareDeck}
          className="va-hardware-switch va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-extrabold text-[#fde68a] disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name={shareFeedback !== 'none' ? 'check' : 'share'} size={15} />
          <span>{actionLabel}</span>
        </button>
      </div>

      {activeRules.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {activeRules.map((slot) => (
            <span
              key={slot.rule.id}
              className="va-stamped-tag rounded-[6px] px-2 py-0.5 text-[11px] font-bold text-[#f0e4cc]"
            >
              {localizeRuleCard(slot.rule, locale).title}
            </span>
          ))}
        </div>
      )}

      {shareUrl && (
        <input
          type="text"
          readOnly
          value={shareUrl}
          aria-label={messages.mobile.share.shareUrlAria}
          data-testid="awards-share-url-input"
          onFocus={(ev) => ev.currentTarget.select()}
          onClick={(ev) => ev.currentTarget.select()}
          className="va-recessed-well va-text-sm mt-2.5 w-full rounded-lg px-3 py-2 tabular-nums font-semibold text-[#54d6b4] select-text focus:outline-none focus:ring-1 focus:ring-[#f4c430]/60"
        />
      )}

      {manualCopyHint && (
        <p
          data-testid="awards-manual-copy-hint"
          className="va-text-sm mt-2 font-semibold text-[#fde68a]"
        >
          {messages.mobile.share.manualCopyHint}
        </p>
      )}

      {shareError && (
        <p className="va-text-sm mt-2 font-bold text-[var(--tone-danger)]">{shareError}</p>
      )}
    </section>
  );
}
