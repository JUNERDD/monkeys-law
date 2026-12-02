import {
  computeFighterMaxArmorHp,
  getFighterDef,
  isPveMatchMode,
  type GamePhase,
  type PackedPlayer,
  type PackedPveState,
  type RoomPlayerSummary,
  type RoomStatePayload,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import { hasPackedPveStateChanged, sameFields, sameStringArray } from './pveSnapshotDiff.js';
import { reconcileSketchHudArena, reconcileSketchHudPlayers } from './sketchHudReconcile.js';

export { hasPackedPveStateChanged, sameStringArray };

const INTERMISSION_PHASES = new Set<GamePhase>([
  'WORLD_MAP',
  'PVE_TOWN',
  'PVE_CROSSROADS',
  'STORY_BRIEFING',
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
  'CHAPTER_COMPLETE',
  'MATCH_AWARDS',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
]);

const PLAYER_K1 = ['name', 'color', 'fighterId', 'isBot', 'isHost'] as const;
const PLAYER_K2 = ['connected', 'score', 'lifecycle'] as const;

function pickPackedSummary(s: RoomPlayerSummary) {
  const { id, name, color, fighterId, isBot, isHost, connected, score, lifecycle } = s;
  return { id, name, color, fighterId, isBot, isHost, connected, score, lifecycle };
}

function synthesizePackedPlayer(
  summary: RoomPlayerSummary,
  defaultStocks: number,
  isPve: boolean,
): PackedPlayer {
  const pvpMaxArmor = isPve ? 0 : computeFighterMaxArmorHp(getFighterDef(summary.fighterId).weight);
  return {
    ...pickPackedSummary(summary),
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    damagePct: 0,
    stocks: summary.lifecycle === 'ALIVE' ? defaultStocks : 0,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
    ...(isPve
      ? { team: 'heroes' as const, role: 'hero' as const }
      : { armorHp: pvpMaxArmor, maxArmorHp: pvpMaxArmor, armorBroken: false }),
  };
}

function reconcilePlayersWithRoomState(
  prev: ServerSnapshot,
  state: RoomStatePayload,
): PackedPlayer[] {
  const prevPlayers = prev.players;
  const isPve = state.pveState !== undefined || isPveMatchMode(state.config.matchMode);
  const sameWave =
    state.pveState &&
    prev.pveState?.missionId === state.pveState.missionId &&
    prev.pveState.waveIndex === state.pveState.waveIndex;
  const prevHeroById = new Map<string, PackedPlayer>();
  const preservedNonHeroes: PackedPlayer[] = [];
  for (const p of prevPlayers) {
    if (p.team === 'enemies' || p.team === 'neutral') {
      if (sameWave) preservedNonHeroes.push(p);
    } else {
      prevHeroById.set(p.id, p);
    }
  }
  const nextPlayers: PackedPlayer[] = state.players.map((s) => {
    const e = prevHeroById.get(s.id);
    if (!e) return synthesizePackedPlayer(s, state.config.stocks, isPve);
    if (sameFields(e, s, PLAYER_K1) && sameFields(e, s, PLAYER_K2)) return e;
    const armorReset =
      !isPve && e.fighterId !== s.fighterId
        ? (() => {
            const maxArmorHp = computeFighterMaxArmorHp(getFighterDef(s.fighterId).weight);
            return { armorHp: maxArmorHp, maxArmorHp, armorBroken: false };
          })()
        : undefined;
    return { ...e, ...pickPackedSummary(s), ...armorReset };
  });
  if (preservedNonHeroes.length > 0) nextPlayers.push(...preservedNonHeroes);
  return nextPlayers.length === prevPlayers.length &&
    nextPlayers.every((p, idx) => p === prevPlayers[idx])
    ? prevPlayers
    : nextPlayers;
}

/** Reconciles stale/backpressured `hudSnapshot` against reliable `ROOM_STATE`. */
export function reconcileHudSnapshotWithRoomState(
  prev: ServerSnapshot | null,
  state: RoomStatePayload,
): ServerSnapshot | null {
  if (!prev) return null;
  const arena = reconcileSketchHudArena(
    prev.arena,
    state.config.mapId,
    state.config.matchMode,
    state.phase,
  );
  const basePlayers = reconcilePlayersWithRoomState(prev, state);
  const players = reconcileSketchHudPlayers(basePlayers, state.config.matchMode);
  const changed =
    prev.phase !== state.phase ||
    prev.round !== state.round ||
    prev.totalRounds !== state.totalRounds ||
    arena !== prev.arena ||
    players !== prev.players ||
    hasPackedPveStateChanged(prev.pveState, state.pveState, {
      includeDialogue: state.phase === 'STORY_BRIEFING',
      includeCombatCounters: false,
    }) ||
    (INTERMISSION_PHASES.has(state.phase) &&
      Math.abs(prev.phaseTimeLeftSec - state.phaseTimeLeftSec) > 0.25);
  if (!changed) return prev;

  const { pveState: _omitted, ...rest } = prev;
  return {
    ...rest,
    arena,
    players,
    phase: state.phase,
    phaseTimeLeftSec: state.phaseTimeLeftSec,
    round: state.round,
    totalRounds: state.totalRounds,
    ...(state.pveState !== undefined ? { pveState: state.pveState } : {}),
  };
}

/** Resolves authoritative PvE state, preserving `ROOM_STATE` briefing dialogue when stripped from snapshots. */
export function resolveActivePveState(
  hudSnapshot: ServerSnapshot | null,
  roomState: RoomStatePayload | null,
): PackedPveState | null {
  const hudPve = hudSnapshot?.pveState;
  const roomPve = roomState?.pveState;
  if (!hudPve) return roomPve ?? null;
  if (
    roomState?.phase !== 'STORY_BRIEFING' ||
    !roomPve ||
    roomPve.missionId !== hudPve.missionId ||
    hudPve.dialogueLines?.length ||
    !roomPve.dialogueLines?.length
  ) {
    return hudPve;
  }
  return {
    ...hudPve,
    dialogueLines: roomPve.dialogueLines,
    ...(hudPve.dialogueIndex === undefined && roomPve.dialogueIndex !== undefined
      ? { dialogueIndex: roomPve.dialogueIndex }
      : {}),
    ...(hudPve.storySource === undefined && roomPve.storySource !== undefined
      ? { storySource: roomPve.storySource }
      : {}),
  };
}
