import {
  computeCombatantStyleTelemetry,
  isTelemetryTrackedActor,
  type MatchMachine,
  type PlayerState,
} from '@monkeys-law/engine';
import {
  AgentObservationSchema,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  HERO_SLOT_REGEX,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  MAX_ACTIVE_RULES,
  MAX_PLAYERS,
  MAX_PVE_HERO_STOCKS,
  MAX_ZONES_PER_ROOM,
  MOD_HOOK_NAMES,
  PLAYER_MOD_KEYS,
  SNAPSHOT_QUANT_SCALE,
  ULTIMATE_CHARGE_MAX,
  clamp,
  isPveMatchMode,
  quantize,
  type AgentCombatantView,
  type AgentControlMode,
  type AgentObservation,
  type AgentRuleMechanicSummary,
  type AgentScoreSummaryEntry,
  type AgentSlot,
  type AgentWakeReason,
  type ModHookName,
  type ParticipantRole,
  type PlayerModKey,
  type ZoneVisualKind,
} from '@monkeys-law/shared';
import {
  buildAvailableActions,
  buildLobbyFallbackPveContext,
  getRoomMemberPlayers,
} from './observationContextHelpers.js';
import { isTerminalMatchEnded } from './waitBroker.js';

const RULE_ID_SAFE_RE = /^[A-Za-z0-9_.:-]{1,64}$/;

export interface BuildAgentObservationInput {
  readonly machine: MatchMachine;
  readonly playerId: string;
  readonly mySlot: AgentSlot;
  readonly myRole: ParticipantRole;
  readonly controlMode: AgentControlMode;
  readonly wakeReason: AgentWakeReason;
  readonly turnsRemaining: number;
  readonly duelSingleChapter: boolean;
  readonly forceMatchEnded?: boolean;
}

function roundFinite(val: number): number {
  return Number.isFinite(val) ? quantize(val, SNAPSHOT_QUANT_SCALE) : 0;
}

function readArmorState(
  player: PlayerState,
  isPvpArmorActive: boolean,
): {
  readonly armorRatio?: number;
  readonly armorBroken?: boolean;
} {
  if (!isPvpArmorActive || player.team === 'enemies' || player.team === 'neutral') {
    return {};
  }
  const maxArmorHp = Number.isFinite(player.maxArmorHp) ? player.maxArmorHp : 0;
  const armorHp = Number.isFinite(player.armorHp) ? player.armorHp : 0;
  if (maxArmorHp > 0) {
    const broken = player.armorBroken || !(armorHp > 0);
    const rawRatio = clamp(Math.round((armorHp / maxArmorHp) * 1000) / 1000, 0, 1);
    return {
      armorRatio: broken ? 0 : Math.max(0.001, rawRatio),
      armorBroken: broken,
    };
  }
  return player.armorBroken ? { armorBroken: true } : {};
}

function readCollapseProgress(
  arena: MatchMachine['world']['arena'],
  isPvpMode: boolean,
): number | undefined {
  if (!isPvpMode || arena.collapseBounds === null) return undefined;
  const raw = arena.collapseProgress;
  if (!Number.isFinite(raw)) return undefined;
  return clamp(Math.round(raw * 1000) / 1000, 0, 1);
}

function buildMemberSlotMap(players: readonly PlayerState[]): Map<string, string> {
  const map = new Map<string, string>();
  const used = new Set<string>();
  const members = getRoomMemberPlayers(players).slice(0, MAX_PLAYERS);
  for (let i = 0; i < members.length; i++) {
    const member = members[i]!;
    const preferred = member.agent?.slotLabel;
    if (preferred && HERO_SLOT_REGEX.test(preferred) && !used.has(preferred)) {
      map.set(member.id, preferred);
      used.add(preferred);
    } else {
      for (let slotNum = 1; slotNum <= MAX_PLAYERS; slotNum++) {
        const candidate = `P${slotNum}`;
        if (!used.has(candidate)) {
          map.set(member.id, candidate);
          used.add(candidate);
          break;
        }
      }
    }
  }
  return map;
}

function buildActiveRuleSummaries(
  machine: MatchMachine,
  memberSlotByPlayerId: ReadonlyMap<string, string>,
): AgentRuleMechanicSummary[] {
  const entries = machine.getActiveRuleDeckEntries().slice(0, MAX_ACTIVE_RULES);
  const out: AgentRuleMechanicSummary[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const rawId = entry.meta.id;
    const ruleId = RULE_ID_SAFE_RE.test(rawId)
      ? rawId
      : rawId.replace(/[^A-Za-z0-9_.:-]/g, '_').slice(0, 64) || `rule_${i + 1}`;

    const authorId = entry.meta.authorId;
    const mappedMemberSlot = authorId ? memberSlotByPlayerId.get(authorId) : undefined;
    const ownerSlot =
      mappedMemberSlot ?? (authorId && authorId.startsWith('boss_') ? 'BOSS' : 'SYSTEM');

    const hookNames: ModHookName[] = [];
    for (const hook of MOD_HOOK_NAMES) {
      if (new RegExp(`\\b${hook}\\b`).test(entry.code)) {
        hookNames.push(hook);
      }
    }

    const liveModMap = machine.world.modifiers.playerMods.get(rawId);
    const liveKeys = new Set<PlayerModKey>();
    if (liveModMap) {
      for (const perPlayer of liveModMap.values()) {
        for (const k of perPlayer.keys()) {
          liveKeys.add(k);
        }
      }
    }

    const modifiedKeys: PlayerModKey[] = [];
    for (const key of PLAYER_MOD_KEYS) {
      if (liveKeys.has(key) || new RegExp(`['"]${key}['"]`).test(entry.code)) {
        modifiedKeys.push(key);
      }
    }

    out.push({ ruleId, ownerSlot, hookNames, modifiedKeys });
  }
  return out;
}

function buildCombatantViews(
  machine: MatchMachine,
  memberSlotByPlayerId: ReadonlyMap<string, string>,
): AgentCombatantView[] {
  const world = machine.world;
  const views: AgentCombatantView[] = [];
  let bossSeq = 0;
  let minibossSeq = 0;
  let eliteSeq = 0;
  let minionSeq = 0;
  let enemySeq = 0;
  let courierSeq = 0;
  let allySeq = 0;

  for (const p of world.players) {
    if (p.lifecycle === 'SPECTATOR_QUEUED') continue;
    if (views.length >= MAX_ACTIVE_COMBATANTS) break;

    const memberSlot = memberSlotByPlayerId.get(p.id);
    const slot = memberSlot
      ? memberSlot
      : isTelemetryTrackedActor(p)
        ? `ALLY_${++allySeq}`
        : p.team === 'neutral'
          ? `COURIER_${++courierSeq}`
          : p.role === 'boss'
            ? `BOSS_${++bossSeq}`
            : p.role === 'miniboss'
              ? `MINIBOSS_${++minibossSeq}`
              : p.role === 'elite'
                ? `ELITE_${++eliteSeq}`
                : p.role === 'minion'
                  ? `MINION_${++minionSeq}`
                  : `ENEMY_${++enemySeq}`;

    const isPvpArmorActive = !isPveMatchMode(machine.getConfig().matchMode) && world.pve === null;
    const armorState = readArmorState(p, isPvpArmorActive);
    views.push({
      slot,
      team: p.team,
      fighterId: p.fighterId,
      stocks: clamp(Math.trunc(p.stocks), 0, MAX_PVE_HERO_STOCKS),
      damagePct: clamp(roundFinite(p.damagePct), DAMAGE_PCT_MIN, DAMAGE_PCT_MAX),
      ...(p.maxHp > 0 ? { hpRatio: clamp(Math.round((p.hp / p.maxHp) * 1000) / 1000, 0, 1) } : {}),
      x: roundFinite(p.x),
      y: roundFinite(p.y),
      grounded: Boolean(p.grounded),
      ultimateReady: Boolean(p.ultimateCharge >= ULTIMATE_CHARGE_MAX),
      heldItem: p.heldItem,
      ...(p.agent ? { currentStance: p.agent.directive.stance } : {}),
      ...(isTelemetryTrackedActor(p)
        ? { styleTelemetry: computeCombatantStyleTelemetry(world.telemetry.byPlayer.get(p.id)) }
        : {}),
      ...armorState,
    });
  }
  return views;
}

/**
 * Constructs a strictly zero-cross-player-free-text `AgentObservation` validated
 * against `AgentObservationSchema.strict()`.
 */
export function buildAgentObservation(input: BuildAgentObservationInput): AgentObservation {
  const { machine } = input;
  const world = machine.world;
  const config = machine.getConfig();
  const matchEnded =
    Boolean(input.forceMatchEnded) ||
    input.turnsRemaining <= 0 ||
    isTerminalMatchEnded(machine, input.duelSingleChapter);

  const memberSlotMap = buildMemberSlotMap(world.players);
  const pveContext = isPveMatchMode(config.matchMode)
    ? (machine.agent.getPackedAgentPveContext(input.myRole, input.playerId) ??
      buildLobbyFallbackPveContext(machine, input.myRole, input.duelSingleChapter, memberSlotMap))
    : undefined;

  const activeZoneKinds = world.zones
    .map((z) => z.visualKind)
    .filter((k): k is ZoneVisualKind => k !== undefined)
    .slice(0, MAX_ZONES_PER_ROOM);

  const isPvpMode = !isPveMatchMode(config.matchMode) && world.pve === null;
  const collapseProgress = readCollapseProgress(world.arena, isPvpMode);

  return AgentObservationSchema.parse({
    roomCode: machine.roomCode,
    matchMode: config.matchMode,
    phase: world.phase,
    round: Math.max(0, Math.trunc(world.round)),
    totalRounds: Math.max(1, Math.trunc(world.totalRounds)),
    tick: Math.max(0, Math.trunc(world.matchTick)),
    phaseTimeLeftSec: Math.max(0, roundFinite(world.phaseTimeLeftSec)),
    mySlot: input.mySlot,
    myRole: input.myRole,
    wakeReason: input.wakeReason,
    matchEnded,
    turnsRemaining: clamp(Math.trunc(input.turnsRemaining), 0, 45),
    arenaMechanics: {
      mapId: world.arena.mapId,
      gravityX: roundFinite(world.arena.gravityX),
      gravityY: roundFinite(world.arena.gravityY),
      frictionMult: Math.max(0.001, roundFinite(world.arena.frictionMult)),
      bumpBorder: Boolean(world.arena.bumpBorder),
      suddenDeath: Boolean(world.arena.suddenDeath),
      ...(collapseProgress !== undefined ? { collapseProgress } : {}),
      activeEvents: world.activeArenaEvents.slice(0, MAX_ACTIVE_ARENA_EVENTS).map((e) => e.kind),
      activeZoneKinds,
    },
    activeRules: buildActiveRuleSummaries(machine, memberSlotMap),
    combatants: buildCombatantViews(machine, memberSlotMap),
    availableActions: buildAvailableActions(
      machine,
      input.playerId,
      input.myRole,
      input.controlMode,
      matchEnded,
      pveContext,
    ),
    ...(pveContext ? { pveContext } : {}),
  });
}

export function buildAgentScoreSummary(machine: MatchMachine): AgentScoreSummaryEntry[] {
  const memberSlotMap = buildMemberSlotMap(machine.world.players);
  return getRoomMemberPlayers(machine.world.players)
    .slice(0, MAX_PLAYERS)
    .map((p, idx) => ({
      slot: (memberSlotMap.get(p.id) ?? `P${idx + 1}`) as AgentSlot,
      score: Math.max(0, Math.trunc(p.score)),
      stocks: clamp(Math.trunc(p.stocks), 0, MAX_PVE_HERO_STOCKS),
    }));
}
