import {
  DEFAULT_CAMPAIGN_MISSION_ID,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  MIN_COMBATANTS,
  getCampaignMission,
  isPveMatchMode,
  normalizeCampaignMissionId,
  normalizeDifficultyLevel,
  normalizeMapId,
} from '@monkeys-law/shared';
import type {
  CampaignMissionDef,
  CampaignMissionId,
  DifficultyLevel,
  MapId,
  MatchMode,
  RoomStatePayload,
} from '@monkeys-law/shared';
import type { TranslationMessages } from '../../i18n/index.js';

export type LobbyModeGroup = 'pvp' | 'sketch_brawl' | 'pve_campaign' | 'pve_side_quest';
export type LobbyActiveDrawer = 'none' | 'setup' | 'fighter' | 'mission';

export interface LobbyModeOption {
  readonly id: LobbyModeGroup;
  readonly label: string;
}

export interface LobbyRoomView {
  readonly isPve: boolean;
  readonly hasDeck: boolean;
  readonly humanCount: number;
  readonly modeGroup: LobbyModeGroup;
  readonly modeOptions: readonly LobbyModeOption[];
  readonly activeModeLabel: string;
  readonly activeDifficulty: DifficultyLevel;
  readonly activeMissionId: CampaignMissionId;
  readonly activeMission: CampaignMissionDef;
  readonly activeMapId: MapId;
  readonly canStart: boolean;
}

export function resolveLobbyModeGroup(matchMode: MatchMode): LobbyModeGroup {
  if (matchMode === 'sketch_brawl') return 'sketch_brawl';
  if (matchMode === 'pve_campaign') return 'pve_campaign';
  if (matchMode === 'pve_side_quest') return 'pve_side_quest';
  return 'pvp';
}

/**
 * Computes whether the current lobby configuration satisfies start requirements.
 * Mirrors Phase 1 engine rules so a pure spectator host can start with 0 human combatants:
 * - PvE modes require `>= 1` connected hero combatant (human or external AI agent).
 * - PvP modes require `>= MIN_COMBATANTS` (2) effective combatants (or `autoFillBots`).
 */
export function canStartLobbyMatch(roomState: RoomStatePayload): boolean {
  const combatants = roomState.players.filter(
    (p) => (p.participantRole ?? 'combatant') === 'combatant',
  );
  if (isPveMatchMode(roomState.config.matchMode)) {
    const heroCombatantCount = combatants.filter(
      (p) => p.connected && (!p.isBot || p.isAgent === true),
    ).length;
    return heroCombatantCount >= 1;
  }
  const effectiveCombatants = roomState.config.autoFillBots
    ? Math.max(combatants.length, roomState.config.botFillCount)
    : combatants.length;
  return effectiveCombatants >= MIN_COMBATANTS;
}

export function deriveLobbyRoomView(
  roomState: RoomStatePayload,
  messages: TranslationMessages,
): LobbyRoomView {
  const isPve = isPveMatchMode(roomState.config.matchMode);
  const hasDeck = Boolean(roomState.loadedDeck || roomState.config.deckId);
  const humanCount = roomState.players.filter((p) => !p.isBot && !p.isAgent && p.connected).length;
  const modeGroup = resolveLobbyModeGroup(roomState.config.matchMode);
  const activeMissionId = normalizeCampaignMissionId(
    roomState.config.campaignMissionId ?? DEFAULT_CAMPAIGN_MISSION_ID,
  );
  const activeMission = getCampaignMission(activeMissionId);
  const activeMapId = normalizeMapId(
    isPve ? activeMission.mapId : (roomState.config.mapId ?? DEFAULT_MAP_ID),
  );
  const activeDifficulty = normalizeDifficultyLevel(
    roomState.config.difficulty ?? DEFAULT_DIFFICULTY,
  );
  const modeOptions: readonly LobbyModeOption[] = [
    { id: 'pvp', label: messages.pve.modePvp },
    { id: 'sketch_brawl', label: messages.pve.modeSketchBrawl },
    { id: 'pve_campaign', label: messages.pve.modeCoopStory },
    { id: 'pve_side_quest', label: messages.pve.modeSideQuests },
  ];
  const activeModeLabel =
    modeOptions.find((opt) => opt.id === modeGroup)?.label ?? messages.pve.modePvp;

  return {
    isPve,
    hasDeck,
    humanCount,
    modeGroup,
    modeOptions,
    activeModeLabel,
    activeDifficulty,
    activeMissionId,
    activeMission,
    activeMapId,
    canStart: canStartLobbyMatch(roomState),
  };
}
