import type { PackedPveState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ModalFrame } from '../primitives.js';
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
    <ModalFrame
      title={archiveText.archiveTitle}
      subtitle={chapterTitle}
      testId="story-archive-drawer"
      maxWidth="xl"
      zIndex="top"
      onClose={() => {
        onStopNarration?.();
        onClose();
      }}
      headerRight={
        <button
          type="button"
          data-testid="story-archive-close"
          onClick={() => {
            onStopNarration?.();
            onClose();
          }}
          className="va-btn-brawler-utility inline-flex min-h-9 items-center gap-1 rounded-lg px-3 text-sm font-extrabold"
        >
          <ArenaIcon name="close" size={14} />
          <span>{archiveText.archiveClose}</span>
        </button>
      }
    >
      <div data-story-mode="archive" className="space-y-2.5">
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
    </ModalFrame>
  );
}
