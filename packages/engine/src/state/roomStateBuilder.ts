import { isPveMatchMode, isSketchBrawlMode, quantize, toDeckPreview } from '@monkeys-law/shared';
import type {
  LlmStatusSummary,
  MatchAward,
  RoomConfig,
  RoomStatePayload,
} from '@monkeys-law/shared';
import { buildPackedPveState } from '../sim/snapshot.js';
import type { WorldState } from '../sim/world.js';
import type { PveDirector } from './pveDirector.js';
import type { RoomRosterManager } from './roomRoster.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import type { WishFlowManager } from './wishFlowManager.js';

export interface RoomStateBuilderSubsystems {
  readonly rules: RuleSlotManager;
  readonly roster: RoomRosterManager;
  readonly wishFlow: WishFlowManager;
  readonly pve: PveDirector;
}

export function buildMatchRoomStatePayload(
  roomId: string,
  roomCode: string,
  world: WorldState,
  config: RoomConfig,
  subsystems: RoomStateBuilderSubsystems,
  awards: readonly MatchAward[] | undefined,
  llmStatus: LlmStatusSummary,
): RoomStatePayload {
  const originalDeck = subsystems.rules.getOriginalDeck();
  const lastSummary = subsystems.wishFlow.getLastRoundSummary();
  const pveState = isPveMatchMode(config.matchMode)
    ? buildPackedPveState(world, subsystems.pve.getLobbyPveFallback(), { includeMapGraph: true })
    : undefined;
  const spectators = subsystems.roster.buildSpectatorSummaries();
  const dmSeat = isPveMatchMode(config.matchMode) ? subsystems.roster.buildDmSeatSummary() : null;

  return {
    roomCode,
    roomId,
    matchId: world.matchId,
    phase: world.phase,
    phaseTimeLeftSec: Math.max(0, quantize(world.phaseTimeLeftSec, 10)),
    round: world.round,
    totalRounds: world.totalRounds,
    hostPlayerId: subsystems.roster.getHostPlayerId(),
    config: { ...config },
    players: subsystems.roster.buildRoomPlayerSummaries(),
    activeRules: subsystems.rules.getActiveRules(),
    wishSlots: subsystems.wishFlow.getWishSlotStatuses(),
    llmStatus,
    ...(lastSummary !== undefined ? { lastRoundSummary: lastSummary } : {}),
    ...(awards !== undefined ? { awards: [...awards] } : {}),
    loadedDeck: originalDeck ? toDeckPreview(originalDeck) : null,
    ...(pveState !== undefined ? { pveState } : {}),
    ...(isSketchBrawlMode(world.matchMode) ? { sketches: [...world.sketches] } : {}),
    spectators,
    dmSeat,
  };
}
