import { MAP_BY_ID, MAP_CATALOG } from '@monkeys-law/shared';
import type { CampaignMissionDef, MapId, RoomStatePayload } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArtImage } from '../primitives.js';

export interface LobbyStageSectionProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly isPve: boolean;
  readonly activeMission: CampaignMissionDef;
  readonly activeMapId: MapId;
  readonly onSelectMap: (mapId: MapId) => void;
}

function getSizeTierBadgeClass(sizeTier: string): string {
  if (sizeTier === 'colossal') return 'bg-[#b45309]/95 text-[#fef08a]';
  if (sizeTier === 'grand') return 'bg-[#0e7490]/95 text-[#cffafe]';
  if (sizeTier === 'large') return 'bg-[#047857]/95 text-[#d1fae5]';
  return 'bg-[#111c15]/85 text-[#d1d5db]';
}

export function LobbyStageSection({
  roomState,
  isHost,
  isPve,
  activeMission,
  activeMapId,
  onSelectMap,
}: LobbyStageSectionProps): JSX.Element {
  const { messages } = useI18n();
  const activeMapEntry = MAP_BY_ID[activeMapId];
  const activeMapText = messages.maps[activeMapId];

  if (isPve) {
    return (
      <section
        data-testid="pve-mission-stage-preview"
        className="border-t border-[var(--border-hairline)] pt-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="va-text-body font-bold text-[var(--ink-primary)]">
            {messages.pve.missionStageLabel}
          </h4>
          <span className="rounded-full border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
            {messages.pve.missionStageLockedBadge}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 overflow-hidden rounded-xl border-2 border-[#d4a44a]/65 bg-[var(--surface-input)] shadow-[0_4px_0_#09120c] sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div className="relative w-full">
            <ArtImage
              src={activeMapEntry.artPath}
              alt={activeMapText.name}
              aspectClassName="w-full aspect-video sm:h-full"
              fallback={
                <div
                  className="h-full w-full"
                  style={{ backgroundColor: activeMapEntry.deckHex }}
                />
              }
            />
            <span
              className={`absolute right-2 top-2 rounded-md border border-[#09120c] px-2 py-0.5 text-[10px] font-extrabold tracking-wide ${getSizeTierBadgeClass(activeMapEntry.sizeTier)}`}
            >
              {messages.mapSizeTiers[activeMapEntry.sizeTier]}
            </span>
          </div>

          <div className="flex flex-col justify-center p-3.5 sm:p-4">
            <span className="text-[11px] font-extrabold tracking-wide text-[var(--tone-warning)]">
              {!activeMission.isSideQuest
                ? messages.pve.chapterNumberShort(activeMission.chapterNumber)
                : messages.pve.sideQuestBannerLabel}
            </span>
            <div className="va-text-body mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeMapText.name}
            </div>
            <p className="va-text-sm mt-1.5 text-[var(--ink-muted)]">
              {activeMapText.featureSummary}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="border-t border-[var(--border-hairline)] pt-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="va-text-body font-bold text-[var(--ink-primary)]">
          {messages.lobby.arenaMap}
        </h4>
        <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
          {isHost
            ? `${MAP_CATALOG.length} · ${messages.mapSizeTiers[activeMapEntry.sizeTier]}`
            : messages.lobby.hostPicks}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={messages.lobby.arenaMapSelectionAria}
        className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-4"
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
              disabled={!isHost}
              onClick={(ev) => {
                onSelectMap(map.id);
                ev.currentTarget.blur();
              }}
              className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border-[2.5px] text-left transition-[border-color,background-color,transform] duration-150 disabled:cursor-default ${
                selected
                  ? 'border-[#181412] bg-gradient-to-b from-[#3b2f16] to-[#231b0d] text-[#FEF08A] shadow-[0_3.5px_0_#12100e] ring-2 ring-inset ring-[#f4c430]'
                  : 'border-[#181412] bg-[#121c16] text-[var(--ink-muted)] shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/25 hover:-translate-y-0.5 hover:text-[var(--ink-primary)] hover:ring-[#d4a44a]/65'
              }`}
            >
              <div className="relative w-full">
                <ArtImage
                  src={map.artPath}
                  alt={mapText.name}
                  aspectClassName="w-full aspect-video"
                  fallback={
                    <div className="h-full w-full" style={{ backgroundColor: map.deckHex }} />
                  }
                />
                <span
                  className={`absolute right-1.5 top-1.5 rounded-md border border-[#09120c] px-1.5 py-0.5 text-[9px] font-extrabold tracking-wide ${getSizeTierBadgeClass(map.sizeTier)}`}
                >
                  {sizeLabel}
                </span>
              </div>
              <span className="va-text-sm truncate px-2.5 py-1.5 font-bold">{mapText.name}</span>
            </button>
          );
        })}
      </div>

      <p className="va-text-sm mt-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/75 px-3 py-2 text-[var(--ink-muted)]">
        <span className="font-bold text-[var(--ink-primary)]">{activeMapText.name}: </span>
        {activeMapText.featureSummary}
      </p>

      {roomState.loadedDeck && (
        <div className="mt-3 rounded-xl border border-[var(--tone-warning)]/40 border-l-[3px] border-l-[var(--tone-warning)] bg-[var(--surface-input)]/90 px-3.5 py-2.5">
          <div className="va-text-sm font-bold text-[var(--ink-primary)]">
            {messages.lobby.deckTitle(roomState.loadedDeck.title ?? roomState.loadedDeck.deckId)}
          </div>
          <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
            {messages.lobby.deckRulesActive(roomState.loadedDeck.rules.length)}
          </p>
        </div>
      )}
    </section>
  );
}
