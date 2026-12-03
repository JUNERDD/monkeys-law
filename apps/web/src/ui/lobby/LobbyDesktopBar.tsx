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
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon, FighterAvatar } from '../icons.js';
import type { LobbyActiveDrawer, LobbyModeGroup } from '../LobbyOverlay.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { LobbyDesktopMapStrip } from './LobbyDesktopMapStrip.js';
import { LobbyP2pStatusBadge } from './LobbyP2pStatusBadge.js';

export interface LobbyDesktopBarProps {
  readonly roomState: RoomStatePayload;
  readonly isHost: boolean;
  readonly isLocalSpectator?: boolean;
  readonly isLocalSolo?: boolean;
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
  isLocalSpectator = false,
  isLocalSolo = false,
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
}: LobbyDesktopBarProps): JSX.Element | null {
  const { messages } = useI18n();
  const { isCompactViewport } = useDeviceCapabilities();

  if (isCompactViewport) {
    return null;
  }

  const activeFighterDef = FIGHTER_BY_ID[activeFighterId];
  const activeFighterText = messages.fighters[activeFighterId];
  const activeDiffPreset = getDifficultyPreset(activeDifficulty);

  const fighterPickerOpen = effectiveDrawer === 'fighter';
  const missionPickerOpen = effectiveDrawer === 'mission';
  const setupOpen = effectiveDrawer === 'setup';

  return (
    <div
      data-testid="lobby-staging-banner"
      style={{
        bottom: 'calc(env(safe-area-inset-bottom, 0px) + 10px)',
        left: 'calc(env(safe-area-inset-left, 0px) + 12px)',
        right: 'calc(env(safe-area-inset-right, 0px) + 12px)',
      }}
      className="va-desktop-scale va-lobby-stage-banner pointer-events-auto fixed z-30 mx-auto flex h-[60px] max-w-[1440px] items-center justify-between gap-1.5 rounded-[16px] px-2.5 2xl:gap-2 2xl:px-3.5"
    >
      <PlaqueCornerRivets gilded />

      {/* Ornate Top Brass Crest Hairline Accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-[3px] rounded-b-full bg-gradient-to-r from-transparent via-[#F4C430]/70 to-transparent"
      />

      {/* Separated Exit Switch + Room Code Brass Plaque + Copy Switch */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          data-testid="lobby-leave-room-btn"
          onClick={(ev) => {
            ev.currentTarget.blur();
            onLeaveRoom();
          }}
          aria-label={messages.lobby.leaveRoom}
          title={messages.lobby.leaveRoom}
          className="inline-flex h-10 w-9 cursor-pointer items-center justify-center rounded-[10px] border-2 border-[#181412] bg-[#211414] text-[#d6b8b8] shadow-[0_2px_0_#12100e] ring-1 ring-inset ring-[var(--tone-danger)]/35 transition-[background-color,color] duration-150 hover:bg-[#341818] hover:text-[var(--tone-danger)]"
        >
          <ArenaIcon name="leave" size={15} />
        </button>
        <div
          className="h-6 w-[1.5px] shrink-0 rounded-full bg-gradient-to-b from-transparent via-[#d4a44a]/40 to-transparent"
          aria-hidden="true"
        />
        <div className="flex h-10 items-center rounded-[10px] border-[2px] border-[#181412] bg-[#101813] px-2 shadow-[inset_0_2px_3px_rgba(0,0,0,0.68)] ring-1 ring-inset ring-[#d4a44a]/40 2xl:px-2.5">
          <h2
            className="va-cel-ink-text-sm tabular-nums text-[15px] font-black tracking-[0.06em] text-[#F4D474] 2xl:text-[17px]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {isLocalSolo ? messages.startScreen.networkModeLocalSoloTitle : roomState.roomCode}
          </h2>
        </div>
        {!isLocalSolo && (
          <button
            type="button"
            aria-label={messages.lobby.copyInviteAria}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onCopyInvite();
            }}
            className="va-hardware-switch inline-flex h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[11px] px-2 text-[11.5px] font-extrabold hover:text-[#FEF08A] 2xl:gap-1.5 2xl:px-2.5 2xl:text-[12.5px]"
          >
            <ArenaIcon
              name={copied ? 'check' : 'copy'}
              size={14}
              className={copied ? 'text-[#5EE08D]' : 'text-[#D4A44A]'}
            />
            <span>{copied ? messages.common.copied : messages.common.copy}</span>
          </button>
        )}
        <LobbyP2pStatusBadge
          roomCode={roomState.roomCode}
          isHost={isHost}
          isLocalSolo={isLocalSolo}
        />
      </div>

      <div
        className="relative z-10 hidden h-7 w-[2px] shrink-0 rounded-full bg-gradient-to-b from-transparent via-[#d4a44a]/45 to-transparent 2xl:block"
        aria-hidden="true"
      />

      {/* Fighter Medallion Picker Trigger */}
      {!isLocalSpectator && (
        <button
          type="button"
          aria-expanded={fighterPickerOpen}
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleDrawer('fighter');
          }}
          className={`relative z-10 inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-[11px] px-1.5 2xl:px-2 ${
            fighterPickerOpen ? 'va-hardware-switch-active' : 'va-hardware-switch'
          }`}
        >
          <FighterAvatar
            color={activeFighterDef.color}
            name={activeFighterText.name}
            fighterId={activeFighterId}
            size="sm"
          />
          <div className="hidden text-left leading-tight 2xl:block">
            <div className="text-[12px] font-black text-[#FFFDF5]">{activeFighterText.name}</div>
            <div className="text-[10px] font-bold text-[#D4A44A]">
              {messages.lobby.chooseFighter}
            </div>
          </div>
        </button>
      )}

      {/* Forged Mode Toggle Track */}
      <div
        role="radiogroup"
        aria-label={messages.pve.modeAria}
        className="relative z-10 inline-flex shrink-0 items-center rounded-[11px] border-[2px] border-[#181412] bg-[#0f1712] p-0.5 shadow-[inset_0_2px_3px_rgba(0,0,0,0.65)] ring-1 ring-inset ring-[#d4a44a]/25"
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
              className={`rounded-[8px] px-2 py-1 text-[10.5px] font-black whitespace-nowrap transition-[background-color,color] duration-150 disabled:cursor-default 2xl:px-2.5 2xl:py-1.5 2xl:text-[11px] ${
                selected
                  ? 'border-[1.5px] border-[#181412] bg-gradient-to-b from-[#EE5329] to-[#C22F0F] text-[#FFFDF5] shadow-[0_2px_0_#12100e]'
                  : 'border-[1.5px] border-transparent text-[#A9C2B1] hover:text-[#FFFDF5]'
              } ${isHost ? 'cursor-pointer' : ''}`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div
        className="relative z-10 hidden h-7 w-[2px] shrink-0 rounded-full bg-gradient-to-b from-transparent via-[#d4a44a]/45 to-transparent 2xl:block"
        aria-hidden="true"
      />

      {/* Battle Stage / Campaign Mission Selector Strip */}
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

      <div
        className="relative z-10 hidden h-7 w-[2px] shrink-0 rounded-full bg-gradient-to-b from-transparent via-[#d4a44a]/45 to-transparent 2xl:block"
        aria-hidden="true"
      />

      {/* Difficulty Crest + Setup Switch + Studded Gilded START BRAWL CTA */}
      <div className="relative z-10 flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleDrawer('setup');
          }}
          style={{
            color: activeDiffPreset.badgeColor,
          }}
          title={messages.difficulties[activeDifficulty][isPve ? 'pveSummary' : 'botSummary']}
          className="va-hardware-switch hidden h-10 cursor-pointer items-center gap-1.5 rounded-[11px] px-2 text-[10.5px] font-black whitespace-nowrap xl:inline-flex 2xl:px-2.5 2xl:text-[11px]"
        >
          <span
            aria-hidden="true"
            className="h-2 w-2 rotate-45 border border-[#181412]"
            style={{ backgroundColor: activeDiffPreset.badgeColor }}
          />
          <span>{messages.difficulties[activeDifficulty].name}</span>
        </button>

        <button
          type="button"
          aria-expanded={setupOpen}
          onClick={(ev) => {
            ev.currentTarget.blur();
            onToggleDrawer('setup');
          }}
          className={`inline-flex h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-[11px] px-2 text-[11.5px] font-extrabold 2xl:gap-1.5 2xl:px-2.5 2xl:text-[12.5px] ${
            setupOpen ? 'va-hardware-switch-active' : 'va-hardware-switch'
          }`}
        >
          <ArenaIcon name="users" size={14} className="text-[#D4A44A]" />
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
            data-game-initial
            disabled={!canStart}
            onClick={(ev) => {
              ev.currentTarget.blur();
              onStartMatch();
            }}
            className="va-btn-start-brawl relative inline-flex h-11 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-[12px] px-3.5 text-[13px] font-black uppercase tracking-wide disabled:cursor-not-allowed disabled:opacity-45 2xl:gap-2 2xl:px-4.5 2xl:text-[14px]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-1.5 top-1.5 h-1 w-1 rounded-full bg-[#FEF08A]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-1.5 top-1.5 h-1 w-1 rounded-full bg-[#FEF08A]"
            />
            <ArenaIcon name="play" size={15} className="text-[#FEF08A]" />
            <span className="va-cel-ink-text-sm">{startButtonLabel}</span>
          </button>
        ) : (
          <span className="va-text-sm whitespace-nowrap px-1 font-bold text-[var(--ink-muted)]">
            {messages.lobby.waitingForHost}
          </span>
        )}
      </div>
    </div>
  );
}
