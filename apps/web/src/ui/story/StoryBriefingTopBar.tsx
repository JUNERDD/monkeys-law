import { getDifficultyPreset } from '@monkeys-law/shared';
import type { PackedPveState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface StoryBriefingTopBarProps {
  readonly pveState: PackedPveState;
  readonly chapterTitle: string;
  readonly clampedIdx: number;
  readonly totalLines: number;
  readonly clampedTime: number;
}

export function StoryBriefingTopBar({
  pveState,
  chapterTitle,
  clampedIdx,
  totalLines,
  clampedTime,
}: StoryBriefingTopBarProps): JSX.Element {
  const { messages } = useI18n();
  const difficultyPreset = getDifficultyPreset(pveState.difficulty);
  const difficultyName = messages.difficulties[pveState.difficulty].name;

  return (
    <div
      style={{
        paddingTop: 'max(10px, env(safe-area-inset-top, 0px))',
        paddingLeft: 'max(14px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(14px, env(safe-area-inset-right, 0px))',
      }}
      className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-center justify-between gap-2 pb-2 sm:px-7 sm:py-4"
    >
      <div className="pointer-events-auto flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border-[2.5px] border-[#181412] bg-[#0d1711]/92 px-3.5 py-1.5 shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/45">
        <span className="inline-flex items-center gap-1.5 rounded-lg border-[1.5px] border-[#181412] bg-[#2b210a] px-2 py-0.5 text-[11px] font-extrabold tracking-wider text-[#f4c430]">
          <ArenaIcon name="star" size={11} />
          <span>
            {pveState.isSideQuest
              ? messages.pve.sideQuestBannerLabel
              : messages.pve.chapterBannerLabel(Math.max(1, pveState.chapterNumber))}
          </span>
        </span>
        <h2 className="va-text-body truncate font-extrabold text-[#fffdf5] sm:text-[17px]">
          {chapterTitle}
        </h2>
        {pveState.storySource === 'gemini' && (
          <span className="inline-flex items-center gap-1 rounded-full border border-[#181412] bg-[#0c2738] px-2 py-0.5 text-[10px] font-extrabold text-[#7dd3fc]">
            <ArenaIcon name="spark" size={11} />
            <span>{messages.pve.geminiDirectorBadge}</span>
          </span>
        )}
        <span
          style={{
            borderColor: difficultyPreset.badgeColor,
            color: difficultyPreset.badgeColor,
          }}
          className="rounded-full border bg-[#0c1610] px-2 py-0.5 text-[10px] font-extrabold"
        >
          {difficultyName}
        </span>
      </div>

      <div className="pointer-events-auto flex items-center gap-2 rounded-xl border-2 border-[#181412] bg-[#0d1711]/92 px-3 py-1.5 text-[12px] font-extrabold tabular-nums shadow-[0_3px_0_#12100e]">
        <span className="text-[#f4d474]">
          {messages.pve.lineCounter(clampedIdx + 1, totalLines)}
        </span>
        <span aria-hidden="true" className="text-[var(--border-strong)]">
          ·
        </span>
        <span className="text-[var(--tone-warning)]">{messages.pve.autoStartIn(clampedTime)}</span>
      </div>
    </div>
  );
}
