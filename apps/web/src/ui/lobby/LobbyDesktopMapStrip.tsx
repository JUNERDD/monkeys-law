import { EASTER_EGG_IDS, ENEMY_ARCHETYPES, MAP_BY_ID, MAP_CATALOG } from '@monkeys-law/shared';
import type { CampaignMissionDef, MapId } from '@monkeys-law/shared';
import { useCallback, useRef } from 'react';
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
  const stripRef = useRef<HTMLDivElement | null>(null);
  const activeMissionBoss = ENEMY_ARCHETYPES[activeMission.bossId];
  const activeMapEntry = MAP_BY_ID[activeMapId];
  const activeMapText = messages.maps[activeMapId];

  const scrollStrip = useCallback((deltaX: number) => {
    const el = stripRef.current;
    if (!el) return;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: deltaX, behavior: 'smooth' });
    } else {
      el.scrollLeft += deltaX;
    }
  }, []);

  if (isPve) {
    const secretsFullLabel = messages.pve.codexSecretsCount(
      discoveredSecretsCount,
      EASTER_EGG_IDS.length,
    );
    return (
      <div className="relative z-10 flex min-w-[200px] flex-1 items-center gap-1.5 overflow-hidden">
        <button
          type="button"
          data-testid="lobby-mission-picker-btn"
          aria-expanded={missionPickerOpen}
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleMissionPicker();
          }}
          className={`inline-flex h-10 min-w-[164px] flex-1 cursor-pointer items-center gap-2 rounded-[11px] px-2 text-left 2xl:gap-2.5 2xl:px-2.5 ${
            missionPickerOpen ? 'va-hardware-switch-active' : 'va-hardware-switch'
          }`}
        >
          <ArtImage
            src={activeMissionBoss.portraitPath}
            alt={pickBilingualText(activeMission.title, activeMission.titleZh, locale)}
            aspectClassName="h-7 w-7 shrink-0 aspect-square rounded-[6px]"
            className="border-[2px] border-[#181412] bg-[var(--bg-stage)]"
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
            <div className="truncate text-[12px] font-black text-[#FFFDF5]">
              {!activeMission.isSideQuest
                ? `${messages.pve.chapterNumberShort(activeMission.chapterNumber)} · `
                : ''}
              {pickBilingualText(activeMission.title, activeMission.titleZh, locale)}
            </div>
            <div className="truncate text-[10px] font-bold text-[#C8B288]">
              {activeMapText.name} · {messages.mapSizeTiers[activeMapEntry.sizeTier]} ·{' '}
              {messages.pve.soloReadyHint}
            </div>
          </div>
          <ArenaIcon name="chevronRight" size={14} className="shrink-0 text-[#F4C430]" />
        </button>

        {onOpenCodex && (
          <button
            type="button"
            title={secretsFullLabel}
            aria-label={secretsFullLabel}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onOpenCodex();
            }}
            className="va-hardware-switch-active inline-flex h-10 shrink-0 cursor-pointer items-center gap-1 rounded-[11px] px-2 text-[11.5px] font-extrabold 2xl:gap-1.5 2xl:px-2.5 2xl:text-[12.5px]"
          >
            <ArenaIcon name="star" size={14} className="text-[#F4C430]" />
            <span className="tabular-nums 2xl:hidden">
              {discoveredSecretsCount}/{EASTER_EGG_IDS.length}
            </span>
            <span className="hidden 2xl:inline">{secretsFullLabel}</span>
          </button>
        )}
      </div>
    );
  }

  const scrollLeftLabel = pickBilingualText('Scroll stages left', '向左滚动舞台', locale);
  const scrollRightLabel = pickBilingualText('Scroll stages right', '向右滚动舞台', locale);

  return (
    <div className="relative z-10 flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
      <button
        type="button"
        data-testid="lobby-map-scroll-left"
        aria-label={scrollLeftLabel}
        title={scrollLeftLabel}
        onClick={(ev) => {
          scrollStrip(-220);
          ev.currentTarget.blur();
        }}
        className="va-hardware-switch inline-flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#F4C430]"
      >
        <ArenaIcon name="chevronRight" size={14} className="rotate-180" />
      </button>

      <div
        ref={stripRef}
        role="radiogroup"
        aria-label={messages.lobby.arenaMap}
        className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto px-0.5 py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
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
              className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-[10px] border-[2px] px-2 transition-[transform,border-color,background-color,color] duration-150 disabled:cursor-default ${
                selected
                  ? 'border-[#181412] bg-gradient-to-b from-[#3d3017] to-[#241c0d] text-[#FEF08A] shadow-[0_2.5px_0_#12100e] ring-2 ring-inset ring-[#F4C430]'
                  : 'border-[#181412] bg-[#121c16] text-[#C8D8CE] shadow-[0_2px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/25 hover:bg-[#1a2820] hover:text-[#FFFDF5] hover:ring-[#d4a44a]/65'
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
              <span className="text-[12px] font-black">{mapText.shortName}</span>
              {map.sizeTier !== 'standard' && (
                <span className="rounded border border-[#181412] bg-[#101813] px-1 py-0.5 text-[9px] font-extrabold text-[#F4C430]">
                  {sizeLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <button
        type="button"
        data-testid="lobby-map-scroll-right"
        aria-label={scrollRightLabel}
        title={scrollRightLabel}
        onClick={(ev) => {
          scrollStrip(220);
          ev.currentTarget.blur();
        }}
        className="va-hardware-switch inline-flex h-8 w-7 shrink-0 cursor-pointer items-center justify-center rounded-[8px] text-[#F4C430]"
      >
        <ArenaIcon name="chevronRight" size={14} />
      </button>
    </div>
  );
}
