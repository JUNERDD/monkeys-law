import {
  MAIN_CHAPTER_IDS,
  getCampaignMission,
  getCampaignRelic,
  getDifficultyPreset,
} from '@monkeys-law/shared';
import type { CampaignMissionId, CampaignRelicId, PackedPveState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { ArenaIcon } from './icons.js';
import { RelicGlyph } from './icons/cardEmblems.js';
import { ModalFrame } from './primitives.js';
import { RelicIconTile, RelicRarityPill } from './shared/RelicBadge.js';

export interface RelicDraftModalProps {
  readonly pveState: PackedPveState;
  readonly timeLeftSec: number;
  readonly isHost: boolean;
  readonly nextChapterOpensMap?: boolean;
  readonly onPickRelic: (relicId: CampaignRelicId) => void;
  readonly onNextChapter: (missionId?: CampaignMissionId) => void;
  readonly onExploreWorldMap?: () => void;
}

export function RelicDraftModal({
  pveState,
  timeLeftSec,
  isHost,
  nextChapterOpensMap = false,
  onPickRelic,
  onNextChapter,
  onExploreWorldMap,
}: RelicDraftModalProps): JSX.Element {
  const { locale, messages } = useI18n();
  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));
  const difficultyPreset = getDifficultyPreset(pveState.difficulty);
  const difficultyName = messages.difficulties[pveState.difficulty].name;

  const currentMission = getCampaignMission(pveState.missionId);
  const guaranteedRelic = currentMission.guaranteedRelicId
    ? getCampaignRelic(currentMission.guaranteedRelicId)
    : null;

  const relicChoices = pveState.relicChoices ?? [];
  const pickedRelicId = pveState.relicPickedId ?? null;
  const selectionLocked = !isHost || pickedRelicId !== null;
  const sideObj = pveState.sideObjective;

  const detourMission = pveState.unlockedSideQuestId
    ? getCampaignMission(pveState.unlockedSideQuestId)
    : null;
  const detourRelic = detourMission?.guaranteedRelicId
    ? getCampaignRelic(detourMission.guaranteedRelicId)
    : null;

  const nextMission = pveState.nextMissionId ? getCampaignMission(pveState.nextMissionId) : null;
  const nextMissionTitle = nextMission
    ? pickBilingualText(nextMission.title, nextMission.titleZh, locale)
    : null;

  const modalTitle = pveState.isSideQuest
    ? messages.pve.sideQuestClearTitle
    : messages.pve.chapterClearTitle(Math.max(1, pveState.chapterNumber));

  return (
    <ModalFrame
      maxWidth="2xl"
      title={modalTitle}
      subtitle={messages.pve.chapterClearSubtitle(clampedTime)}
      headerRight={
        <span
          style={{ color: difficultyPreset.badgeColor }}
          className="va-stamped-tag inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-[12px] font-extrabold"
        >
          <ArenaIcon name="trophy" size={14} />
          <span>{difficultyName}</span>
        </span>
      }
    >
      {sideObj && (
        <div
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] px-4 py-2.5 shadow-[0_3px_0_#0d0a08] ${
            sideObj.status === 'completed'
              ? 'bg-gradient-to-r from-[#103022] to-[#0c2319] ring-1 ring-inset ring-[#34d399]/50'
              : sideObj.status === 'failed'
                ? 'bg-gradient-to-r from-[#361517] to-[#240e10] ring-1 ring-inset ring-[#f87171]/45'
                : 'bg-gradient-to-r from-[#211b14] to-[#15110d] ring-1 ring-inset ring-[#d4a44a]/30'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#cbb996]">
              {messages.pve.sideObjectiveLabel}
            </div>
            <div className="va-text-sm font-extrabold text-[#fff8e6]">
              {pickBilingualText(sideObj.title, sideObj.titleZh, locale)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="va-text-sm tabular-nums font-bold text-[#d8c9a8]">
              {Math.round(sideObj.progress)} / {Math.round(sideObj.target)}
            </span>
            <span
              className={`rounded-[6px] border-[1.5px] border-[#181412] px-2.5 py-0.5 text-[11px] font-extrabold shadow-[0_1.5px_0_#0d0a08] ${
                sideObj.status === 'completed'
                  ? 'bg-[#103a28] text-[#5ee08d]'
                  : sideObj.status === 'failed'
                    ? 'bg-[#471618] text-[#fca5a5]'
                    : 'bg-[#223026] text-[#c7d6cb]'
              }`}
            >
              {sideObj.status === 'completed'
                ? messages.pve.sideObjCompleted
                : sideObj.status === 'failed'
                  ? messages.pve.sideObjFailed
                  : messages.pve.sideObjActive}
            </span>
          </div>
        </div>
      )}

      {guaranteedRelic && (
        <div className="va-modal-rivets mb-4 flex items-center gap-3.5 rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-r from-[#36260d] via-[#261b0a] to-[#1a1308] px-4 py-3 shadow-[0_4px_0_#0d0a08] ring-1 ring-inset ring-[#f4c430]/60">
          <span
            aria-hidden="true"
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#181412] bg-gradient-to-b from-[#4f3812] to-[#261a08] shadow-[0_2.5px_0_#0d0a08] ring-1 ring-inset ring-[#fde68a]/65"
          >
            <RelicGlyph relicId={guaranteedRelic.id} size={28} />
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#f4c430]">
              {messages.pve.guaranteedRelicUnlocked}
            </div>
            <div className="va-text-body font-extrabold text-[#fff8e6]">
              {pickBilingualText(guaranteedRelic.name, guaranteedRelic.nameZh, locale)}
            </div>
            <p className="va-text-sm text-[#f5e7b8]/90">
              {pickBilingualText(
                guaranteedRelic.description,
                guaranteedRelic.descriptionZh,
                locale,
              )}
            </p>
          </div>
        </div>
      )}

      {relicChoices.length > 0 && (
        <section>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="va-text-body font-extrabold text-[#fff8e6]">
              {messages.pve.chooseRelicHeading}
            </h3>
            <span className="va-text-sm text-[var(--ink-muted)]">
              {isHost ? messages.pve.chooseRelicHint : messages.pve.hostChoosingRelic}
            </span>
          </div>

          <div
            role="radiogroup"
            aria-label={messages.pve.chooseRelicHeading}
            className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {relicChoices.map((relicId) => {
              const relic = getCampaignRelic(relicId);
              const selected = pickedRelicId === relicId;
              const isLegendary = relic.rarity === 'legendary';
              const relicName = pickBilingualText(relic.name, relic.nameZh, locale);
              const relicDesc = pickBilingualText(relic.description, relic.descriptionZh, locale);

              return (
                <button
                  key={relicId}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={selectionLocked}
                  onClick={() => {
                    if (!selectionLocked) {
                      onPickRelic(relicId);
                    }
                  }}
                  style={
                    selected
                      ? { boxShadow: `0 5px 0 #0d0a08, 0 0 22px ${relic.accentHex}44` }
                      : undefined
                  }
                  className={`group relative flex flex-col justify-between overflow-hidden rounded-2xl text-left transition-[transform,opacity] duration-150 ${
                    isLegendary ? 'va-edict-tablet-legendary' : 'va-edict-tablet'
                  } ${
                    selected
                      ? 'ring-2 ring-[#f4c430]'
                      : !selectionLocked
                        ? 'cursor-pointer hover:-translate-y-1'
                        : pickedRelicId !== null
                          ? 'cursor-default opacity-60'
                          : 'cursor-default opacity-90'
                  }`}
                >
                  <div
                    aria-hidden="true"
                    className="h-2 w-full border-b-2 border-[#181412]"
                    style={{
                      background: `linear-gradient(90deg, ${relic.accentHex}cc 0%, ${relic.accentHex} 50%, ${relic.accentHex}cc 100%)`,
                    }}
                  />
                  <div className="flex flex-1 flex-col p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-[#181412] bg-gradient-to-b from-[#2f251b] to-[#17120d] shadow-[0_3px_0_#0d0a08] ring-1 ring-inset ring-[#d4a44a]/55"
                        style={{
                          boxShadow: `0 3px 0 #0d0a08, 0 0 12px ${relic.accentHex}38`,
                        }}
                      >
                        <RelicGlyph relicId={relicId} size={28} />
                      </span>
                      <RelicRarityPill
                        isLegendary={isLegendary}
                        highlighted={selected}
                        highlightedLabel={messages.pve.relicPickedBadge}
                      />
                    </div>

                    <div className="va-text-body mt-3 font-extrabold text-[#fff8e6] [text-shadow:0_1.5px_0_#120d0a]">
                      {relicName}
                    </div>
                    <p className="va-edict-scroll-well va-text-sm mt-2 flex-1 rounded-lg px-2.5 py-2 leading-snug text-[#e8dcc4]">
                      {relicDesc}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {detourMission && (
        <section className="va-modal-rivets mt-5 rounded-2xl border-[2.5px] border-[#181412] bg-gradient-to-br from-[#2b1742] via-[#1c102d] to-[#130b1f] p-4 shadow-[0_4px_0_#0d0a08] ring-1 ring-inset ring-[#c084fc]/50">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#e9d5ff]">
                <ArenaIcon name="spark" size={13} className="text-[#f4c430]" />
                <span>{messages.pve.sideQuestDetourBadge}</span>
              </div>
              <div className="va-text-body mt-1 font-extrabold text-[#fff8e6]">
                {pickBilingualText(detourMission.title, detourMission.titleZh, locale)}
              </div>
              {detourRelic && (
                <p className="va-text-sm mt-1 flex items-center gap-1.5 text-[#e9d5ff]/90">
                  <RelicGlyph relicId={detourRelic.id} size={16} className="shrink-0" />
                  <span>
                    {pickBilingualText(detourRelic.name, detourRelic.nameZh, locale)} —{' '}
                    {pickBilingualText(detourRelic.description, detourRelic.descriptionZh, locale)}
                  </span>
                </p>
              )}
            </div>
            {isHost && (
              <button
                type="button"
                onClick={() => onNextChapter(detourMission.id)}
                className="va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border-[2.5px] border-[#181412] bg-gradient-to-b from-[#7e22ce] to-[#581c87] px-4 py-2.5 font-extrabold text-[#fffdf5] shadow-[0_3.5px_0_#0d0a08,inset_0_1.5px_0_rgba(243,232,255,0.3)] ring-1 ring-inset ring-[#d8b4fe]/55 transition-[transform,background-color] duration-150 hover:-translate-y-0.5 hover:from-[#9333ea] hover:to-[#6b21a8] active:translate-y-0.5"
              >
                <ArenaIcon name="map" size={15} />
                <span>
                  {messages.pve.sideQuestDetourCta(
                    pickBilingualText(detourMission.title, detourMission.titleZh, locale),
                  )}
                </span>
              </button>
            )}
          </div>
        </section>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#d4a44a]/25 pt-4">
        <div className="va-text-sm font-semibold text-[var(--ink-muted)]">
          {pveState.activeRelicIds.length > 0 && (
            <span className="inline-flex items-center gap-1.5">
              {pveState.activeRelicIds.map((rid) => (
                <RelicIconTile key={rid} relicId={rid} size="md" />
              ))}
            </span>
          )}
        </div>

        {isHost ? (
          <div className="flex flex-wrap items-center gap-2.5">
            {onExploreWorldMap && !nextChapterOpensMap && (
              <button
                type="button"
                data-testid="explore-kingdom-map-btn"
                onClick={onExploreWorldMap}
                className="va-btn-brawler-gold va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2.5 font-black"
              >
                <ArenaIcon name="map" size={15} />
                <span>{messages.pve.exploreKingdomMap}</span>
              </button>
            )}
            <button
              type="button"
              data-testid={nextChapterOpensMap ? 'explore-kingdom-map-btn' : undefined}
              onClick={
                nextChapterOpensMap && onExploreWorldMap ? onExploreWorldMap : () => onNextChapter()
              }
              className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-extrabold"
            >
              <span>
                {nextChapterOpensMap
                  ? messages.pve.exploreKingdomMap
                  : nextMissionTitle
                    ? messages.pve.nextChapterCta(nextMissionTitle)
                    : pveState.chapterNumber >= MAIN_CHAPTER_IDS.length
                      ? messages.pve.finishCampaignCta
                      : messages.pve.continueCta}
              </span>
              <ArenaIcon name="chevronRight" size={16} />
            </button>
          </div>
        ) : (
          <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
            {messages.pve.hostChoosingRelic}
          </span>
        )}
      </div>
    </ModalFrame>
  );
}
