import { WISH_TEXT_MAX_LEN } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import type { FormEvent, JSX, KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { isCoarsePointerDevice } from '../shared/timeoutRegistry.js';
import { COMPACT_IME_VIEWPORT_HEIGHT_PX, useVisualViewport } from './useVisualViewport.js';
import type { VisualViewportState } from './useVisualViewport.js';

export interface MobileWishComposerProps {
  readonly wishText: string;
  readonly ideas: readonly string[];
  readonly onChangeWishText: (next: string) => void;
  readonly onShuffleIdeas: () => void;
  readonly onSubmitWishText: (text: string) => void;
  readonly onQuickLockIdea: (idea: string) => void;
  readonly initialInputFocused?: boolean;
}

export function shouldRenderPinnedImeBar(
  isInputFocused: boolean,
  vv: Pick<VisualViewportState, 'isKeyboardOpen' | 'height'>,
): boolean {
  return isInputFocused && (vv.isKeyboardOpen || vv.height < COMPACT_IME_VIEWPORT_HEIGHT_PX);
}

/**
 * Explicitly blurs the active wish input and resets window scroll offset so iOS Safari
 * never leaves a stuck viewport offset after submitting a wish or transitioning phases.
 */
export function dismissMobileWishKeyboard(inputEl?: { readonly blur?: () => void } | null): void {
  try {
    inputEl?.blur?.();
  } catch {
    // Ignore blur failures on detached inputs
  }
  try {
    if (typeof document !== 'undefined') {
      const active = document.activeElement as { readonly blur?: () => void } | null;
      if (active && active !== inputEl && typeof active.blur === 'function') {
        active.blur();
      }
    }
  } catch {
    // Ignore activeElement blur errors
  }
  try {
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo(0, 0);
    }
  } catch {
    // Ignore scrollTo errors in restricted WebViews
  }
}

export function MobileWishComposer({
  wishText,
  ideas,
  onChangeWishText,
  onShuffleIdeas,
  onSubmitWishText,
  onQuickLockIdea,
  initialInputFocused = false,
}: MobileWishComposerProps): JSX.Element {
  const { messages } = useI18n();
  const isCoarsePointer = isCoarsePointerDevice();
  const vv = useVisualViewport();

  const [isInputFocused, setIsInputFocused] = useState(initialInputFocused);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const portalInputRef = useRef<HTMLInputElement | null>(null);
  const focusHandoffRef = useRef(false);

  const showPinnedImeBar = shouldRenderPinnedImeBar(isInputFocused, vv);
  const canSubmit = wishText.trim().length > 0;

  // Transfer focus into the portal-mounted top-pinned input once the IME bar opens
  useEffect(() => {
    if (!showPinnedImeBar) {
      return;
    }
    const input = portalInputRef.current;
    if (!input) {
      return;
    }
    if (typeof document !== 'undefined' && document.activeElement === input) {
      return;
    }
    focusHandoffRef.current = true;
    try {
      input.focus({ preventScroll: true });
      const end = input.value.length;
      input.setSelectionRange(end, end);
    } catch {
      // Ignore focus/selection errors on non-DOM environments
    } finally {
      focusHandoffRef.current = false;
    }
    return () => {
      try {
        if (typeof document !== 'undefined' && document.activeElement === input) {
          input.blur();
        }
      } catch {
        // Ignore blur errors on detached input
      }
    };
  }, [showPinnedImeBar]);

  // Always blur active input and reset iOS viewport scroll offset on unmount (e.g. phase timeout)
  useEffect(() => {
    const textarea = textareaRef.current;
    return () => {
      dismissMobileWishKeyboard(textarea);
    };
  }, []);

  const handleSubmitForm = (ev?: FormEvent) => {
    ev?.preventDefault();
    if (!canSubmit) {
      return;
    }
    setIsInputFocused(false);
    dismissMobileWishKeyboard(portalInputRef.current ?? textareaRef.current);
    onSubmitWishText(wishText);
  };

  const handleTextareaKeyDown = (ev: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((ev.metaKey || ev.ctrlKey) && ev.key === 'Enter') {
      ev.preventDefault();
      handleSubmitForm();
    }
  };

  const handlePortalInputKeyDown = (ev: KeyboardEvent<HTMLInputElement>) => {
    if (ev.key === 'Enter' && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      handleSubmitForm();
    }
  };

  const handleCollapseKeyboard = () => {
    setIsInputFocused(false);
    dismissMobileWishKeyboard(portalInputRef.current ?? textareaRef.current);
  };

  const handleQuickLock = (idea: string) => {
    setIsInputFocused(false);
    dismissMobileWishKeyboard(portalInputRef.current ?? textareaRef.current);
    onQuickLockIdea(idea);
  };

  const ideasSection = (
    <div
      data-testid="wish-ideas-section"
      className={
        isCoarsePointer
          ? 'border-b border-[#d4a44a]/25 pb-3.5'
          : 'border-t border-[#d4a44a]/25 pt-3.5'
      }
    >
      <div className="flex items-center justify-between gap-2">
        <span className="va-text-sm inline-flex items-center gap-1.5 font-extrabold text-[#fff8e6]">
          <ArenaIcon name="spark" size={14} className="text-[#f4c430]" />
          <span>
            {isCoarsePointer
              ? messages.mobile.wishIdeasHeading
              : messages.wishModal.inspirationPrompts}
          </span>
        </span>
        <button
          type="button"
          onClick={onShuffleIdeas}
          className="va-hardware-switch va-text-sm inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 font-extrabold text-[#fde68a]"
        >
          <ArenaIcon name="shuffle" size={14} />
          <span>{messages.wishModal.shuffle}</span>
        </button>
      </div>
      <div className="mt-2.5 grid grid-cols-1 gap-2">
        {ideas.map((idea) => (
          <div
            key={idea}
            data-testid="wish-idea-chip"
            className="flex flex-wrap items-center gap-2 rounded-xl border-2 border-[#181412] bg-gradient-to-b from-[#251e16] to-[#16120d] p-2 shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/30 sm:flex-nowrap"
          >
            <button
              type="button"
              data-testid="wish-idea-fill"
              onClick={() => onChangeWishText(idea.slice(0, WISH_TEXT_MAX_LEN))}
              className="group va-text-body flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[#f5ebd6] transition-colors duration-150 active:translate-y-0.5"
            >
              <span
                aria-hidden="true"
                className="h-2 w-2 shrink-0 rotate-45 border border-[#181412] bg-[#d4a44a]"
              />
              <span className="min-w-0 flex-1 leading-snug">{idea}</span>
              <span className="va-stamped-tag hidden shrink-0 rounded-md px-2 py-0.5 text-[11px] font-extrabold text-[#d2c3a4] sm:inline">
                {messages.mobile.wishQuickFill}
              </span>
            </button>
            <button
              type="button"
              data-testid="wish-idea-quick-lock"
              onClick={() => handleQuickLock(idea)}
              className="va-btn-brawler-primary inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-[12px] font-black tracking-wide text-white"
            >
              <ArenaIcon name="spark" size={13} className="shrink-0" />
              <span>{messages.mobile.wishQuickLock}</span>
            </button>
          </div>
        ))}
      </div>
    </div>
  );

  const editorSection = (
    <div>
      <textarea
        ref={textareaRef}
        data-testid="wish-composer-textarea"
        value={wishText}
        onChange={(ev) => onChangeWishText(ev.target.value.slice(0, WISH_TEXT_MAX_LEN))}
        onKeyDown={handleTextareaKeyDown}
        onFocus={() => setIsInputFocused(true)}
        onBlur={(ev) => {
          if (focusHandoffRef.current || ev.relatedTarget === portalInputRef.current) {
            return;
          }
          setIsInputFocused(false);
        }}
        maxLength={WISH_TEXT_MAX_LEN}
        rows={isCoarsePointer ? 2 : 3}
        placeholder={messages.wishModal.placeholder}
        className="va-recessed-well va-text-body w-full resize-none rounded-xl border-[2.5px] border-[#181412] p-3.5 text-[#fff8e6] placeholder:text-[#a9c2b1]/60 ring-1 ring-inset ring-[#d4a44a]/28 transition-[border-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#f4c430] focus:ring-[#f4c430]/60 focus:outline-none"
        autoFocus={!isCoarsePointer}
      />
      <div className="va-text-sm mt-1.5 flex items-center justify-between gap-2 text-[var(--ink-muted)]">
        <span>{messages.wishModal.refereeHint}</span>
        <span className="va-stamped-tag rounded-md px-2 py-0.5 text-[11px] tabular-nums font-extrabold text-[#fde68a]">
          {wishText.length}/{WISH_TEXT_MAX_LEN}
        </span>
      </div>
    </div>
  );

  const portalBody = typeof document !== 'undefined' ? document.body : null;
  const pinnedImeBar =
    showPinnedImeBar && portalBody
      ? createPortal(
          <form
            data-testid="mobile-wish-ime-portal"
            onSubmit={handleSubmitForm}
            style={{
              position: 'fixed',
              top: `${vv.offsetTop}px`,
              left: `${vv.offsetLeft}px`,
              width: `${vv.width}px`,
            }}
            className="z-[70] flex h-[56px] items-center gap-2 border-b-[2.5px] border-[#181412] bg-[#16231b] pl-[calc(0.5rem+var(--sal))] pr-[calc(0.5rem+var(--sar))] shadow-[0_4px_0_#0d0a08,0_10px_24px_rgba(4,9,6,0.72)] ring-1 ring-inset ring-[#d4a44a]/45"
          >
            <button
              type="button"
              data-testid="wish-ime-collapse-btn"
              onPointerDown={(ev) => ev.preventDefault()}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={handleCollapseKeyboard}
              aria-label={messages.mobile.wishCollapseKeyboard}
              title={messages.mobile.wishCollapseKeyboard}
              className="va-hardware-switch inline-flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#fde68a]"
            >
              <ArenaIcon name="close" size={16} />
            </button>

            <input
              ref={portalInputRef}
              type="text"
              data-testid="wish-ime-portal-input"
              value={wishText}
              onChange={(ev) => onChangeWishText(ev.target.value.slice(0, WISH_TEXT_MAX_LEN))}
              onKeyDown={handlePortalInputKeyDown}
              onFocus={() => setIsInputFocused(true)}
              onBlur={(ev) => {
                if (ev.relatedTarget === textareaRef.current) {
                  return;
                }
                setIsInputFocused(false);
              }}
              maxLength={WISH_TEXT_MAX_LEN}
              enterKeyHint="done"
              placeholder={messages.wishModal.placeholder}
              className="va-recessed-well h-10 min-w-0 flex-1 rounded-lg border-2 border-[#181412] px-3 text-[16px] text-[#fff8e6] placeholder:text-[#a9c2b1]/60 focus:border-[#f4c430] focus:outline-none"
            />

            <span
              data-testid="wish-ime-char-count"
              className="va-stamped-tag shrink-0 rounded-md px-2 py-1 text-[11px] tabular-nums font-extrabold text-[#fde68a]"
            >
              {wishText.length}/{WISH_TEXT_MAX_LEN}
            </span>

            <button
              type="submit"
              data-testid="wish-ime-submit-btn"
              disabled={!canSubmit}
              onPointerDown={(ev) => ev.preventDefault()}
              onMouseDown={(ev) => ev.preventDefault()}
              className="va-btn-start-brawl inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1 rounded-lg px-3 text-[13px] font-black tracking-wide disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArenaIcon name="spark" size={14} />
              <span>{messages.mobile.wishQuickLock}</span>
            </button>
          </form>,
          portalBody,
        )
      : null;

  return (
    <>
      <form onSubmit={handleSubmitForm} className="mt-4 space-y-4">
        {isCoarsePointer ? (
          <>
            {ideasSection}
            {editorSection}
          </>
        ) : (
          <>
            {editorSection}
            {ideasSection}
          </>
        )}

        <button
          type="submit"
          data-testid="wish-submit-btn"
          disabled={!canSubmit}
          className="va-btn-start-brawl va-text-body inline-flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 font-black tracking-wide disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name="spark" size={17} />
          <span>{messages.wishModal.lockInWish}</span>
        </button>
      </form>
      {pinnedImeBar}
    </>
  );
}
