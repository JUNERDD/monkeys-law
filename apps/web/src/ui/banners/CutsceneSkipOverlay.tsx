import type { PackedCutsceneState } from '@monkeys-law/shared';
import { memo, useCallback, useEffect } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import { ArenaIcon } from '../icons.js';
import { useTouchHudActive } from '../mobile/touchHudMode.js';
import { globalModalEscapeStack, useModalEscape } from '../shared/modalStack.js';

export interface CutsceneSkipOverlayProps {
  readonly cutscene: PackedCutsceneState;
  readonly hasTranscript?: boolean;
  readonly archiveOpen?: boolean;
  readonly hasBossBar?: boolean;
  readonly inputMode?: InputMode;
  readonly onSkipCutscene: (scriptId: string) => void;
  readonly onToggleArchive?: () => void;
}

function isEditableFocusTarget(target: unknown): boolean {
  if (!target || typeof target !== 'object') return false;
  const el = target as { readonly tagName?: string; readonly isContentEditable?: boolean };
  return (
    el.tagName === 'INPUT' ||
    el.tagName === 'TEXTAREA' ||
    el.tagName === 'SELECT' ||
    el.isContentEditable === true
  );
}

function CutsceneSkipOverlayInner({
  cutscene,
  hasTranscript = false,
  archiveOpen = false,
  hasBossBar = false,
  inputMode,
  onSkipCutscene,
  onToggleArchive,
}: CutsceneSkipOverlayProps): JSX.Element {
  const { messages } = useI18n();
  const touchHudActive = useTouchHudActive(inputMode);
  const text = messages.loreExpansion.cutscene;
  const triggerSkip = useCallback(() => {
    onSkipCutscene(cutscene.scriptId);
  }, [cutscene.scriptId, onSkipCutscene]);

  // Only paused `micro_cutscene` binds Space; live `non_blocking_overlay` and `playable_setpiece`
  // keep Space exclusively for 2.5D belt-scroll Jump and bind Escape + click for skipping.
  const allowSpaceSkip = cutscene.skippable && cutscene.mode === 'micro_cutscene';
  const escapeActive = cutscene.skippable && !archiveOpen;

  // Register Escape on the shared modal stack so Esc skips ANY skippable cutscene cleanly
  // without simultaneously opening MatchMenuModal (and yields to higher modals/archive).
  useModalEscape(escapeActive, 'modal', triggerSkip);

  useEffect(() => {
    if (!allowSpaceSkip || archiveOpen || typeof window === 'undefined') return undefined;
    const handleKey = (ev: KeyboardEvent) => {
      if (ev.repeat || ev.metaKey || ev.ctrlKey || ev.altKey || ev.isComposing) return;
      if (ev.code !== 'Space' && ev.key !== ' ') return;
      // Block Space skipping whenever ANY `'top'` layer OR any other `'modal'` layer dialog
      // (besides this overlay's own active Escape entry) is open on `globalModalEscapeStack`.
      const ownEscapeEntries = escapeActive ? 1 : 0;
      if (
        globalModalEscapeStack.hasLayer('top') ||
        globalModalEscapeStack.size > ownEscapeEntries
      ) {
        return;
      }
      const activeElement = typeof document !== 'undefined' ? document.activeElement : null;
      if (isEditableFocusTarget(ev.target) || isEditableFocusTarget(activeElement)) {
        return;
      }
      ev.preventDefault();
      ev.stopPropagation();
      ev.stopImmediatePropagation?.();
      triggerSkip();
    };
    window.addEventListener('keydown', handleKey, { capture: true });
    return () => window.removeEventListener('keydown', handleKey, { capture: true });
  }, [allowSpaceSkip, archiveOpen, escapeActive, triggerSkip]);

  // Anchor bottom-right whenever touch combat controls are hidden (all desktop views + mobile
  // micro_cutscene / non_blocking_overlay) so the pill stays 100% clear of 4-6 hero
  // PvePartyHudCards, pvp-match-banner, and upper-screen speech balloons.
  // Only playable_setpiece on touch keeps CombatActionPad at bottom-right, so dock top-right there.
  const dockTopForTouchSetpiece = touchHudActive && cutscene.mode === 'playable_setpiece';
  const topOffsetPx = hasBossBar ? 88 : 50;
  const bottomOffsetPx = touchHudActive ? 12 : 44;

  return (
    <div
      data-testid="cutscene-skip-overlay"
      data-anchor={dockTopForTouchSetpiece ? 'top-right' : 'bottom-right'}
      style={
        dockTopForTouchSetpiece
          ? {
              top: `calc(env(safe-area-inset-top, 0px) + ${topOffsetPx}px)`,
              right: 'max(12px, env(safe-area-inset-right, 0px))',
            }
          : {
              bottom: `calc(env(safe-area-inset-bottom, 0px) + ${bottomOffsetPx}px)`,
              right: 'max(12px, env(safe-area-inset-right, 0px))',
            }
      }
      className="pointer-events-none fixed z-[36] flex items-center gap-2 sm:right-5"
    >
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border-2 border-[#181412] bg-[#0e1812]/90 px-2.5 py-1.5 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/45">
        <span className="inline-flex items-center gap-1 text-[10.5px] font-black text-[#f4d474]">
          <ArenaIcon name="spark" size={12} className="text-[#f4c430]" />
          <span>{text.liveBadge}</span>
        </span>

        {hasTranscript && onToggleArchive && (
          <button
            type="button"
            data-testid="cutscene-archive-toggle"
            aria-pressed={archiveOpen}
            onClick={onToggleArchive}
            className="va-btn-brawler-slate inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
          >
            <span>{text.archiveToggle}</span>
          </button>
        )}

        {cutscene.skippable && (
          <button
            type="button"
            data-testid="cutscene-skip-btn"
            onClick={() => onSkipCutscene(cutscene.scriptId)}
            className="va-btn-brawler-gold inline-flex min-h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-black"
          >
            <span>{text.skipButton}</span>
            {!touchHudActive && (
              <span
                data-testid="cutscene-skip-shortcut"
                className="hidden rounded bg-[#181412]/25 px-1 text-[9.5px] sm:inline"
              >
                {allowSpaceSkip ? text.skipShortcut : text.skipShortcutEscOnly}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export const CutsceneSkipOverlay = memo(CutsceneSkipOverlayInner);
