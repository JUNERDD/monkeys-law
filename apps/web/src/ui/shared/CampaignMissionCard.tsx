import { ENEMY_ARCHETYPES, MAP_BY_ID } from '@monkeys-law/shared';
import type { CampaignMissionDef, CampaignMissionId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { GuaranteedRelicTag } from './RelicBadge.js';

export interface CampaignMissionCardProps {
  readonly mission: CampaignMissionDef;
  readonly cleared: boolean;
  readonly variant: 'codex' | 'picker';
  readonly selected?: boolean;
  readonly disabled?: boolean;
  readonly onSelect?: (missionId: CampaignMissionId) => void;
}

export function CampaignMissionCard({
  mission,
  cleared,
  variant,
  selected = false,
  disabled = false,
  onSelect,
}: CampaignMissionCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const boss = ENEMY_ARCHETYPES[mission.bossId];
  const mapEntry = MAP_BY_ID[mission.mapId];
  const mapText = messages.maps[mission.mapId];
  const sizeTierLabel = messages.mapSizeTiers[mapEntry.sizeTier];
  const missionTitle = pickBilingualText(mission.title, mission.titleZh, locale);
  const bossName = pickBilingualText(boss.name, boss.nameZh, locale);

  const isCodex = variant === 'codex';
  const portraitSizeClass = mission.isSideQuest
    ? isCodex
      ? 'h-12 w-12 shrink-0 aspect-square rounded-xl'
      : 'h-12 w-12 shrink-0 aspect-square rounded-lg'
    : isCodex
      ? 'h-14 w-14 shrink-0 aspect-square rounded-xl'
      : 'h-11 w-11 shrink-0 aspect-square rounded-lg';

  const cardContent = (
    <>
      <div
        className={`overflow-hidden border border-[#d4a44a]/50 ${portraitSizeClass}`}
        style={{
          background: `radial-gradient(circle at 46% 32%, ${boss.primaryColor}58 0%, #1a2d21 64%, #0b1610 100%)`,
        }}
      >
        <ArtImage
          src={boss.portraitPath}
          alt={mission.isSideQuest ? missionTitle : bossName}
          aspectClassName="h-full w-full"
          fallback={
            <div
              className={`flex h-full w-full items-center justify-center font-extrabold text-white ${
                !mission.isSideQuest && !isCodex ? 'text-xs' : 'text-sm'
              }`}
              style={{ backgroundColor: boss.primaryColor }}
            >
              {mission.isSideQuest ? '★' : mission.chapterNumber}
            </div>
          }
        />
      </div>

      {mission.isSideQuest ? (
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1.5">
            <span className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
              {missionTitle}
            </span>
            {cleared && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#10B981]/20 px-1.5 py-0.5 text-[10px] font-extrabold text-[#34D399]">
                <ArenaIcon name="check" size={10} />
                <span>{messages.pve.clearedBadge}</span>
              </span>
            )}
          </div>
          {isCodex ? (
            <div className="text-[11px] font-semibold text-[var(--ink-muted)]">
              {mapText.name} · {messages.pve.estimatedMin(mission.estimatedMinutes)}
            </div>
          ) : (
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold text-[var(--ink-muted)]">
              <span>{mapText.name}</span>
              <span>·</span>
              <span>{sizeTierLabel}</span>
              <span>·</span>
              <span>{messages.pve.estimatedMin(mission.estimatedMinutes)}</span>
            </div>
          )}
          {mission.guaranteedRelicId && (
            <GuaranteedRelicTag relicId={mission.guaranteedRelicId} size={isCodex ? 'md' : 'sm'} />
          )}
        </div>
      ) : (
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <span
              className={`font-extrabold text-[var(--tone-warning)] ${
                isCodex ? 'text-[11px]' : 'text-[10px]'
              }`}
            >
              {messages.pve.chapterNumberShort(mission.chapterNumber)}
            </span>
            {cleared && (
              <span
                className={`inline-flex items-center gap-0.5 rounded-full bg-[#10B981]/20 font-extrabold text-[#34D399] ${
                  isCodex ? 'gap-1 px-2 py-0.5 text-[10px]' : 'px-1.5 py-0.5 text-[9px]'
                }`}
              >
                <ArenaIcon name="check" size={isCodex ? 10 : 9} />
                <span>{messages.pve.clearedBadge}</span>
              </span>
            )}
          </div>
          <div
            className={
              isCodex
                ? 'va-text-sm mt-0.5 truncate font-extrabold text-[var(--ink-primary)]'
                : 'truncate text-[12px] font-extrabold text-[var(--ink-primary)]'
            }
          >
            {missionTitle}
          </div>
          {isCodex ? (
            <>
              <div className="truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                {messages.pve.bossLabel}: {bossName}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[10px] font-bold text-[var(--ink-muted)]">
                <span className="rounded bg-[var(--surface-panel)] px-1.5 py-0.5">
                  {mapText.name} · {sizeTierLabel}
                </span>
                <span className="rounded bg-[var(--surface-panel)] px-1.5 py-0.5">
                  {messages.pve.wavesCount(mission.waves.length)}
                </span>
                <span className="rounded bg-[var(--surface-panel)] px-1.5 py-0.5 tabular-nums">
                  {messages.pve.estimatedMin(mission.estimatedMinutes)}
                </span>
              </div>
            </>
          ) : (
            <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[10px] font-bold text-[var(--ink-muted)]">
              <span className="truncate">{mapText.shortName}</span>
              <span>·</span>
              <span className="rounded bg-[var(--surface-panel)] px-1 py-0.2">{sizeTierLabel}</span>
              <span>·</span>
              <span>{messages.pve.estimatedMin(mission.estimatedMinutes)}</span>
            </div>
          )}
        </div>
      )}
    </>
  );

  if (isCodex) {
    return (
      <div
        className={`relative flex items-start gap-3 overflow-hidden rounded-xl border-[2.5px] p-3 pt-3.5 shadow-[0_3px_0_#12100e] ${
          cleared
            ? 'border-[#181412] bg-[#0e261d]/85 ring-1 ring-inset ring-[#34d399]/55'
            : 'border-[#181412] bg-[var(--surface-input)]'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-1"
          style={{ backgroundColor: boss.primaryColor }}
        />
        {cardContent}
      </div>
    );
  }

  const selectedBorderClass = mission.isSideQuest
    ? 'border-[#d8b4fe] bg-[var(--surface-elevated)] shadow-[0_3px_0_#12100e] ring-1 ring-[#181412]'
    : 'border-[#f4c430] bg-[var(--surface-elevated)] shadow-[0_3px_0_#12100e] ring-1 ring-[#181412]';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={(ev) => {
        onSelect?.(mission.id);
        ev.currentTarget.blur();
      }}
      className={`relative flex items-start gap-2.5 overflow-hidden rounded-xl border-[2.5px] p-2.5 pt-3 text-left transition-[border-color,background-color] duration-150 disabled:cursor-default ${
        selected
          ? selectedBorderClass
          : 'border-[#181412] bg-[var(--surface-input)] shadow-[0_2.5px_0_#12100e] hover:border-[#d4a44a]/70'
      } ${!disabled ? 'cursor-pointer' : ''}`}
    >
      <span
        aria-hidden="true"
        className="absolute inset-x-0 top-0 h-1"
        style={{ backgroundColor: boss.primaryColor }}
      />
      {cardContent}
    </button>
  );
}
