import { MAX_PLAYERS, getDifficultyPreset } from '@monkeys-law/shared';
import type { DifficultyLevel, RoomStatePayload } from '@monkeys-law/shared';
import { useRef } from 'react';
import type { JSX, KeyboardEvent } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';
import type { LobbyModeGroup } from './lobbyRoomView.js';
import { Keycap } from '../primitives.js';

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
  modeGroup,
  activeModeLabel,
  activeDifficulty,
  activeSection,
  onSelectSection,
}: LobbySettingsSidebarProps): JSX.Element {
  const { messages } = useI18n();
  const diffPreset = getDifficultyPreset(activeDifficulty);
  const tabRefs = useRef<Partial<Record<SettingsSectionId, HTMLButtonElement | null>>>({});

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
      className="flex shrink-0 flex-col border-b border-[var(--border-hairline)] bg-[var(--surface-input)]/85 md:w-[268px] md:border-b-0 md:border-r"
    >
      <div className="flex shrink-0 flex-col justify-center border-b border-[var(--border-hairline)] px-4 py-3.5 md:h-[88px] md:px-4 md:py-0">
        <div className="flex items-center justify-between gap-2">
          <h2 id={titleId} className="va-text-heading whitespace-nowrap text-[var(--ink-primary)]">
            {messages.lobby.matchSetup}
          </h2>
          <span className="shrink-0 rounded-full border border-[var(--border-strong)] bg-[var(--surface-panel)] px-2 py-0.5 text-[11px] font-extrabold tabular-nums text-[var(--ink-primary)]">
            {messages.settings.roomCodeBadge(roomState.roomCode)}
          </span>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <span
            data-mode-group={modeGroup}
            className="truncate rounded-full border border-[var(--accent-bright)]/45 bg-[var(--accent-primary)]/18 px-2 py-0.5 text-[11px] font-extrabold text-[var(--accent-text)]"
          >
            {activeModeLabel}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-2 py-0.5 text-[11px] font-bold tabular-nums text-[var(--ink-muted)]">
            <ArenaIcon name="users" size={11} />
            <span>
              {roomState.players.length}/{MAX_PLAYERS}
            </span>
          </span>
          <span
            style={{
              borderColor: `${diffPreset.badgeColor}70`,
              color: diffPreset.badgeColor,
            }}
            className="shrink-0 rounded-full border bg-[var(--surface-panel)] px-2 py-0.5 text-[11px] font-extrabold"
          >
            {messages.difficulties[activeDifficulty].name}
          </span>
        </div>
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
                className={`group relative flex shrink-0 cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 text-left text-[13px] font-bold whitespace-nowrap transition-[background-color,border-color,color] duration-150 md:w-full md:py-2.5 ${
                  selected
                    ? 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] shadow-[0_2px_0_#09120c]'
                    : 'border-transparent bg-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
                }`}
              >
                {selected && (
                  <span
                    aria-hidden="true"
                    className="hidden h-5 w-[3px] shrink-0 rounded-full bg-[var(--accent-primary)] md:block"
                  />
                )}
                <ArenaIcon
                  name={section.icon}
                  size={16}
                  className={`shrink-0 ${
                    selected
                      ? 'text-[var(--accent-text)]'
                      : 'text-[var(--ink-subtle)] group-hover:text-[var(--ink-muted)]'
                  }`}
                />
                <span className="flex-1 truncate">{sectionCopy.label}</span>
                {section.id === 'ai' && (
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 shrink-0 rounded-full ${aiDotClass}`}
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <div className="hidden shrink-0 items-center justify-center gap-1.5 border-t border-[var(--border-hairline)] bg-[var(--surface-input)] px-3.5 py-2.5 text-[11px] font-semibold text-[var(--ink-muted)] md:flex">
        <Keycap>Tab</Keycap>
        <span>{messages.settings.shortcutNavigateLabel}</span>
        <span aria-hidden="true" className="text-[var(--border-strong)]">
          ·
        </span>
        <Keycap>Esc</Keycap>
        <span>{messages.settings.shortcutCloseLabel}</span>
      </div>
    </div>
  );
}
