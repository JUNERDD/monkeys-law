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
import { ModalFrame } from './primitives.js';
import { RelicIconTile, RelicRarityPill } from './shared/RelicBadge.js';

export interface RelicDraftModalProps {
  readonly pveState: PackedPveState;
  readonly timeLeftSec: number;
  readonly isHost: boolean;
  readonly onPickRelic: (relicId: CampaignRelicId) => void;
  readonly onNextChapter: (missionId?: CampaignMissionId) => void;
  readonly onExploreWorldMap?: () => void;
}

export function RelicDraftModal({
  pveState,
  timeLeftSec,
  isHost,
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
          style={{
            borderColor: difficultyPreset.badgeColor,
            color: difficultyPreset.badgeColor,
          }}
          className="inline-flex items-center gap-1.5 rounded-full border bg-[var(--surface-input)] px-3 py-1 text-[12px] font-extrabold"
        >
          <ArenaIcon name="trophy" size={14} />
          <span>{difficultyName}</span>
        </span>
      }
    >
      {sideObj && (
        <div
          className={`mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 ${
            sideObj.status === 'completed'
              ? 'border-[#10B981]/60 bg-[#0c291e]/80'
              : sideObj.status === 'failed'
                ? 'border-[#EF4444]/45 bg-[#2a1214]/70'
                : 'border-[var(--border-hairline)] bg-[var(--surface-input)]'
          }`}
        >
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--ink-muted)]">
              {messages.pve.sideObjectiveLabel}
            </div>
            <div className="va-text-sm font-bold text-[var(--ink-primary)]">
              {pickBilingualText(sideObj.title, sideObj.titleZh, locale)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="va-text-sm tabular-nums font-bold text-[var(--ink-muted)]">
              {Math.round(sideObj.progress)} / {Math.round(sideObj.target)}
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                sideObj.status === 'completed'
                  ? 'bg-[#10B981]/20 text-[#34D399]'
                  : sideObj.status === 'failed'
                    ? 'bg-[#EF4444]/20 text-[#F87171]'
                    : 'bg-[var(--surface-elevated)] text-[var(--ink-muted)]'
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
        <div className="mb-4 flex items-center gap-3 rounded-xl border-2 border-[#f4c430]/75 bg-[#29200a]/85 px-4 py-3">
          <span aria-hidden="true" className="text-2xl leading-none">
            {guaranteedRelic.iconEmoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-extrabold uppercase tracking-wider text-[#f4c430]">
              {messages.pve.guaranteedRelicUnlocked}
            </div>
            <div className="va-text-body font-extrabold text-[var(--ink-primary)]">
              {pickBilingualText(guaranteedRelic.name, guaranteedRelic.nameZh, locale)}
            </div>
            <p className="va-text-sm text-[#f5e7b8]/85">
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
            <h3 className="va-text-body font-bold text-[var(--ink-primary)]">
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
                  style={{
                    borderColor: selected ? relic.accentHex : undefined,
                    boxShadow: selected ? `0 0 22px ${relic.accentHex}38` : undefined,
                  }}
                  className={`group flex flex-col justify-between rounded-2xl border-2 p-4 text-left transition-[transform,border-color,background-color] duration-150 ${
                    selected
                      ? 'bg-[var(--surface-elevated)] ring-2 ring-[#f4c430]/70'
                      : selectionLocked
                        ? 'border-[var(--border-hairline)] bg-[var(--surface-input)]'
                        : 'border-[var(--border-hairline)] bg-[var(--surface-input)] hover:-translate-y-0.5 hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                  } ${
                    !selectionLocked
                      ? 'cursor-pointer'
                      : selected
                        ? 'cursor-default'
                        : pickedRelicId !== null
                          ? 'cursor-default opacity-65'
                          : 'cursor-default opacity-90'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        aria-hidden="true"
                        className="flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--bg-stage)] text-2xl leading-none"
                      >
                        {relic.iconEmoji}
                      </span>
                      <RelicRarityPill
                        isLegendary={isLegendary}
                        highlighted={selected}
                        highlightedLabel={messages.pve.relicPickedBadge}
                      />
                    </div>

                    <div className="va-text-body mt-3 font-extrabold text-[var(--ink-primary)]">
                      {relicName}
                    </div>
                    <p className="va-text-sm mt-1 leading-snug text-[var(--ink-muted)]">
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
        <section className="mt-5 rounded-2xl border border-[#a855f7]/55 bg-[#201334]/75 p-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-extrabold uppercase tracking-wider text-[#d8b4fe]">
                <ArenaIcon name="spark" size={13} />
                <span>{messages.pve.sideQuestDetourBadge}</span>
              </div>
              <div className="va-text-body mt-1 font-extrabold text-[var(--ink-primary)]">
                {pickBilingualText(detourMission.title, detourMission.titleZh, locale)}
              </div>
              {detourRelic && (
                <p className="va-text-sm mt-0.5 text-[#e9d5ff]/85">
                  {detourRelic.iconEmoji}{' '}
                  {pickBilingualText(detourRelic.name, detourRelic.nameZh, locale)} —{' '}
                  {pickBilingualText(detourRelic.description, detourRelic.descriptionZh, locale)}
                </p>
              )}
            </div>
            {isHost && (
              <button
                type="button"
                onClick={() => onNextChapter(detourMission.id)}
                className="va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#d8b4fe]/75 bg-[#581c87]/85 px-4 py-2.5 font-bold text-white transition-[background-color,transform] duration-150 hover:bg-[#6b21a8] active:translate-y-0.5"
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

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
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
          <div className="flex flex-wrap items-center gap-2">
            {onExploreWorldMap && (
              <button
                type="button"
                data-testid="explore-kingdom-map-btn"
                onClick={onExploreWorldMap}
                className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4c430]/70 bg-[#2a210a] px-4 py-2.5 font-extrabold text-[#f4c430] transition-[background-color,transform] duration-150 hover:bg-[#3a2d10] active:translate-y-0.5"
              >
                <ArenaIcon name="map" size={15} />
                <span>{messages.pve.exploreKingdomMap}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onNextChapter()}
              className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[background-color,transform] duration-150 hover:bg-[var(--accent-hover)] active:translate-y-0.5"
            >
              <span>
                {nextMissionTitle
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
