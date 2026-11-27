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
          className="va-text-sm inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1.5 font-semibold text-[var(--ink-muted)] transition-[border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={15} />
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
        <div className="va-text-body border-l-2 border-[var(--tone-danger)] bg-[var(--surface-tint)] px-3.5 py-2.5 font-semibold text-[var(--tone-danger)]">
          {error}
        </div>
      )}

      {preview && !loading && (
        <>
          <div className="grid grid-cols-1 gap-x-5 gap-y-4 sm:grid-cols-2">
            {preview.rules.map((rule) => {
              const localizedRule = localizeRuleCard(rule, locale);
              const meta = CATEGORY_META[localizedRule.category];
              return (
                <div
                  key={rule.id}
                  style={{ borderLeftColor: meta.accentHex }}
                  className="border-l-[3px] py-0.5 pl-3"
                >
                  <div className="flex items-center gap-2">
                    <CategoryGlyph
                      category={localizedRule.category}
                      size={16}
                      className={`shrink-0 ${meta.inkOnPanelClass}`}
                    />
                    <span className="va-text-body truncate font-bold text-[var(--ink-primary)]">
                      {localizedRule.title}
                    </span>
                  </div>
                  <div className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
                    {getCategoryLabel(localizedRule.category, locale)} ·{' '}
                    {formatFairnessLabel(localizedRule.fairnessMode, locale)}
                  </div>
                  <p className="va-text-sm mt-1.5 line-clamp-3 text-[var(--ink-primary)]/90">
                    &ldquo;{localizedRule.monkeyPawNote}&rdquo;
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-[var(--border-hairline)] pt-4">
            <ToggleSwitch
              label={messages.deckPreview.pureDeckReplay}
              description={messages.deckPreview.pureDeckReplayDesc}
              checked={pureDeckReplay}
              onChange={setPureDeckReplay}
            />
          </div>

          <div className="mt-5 flex flex-wrap items-center justify-end gap-3 border-t border-[var(--border-hairline)] pt-4">
            <button
              type="button"
              disabled={launching !== null}
              onClick={() => void handleHost()}
              className="va-text-body inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-4 py-2.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--tone-info)] disabled:cursor-not-allowed disabled:opacity-45"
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
              className="va-text-body inline-flex items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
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
