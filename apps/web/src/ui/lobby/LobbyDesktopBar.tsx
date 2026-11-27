import { FIGHTER_BY_ID, MAX_PLAYERS, getDifficultyPreset } from '@monkeys-law/shared';
import type {
  CampaignMissionDef,
  DifficultyLevel,
  FighterId,
  MapId,
  RoomStatePayload,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import type { LobbyActiveDrawer, LobbyModeGroup } from '../LobbyOverlay.js';
import { LobbyDesktopMapStrip } from './LobbyDesktopMapStrip.js';

export interface LobbyDesktopBarProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly isPve: boolean;
  readonly canStart: boolean;
  readonly hasDeck: boolean;
  readonly copied: boolean;
  readonly effectiveDrawer: LobbyActiveDrawer;
  readonly modeGroup: LobbyModeGroup;
  readonly modeOptions: readonly { readonly id: LobbyModeGroup; readonly label: string }[];
  readonly activeFighterId: FighterId;
  readonly activeMission: CampaignMissionDef;
  readonly activeMapId: MapId;
  readonly activeDifficulty: DifficultyLevel;
  readonly discoveredSecretsCount: number;
  readonly startButtonLabel: string;
  readonly onCopyInvite: () => void;
  readonly onLeaveRoom: () => void;
  readonly onToggleDrawer: (target: Exclude<LobbyActiveDrawer, 'none'>) => void;
  readonly onSelectModeGroup: (group: LobbyModeGroup) => void;
  readonly onSelectMap: (mapId: MapId) => void;
  readonly onOpenCodex?: () => void;
  readonly onStartMatch: () => void;
}

export function LobbyDesktopBar({
  roomState,
  isHost,
  isPve,
  canStart,
  hasDeck,
  copied,
  effectiveDrawer,
  modeGroup,
  modeOptions,
  activeFighterId,
  activeMission,
  activeMapId,
  activeDifficulty,
  discoveredSecretsCount,
  startButtonLabel,
  onCopyInvite,
  onLeaveRoom,
  onToggleDrawer,
  onSelectModeGroup,
  onSelectMap,
  onOpenCodex,
  onStartMatch,
}: LobbyDesktopBarProps): JSX.Element {
  const { messages } = useI18n();
  const activeFighterDef = FIGHTER_BY_ID[activeFighterId];
  const activeFighterText = messages.fighters[activeFighterId];
  const activeDiffPreset = getDifficultyPreset(activeDifficulty);

  const fighterPickerOpen = effectiveDrawer === 'fighter';
  const missionPickerOpen = effectiveDrawer === 'mission';
  const setupOpen = effectiveDrawer === 'setup';

  return (
    <div className="va-medieval-panel pointer-events-auto fixed inset-x-3 bottom-2.5 z-30 mx-auto hidden h-14 max-w-[1440px] items-center justify-between gap-2 rounded-2xl border border-[#d4a44a]/60 bg-[var(--surface-panel-glass)] px-3 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] md:flex">
      <div className="flex shrink-0 items-center gap-1.5">
        <h2 className="va-text-heading tabular-nums tracking-wide text-[var(--ink-primary)]">
          {roomState.roomCode}
        </h2>
        <button
          type="button"
          onClick={(ev) => {
            ev.currentTarget.blur();
            onCopyInvite();
          }}
          className="va-text-sm inline-flex h-9 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color,color] duration-150 hover:border-[var(--tone-info)] hover:text-[var(--tone-info)]"
        >
          <ArenaIcon name={copied ? 'check' : 'copy'} size={15} />
          <span>{copied ? messages.common.copied : messages.common.copy}</span>
        </button>
        <button
          type="button"
          onClick={(ev) => {
            ev.currentTarget.blur();
            onLeaveRoom();
          }}
          aria-label={messages.lobby.leaveRoom}
          title={messages.lobby.leaveRoom}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] transition-[border-color,color] duration-150 hover:border-[var(--tone-danger)] hover:text-[var(--tone-danger)]"
        >
          <ArenaIcon name="leave" size={16} />
        </button>
      </div>

      <div className="h-7 w-px shrink-0 bg-[var(--border-hairline)]" aria-hidden="true" />

      <button
        type="button"
        aria-expanded={fighterPickerOpen}
        onClick={(ev) => {
          ev.currentTarget.blur();
          onToggleDrawer('fighter');
        }}
        className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl border px-2 transition-[border-color,background-color] duration-150 ${
          fighterPickerOpen
            ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] ring-1 ring-[var(--accent-bright)]'
            : 'border-[var(--border-strong)] bg-[var(--surface-input)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)]'
        }`}
      >
        <FighterAvatar
          color={activeFighterDef.color}
          name={activeFighterText.name}
          fighterId={activeFighterId}
          size="sm"
        />
        <div className="hidden text-left leading-tight 2xl:block">
          <div className="text-[12px] font-extrabold text-[var(--ink-primary)]">
            {activeFighterText.name}
          </div>
          <div className="text-[10px] font-semibold text-[var(--ink-muted)]">
            {messages.lobby.chooseFighter}
          </div>
        </div>
      </button>

      <div
        role="radiogroup"
        aria-label={messages.pve.modeAria}
        className="inline-flex shrink-0 items-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-0.5"
      >
        {modeOptions.map((opt) => {
          const selected = modeGroup === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={!isHost}
              onClick={(ev) => {
                onSelectModeGroup(opt.id);
                ev.currentTarget.blur();
              }}
              className={`rounded-lg px-2 py-1.5 text-[11px] font-extrabold whitespace-nowrap transition-[background-color,color] duration-150 disabled:cursor-default ${
                selected
                  ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-sm'
                  : 'text-[var(--ink-muted)] hover:text-[var(--ink-primary)]'
              } ${isHost ? 'cursor-pointer' : ''}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="h-7 w-px shrink-0 bg-[var(--border-hairline)]" aria-hidden="true" />

      <LobbyDesktopMapStrip
        isHost={isHost}
        isPve={isPve}
        missionPickerOpen={missionPickerOpen}
        activeMission={activeMission}
        activeMapId={activeMapId}
        discoveredSecretsCount={discoveredSecretsCount}
        onToggleMissionPicker={() => onToggleDrawer('mission')}
        onSelectMap={onSelectMap}
        {...(onOpenCodex ? { onOpenCodex } : {})}
      />

      <div className="h-7 w-px shrink-0 bg-[var(--border-hairline)]" aria-hidden="true" />

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleDrawer('setup');
          }}
          style={{
            borderColor: activeDiffPreset.badgeColor,
            color: activeDiffPreset.badgeColor,
          }}
          title={messages.pve.difficultyTooltip(
            messages.difficulties[activeDifficulty].botSummary,
            messages.difficulties[activeDifficulty].pveSummary,
          )}
          className="hidden h-9 cursor-pointer items-center rounded-xl border bg-[var(--surface-input)] px-2.5 text-[11px] font-extrabold whitespace-nowrap xl:inline-flex"
        >
          {messages.difficulties[activeDifficulty].name}
        </button>

        <button
          type="button"
          aria-expanded={setupOpen}
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleDrawer('setup');
          }}
          className={`va-text-sm inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border px-2.5 font-bold transition-[border-color,background-color] duration-150 ${
            setupOpen
              ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] text-[var(--ink-primary)]'
              : 'border-[var(--border-strong)] bg-[var(--surface-input)] text-[var(--ink-primary)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)]'
          }`}
        >
          <ArenaIcon name="users" size={15} />
          <span className="tabular-nums">
            {messages.lobby.setupCount(roomState.players.length, MAX_PLAYERS)}
          </span>
          {hasDeck && <ArenaIcon name="vault" size={14} className="text-[var(--tone-warning)]" />}
          {roomState.llmStatus.hasHostKey && (
            <ArenaIcon name="key" size={14} className="text-[var(--tone-success)]" />
          )}
        </button>

        {isHost ? (
          <button
            type="button"
            disabled={!canStart}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onStartMatch();
            }}
            className="va-text-body inline-flex h-10 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[var(--accent-primary)] px-4 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color,opacity] duration-200 hover:bg-[var(--accent-hover)] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon name="play" size={15} />
            <span>{startButtonLabel}</span>
          </button>
        ) : (
          <span className="va-text-sm whitespace-nowrap px-1 font-semibold text-[var(--ink-muted)]">
            {messages.lobby.waitingForHost}
          </span>
        )}
      </div>
    </div>
  );
}
