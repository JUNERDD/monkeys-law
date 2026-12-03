import { MAX_PLAYERS, getDifficultyPreset, isP2pRoomCode } from '@monkeys-law/shared';
import type { DifficultyLevel, RoomStatePayload } from '@monkeys-law/shared';
import { useRef } from 'react';
import type { JSX, KeyboardEvent } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';
import { Keycap } from '../primitives.js';
import { useClipboardCopy } from '../shared/timeoutRegistry.js';
import { LobbyP2pStatusBadge } from './LobbyP2pStatusBadge.js';
import type { LobbyModeGroup } from './lobbyRoomView.js';

export type SettingsSectionId = 'stage' | 'rules' | 'ai' | 'preferences' | 'controls';

export interface SettingsSectionMeta {
  readonly id: SettingsSectionId;
  readonly icon: ArenaIconName;
}

export const SETTINGS_SECTIONS: readonly SettingsSectionMeta[] = [
  { id: 'stage', icon: 'map' },
  { id: 'rules', icon: 'shield' },
  { id: 'ai', icon: 'spark' },
  { id: 'preferences', icon: 'eye' },
  { id: 'controls', icon: 'keyboard' },
] as const;

export function getSettingsTabId(idPrefix: string, sectionId: SettingsSectionId): string {
  return `${idPrefix}-tab-${sectionId}`;
}

export function getSettingsPanelId(idPrefix: string, sectionId: SettingsSectionId): string {
  return `${idPrefix}-panel-${sectionId}`;
}

export interface LobbySettingsSidebarProps {
  readonly titleId: string;
  readonly idPrefix: string;
  readonly roomState: RoomStatePayload;
  readonly isHost?: boolean;
  readonly isLocalSolo?: boolean;
  readonly modeGroup: LobbyModeGroup;
  readonly activeModeLabel: string;
  readonly activeDifficulty: DifficultyLevel;
  readonly activeSection: SettingsSectionId;
  readonly onSelectSection: (section: SettingsSectionId) => void;
}

export function resolveNextSettingsSection(
  current: SettingsSectionId,
  key: string,
): SettingsSectionId | null {
  const idx = SETTINGS_SECTIONS.findIndex((s) => s.id === current);
  if (idx < 0) return null;
  if (key === 'ArrowDown' || key === 'ArrowRight') {
    return SETTINGS_SECTIONS[(idx + 1) % SETTINGS_SECTIONS.length]!.id;
  }
  if (key === 'ArrowUp' || key === 'ArrowLeft') {
    return SETTINGS_SECTIONS[(idx - 1 + SETTINGS_SECTIONS.length) % SETTINGS_SECTIONS.length]!.id;
  }
  if (key === 'Home') {
    return SETTINGS_SECTIONS[0]!.id;
  }
  if (key === 'End') {
    return SETTINGS_SECTIONS[SETTINGS_SECTIONS.length - 1]!.id;
  }
  return null;
}

export function LobbySettingsSidebar({
  titleId,
  idPrefix,
  roomState,
  isHost = false,
  isLocalSolo = false,
  modeGroup,
  activeModeLabel,
  activeDifficulty,
  activeSection,
  onSelectSection,
}: LobbySettingsSidebarProps): JSX.Element {
  const { messages } = useI18n();
  const diffPreset = getDifficultyPreset(activeDifficulty);
  const tabRefs = useRef<Partial<Record<SettingsSectionId, HTMLButtonElement | null>>>({});
  const { copied: codeCopied, copy: copyRoomCode } = useClipboardCopy(1600);
  const isP2pRoom = !isLocalSolo && isP2pRoomCode(roomState.roomCode);

  const aiDotClass =
    roomState.llmStatus.llmMode === 'byok'
      ? 'bg-[var(--tone-success)]'
      : roomState.llmStatus.llmMode === 'platform_free'
        ? 'bg-[var(--tone-info)]'
        : 'bg-[var(--tone-warning)]';

  const handleTabKeyDown = (ev: KeyboardEvent<HTMLButtonElement>, currentId: SettingsSectionId) => {
    const nextSection = resolveNextSettingsSection(currentId, ev.key);
    if (!nextSection) return;
    ev.preventDefault();
    onSelectSection(nextSection);
    tabRefs.current[nextSection]?.focus();
  };

  return (
    <div
      data-testid="lobby-settings-sidebar"
      className="flex shrink-0 flex-col border-b-2 border-[#181412] bg-[#101a14] md:w-[268px] md:border-b-0 md:border-r-2"
    >
      <div className="va-cel-modal-header flex shrink-0 flex-col justify-center border-b-2 border-[#181412] px-4 py-3.5 md:min-h-[88px] md:px-4 md:py-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="va-text-heading whitespace-nowrap text-[var(--ink-primary)]">
            {messages.lobby.matchSetup}
          </h2>
          <span className="shrink-0 rounded-[6px] border-[1.5px] border-[#181412] bg-[#241b0c] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[#f4c430] shadow-[0_1.5px_0_#12100e]">
            {isLocalSolo
              ? messages.startScreen.networkModeLocalSoloTitle
              : messages.settings.roomCodeBadge(roomState.roomCode)}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <span
            data-mode-group={modeGroup}
            className="truncate rounded-[6px] border-[1.5px] border-[#181412] bg-[#3a1a12] px-2 py-0.5 text-[11px] font-extrabold text-[#ff9a80] shadow-[0_1.5px_0_#12100e]"
          >
            {activeModeLabel}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#15221a] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--ink-muted)] shadow-[0_1.5px_0_#12100e]">
            <ArenaIcon name="users" size={11} />
            <span>
              {roomState.players.length}/{MAX_PLAYERS}
            </span>
          </span>
          <span
            style={{ color: diffPreset.badgeColor }}
            className="shrink-0 rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-2 py-0.5 text-[11px] font-extrabold shadow-[0_1.5px_0_#12100e]"
          >
            {messages.difficulties[activeDifficulty].name}
          </span>
        </div>

        {isP2pRoom && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <LobbyP2pStatusBadge
              roomCode={roomState.roomCode}
              isHost={isHost}
              isLocalSolo={isLocalSolo}
              compact
              showBreakdown
            />
            <button
              type="button"
              data-testid="lobby-copy-p2p-code-btn"
              aria-label={messages.p2pHost.copyRoomCodeAria}
              onClick={(ev) => {
                ev.currentTarget.blur();
                void copyRoomCode(roomState.roomCode);
              }}
              className="va-hardware-switch inline-flex h-8 cursor-pointer items-center gap-1 rounded-[8px] px-2 text-[10.5px] font-extrabold"
            >
              <ArenaIcon
                name={codeCopied ? 'check' : 'copy'}
                size={12}
                className={codeCopied ? 'text-[#5EE08D]' : 'text-[#D4A44A]'}
              />
              <span>
                {codeCopied ? messages.p2pHost.roomCodeCopied : messages.p2pHost.copyRoomCode}
              </span>
            </button>
          </div>
        )}
      </div>

      <nav aria-label={messages.settings.navAria} className="min-h-0 md:flex-1">
        <div
          role="tablist"
          aria-orientation="vertical"
          className="va-scrollbar flex gap-1.5 overflow-x-auto px-3 py-2.5 md:h-full md:flex-col md:overflow-x-visible md:overflow-y-auto md:px-3 md:py-3"
        >
          {SETTINGS_SECTIONS.map((section) => {
            const selected = activeSection === section.id;
            const sectionCopy = messages.settings.sections[section.id];
            return (
              <button
                key={section.id}
                ref={(el) => {
                  tabRefs.current[section.id] = el;
                }}
                id={getSettingsTabId(idPrefix, section.id)}
                type="button"
                role="tab"
                aria-selected={selected}
                aria-controls={selected ? getSettingsPanelId(idPrefix, section.id) : undefined}
                tabIndex={selected ? 0 : -1}
                data-settings-tab={section.id}
                onKeyDown={(ev) => handleTabKeyDown(ev, section.id)}
                onClick={(ev) => {
                  onSelectSection(section.id);
                  ev.currentTarget.blur();
                }}
                className={`group relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-[13px] font-extrabold whitespace-nowrap transition-[background-color,border-color,color] duration-150 md:w-full md:py-2.5 ${
                  selected
                    ? 'border-[#181412] bg-gradient-to-b from-[#2b3f31] to-[#1b2b21] text-[#fffdf5] shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/55'
                    : 'border-transparent bg-transparent text-[var(--ink-muted)] hover:border-[#181412]/70 hover:bg-[#16241b] hover:text-[var(--ink-primary)]'
                }`}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    className="hidden h-5 w-[3px] shrink-0 rounded-sm bg-[#f4c430] md:block"
                  />
                )}
                <ArenaIcon
                  name={section.icon}
                  size={16}
                  className={`shrink-0 ${
                    selected
                      ? 'text-[#f4c430]'
                      : 'text-[var(--ink-subtle)] group-hover:text-[#d4a44a]'
                  }`}
                />
                <span className="flex-1 truncate">{sectionCopy.label}</span>
                {section.id === 'ai' && (
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-full border border-[#181412] ${aiDotClass}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="hidden shrink-0 items-center justify-center gap-1.5 border-t-2 border-[#181412] bg-[#0c140f] px-3.5 py-2.5 text-[11px] font-bold text-[var(--ink-muted)] md:flex">
        <Keycap>Tab</Keycap>
        <span>{messages.settings.shortcutNavigateLabel}</span>
        <span aria-hidden="true" className="text-[#d4a44a]/65">
          ·
        </span>
        <Keycap>Esc</Keycap>
        <span>{messages.settings.shortcutCloseLabel}</span>
      </div>
    </div>
  );
}
