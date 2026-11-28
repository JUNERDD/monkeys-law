import { gameMenuScope } from './shared/gameKeyboard.js';
import type { PackedPveState } from '@monkeys-law/shared';
import { useEffect, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { resolveAssetImgProps } from '../render/assetUrl.js';
import { ArenaIcon } from './icons.js';
import { useDeviceCapabilities } from './mobile/useDeviceCapabilities.js';
import { StoryArchiveDrawer } from './story/StoryArchiveDrawer.js';
import { StoryBriefingTopBar } from './story/StoryBriefingTopBar.js';
import {
  STORY_CG_FALLBACK_PATH,
  resolveStoryCgBackdrop,
  resolveStoryPortrait,
} from './story/storyCgCatalog.js';
import type { ResolvedStoryPortrait } from './story/storyCgCatalog.js';

export { resolveStoryCgBackdrop, resolveStoryPortrait };
export type { ResolvedStoryPortrait };

export interface StoryBriefingModalProps {
  readonly pveState: PackedPveState;
  readonly timeLeftSec: number;
  readonly isHost: boolean;
  readonly mode?: 'briefing' | 'archive';
  readonly onAdvanceStory: () => void;
  readonly onSkipStory: () => void;
  readonly onCloseArchive?: () => void;
  readonly onPlayNarration?: (clipId: string) => void;
  readonly onStopNarration?: () => void;
}

export function StoryBriefingModal({
  pveState,
  timeLeftSec,
  isHost,
  mode = 'briefing',
  onAdvanceStory,
  onSkipStory,
  onCloseArchive,
  onPlayNarration,
  onStopNarration,
}: StoryBriefingModalProps): JSX.Element {
  const { locale, messages } = useI18n();
  const { isShortLandscape, viewportHeight } = useDeviceCapabilities();
  const isShortViewport = isShortLandscape || viewportHeight < 500;
  const tapToContinueLabel = messages.mobile.storyTapToContinue;
  const [failedCgSrc, setFailedCgSrc] = useState<string | null>(null);
  const [failedPortraitSrc, setFailedPortraitSrc] = useState<string | null>(null);

  const lines = pveState.dialogueLines ?? [];
  const totalLines = Math.max(1, lines.length);
  const clampedIdx = Math.min(Math.max(0, pveState.dialogueIndex ?? 0), totalLines - 1);
  const currentLine = lines[clampedIdx];
  const isFinalLine = clampedIdx >= totalLines - 1;
  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));

  const chapterTitle = pickBilingualText(pveState.chapterTitle, pveState.chapterTitleZh, locale);

  const speakerName = currentLine
    ? pickBilingualText(currentLine.speaker, currentLine.speakerZh, locale)
    : messages.cardReveal.arenaReferee;
  const dialogueBody = currentLine
    ? pickBilingualText(currentLine.text, currentLine.textZh, locale)
    : chapterTitle;

  const portrait = resolveStoryPortrait(currentLine?.portraitId ?? 'chronicler', clampedIdx);
  const isRightStage = portrait.kind === 'boss';
  const activeClipId = currentLine?.audioClipId ?? lines[0]?.audioClipId ?? null;
  const primaryCgSrc = resolveStoryCgBackdrop(pveState.missionId);
  const resolvedCgSrc = failedCgSrc === primaryCgSrc ? STORY_CG_FALLBACK_PATH : primaryCgSrc;
  const portraitBroken = failedPortraitSrc === portrait.src;

  useEffect(() => () => onStopNarration?.(), [onStopNarration]);

  const handleNext = () => {
    if (isFinalLine) onStopNarration?.();
    onAdvanceStory();
  };

  const handleSkip = () => {
    onStopNarration?.();
    onSkipStory();
  };

  const handleDialogueKeyDown = (ev: {
    key: string;
    repeat?: boolean;
    preventDefault: () => void;
  }) => {
    if (ev.key === 'Enter' || ev.key === ' ') {
      ev.preventDefault();
      if (!ev.repeat) handleNext();
    }
  };

  if (mode === 'archive') {
    return (
      <StoryArchiveDrawer
        pveState={pveState}
        chapterTitle={chapterTitle}
        onClose={() => onCloseArchive?.()}
        {...(onPlayNarration ? { onPlayNarration } : {})}
        {...(onStopNarration ? { onStopNarration } : {})}
      />
    );
  }

  return (
    <div
      ref={gameMenuScope}
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.storyBriefingAria}
      data-testid="story-cg-stage"
      className="fixed inset-0 z-50 overflow-hidden bg-[#070a08]"
    >
      {/* Full-Bleed 16:9 Game Story CG Plate with gentle compositor-only Ken Burns drift */}
      <img
        {...resolveAssetImgProps(resolvedCgSrc)}
        alt={chapterTitle}
        onError={() => {
          if (resolvedCgSrc !== STORY_CG_FALLBACK_PATH) {
            setFailedCgSrc(primaryCgSrc);
          }
        }}
        className="va-cg-ken-burns pointer-events-none absolute inset-0 h-full w-full object-cover object-center select-none"
      />

      {/* Widescreen Cinema Vignette Framing (zero backdrop-blur) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(7,10,8,0.68) 0%, rgba(7,10,8,0.08) 18%, rgba(7,10,8,0.12) 56%, rgba(7,10,8,0.88) 84%, rgba(7,10,8,0.96) 100%)',
        }}
      />

      {/* Top Cinematic Letterbox HUD Strip */}
      <StoryBriefingTopBar
        pveState={pveState}
        chapterTitle={chapterTitle}
        clampedIdx={clampedIdx}
        totalLines={totalLines}
        clampedTime={clampedTime}
      />

      {/* Classic Bottom Full-Width Cinematic Dialogue / Subtitle Bar with Portrait Grounded Flush */}
      <div className="absolute inset-x-0 bottom-0 z-30">
        <div className="pointer-events-none relative mx-auto w-full max-w-6xl">
          <div
            key={`${pveState.missionId}:${portrait.src}:${clampedIdx}`}
            data-testid="story-cg-portrait"
            className={`va-cg-portrait-enter pointer-events-none absolute bottom-0 z-10 -mb-5 flex items-end sm:-mb-6 md:-mb-7 ${
              isRightStage ? 'right-4 sm:right-8' : 'left-4 sm:left-8'
            }`}
          >
            {!portraitBroken ? (
              <img
                {...resolveAssetImgProps(portrait.src)}
                alt={speakerName}
                onError={() => setFailedPortraitSrc(portrait.src)}
                className={`w-auto object-contain object-bottom select-none ${
                  isShortViewport
                    ? 'h-28 max-h-[34dvh] max-w-[36vw]'
                    : 'h-52 max-w-[44vw] sm:h-64 md:h-72'
                }`}
              />
            ) : (
              <div
                className={`mb-5 flex items-center justify-center rounded-3xl border-[3px] border-[#181412] bg-[#132219] shadow-[0_6px_0_#12100e] sm:mb-6 md:mb-7 ${
                  isShortViewport ? 'h-24 w-24' : 'h-44 w-44'
                }`}
                style={{ color: portrait.accentColor }}
              >
                <ArenaIcon
                  name={portrait.kind === 'oracle' ? 'spark' : 'paw'}
                  size={isShortViewport ? 36 : 56}
                />
              </div>
            )}
          </div>
        </div>

        <div
          style={{
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            paddingLeft: 'env(safe-area-inset-left, 0px)',
            paddingRight: 'env(safe-area-inset-right, 0px)',
          }}
          className="relative z-20 border-t-[3px] border-[#181412] bg-[#0a130d]/98 shadow-[0_-10px_30px_rgba(4,8,6,0.72)] ring-1 ring-inset ring-[#d4a44a]/45"
        >
          <div
            className={`relative mx-auto w-full max-w-6xl px-5 sm:px-8 ${
              isShortViewport ? 'pb-3 pt-4' : 'pb-4 pt-5 sm:pb-5'
            }`}
          >
            {/* Perched Gilded Warm-Ink Speaker Nameplate Tab */}
            <div
              className={`absolute -top-5 z-30 flex items-center gap-2 rounded-xl border-[2.5px] border-[#181412] bg-[#15241b] px-4 py-1 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/50 ${
                isRightStage ? 'right-5 sm:right-8' : 'left-5 sm:left-8'
              }`}
            >
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 rounded-full border border-[#181412]"
                style={{ backgroundColor: portrait.accentColor }}
              />
              <span
                style={{ color: portrait.accentColor }}
                className="va-text-body font-extrabold tracking-wide"
              >
                {speakerName}
              </span>
            </div>

            {/* Crisp Cinematic Subtitle Text — tap body to advance when host */}
            <div
              data-testid="story-dialogue-box"
              data-game-initial={isHost || undefined}
              role={isHost ? 'button' : undefined}
              tabIndex={isHost ? 0 : undefined}
              aria-label={isHost ? tapToContinueLabel : undefined}
              onClick={isHost ? handleNext : undefined}
              onKeyDown={isHost ? handleDialogueKeyDown : undefined}
              className={
                isHost
                  ? 'cursor-pointer rounded-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430]'
                  : undefined
              }
            >
              <blockquote
                key={`${pveState.missionId}:line:${clampedIdx}`}
                className={`va-pop-in max-w-[78ch] leading-snug font-semibold text-[#fffdf5] ${
                  isShortViewport ? 'text-[15px]' : 'text-[17px] sm:text-[19px]'
                }`}
              >
                {dialogueBody}
              </blockquote>
              {isHost && (
                <p className="mt-1 text-[11px] font-bold text-[#d4a44a]/80">{tapToContinueLabel}</p>
              )}
            </div>

            {/* Bottom Controls Row: Beat Progress Pips + VO / Skip / Next */}
            <div
              className={`flex flex-wrap items-center justify-between gap-2 border-t border-[#d4a44a]/20 ${
                isShortViewport ? 'mt-2 pt-2' : 'mt-3.5 pt-3'
              }`}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  {Array.from({ length: totalLines }, (_, idx) => (
                    <span
                      key={idx}
                      className={`h-2 rounded-full border border-[#181412] transition-[width,background-color] duration-200 ${
                        idx === clampedIdx
                          ? 'w-7 bg-[#f4c430]'
                          : idx < clampedIdx
                            ? 'w-2.5 bg-[#5ee08d]'
                            : 'w-2.5 bg-[#294032]'
                      }`}
                    />
                  ))}
                </div>
                {!isHost && (
                  <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
                    {messages.pve.hostControlsStory}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeClipId && onPlayNarration && (
                  <button
                    type="button"
                    onClick={() => onPlayNarration(activeClipId)}
                    className="va-btn-brawler-slate va-text-sm inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-bold"
                  >
                    <ArenaIcon name="soundOn" size={14} className="text-[var(--tone-info)]" />
                    <span>
                      {clampedIdx === 0 ? messages.pve.playNarration : messages.pve.replayNarration}
                    </span>
                  </button>
                )}

                {isHost && (
                  <>
                    <button
                      type="button"
                      onClick={handleSkip}
                      className="va-btn-brawler-utility va-text-sm inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 font-bold"
                    >
                      <span>{messages.pve.skipStory}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="va-btn-brawler-gold va-text-body inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl px-5 py-1.5 font-extrabold"
                    >
                      <span>{isFinalLine ? messages.pve.beginBattle : messages.pve.nextLine}</span>
                      <ArenaIcon name={isFinalLine ? 'play' : 'chevronRight'} size={15} />
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
