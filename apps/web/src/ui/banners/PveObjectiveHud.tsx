import { getDifficultyPreset } from '@monkeys-law/shared';
import type { PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { RelicIconTile } from '../shared/RelicBadge.js';

export interface PveObjectiveHudProps {
  readonly pveState: PackedPveState;
}

function PveObjectiveHudInner({ pveState }: PveObjectiveHudProps): JSX.Element {
  const { locale, messages } = useI18n();
  const diffPreset = getDifficultyPreset(pveState.difficulty);

  return (
    <aside
      aria-label={messages.pve.objectiveLabel}
      className="pointer-events-none fixed left-3 top-[58px] z-30 flex w-[264px] max-w-[calc(100vw-24px)] flex-col gap-1.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] p-2.5 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] xl:top-2"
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
          style={{ borderColor: diffPreset.badgeColor, color: diffPreset.badgeColor }}
          className="shrink-0 rounded-full border bg-[var(--surface-input)] px-1.5 py-0.5 text-[9px] font-extrabold"
        >
          {messages.difficulties[pveState.difficulty].name}
        </span>
      </div>

      <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
        <span className="tabular-nums text-[var(--ink-primary)]">
          {pveState.scrollBounds
            ? messages.pve.zoneCounter(
                Math.min(pveState.scrollBounds.totalZones, pveState.scrollBounds.zoneIndex + 1),
                pveState.scrollBounds.totalZones,
              )
            : messages.pve.waveCounter(Math.max(1, pveState.waveIndex), pveState.totalWaves)}
        </span>
        <span className="tabular-nums text-[var(--tone-warning)]">
          {messages.pve.enemiesRemaining(pveState.enemiesRemaining)}
        </span>
      </div>

      {pveState.objective && (
        <div className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)]/85 px-2 py-1.5">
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
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#09120c]">
            <div
              className="h-full origin-left bg-gradient-to-r from-[#38BDF8] to-[#5EE08D] transition-transform duration-150"
              style={{
                transform: `scaleX(${Math.min(1, Math.max(0, pveState.objective.progress / Math.max(1, pveState.objective.target)))})`,
              }}
            />
          </div>
        </div>
      )}

      {pveState.sideObjective && (
        <div
          className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1 text-[10px] font-bold ${
            pveState.sideObjective.status === 'completed'
              ? 'border-[#10B981]/55 bg-[#0c291e]/85 text-[#34D399]'
              : pveState.sideObjective.status === 'failed'
                ? 'border-[#EF4444]/40 bg-[#2a1214]/75 text-[#FCA5A5]'
                : 'border-[var(--border-hairline)] bg-[var(--surface-input)]/75 text-[var(--ink-muted)]'
          }`}
        >
          <span className="truncate">
            {pickBilingualText(
              pveState.sideObjective.title,
              pveState.sideObjective.titleZh,
              locale,
            )}
          </span>
          <span className="shrink-0 tabular-nums">
            {pveState.sideObjective.status === 'completed'
              ? '✓'
              : pveState.sideObjective.status === 'failed'
                ? '✕'
                : `${Math.round(pveState.sideObjective.progress)}/${Math.round(pveState.sideObjective.target)}`}
          </span>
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
