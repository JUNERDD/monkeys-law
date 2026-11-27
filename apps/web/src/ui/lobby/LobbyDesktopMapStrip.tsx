import { EASTER_EGG_IDS, ENEMY_ARCHETYPES, MAP_BY_ID, MAP_CATALOG } from '@monkeys-law/shared';
import type { CampaignMissionDef, MapId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';

export interface LobbyDesktopMapStripProps {
  readonly isHost: boolean;
  readonly isPve: boolean;
  readonly missionPickerOpen: boolean;
  readonly activeMission: CampaignMissionDef;
  readonly activeMapId: MapId;
  readonly discoveredSecretsCount: number;
  readonly onToggleMissionPicker: () => void;
  readonly onSelectMap: (mapId: MapId) => void;
  readonly onOpenCodex?: () => void;
}

export function LobbyDesktopMapStrip({
  isHost,
  isPve,
  missionPickerOpen,
  activeMission,
  activeMapId,
  discoveredSecretsCount,
  onToggleMissionPicker,
  onSelectMap,
  onOpenCodex,
}: LobbyDesktopMapStripProps): JSX.Element {
  const { locale, messages } = useI18n();
  const activeMissionBoss = ENEMY_ARCHETYPES[activeMission.bossId];
  const activeMapEntry = MAP_BY_ID[activeMapId];
  const activeMapText = messages.maps[activeMapId];

  if (isPve) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
        <button
          type="button"
          aria-expanded={missionPickerOpen}
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleMissionPicker();
          }}
          className={`inline-flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-xl border px-2.5 text-left transition-[border-color,background-color] duration-150 ${
            missionPickerOpen
              ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] ring-1 ring-[var(--accent-bright)]'
              : 'border-[var(--border-strong)] bg-[var(--surface-input)] hover:border-[var(--accent-bright)]'
          }`}
        >
          <ArtImage
            src={activeMissionBoss.portraitPath}
            alt={pickBilingualText(activeMission.title, activeMission.titleZh, locale)}
            aspectClassName="h-7 w-7 shrink-0 aspect-square rounded-lg"
            className="border border-[var(--border-strong)] bg-[var(--bg-stage)]"
            fallback={
              <span
                className="flex h-full w-full items-center justify-center text-xs font-bold text-white"
                style={{ backgroundColor: activeMissionBoss.primaryColor }}
              >
                ★
              </span>
            }
          />
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[12px] font-extrabold text-[var(--ink-primary)]">
              {!activeMission.isSideQuest
                ? `${messages.pve.chapterNumberShort(activeMission.chapterNumber)} · `
                : ''}
              {pickBilingualText(activeMission.title, activeMission.titleZh, locale)}
            </div>
            <div className="truncate text-[10px] font-semibold text-[var(--ink-muted)]">
              {activeMapText.name} · {messages.mapSizeTiers[activeMapEntry.sizeTier]} ·{' '}
              {messages.pve.soloReadyHint}
            </div>
          </div>
          <ArenaIcon name="chevronRight" size={14} className="shrink-0 text-[var(--ink-muted)]" />
        </button>

        {onOpenCodex && (
          <button
            type="button"
            onClick={(ev) => {
              ev.currentTarget.blur();
              onOpenCodex();
            }}
            className="va-text-sm inline-flex h-10 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4c430]/55 bg-[#2a210c]/85 px-2.5 font-bold text-[#f4c430] hover:bg-[#3a2d10]"
          >
            <ArenaIcon name="star" size={14} />
            <span className="hidden xl:inline">
              {messages.pve.codexSecretsCount(discoveredSecretsCount, EASTER_EGG_IDS.length)}
            </span>
          </button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex min-w-0 flex-1 items-center overflow-hidden">
      <div
        role="radiogroup"
        aria-label={messages.lobby.arenaMap}
        className="va-stage-strip-mask flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-3 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {MAP_CATALOG.map((map) => {
          const selected = map.id === activeMapId;
          const mapText = messages.maps[map.id];
          const sizeLabel = messages.mapSizeTiers[map.sizeTier];
          return (
            <button
              key={map.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${mapText.name} (${sizeLabel})`}
              title={`${mapText.name} [${sizeLabel}]: ${mapText.featureSummary}`}
              disabled={!isHost}
              onClick={(ev) => {
                onSelectMap(map.id);
                ev.currentTarget.blur();
              }}
              className={`inline-flex h-9 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-xl border-2 px-2 transition-[transform,border-color,background-color,color] duration-150 disabled:cursor-default ${
                selected
                  ? 'border-[#f4c430] bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-[0_2.5px_0_#12100e] ring-1 ring-[#181412]'
                  : 'border-[#181412] bg-[var(--surface-input)] text-[var(--ink-muted)] shadow-[0_2px_0_#12100e] hover:border-[#d4a44a]/70 hover:text-[var(--ink-primary)]'
              }`}
            >
              <ArtImage
                src={map.artPath}
                alt={mapText.name}
                aspectClassName="h-6 w-11 shrink-0 rounded-[5px]"
                className="border-[1.5px] border-[#181412]"
                fallback={
                  <span className="block h-full w-full" style={{ backgroundColor: map.deckHex }} />
                }
              />
              <span className="text-[12px] font-extrabold">{mapText.shortName}</span>
              {map.sizeTier !== 'standard' && (
                <span className="rounded border border-[#181412] bg-[var(--surface-panel)] px-1 py-0.5 text-[9px] font-extrabold text-[var(--tone-warning)]">
                  {sizeLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
