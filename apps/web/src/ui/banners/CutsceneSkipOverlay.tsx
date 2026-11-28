import type { PackedCutsceneState } from '@monkeys-law/shared';
import { memo, useEffect } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import { ArenaIcon } from '../icons.js';
import { useTouchHudActive } from '../mobile/touchHudMode.js';

export interface CutsceneSkipOverlayProps {
  readonly cutscene: PackedCutsceneState;
  readonly hasTranscript?: boolean;
  readonly archiveOpen?: boolean;
  readonly hasBossBar?: boolean;
  readonly inputMode?: InputMode;
  readonly onSkipCutscene: (scriptId: string) => void;
  readonly onToggleArchive?: () => void;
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

  useEffect(() => {
    if (!cutscene.skippable || typeof window === 'undefined') return undefined;
    const handleKey = (ev: KeyboardEvent) => {
      const target = ev.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
      if (ev.code === 'Space' && cutscene.mode === 'micro_cutscene') {
        ev.preventDefault();
        onSkipCutscene(cutscene.scriptId);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [cutscene.mode, cutscene.scriptId, cutscene.skippable, onSkipCutscene]);

  const topOffsetPx = touchHudActive && hasBossBar ? 88 : 56;

  return (
    <div
      data-testid="cutscene-skip-overlay"
      style={{
        top: `calc(env(safe-area-inset-top, 0px) + ${topOffsetPx}px)`,
        right: 'max(12px, env(safe-area-inset-right, 0px))',
      }}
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
              <span className="hidden rounded bg-[#181412]/25 px-1 text-[9.5px] sm:inline">
                {text.skipShortcut}
              </span>
            )}
          </button>
        )}
      </div>
    </div>
  );
}

export const CutsceneSkipOverlay = memo(CutsceneSkipOverlayInner);
