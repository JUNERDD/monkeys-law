import {
  getDifficultyPreset,
  getPveBountyDef,
  getPveScrollStage,
  getPveTownBuffDef,
  isMainChapterId,
} from '@monkeys-law/shared';
import type { PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { BountySealGlyph, TownMealGlyph, ZoneKindGlyph } from '../icons/townEmblems.js';
import {
  SHORT_LANDSCAPE_MAX_HEIGHT_PX,
  useDeviceCapabilities,
} from '../mobile/useDeviceCapabilities.js';
import { RelicIconTile } from '../shared/RelicBadge.js';

export interface PveObjectiveHudProps {
  readonly pveState: PackedPveState;
  readonly touchHudActive?: boolean;
  readonly hasBossBar?: boolean;
}

function PveObjectiveHudInner({
  pveState,
  touchHudActive = false,
  hasBossBar = false,
}: PveObjectiveHudProps): JSX.Element {
  const { locale, messages } = useI18n();
  const { viewportHeight } = useDeviceCapabilities();
  const diffPreset = getDifficultyPreset(pveState.difficulty);
  const currentZoneKind =
    pveState.scrollBounds && isMainChapterId(pveState.missionId)
      ? getPveScrollStage(pveState.missionId)?.zones[pveState.scrollBounds.zoneIndex]?.kind
      : undefined;
  const activeBuff = pveState.activeTownBuff ? getPveTownBuffDef(pveState.activeTownBuff) : null;
  const activeBounties = pveState.activeBounties ?? [];

  if (touchHudActive || viewportHeight < SHORT_LANDSCAPE_MAX_HEIGHT_PX) {
    const topOffsetPx = hasBossBar ? 74 : 46;
    const progressLabel = pveState.scrollBounds
      ? messages.pve.zoneCounter(
          Math.min(pveState.scrollBounds.totalZones, pveState.scrollBounds.zoneIndex + 1),
          pveState.scrollBounds.totalZones,
        )
      : messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves);

    return (
      <aside
        aria-label={messages.pve.objectiveLabel}
        data-testid="pve-objective-compact"
        style={{
          top: `calc(env(safe-area-inset-top, 0px) + ${topOffsetPx}px)`,
          left: 'calc(env(safe-area-inset-left, 0px) + 8px)',
        }}
        className="pointer-events-none fixed z-30 flex h-7 max-w-[min(78vw,460px)] items-center gap-1.5 overflow-hidden whitespace-nowrap rounded-full border-[2px] border-[#181412] bg-[#131d17]/95 px-2.5 text-[10px] font-extrabold text-[#F5F7F0] shadow-[0_2px_0_#12100e]"
      >
        <span className="shrink-0 tabular-nums text-[#F4C430]">{progressLabel}</span>
        <span className="shrink-0 tabular-nums text-[var(--tone-warning)]">
          {messages.pve.enemiesRemaining(pveState.enemiesRemaining)}
        </span>
        {pveState.objective && (
          <>
            <span aria-hidden="true" className="text-[#4a6254]">
              ·
            </span>
            <span className="min-w-0 truncate text-[#E6F0EA]">
              {pickBilingualText(pveState.objective.label, pveState.objective.labelZh, locale)}
            </span>
            <span className="shrink-0 tabular-nums text-[var(--tone-info)]">
              {pveState.objective.timeLeftSec !== undefined
                ? messages.common.secondsShort(
                    Math.max(0, Math.ceil(pveState.objective.timeLeftSec)),
                  )
                : `${Math.round(pveState.objective.progress)}/${Math.round(pveState.objective.target)}`}
            </span>
          </>
        )}
      </aside>
    );
  }

  return (
    <aside
      aria-label={messages.pve.objectiveLabel}
      className="va-crest-plaque pointer-events-none fixed left-3 top-[58px] z-30 flex w-[264px] max-w-[calc(100vw-24px)] flex-col gap-1.5 rounded-xl p-2.5 xl:top-2"
    >
      <div className="flex items-center justify-between gap-1.5">
        <div className="min-w-0 truncate text-[11px] font-extrabold text-[#f4c430]">
          {pveState.isSideQuest
            ? messages.pve.sideQuestBannerLabel
            : messages.pve.chapterNumberShort(Math.max(1, pveState.chapterNumber))}
          {' · '}
          {pickBilingualText(pveState.chapterTitle, pveState.chapterTitleZh, locale)}
        </div>
        <span
          style={{ color: diffPreset.badgeColor }}
          className="shrink-0 rounded-[5px] border-[1.5px] border-[#181412] bg-[#121a15] px-1.5 py-0.5 text-[9px] font-extrabold shadow-[0_1.5px_0_#12100e]"
        >
          {messages.difficulties[pveState.difficulty].name}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
        <span className="inline-flex items-center gap-1.5 tabular-nums text-[var(--ink-primary)]">
          <span>
            {pveState.scrollBounds
              ? messages.pve.zoneCounter(
                  Math.min(pveState.scrollBounds.totalZones, pveState.scrollBounds.zoneIndex + 1),
                  pveState.scrollBounds.totalZones,
                )
              : messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)}
          </span>
          {(currentZoneKind === 'outpost_defense' || currentZoneKind === 'wayfarer_camp') && (
            <span
              data-testid={`pve-zone-badge-${currentZoneKind}`}
              className="inline-flex items-center gap-1 rounded-[5px] border border-[#181412] bg-[#1a160e] px-1.5 py-[1px] text-[9.5px] font-black text-[#FDE68A]"
            >
              <ZoneKindGlyph kind={currentZoneKind} size={12} />
              <span>
                {currentZoneKind === 'outpost_defense'
                  ? messages.pve.zoneOutpostDefense
                  : messages.pve.zoneWayfarerCamp}
              </span>
            </span>
          )}
        </span>
        <span className="tabular-nums font-extrabold text-[var(--tone-warning)]">
          {messages.pve.enemiesRemaining(pveState.enemiesRemaining)}
        </span>
      </div>

      {pveState.objective && (
        <div className="rounded-lg border-2 border-[#181412] bg-[#101813] px-2 py-1.5 shadow-[inset_0_2px_3px_rgba(0,0,0,0.48)]">
          <div className="flex items-center justify-between gap-1.5 text-[11px] font-bold">
            <span className="truncate text-[var(--ink-primary)]">
              {pickBilingualText(pveState.objective.label, pveState.objective.labelZh, locale)}
            </span>
            <span className="shrink-0 tabular-nums text-[var(--tone-info)]">
              {pveState.objective.timeLeftSec !== undefined
                ? messages.common.secondsShort(
                    Math.max(0, Math.ceil(pveState.objective.timeLeftSec)),
                  )
                : `${Math.round(pveState.objective.progress)}/${Math.round(pveState.objective.target)}`}
            </span>
          </div>
          <div className="relative mt-1 h-2 w-full overflow-hidden rounded-[3px] border-[2px] border-[#181412] bg-[#0b110d]">
            <div
              className="h-full origin-left bg-gradient-to-r from-[#38BDF8] to-[#5EE08D] transition-transform duration-150"
              style={{
                transform: `scaleX(${Math.min(1, Math.max(0, pveState.objective.progress / Math.max(1, pveState.objective.target)))})`,
              }}
            >
              <div className="h-[2px] w-full bg-[#e0f2fe]/70" />
            </div>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-1/3 w-px bg-[#181412]/50"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-2/3 w-px bg-[#181412]/50"
            />
          </div>
        </div>
      )}

      {pveState.sideObjective && (
        <div
          className={`flex items-center justify-between gap-1.5 rounded-lg border-2 border-[#181412] px-2 py-1 text-[10px] font-extrabold shadow-[0_1.5px_0_#12100e] ${
            pveState.sideObjective.status === 'completed'
              ? 'bg-[#0f2c1f] text-[#5ee08d] ring-1 ring-inset ring-[#10B981]/50'
              : pveState.sideObjective.status === 'failed'
                ? 'bg-[#2f1214] text-[#FCA5A5] ring-1 ring-inset ring-[#EF4444]/45'
                : 'bg-[#121a15] text-[var(--ink-muted)]'
          }`}
        >
          <span className="truncate">
            {pickBilingualText(
              pveState.sideObjective.title,
              pveState.sideObjective.titleZh,
              locale,
            )}
          </span>
          <span className="inline-flex shrink-0 items-center tabular-nums">
            {pveState.sideObjective.status === 'completed' ? (
              <ArenaIcon name="check" size={12} />
            ) : pveState.sideObjective.status === 'failed' ? (
              <ArenaIcon name="close" size={12} />
            ) : (
              `${Math.round(pveState.sideObjective.progress)}/${Math.round(pveState.sideObjective.target)}`
            )}
          </span>
        </div>
      )}

      {activeBuff && (
        <div
          data-testid="pve-hud-town-buff"
          className="flex items-center gap-1.5 rounded-lg border-2 border-[#181412] bg-[#241b0c] px-2 py-1 text-[10px] font-extrabold text-[#FEF08A] shadow-[0_1.5px_0_#12100e]"
        >
          <TownMealGlyph buffId={activeBuff.id} size={15} className="shrink-0" />
          <span className="truncate">
            {messages.pve.activeBuffHudLabel}:{' '}
            {pickBilingualText(activeBuff.name, activeBuff.nameZh, locale)}
          </span>
        </div>
      )}

      {activeBounties.length > 0 && (
        <div
          data-testid="pve-hud-bounties"
          aria-label={messages.pve.activeBountiesHudLabel}
          className="flex flex-col gap-1 rounded-lg border-2 border-[#181412] bg-[#121814] px-2 py-1.5 shadow-[inset_0_2px_3px_rgba(0,0,0,0.45)]"
        >
          {activeBounties.slice(0, 4).map((entry) => {
            const def = getPveBountyDef(entry.bountyId);
            return (
              <div
                key={entry.bountyId}
                className="flex items-center justify-between gap-1.5 text-[10px] font-bold"
              >
                <span className="inline-flex min-w-0 items-center gap-1 text-[#E6F0EA]">
                  <BountySealGlyph kind={def.objectiveKind} size={12} className="shrink-0" />
                  <span className="truncate">
                    {pickBilingualText(def.title, def.titleZh, locale)}
                  </span>
                </span>
                <span
                  className={`shrink-0 tabular-nums font-black ${
                    entry.completed ? 'text-[#5ee08d]' : 'text-[#F4C430]'
                  }`}
                >
                  {entry.completed ? (
                    <ArenaIcon name="check" size={11} />
                  ) : (
                    `${Math.min(entry.progress, def.targetCount)}/${def.targetCount}`
                  )}
                </span>
              </div>
            );
          })}
        </div>
      )}

      {pveState.activeRelicIds.length > 0 && (
        <div
          aria-label={messages.pve.activeRelicsAria}
          className="flex flex-wrap items-center gap-1 pt-0.5"
        >
          {pveState.activeRelicIds.map((relicId) => (
            <RelicIconTile
              key={relicId}
              relicId={relicId}
              size="sm"
              includeDescriptionInTitle
              interactivePointer
            />
          ))}
        </div>
      )}
    </aside>
  );
}

export const PveObjectiveHud = memo(PveObjectiveHudInner);
