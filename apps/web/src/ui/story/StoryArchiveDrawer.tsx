import type { PackedPveState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from '../icons.js';
import { resolveStoryPortrait } from './storyCgCatalog.js';

export interface StoryArchiveDrawerProps {
  readonly pveState: PackedPveState;
  readonly chapterTitle: string;
  readonly onClose: () => void;
  readonly onPlayNarration?: (clipId: string) => void;
  readonly onStopNarration?: () => void;
}

export function StoryArchiveDrawer({
  pveState,
  chapterTitle,
  onClose,
  onPlayNarration,
  onStopNarration,
}: StoryArchiveDrawerProps): JSX.Element {
  const { locale, messages } = useI18n();
  const lines = pveState.dialogueLines ?? [];
  const archiveText = messages.loreExpansion.cutscene;

  return (
    <aside
      role="region"
      aria-label={archiveText.archiveTitle}
      data-testid="story-archive-drawer"
      data-story-mode="archive"
      style={{
        top: 'calc(env(safe-area-inset-top, 0px) + 92px)',
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 16px)',
        right: 'max(12px, env(safe-area-inset-right, 0px))',
      }}
      className="va-scrollbar pointer-events-auto fixed z-40 flex w-[360px] max-w-[calc(100vw-24px)] flex-col overflow-hidden rounded-2xl border-[2.5px] border-[#181412] bg-[#0b140f]/95 shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45"
    >
      <div className="flex items-center justify-between gap-2 border-b-2 border-[#181412] bg-[#132018] px-4 py-3">
        <div className="min-w-0">
          <h3 className="truncate text-[13px] font-black text-[#f4d474]">
            {archiveText.archiveTitle}
          </h3>
          <p className="truncate text-[10.5px] text-[var(--ink-muted)]">{chapterTitle}</p>
        </div>
        <button
          type="button"
          data-testid="story-archive-close"
          onClick={() => {
            onStopNarration?.();
            onClose();
          }}
          className="va-btn-brawler-utility inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-extrabold"
        >
          <ArenaIcon name="close" size={12} />
          <span>{archiveText.archiveClose}</span>
        </button>
      </div>

      <div className="va-scrollbar flex-1 space-y-2.5 overflow-y-auto p-3.5">
        <p className="text-[11px] text-[var(--ink-muted)]">{archiveText.archiveSubtitle}</p>
        {lines.map((line, idx) => {
          const p = resolveStoryPortrait(line.portraitId, idx);
          const name = pickBilingualText(line.speaker, line.speakerZh, locale);
          const body = pickBilingualText(line.text, line.textZh, locale);
          return (
            <div
              key={`${pveState.missionId}:arch:${idx}`}
              className="flex items-start gap-2.5 rounded-xl border-2 border-[#181412] bg-[#121d16] p-2.5"
            >
              <img
                {...resolveAssetImgProps(p.src)}
                alt={name}
                className="h-11 w-11 shrink-0 rounded-lg border border-[#181412] bg-[#09110c] object-contain"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span style={{ color: p.accentColor }} className="text-[11.5px] font-black">
                    {name}
                  </span>
                  {line.audioClipId && onPlayNarration && (
                    <button
                      type="button"
                      onClick={() => onPlayNarration(line.audioClipId!)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded bg-[#1b2b22] px-1.5 py-0.5 text-[10px] font-bold text-[#7dd3fc]"
                    >
                      <ArenaIcon name="soundOn" size={10} />
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-[12px] leading-snug text-[#fffdf5]/92">{body}</p>
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
