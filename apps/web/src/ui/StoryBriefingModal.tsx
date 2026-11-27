import { ENEMY_ARCHETYPES, FIGHTER_BY_ID, getDifficultyPreset } from '@monkeys-law/shared';
import type { EnemyArchetypeId, FighterId, PackedPveState } from '@monkeys-law/shared';
import { useEffect } from 'react';
import { useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { ArenaIcon } from './icons.js';
import { ArtImage } from './primitives.js';

export interface StoryBriefingModalProps {
  readonly pveState: PackedPveState;
  readonly timeLeftSec: number;
  readonly isHost: boolean;
  readonly onAdvanceStory: () => void;
  readonly onSkipStory: () => void;
  readonly onPlayNarration?: (clipId: string) => void;
  readonly onStopNarration?: () => void;
}

export interface ResolvedStoryPortrait {
  readonly src: string;
  readonly accentColor: string;
  readonly kind: 'boss' | 'fighter' | 'oracle' | 'referee';
}

export function resolveStoryPortrait(portraitId: string, lineIndex = 0): ResolvedStoryPortrait {
  if (Object.prototype.hasOwnProperty.call(ENEMY_ARCHETYPES, portraitId)) {
    const enemy = ENEMY_ARCHETYPES[portraitId as EnemyArchetypeId];
    return {
      src: enemy.portraitPath,
      accentColor: enemy.accentColor,
      kind: 'boss',
    };
  }
  if (Object.prototype.hasOwnProperty.call(FIGHTER_BY_ID, portraitId)) {
    const fighter = FIGHTER_BY_ID[portraitId as FighterId];
    return {
      src: fighter.portraitPath,
      accentColor: fighter.color,
      kind: 'fighter',
    };
  }
  if (portraitId === 'oracle') {
    return {
      src: '/art/story/chronicler-shocked.png',
      accentColor: '#38BDF8',
      kind: 'oracle',
    };
  }
  const lower = portraitId.toLowerCase();
  if (lower === 'chronicler_shocked') {
    return {
      src: '/art/story/chronicler-shocked.png',
      accentColor: '#A855F7',
      kind: 'referee',
    };
  }
  if (lower === 'chronicler_cackle') {
    return {
      src: '/art/story/chronicler-cackle.png',
      accentColor: '#F4C430',
      kind: 'referee',
    };
  }
  const chroniclerVariants = [
    '/art/story/chronicler-smug.png',
    '/art/story/chronicler-shocked.png',
    '/art/story/chronicler-cackle.png',
  ] as const;
  return {
    src: chroniclerVariants[Math.abs(lineIndex) % chroniclerVariants.length]!,
    accentColor: '#F4C430',
    kind: 'referee',
  };
}

export function StoryBriefingModal({
  pveState,
  timeLeftSec,
  isHost,
  onAdvanceStory,
  onSkipStory,
  onPlayNarration,
  onStopNarration,
}: StoryBriefingModalProps) {
  const { locale, messages } = useI18n();
  const lines = pveState.dialogueLines ?? [];
  const totalLines = Math.max(1, lines.length);
  const clampedIdx = Math.min(Math.max(0, pveState.dialogueIndex ?? 0), totalLines - 1);
  const currentLine = lines[clampedIdx];
  const isFinalLine = clampedIdx >= totalLines - 1;
  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));

  const chapterTitle = pickBilingualText(pveState.chapterTitle, pveState.chapterTitleZh, locale);
  const difficultyPreset = getDifficultyPreset(pveState.difficulty);
  const difficultyName = messages.difficulties[pveState.difficulty].name;

  const speakerName = currentLine
    ? pickBilingualText(currentLine.speaker, currentLine.speakerZh, locale)
    : messages.cardReveal.arenaReferee;
  const dialogueBody = currentLine
    ? pickBilingualText(currentLine.text, currentLine.textZh, locale)
    : chapterTitle;

  const portrait = resolveStoryPortrait(currentLine?.portraitId ?? 'chronicler', clampedIdx);
  const activeClipId = currentLine?.audioClipId ?? lines[0]?.audioClipId ?? null;

  useEffect(() => {
    return () => {
      onStopNarration?.();
    };
  }, [onStopNarration]);

  const handleNext = () => {
    if (isFinalLine) {
      onStopNarration?.();
    }
    onAdvanceStory();
  };

  const handleSkip = () => {
    onStopNarration?.();
    onSkipStory();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.storyBriefingAria}
      className="fixed inset-0 z-45 flex items-center justify-center bg-[#07100a]/80 p-4 backdrop-blur-xs"
    >
      <div className="va-medieval-panel va-pop-in relative w-full max-w-3xl overflow-hidden rounded-3xl border-2 border-[#d4a44a]/70 bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]">
        {/* Top Cinematic Header Strip */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-[var(--surface-elevated)]/90 px-6 py-4">
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-[#f4c430]/55 bg-[#2b210a] px-2.5 py-1 text-[11px] font-extrabold tracking-wider text-[#f4c430]">
              <ArenaIcon name="star" size={12} />
              <span>
                {pveState.isSideQuest
                  ? messages.pve.sideQuestBannerLabel
                  : messages.pve.chapterBannerLabel(Math.max(1, pveState.chapterNumber))}
              </span>
            </span>
            <h2 className="va-text-heading truncate text-[var(--ink-primary)]">{chapterTitle}</h2>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {pveState.storySource === 'gemini' && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#38BDF8]/55 bg-[#0c2738] px-2.5 py-1 text-[11px] font-bold text-[#7dd3fc]">
                <ArenaIcon name="spark" size={12} />
                <span>{messages.pve.geminiDirectorBadge}</span>
              </span>
            )}
            <span
              style={{
                borderColor: difficultyPreset.badgeColor,
                color: difficultyPreset.badgeColor,
              }}
              className="rounded-full border bg-[var(--surface-input)] px-2.5 py-0.5 text-[11px] font-extrabold"
            >
              {difficultyName}
            </span>
          </div>
        </div>

        {/* Illustrated Speaker Portrait + Dialogue Stage */}
        <div className="grid grid-cols-1 gap-5 px-6 py-6 sm:grid-cols-[156px_1fr] sm:items-center">
          <div className="mx-auto flex flex-col items-center sm:mx-0">
            <div
              style={{
                borderColor: portrait.accentColor,
                background: `radial-gradient(circle at 50% 34%, ${portrait.accentColor}4d 0%, #1b2f23 62%, #0c1710 100%)`,
                boxShadow: `0 0 28px ${portrait.accentColor}38, inset 0 1px 0 rgba(255,253,244,0.24)`,
              }}
              className="relative h-36 w-36 overflow-hidden rounded-2xl border-2 ring-2 ring-[var(--border-ink)]"
            >
              <ArtImage
                src={portrait.src}
                alt={speakerName}
                aspectClassName="h-full w-full aspect-square"
                fallback={
                  <div
                    className="flex h-full w-full items-center justify-center bg-[var(--surface-elevated)]"
                    style={{ color: portrait.accentColor }}
                  >
                    <ArenaIcon name={portrait.kind === 'oracle' ? 'spark' : 'paw'} size={44} />
                  </div>
                }
              />
            </div>

            {activeClipId && onPlayNarration && (
              <button
                type="button"
                onClick={() => onPlayNarration(activeClipId)}
                className="va-text-sm mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 py-1.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 hover:border-[var(--tone-info)] hover:bg-[var(--surface-elevated)]"
              >
                <ArenaIcon name="soundOn" size={14} className="text-[var(--tone-info)]" />
                <span>
                  {clampedIdx === 0 ? messages.pve.playNarration : messages.pve.replayNarration}
                </span>
              </button>
            )}
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                style={{ color: portrait.accentColor }}
                className="va-text-body font-extrabold tracking-wide"
              >
                {speakerName}
              </div>
              <span className="va-text-sm tabular-nums font-bold text-[var(--ink-muted)]">
                {messages.pve.lineCounter(clampedIdx + 1, totalLines)}
              </span>
            </div>

            <blockquote
              key={`${pveState.missionId}:${clampedIdx}`}
              className="va-pop-in mt-2.5 min-h-[96px] rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/90 px-4 py-3.5 text-[15px] leading-relaxed font-medium text-[var(--ink-primary)] shadow-inner sm:text-[16px]"
            >
              {dialogueBody}
            </blockquote>

            {/* Progress Dots */}
            <div className="mt-4 flex items-center gap-1.5" aria-hidden="true">
              {Array.from({ length: totalLines }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-2 rounded-full transition-all duration-200 ${
                    idx === clampedIdx
                      ? 'w-7 bg-[var(--accent-bright)]'
                      : idx < clampedIdx
                        ? 'w-2.5 bg-[var(--tone-success)]/80'
                        : 'w-2.5 bg-[var(--border-strong)]'
                  }`}
                />
              ))}
            </div>
          </div>
        </div>

        {/* Footer Host / Guest Pacing Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] bg-[var(--surface-elevated)]/60 px-6 py-4">
          <div className="va-text-sm flex items-center gap-2 font-semibold text-[var(--ink-muted)]">
            <span className="tabular-nums text-[var(--tone-warning)]">
              {messages.pve.autoStartIn(clampedTime)}
            </span>
            {!isHost && (
              <>
                <span aria-hidden="true">·</span>
                <span>{messages.pve.hostControlsStory}</span>
              </>
            )}
          </div>

          {isHost && (
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={handleSkip}
                className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-4 py-2 font-bold text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--ink-primary)] hover:text-[var(--ink-primary)]"
              >
                <span>{messages.pve.skipStory}</span>
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[background-color,transform] duration-150 hover:bg-[var(--accent-hover)] active:translate-y-0.5"
              >
                <span>{isFinalLine ? messages.pve.beginBattle : messages.pve.nextLine}</span>
                <ArenaIcon name={isFinalLine ? 'play' : 'chevronRight'} size={15} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
