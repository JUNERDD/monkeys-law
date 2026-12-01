import type {
  GamePhase,
  PackedPlayer,
  PackedPveState,
  RoomPlayerSummary,
  RoomStatePayload,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { sameEpochOrCutsceneState } from './epochProgressMerge.js';
import { reconcileSketchHudArena, reconcileSketchHudPlayers } from './sketchHudReconcile.js';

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

function sameFields<K extends PropertyKey>(
  a: Partial<Record<K, unknown>> | undefined,
  b: Partial<Record<K, unknown>> | undefined,
  keys: readonly K[],
): boolean {
  return a === b || (Boolean(a && b) && keys.every((k) => a![k] === b![k]));
}

export function sameStringArray(
  a: readonly string[] | undefined,
  b: readonly string[] | undefined,
): boolean {
  if (a === b) return true;
  const aLen = a?.length ?? 0;
  if (aLen !== (b?.length ?? 0)) return false;
  if (aLen === 0 || !a || !b) return aLen === 0;
  for (let i = 0; i < aLen; i++) if (a[i] !== b[i]) return false;
  return true;
}

const PVE_A = ['missionId', 'isSideQuest', 'chapterNumber', 'chapterTitle'] as const;
const PVE_B = ['chapterTitleZh', 'difficulty', 'waveIndex', 'totalWaves'] as const;
const PVE_C = [
  'relicPickedId',
  'nextMissionId',
  'unlockedSideQuestId',
  'trueEndingUnlocked',
  'stageStyle',
  'currentNodeId',
  'partyGold',
  'currentTownId',
  'activeTownBuff',
] as const;
const SCROLL_KEYS = ['minX', 'maxX', 'locked', 'goArrow', 'zoneIndex', 'totalZones'] as const;
const CROSSROADS_KEYS = [
  'nodeId',
  'encounterId',
  'status',
  'selectedChoiceId',
  'customWishText',
] as const;
const ORACLE_KEYS = ['title', 'titleZh', 'text', 'textZh', 'source'] as const;
const LINE_KEYS = ['speaker', 'speakerZh', 'portraitId', 'text', 'textZh', 'audioClipId'] as const;
const OBJ_KEYS = ['kind', 'progress', 'target', 'label', 'labelZh', 'focusX', 'focusY'] as const;
const SIDE_KEYS = ['id', 'status', 'progress', 'target'] as const;
const PLAYER_K1 = ['name', 'color', 'fighterId', 'isBot', 'isHost'] as const;
const PLAYER_K2 = ['connected', 'score', 'lifecycle'] as const;
const PVE_ARRAY_KEYS = [
  'activeRelicIds',
  'relicChoices',
  'completedChapters',
  'completedSideQuests',
  'discoveredSecrets',
  'unlockedNodeIds',
  'completedNodeIds',
  'talkedNpcIds',
  'completedBountyIds',
  'purchasedCurioIds',
] as const;

function sameActiveBounties(
  a: PackedPveState['activeBounties'],
  b: PackedPveState['activeBounties'],
): boolean {
  if (a === b) return true;
  const aLen = a?.length ?? 0;
  if (aLen !== (b?.length ?? 0)) return false;
  if (aLen === 0 || !a || !b) return aLen === 0;
  for (let i = 0; i < aLen; i++) {
    const av = a[i];
    const bv = b[i];
    if (
      !av ||
      !bv ||
      av.bountyId !== bv.bountyId ||
      av.progress !== bv.progress ||
      av.completed !== bv.completed
    ) {
      return false;
    }
  }
  return true;
}

function sameCrossroads(a: PackedPveState['crossroads'], b: PackedPveState['crossroads']): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  if (!sameFields(a, b, CROSSROADS_KEYS)) return false;
  if (a.resolution === b.resolution) return true;
  if (!a.resolution || !b.resolution) return false;
  return (
    a.resolution.summary === b.resolution.summary &&
    a.resolution.goldDelta === b.resolution.goldDelta &&
    a.resolution.waveTwist === b.resolution.waveTwist &&
    a.resolution.forgedGear?.id === b.resolution.forgedGear?.id
  );
}

function sameHeroProgressMap(
  a: PackedPveState['heroProgress'],
  b: PackedPveState['heroProgress'],
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length) return false;
  for (const k of aKeys) {
    const av = a[k];
    const bv = b[k];
    if (!av || !bv) return false;
    if (
      av.level !== bv.level ||
      av.xp !== bv.xp ||
      av.statPoints !== bv.statPoints ||
      av.equippedWeaponId !== bv.equippedWeaponId ||
      av.equippedCompanionId !== bv.equippedCompanionId ||
      av.potions !== bv.potions ||
      av.tonics !== bv.tonics ||
      av.stats.str !== bv.stats.str ||
      av.stats.mag !== bv.stats.mag ||
      av.stats.def !== bv.stats.def ||
      av.stats.agi !== bv.stats.agi ||
      !sameStringArray(av.unlockedWeaponIds, bv.unlockedWeaponIds) ||
      !sameStringArray(av.unlockedCompanionIds, bv.unlockedCompanionIds)
    ) {
      return false;
    }
  }
  return true;
}

/** Canonical `PackedPveState` inequality check shared by 30Hz snapshot dispatch and `ROOM_STATE` sync. */
export function hasPackedPveStateChanged(
  prev: PackedPveState | undefined,
  next: PackedPveState | undefined,
  options: { readonly includeDialogue?: boolean; readonly includeCombatCounters?: boolean } = {},
): boolean {
  if (prev === next) return false;
  if (!prev || !next) return true;
  const { includeDialogue = true, includeCombatCounters = true } = options;

  if (
    !sameFields(prev, next, PVE_A) ||
    !sameFields(prev, next, PVE_B) ||
    !sameFields(prev, next, PVE_C) ||
    PVE_ARRAY_KEYS.some((k) => !sameStringArray(prev[k], next[k])) ||
    !sameFields(prev.oracleProphecy, next.oracleProphecy, ORACLE_KEYS) ||
    !sameFields(prev.scrollBounds, next.scrollBounds, SCROLL_KEYS) ||
    !sameEpochOrCutsceneState(prev, next, sameStringArray) ||
    !sameCrossroads(prev.crossroads, next.crossroads) ||
    !sameActiveBounties(prev.activeBounties, next.activeBounties) ||
    !sameHeroProgressMap(prev.heroProgress, next.heroProgress) ||
    (prev.forgedGear?.length ?? 0) !== (next.forgedGear?.length ?? 0)
  ) {
    return true;
  }

  if (
    includeDialogue &&
    (prev.dialogueIndex !== next.dialogueIndex ||
      prev.storySource !== next.storySource ||
      (prev.dialogueLines !== next.dialogueLines &&
        (!prev.dialogueLines ||
          !next.dialogueLines ||
          prev.dialogueLines.length !== next.dialogueLines.length ||
          !prev.dialogueLines.every((l, i) => sameFields(l, next.dialogueLines![i], LINE_KEYS)))))
  ) {
    return true;
  }

  if (!includeCombatCounters) return false;
  return (
    prev.enemiesRemaining !== next.enemiesRemaining ||
    !sameFields(prev.objective, next.objective, OBJ_KEYS) ||
    prev.objective?.roadAction !== next.objective?.roadAction ||
    prev.objective?.focusZ !== next.objective?.focusZ ||
    Math.ceil(prev.objective?.timeLeftSec ?? -1) !== Math.ceil(next.objective?.timeLeftSec ?? -1) ||
    !sameFields(prev.sideObjective, next.sideObjective, SIDE_KEYS)
  );
}

function pickPackedSummary(s: RoomPlayerSummary) {
  const { id, name, color, fighterId, isBot, isHost, connected, score, lifecycle } = s;
  return { id, name, color, fighterId, isBot, isHost, connected, score, lifecycle };
}

function synthesizePackedPlayer(
  summary: RoomPlayerSummary,
  defaultStocks: number,
  isPve: boolean,
): PackedPlayer {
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
    ...(isPve ? { team: 'heroes' as const, role: 'hero' as const } : {}),
  };
}

function reconcilePlayersWithRoomState(
  prev: ServerSnapshot,
  state: RoomStatePayload,
): PackedPlayer[] {
  const prevPlayers = prev.players;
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
    if (!e) return synthesizePackedPlayer(s, state.config.stocks, state.pveState !== undefined);
    return sameFields(e, s, PLAYER_K1) && sameFields(e, s, PLAYER_K2)
      ? e
      : { ...e, ...pickPackedSummary(s) };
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
  const arena = reconcileSketchHudArena(prev.arena, state.config.mapId, state.config.matchMode);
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
