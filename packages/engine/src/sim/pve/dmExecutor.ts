import {
  ANNOUNCE_MAX_LEN,
  DM_ARENA_EVENT_COSTS,
  DM_THREAT_CONSTANTS,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  MAX_PLAYERS,
  PveDmActionSchema,
  WISH_TEXT_MAX_LEN,
  clamp,
  getDmSpawnPack,
  sanitizeText,
} from '@monkeys-law/shared';
import type {
  CombatantRole,
  DifficultyLevel,
  EnemyArchetypeId,
  PveDmAction,
} from '@monkeys-law/shared';
import { triggerArenaEvent } from '../arenaEvents.js';
import type { PlayerState, WorldState } from '../world.js';
import { expireDmCurseWindowOnWorld } from './dmState.js';

export type PveDmActionRejectionReason =
  | 'INVALID_MODE'
  | 'INVALID_PHASE'
  | 'ZONE_NOT_ACTIVE'
  | 'UNAUTHORIZED'
  | 'DM_INACTIVE'
  | 'INVALID_ACTION'
  | 'INSUFFICIENT_THREAT'
  | 'ON_COOLDOWN'
  | 'COMBATANT_CAP_REACHED'
  | 'EVENT_CAP_REACHED'
  | 'NO_ACTIVE_BOSS'
  | 'NO_OPEN_CURSE_WINDOW'
  | 'STALE_EPOCH'
  | 'EMPTY_WISH';

export type ExecutePveDmActionResult =
  | { readonly ok: true; readonly kind: PveDmAction['kind'] }
  | { readonly ok: false; readonly reason: PveDmActionRejectionReason };

export interface OpenDmCurseWindowInput {
  readonly epoch: string;
  readonly bossId: EnemyArchetypeId;
  readonly bossName: string;
  readonly difficulty: DifficultyLevel;
  readonly round: number;
}

/**
 * Opens the deterministic once-per-chapter `12s` (`360`-tick) DM boss curse window.
 */
export function openDmCurseWindow(world: WorldState, input: OpenDmCurseWindowInput): boolean {
  const dm = world.pve?.dmState;
  if (!dm || !dm.active || dm.curseUsedThisChapter) {
    return false;
  }
  dm.curseUsedThisChapter = true;
  dm.curseWindow = {
    epoch: input.epoch,
    bossId: input.bossId,
    bossName: input.bossName,
    difficulty: input.difficulty,
    round: input.round,
    remainingTicks: DM_THREAT_CONSTANTS.curseWindowTicks,
    status: 'open',
  };
  return true;
}

export function expireDmCurseWindowToFallback(world: WorldState): boolean {
  return expireDmCurseWindowOnWorld(world);
}

function resolveAliveHeroBySlot(world: WorldState, slotLabel: string | null): PlayerState | null {
  if (slotLabel === null) {
    return null;
  }
  const roomMembers = world.players
    .filter((p) => p.team !== 'enemies' && p.team !== 'neutral' && p.enemyKind === undefined)
    .slice(0, MAX_PLAYERS);
  for (let i = 0; i < roomMembers.length; i++) {
    const member = roomMembers[i];
    if (!member) continue;
    const label = member.agent?.slotLabel ?? `P${i + 1}`;
    if (label === slotLabel && member.team === 'heroes' && member.lifecycle === 'ALIVE') {
      return member;
    }
  }
  return null;
}

/**
 * Authoritatively validates and executes one of the 4 Dungeon Master primitives:
 * `spawn_pack`, `trigger_event`, `boss_directive`, or `submit_curse_wish`.
 */
export function executePveDmActionOnWorld(
  world: WorldState,
  dmParticipantId: string,
  rawAction: PveDmAction,
): ExecutePveDmActionResult {
  const pve = world.pve;
  if (!pve) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  const dm = pve.dmState;
  if (!dm || !dm.active) {
    return { ok: false, reason: 'DM_INACTIVE' };
  }
  if (dm.dmParticipantId !== dmParticipantId) {
    return { ok: false, reason: 'UNAUTHORIZED' };
  }
  if (world.phase !== 'ROUND_ACTIVE') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }

  const parsed = PveDmActionSchema.safeParse(rawAction);
  if (!parsed.success) {
    return { ok: false, reason: 'INVALID_ACTION' };
  }
  const action = parsed.data;

  switch (action.kind) {
    case 'spawn_pack': {
      if (pve.stageStyle === 'belt_scroll' && !pve.scrollZoneActive) {
        return { ok: false, reason: 'ZONE_NOT_ACTIVE' };
      }
      const pack = getDmSpawnPack(action.packId);
      if (dm.packCooldownTicks[pack.id] > 0) {
        return { ok: false, reason: 'ON_COOLDOWN' };
      }
      if (dm.threat < pack.cost) {
        return { ok: false, reason: 'INSUFFICIENT_THREAT' };
      }

      // Hard combatant cap guard BEFORE deducting threat
      const queueHeadroom =
        MAX_ACTIVE_COMBATANTS - (world.players.length + pve.pendingSpawns.length);
      if (world.players.length >= MAX_ACTIVE_COMBATANTS || queueHeadroom < 1) {
        return { ok: false, reason: 'COMBATANT_CAP_REACHED' };
      }

      const expanded: Array<{
        readonly archetypeId: EnemyArchetypeId;
        readonly role: CombatantRole;
      }> = [];
      for (const m of pack.members) {
        for (let c = 0; c < m.count; c++) {
          expanded.push({ archetypeId: m.archetypeId, role: m.role });
        }
      }
      const toEnqueue = expanded.slice(0, Math.min(expanded.length, queueHeadroom));
      const bp = world.arena.beltPlane;
      const isBelt = bp !== null && pve.stageStyle === 'belt_scroll';
      const pb = world.arena.playableBounds;
      const laneMin = bp ? bp.minZ + 22 : 0;
      const laneMax = bp ? bp.maxZ - 22 : 0;
      const laneSpan = Math.max(20, laneMax - laneMin);

      for (let i = 0; i < toEnqueue.length; i++) {
        const entry = toEnqueue[i]!;
        const side: -1 | 0 | 1 = action.side ?? (i % 2 === 0 ? 1 : -1);
        const minX = pve.scrollBounds ? pve.scrollBounds.minX + 80 : pb.left + 80;
        const maxX = Math.max(
          minX + 40,
          pve.scrollBounds ? pve.scrollBounds.maxX - 80 : pb.right - 80,
        );
        const spawnZ = isBelt
          ? clamp(laneMin + world.pveRng() * laneSpan, laneMin, laneMax)
          : undefined;
        pve.pendingSpawns.push({
          archetypeId: entry.archetypeId,
          role: entry.role,
          side,
          delayRemainingSec: Number((0.35 * i).toFixed(2)),
          ...(isBelt ? { spawnMinX: minX, spawnMaxX: maxX, spawnZ } : {}),
        });
      }

      if (
        pve.waveKind === 'elimination' ||
        pve.waveKind === 'vanguard_miniboss' ||
        pve.waveKind === 'beacon_holdout' ||
        pve.waveKind === 'mirror_duel'
      ) {
        pve.waveObjectiveTarget += toEnqueue.length;
      }

      dm.threat = Math.max(0, dm.threat - pack.cost);
      dm.packCooldownTicks[pack.id] = pack.cooldownTicks;
      dm.packsSpawnedCount += 1;
      world.events.push(
        { k: 'sfx', id: 'event_alert' },
        {
          k: 'announce',
          text: sanitizeText(`DM SUMMON: ${pack.en}!`, ANNOUNCE_MAX_LEN),
          textZh: sanitizeText(`地下城主召唤：${pack.zhCN}！`, ANNOUNCE_MAX_LEN),
          tone: 'warning',
          icon: '💀',
        },
      );
      return { ok: true, kind: 'spawn_pack' };
    }

    case 'trigger_event': {
      const cost = DM_ARENA_EVENT_COSTS[action.eventKind];
      if (dm.eventCooldownTicks > 0) {
        return { ok: false, reason: 'ON_COOLDOWN' };
      }
      if (dm.threat < cost) {
        return { ok: false, reason: 'INSUFFICIENT_THREAT' };
      }
      if (world.activeArenaEvents.length >= MAX_ACTIVE_ARENA_EVENTS) {
        return { ok: false, reason: 'EVENT_CAP_REACHED' };
      }
      if (!triggerArenaEvent(world, action.eventKind)) {
        return { ok: false, reason: 'EVENT_CAP_REACHED' };
      }
      dm.threat = Math.max(0, dm.threat - cost);
      dm.eventCooldownTicks = DM_THREAT_CONSTANTS.eventCooldownTicks;
      dm.eventsTriggeredCount += 1;
      return { ok: true, kind: 'trigger_event' };
    }

    case 'boss_directive': {
      const liveBoss = world.players.find((p) => p.role === 'boss' && p.lifecycle === 'ALIVE');
      if (!liveBoss) {
        return { ok: false, reason: 'NO_ACTIVE_BOSS' };
      }
      if (dm.bossDirectiveCooldownTicks > 0) {
        return { ok: false, reason: 'ON_COOLDOWN' };
      }
      if (dm.threat < DM_THREAT_CONSTANTS.bossDirectiveCost) {
        return { ok: false, reason: 'INSUFFICIENT_THREAT' };
      }

      const targetHero = resolveAliveHeroBySlot(world, action.focusHeroSlot);
      dm.bossDirective = {
        focusHeroId: targetHero?.id ?? null,
        focusHeroSlot: targetHero ? action.focusHeroSlot : null,
        aggression: action.aggression,
        appliedAtTick: world.matchTick,
      };
      dm.threat = Math.max(0, dm.threat - DM_THREAT_CONSTANTS.bossDirectiveCost);
      dm.bossDirectiveCooldownTicks = DM_THREAT_CONSTANTS.bossDirectiveCooldownTicks;
      return { ok: true, kind: 'boss_directive' };
    }

    case 'submit_curse_wish': {
      const cw = dm.curseWindow;
      if (!cw || cw.status !== 'open') {
        return { ok: false, reason: 'NO_OPEN_CURSE_WINDOW' };
      }
      if (action.epoch !== undefined && action.epoch !== cw.epoch) {
        return { ok: false, reason: 'STALE_EPOCH' };
      }
      const sanitized = sanitizeText(action.wishText, WISH_TEXT_MAX_LEN);
      if (sanitized.length === 0) {
        return { ok: false, reason: 'EMPTY_WISH' };
      }
      cw.status = 'compiling';
      cw.remainingTicks = 0;
      pve.pendingEffects.push({
        type: 'PVE_BOSS_MUTATOR_REQUESTED',
        bossId: cw.bossId,
        bossName: cw.bossName,
        epoch: cw.epoch,
        dmCurseWishText: sanitized,
      });
      return { ok: true, kind: 'submit_curse_wish' };
    }
  }
}
