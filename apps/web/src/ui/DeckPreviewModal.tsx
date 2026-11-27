import type { DeckPreview } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import { localizeRuleCard, localizeServerError, useI18n } from '../i18n/index.js';
import { ApiClientError } from '../transport/GameTransport.js';
import { ArenaIcon, CategoryGlyph } from './icons.js';
import {
  CATEGORY_META,
  ModalFrame,
  ToggleSwitch,
  formatFairnessLabel,
  getCategoryLabel,
} from './primitives.js';

export interface DeckPreviewModalProps {
  readonly deckId: string;
  readonly fetchDeckPreview: (deckId: string) => Promise<DeckPreview>;
  readonly onSoloPlayDeck: (deckId: string, pureDeckReplay: boolean) => Promise<void>;
  readonly onHostRoomWithDeck: (deckId: string, pureDeckReplay: boolean) => Promise<void>;
  readonly onDismiss: () => void;
}

export function DeckPreviewModal({
  deckId,
  fetchDeckPreview,
  onSoloPlayDeck,
  onHostRoomWithDeck,
  onDismiss,
}: DeckPreviewModalProps) {
  const { locale, messages } = useI18n();
  const localeRef = useRef(locale);
  const loadFailedRef = useRef(messages.deckPreview.loadFailed);
  useEffect(() => {
    localeRef.current = locale;
    loadFailedRef.current = messages.deckPreview.loadFailed;
  }, [locale, messages.deckPreview.loadFailed]);

  const [preview, setPreview] = useState<DeckPreview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pureDeckReplay, setPureDeckReplay] = useState(false);
  const [launching, setLaunching] = useState<'solo' | 'host' | null>(null);

  useEffect(() => {
    let cancelled = false;

    fetchDeckPreview(deckId)
      .then((data) => {
        if (!cancelled) {
          setPreview(data);
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          const msg =
            err instanceof ApiClientError
              ? localizeServerError(err.code, err.message, localeRef.current)
              : err instanceof Error
                ? localizeServerError(undefined, err.message, localeRef.current)
                : loadFailedRef.current;
          setError(msg);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [deckId, fetchDeckPreview]);

  const handleSolo = async () => {
    setLaunching('solo');
    setError(null);
    try {
      await onSoloPlayDeck(deckId, pureDeckReplay);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError
          ? localizeServerError(err.code, err.message, locale)
          : err instanceof Error
            ? localizeServerError(undefined, err.message, locale)
            : messages.deckPreview.soloStartFailed;
      setError(msg);
      setLaunching(null);
    }
  };

  const handleHost = async () => {
    setLaunching('host');
    setError(null);
    try {
      await onHostRoomWithDeck(deckId, pureDeckReplay);
    } catch (err: unknown) {
      const msg =
        err instanceof ApiClientError
          ? localizeServerError(err.code, err.message, locale)
          : err instanceof Error
            ? localizeServerError(undefined, err.message, locale)
            : messages.deckPreview.hostRoomFailed;
      setError(msg);
      setLaunching(null);
    }
  };

  const subtitle = preview
    ? messages.deckPreview.rulesVerifiedSubtitle(preview.rules.length)
    : messages.deckPreview.loadingSubtitle;

  return (
    <ModalFrame
      zIndex="top"
      onClose={onDismiss}
      maxWidth="xl"
      titleId="deck-preview-title"
      title={preview?.title ?? messages.deckPreview.fallbackTitle(deckId)}
      subtitle={subtitle}
      headerRight={
        <button
          type="button"
          onClick={onDismiss}
          className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-bold"
        >
          <ArenaIcon name="close" size={14} />
          <span>{messages.common.dismiss}</span>
        </button>
      }
    >
      {loading && (
        <p className="va-text-body py-6 text-center text-[var(--ink-muted)]">
          {messages.deckPreview.loadingBody}
        </p>
      )}

      {error && (
        <div className="va-text-body flex items-center gap-2 rounded-xl border-2 border-[#181412] bg-gradient-to-r from-[#451717] to-[#290e0e] px-3.5 py-2.5 font-bold text-[#ffb4b4] shadow-[0_3px_0_#0d0a08]">
          <ArenaIcon name="alert" size={16} className="shrink-0 text-[#ff8c8c]" />
          <span>{error}</span>
        </div>
      )}

      {preview && !loading && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {preview.rules.map((rule) => {
              const localizedRule = localizeRuleCard(rule, locale);
              const meta = CATEGORY_META[localizedRule.category];
              return (
                <div
                  key={rule.id}
                  className="overflow-hidden rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#251d16] to-[#16110d] shadow-[0_3.5px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/35"
                >
                  <div
                    className="flex items-center justify-between gap-2 border-b-2 border-[#181412] px-3 py-1.5 text-[#fffdf5]"
                    style={{
                      background: `linear-gradient(180deg, ${meta.enamelFrom} 0%, ${meta.enamelTo} 100%)`,
                    }}
                  >
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold [text-shadow:0_1px_0_#181412]">
                      <CategoryGlyph category={localizedRule.category} size={13} />
                      <span>{getCategoryLabel(localizedRule.category, locale)}</span>
                    </span>
                    <span className="va-stamped-tag rounded-[5px] px-1.5 py-0.5 text-[10px] font-extrabold text-[#fde68a]">
                      {formatFairnessLabel(localizedRule.fairnessMode, locale)}
                    </span>
                  </div>
                  <div className="p-3">
                    <div className="va-text-body truncate font-extrabold text-[#fff8e6]">
                      {localizedRule.title}
                    </div>
                    <p className="va-edict-scroll-well va-text-sm mt-2 line-clamp-3 rounded-lg px-2.5 py-2 text-[#f0e4cc]">
                      &ldquo;{localizedRule.monkeyPawNote}&rdquo;
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 rounded-xl border-2 border-[#181412] bg-[#132018] px-4 py-3 shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/25">
            <ToggleSwitch
              label={messages.deckPreview.pureDeckReplay}
              description={messages.deckPreview.pureDeckReplayDesc}
              checked={pureDeckReplay}
              onChange={setPureDeckReplay}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[#d4a44a]/25 pt-4">
            <button
              type="button"
              disabled={launching !== null}
              onClick={() => void handleHost()}
              className="va-btn-brawler-slate va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArenaIcon name="users" size={16} />
              <span>
                {launching === 'host'
                  ? messages.deckPreview.creatingRoom
                  : messages.deckPreview.hostRoomWithDeck}
              </span>
            </button>
            <button
              type="button"
              disabled={launching !== null}
              onClick={() => void handleSolo()}
              className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArenaIcon name="play" size={16} />
              <span>
                {launching === 'solo'
                  ? messages.deckPreview.launching
                  : messages.deckPreview.playSoloWithDeck}
              </span>
            </button>
          </div>
        </>
      )}
    </ModalFrame>
  );
}
