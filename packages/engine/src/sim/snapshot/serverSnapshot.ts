import {
  AIR_DODGE_COOLDOWN_SEC,
  ARMOR_MAX_CAP_HP,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  DOWN_SPECIAL_COOLDOWN_SEC,
  FALL_DURATION_TICKS,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  MAX_PVE_HERO_STOCKS,
  SHIELD_MAX_HP,
  SNAPSHOT_QUANT_SCALE,
  SPECIAL_COOLDOWN_SEC,
  STAGE_ITEM_STATS,
  ULTIMATE_CHARGE_MAX,
  UP_SPECIAL_COOLDOWN_SEC,
  clamp,
  isPveMatchMode,
  isSketchBrawlMode,
  quantize,
} from '@monkeys-law/shared';
import type {
  PackedArena,
  PackedArenaEvent,
  PackedPlayer,
  SensoryEvent,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { isPveSquadHero, type PlayerState, type WorldState } from '../world.js';
import {
  RATIO_QUANT_SCALE,
  packProps,
  packSnapshotEntities,
  packSnapshotPlatforms,
  packSnapshotZones,
  quantizeBlastZone,
} from './packers.js';
import { buildPackedPveState } from './pveState.js';

function getSnapshotPriorityTier(p: PlayerState): number {
  const isRoomMember = p.team !== 'enemies' && p.team !== 'neutral' && p.enemyKind === undefined;
  if (isRoomMember && (!p.isBot || p.lifecycle === 'SPECTATOR_QUEUED' || p.role === 'hero')) {
    return 0;
  }
  if (isRoomMember) {
    return 1;
  }
  if (p.role === 'boss' || p.role === 'miniboss') {
    return 2;
  }
  return 3;
}

/**
 * Selects up to `MAX_ACTIVE_COMBATANTS` actors for `ServerSnapshot.players`.
 * When the active actor list exceeds the 16-slot wire cap (e.g. a 6th human joins a
 * Nightmare PvE wave mid-combat as `SPECTATOR_QUEUED`), room members and bosses are
 * prioritized ahead of trailing regular enemy bots while preserving relative order.
 */
function selectSnapshotPlayers(worldPlayers: readonly PlayerState[]): readonly PlayerState[] {
  if (worldPlayers.length <= MAX_ACTIVE_COMBATANTS) {
    return worldPlayers;
  }

  const keep = new Uint8Array(worldPlayers.length);
  let remaining = MAX_ACTIVE_COMBATANTS;
  for (let tier = 0; tier <= 3 && remaining > 0; tier++) {
    for (let i = 0; i < worldPlayers.length && remaining > 0; i++) {
      if (keep[i]) {
        continue;
      }
      const p = worldPlayers[i];
      if (p && getSnapshotPriorityTier(p) === tier) {
        keep[i] = 1;
        remaining -= 1;
      }
    }
  }

  const selected: PlayerState[] = [];
  for (let i = 0; i < worldPlayers.length; i++) {
    const p = worldPlayers[i];
    if (keep[i] && p) {
      selected.push(p);
    }
  }
  return selected;
}

function packSnapshotPlayer(world: WorldState, p: PlayerState): PackedPlayer {
  const dashCdMax = p.dashCooldownMax > 0 ? p.dashCooldownMax : AIR_DODGE_COOLDOWN_SEC;
  const dashCooldownRatio = clamp(p.dashCooldown / dashCdMax, 0, 1);
  const abilityCooldownRatio = clamp(p.abilityCooldown / SPECIAL_COOLDOWN_SEC, 0, 1);
  const upSpecialCooldownRatio = clamp(p.upSpecialCooldown / UP_SPECIAL_COOLDOWN_SEC, 0, 1);
  const downSpecialCooldownRatio = clamp(p.downSpecialCooldown / DOWN_SPECIAL_COOLDOWN_SEC, 0, 1);
  const fallProgress =
    p.lifecycle === 'FALLING'
      ? clamp(p.fallTicks / FALL_DURATION_TICKS, 0, 1)
      : p.lifecycle === 'ELIMINATED'
        ? 1
        : 0;
  const includePveMeta = world.pve !== null || p.team !== 'ffa' || p.maxHp > 0;
  const isBossRole = p.role === 'boss' || p.role === 'miniboss';
  const isDownedHero =
    world.pve !== null && isPveSquadHero(p) && p.lifecycle === 'ELIMINATED' && p.stocks === 0;
  const starSpeedMult = p.starArmorTimer > 0 ? STAGE_ITEM_STATS.star_orb.speedMult : 1;
  const qSpeedMult = clamp(quantize(p.mods.speedMult * starSpeedMult, RATIO_QUANT_SCALE), 0.01, 10);
  const qJumpMult = clamp(quantize(p.mods.jumpMult, RATIO_QUANT_SCALE), 0.01, 10);
  const qGravityMult = clamp(quantize(p.mods.gravityMult, RATIO_QUANT_SCALE), 0, 10);
  const sketchId =
    p.actionState === 'item_use' && p.activeWeaponKind !== null
      ? p.activeWeaponSketchId
      : p.heldSketchId;

  const packed: PackedPlayer = {
    id: p.id,
    name: p.name,
    color: p.color,
    isBot: p.isBot,
    isHost: p.isHost,
    connected: p.connected,
    lifecycle: p.lifecycle,
    x: quantize(p.x, SNAPSHOT_QUANT_SCALE),
    y: quantize(p.y, SNAPSHOT_QUANT_SCALE),
    vx: quantize(p.vx, SNAPSHOT_QUANT_SCALE),
    vy: quantize(p.vy, SNAPSHOT_QUANT_SCALE),
    aimX: quantize(p.aimX, RATIO_QUANT_SCALE),
    aimY: quantize(p.aimY, RATIO_QUANT_SCALE),
    radius: Math.max(0.1, quantize(p.radius, SNAPSHOT_QUANT_SCALE)),
    scale: Math.max(0.01, quantize(p.mods.scale, RATIO_QUANT_SCALE)),
    dashing: p.dashTimer > 0,
    dashCooldownRatio: quantize(dashCooldownRatio, RATIO_QUANT_SCALE),
    abilityCooldownRatio: quantize(abilityCooldownRatio, RATIO_QUANT_SCALE),
    fallProgress: quantize(fallProgress, RATIO_QUANT_SCALE),
    score: Math.max(0, Math.trunc(p.score)),
    badgeEmoji: p.mods.badgeEmoji,
    invertControls: p.mods.invertControls,
    slippery: p.mods.slippery,
    impulseImmune: p.impulseImmuneTimer > 0,
    fighterId: p.fighterId,
    damagePct: clamp(quantize(p.damagePct, SNAPSHOT_QUANT_SCALE), DAMAGE_PCT_MIN, DAMAGE_PCT_MAX),
    stocks: clamp(Math.trunc(p.stocks), 0, MAX_PVE_HERO_STOCKS),
    facing: p.facing,
    grounded: p.grounded,
    jumpsLeft: clamp(Math.trunc(p.jumpsLeft), 0, 4),
    actionState: p.actionState,
    actionTick: Math.max(0, Math.trunc(p.actionTick)),
    attackDir: p.attackDir,
    shieldHp: clamp(quantize(p.shieldHp, SNAPSHOT_QUANT_SCALE), 0, SHIELD_MAX_HP),
    hitstunTicks: Math.max(0, Math.trunc(p.hitstunTicks)),
    invulnTicks: Math.max(0, Math.trunc(p.invulnTicks)),
    chargeRatio: clamp(quantize(p.chargeRatio, RATIO_QUANT_SCALE), 0, 1),
    heldItem: p.heldItem,
    heldItemUses: Math.max(0, Math.trunc(p.heldItemUses)),
    koType: p.koType,
    upSpecialCooldownRatio: quantize(upSpecialCooldownRatio, RATIO_QUANT_SCALE),
    downSpecialCooldownRatio: quantize(downSpecialCooldownRatio, RATIO_QUANT_SCALE),
    ultimateCharge: clamp(quantize(p.ultimateCharge, SNAPSHOT_QUANT_SCALE), 0, ULTIMATE_CHARGE_MAX),
    ultimateActiveTicks: Math.max(0, Math.trunc(p.ultimateActiveTicks)),
    comboCount: Math.max(0, Math.trunc(p.comboCount)),
    comboDamage: Math.max(0, quantize(p.comboDamage, SNAPSHOT_QUANT_SCALE)),
    activeWeaponKind: p.activeWeaponKind,
    heldItemMaxUses: Math.max(0, Math.trunc(p.heldItemMaxUses)),
  };

  if (includePveMeta) {
    packed.team = p.team;
    packed.role = p.role;
  }
  if (p.enemyKind !== undefined) packed.enemyKind = p.enemyKind;
  if (p.maxHp > 0) {
    packed.hp = Math.max(0, quantize(p.hp, SNAPSHOT_QUANT_SCALE));
    packed.maxHp = Math.max(1, quantize(p.maxHp, SNAPSHOT_QUANT_SCALE));
  }
  if (isBossRole) {
    packed.bossPhase = p.bossPhase;
    packed.bossEnraged = p.bossEnraged;
  }
  if (isDownedHero) {
    packed.downedReviveProgress = clamp(quantize(p.downedReviveProgress, RATIO_QUANT_SCALE), 0, 1);
  }
  if (world.pve !== null) {
    if (world.arena.beltPlane !== undefined) packed.z = quantize(p.z, SNAPSHOT_QUANT_SCALE);
    if (p.maxMana > 0) {
      packed.mana = clamp(quantize(p.mana, SNAPSHOT_QUANT_SCALE), 0, 200);
      packed.maxMana = clamp(quantize(p.maxMana, SNAPSHOT_QUANT_SCALE), 1, 200);
    }
    if (p.pveWeaponId) packed.pveWeaponId = p.pveWeaponId.slice(0, 64);
    if (p.companionId) packed.companionId = p.companionId.slice(0, 64);
    if (p.mountKind !== undefined) packed.mountKind = p.mountKind;
    if (p.titanTicks > 0) packed.titanTicks = Math.trunc(p.titanTicks);
    if (isPveSquadHero(p)) {
      packed.potions = clamp(Math.trunc(p.potions), 0, 9);
      packed.tonics = clamp(Math.trunc(p.tonics), 0, 9);
      packed.level = clamp(Math.trunc(p.level), 1, 99);
    }
    if (p.awakenedTier > 0) packed.awakenedTier = p.awakenedTier;
    if (p.visualTier !== undefined) packed.visualTier = p.visualTier;
    if (p.rigPartMask !== undefined) packed.rigPartMask = p.rigPartMask & 0xffff;
    if (p.cutscenePose !== undefined)
      packed.cutscenePose = clamp(Math.trunc(p.cutscenePose), 0, 255);
    if (p.veilGlitchPct !== undefined && p.veilGlitchPct > 0) {
      packed.veilGlitchPct = clamp(quantize(p.veilGlitchPct, RATIO_QUANT_SCALE), 0, 1);
    }
    if (p.sealAuraMask !== undefined && p.sealAuraMask > 0)
      packed.sealAuraMask = p.sealAuraMask & 0x3f;
  } else if (!isPveMatchMode(world.matchMode)) {
    packed.armorHp = clamp(quantize(p.armorHp, SNAPSHOT_QUANT_SCALE), 0, ARMOR_MAX_CAP_HP);
    packed.maxArmorHp = clamp(quantize(p.maxArmorHp, SNAPSHOT_QUANT_SCALE), 1, ARMOR_MAX_CAP_HP);
    packed.armorBroken = p.armorBroken;
  }
  if (!p.isBot && p.lastAckSeq >= 0) packed.lastAckSeq = Math.trunc(p.lastAckSeq);
  if (Math.abs(qSpeedMult - 1) > 1e-3) packed.speedMult = qSpeedMult;
  if (Math.abs(qJumpMult - 1) > 1e-3) packed.jumpMult = qJumpMult;
  if (Math.abs(qGravityMult - 1) > 1e-3) packed.gravityMult = qGravityMult;
  if (isSketchBrawlMode(world.matchMode)) {
    packed.chalk = clamp(quantize(p.chalk, SNAPSHOT_QUANT_SCALE), 0, 100);
  }
  if (sketchId) packed.heldSketchId = sketchId.slice(0, 32);
  return packed;
}

function packArenaEvents(world: WorldState): PackedArenaEvent[] {
  const arenaEvents: PackedArenaEvent[] = [];
  const maxEv = Math.min(world.activeArenaEvents.length, MAX_ACTIVE_ARENA_EVENTS);
  for (let i = 0; i < maxEv; i++) {
    const ev = world.activeArenaEvents[i];
    if (!ev) {
      continue;
    }
    const totalDur = ev.phase === 'telegraph' ? ev.telegraphSec : ev.activeSec;
    const phaseElapsed =
      ev.phase === 'telegraph' ? ev.elapsedSec : Math.max(0, ev.elapsedSec - ev.telegraphSec);
    const progress = totalDur > 1e-4 ? clamp(phaseElapsed / totalDur, 0, 1) : 1;
    const timeLeftSec = Math.max(0, ev.telegraphSec + ev.activeSec - ev.elapsedSec);
    arenaEvents.push({
      id: ev.id,
      kind: ev.kind,
      phase: ev.phase,
      progress: clamp(quantize(progress, RATIO_QUANT_SCALE), 0, 1),
      timeLeftSec: Math.max(0, quantize(timeLeftSec, SNAPSHOT_QUANT_SCALE)),
      ...(ev.focusX !== undefined ? { focusX: quantize(ev.focusX, SNAPSHOT_QUANT_SCALE) } : {}),
      ...(ev.focusY !== undefined ? { focusY: quantize(ev.focusY, SNAPSHOT_QUANT_SCALE) } : {}),
      ...(ev.dirX !== undefined
        ? { dirX: clamp(quantize(ev.dirX, RATIO_QUANT_SCALE), -1, 1) }
        : {}),
    });
  }
  return arenaEvents;
}

export interface BuildServerSnapshotOptions {
  readonly roundTickOverride?: number;
  readonly extraEvents?: readonly SensoryEvent[];
}

/**
 * Builds a bandwidth-compact quantized `ServerSnapshot` (0.1 unit spatial precision)
 * matching `@monkeys-law/shared` `ServerSnapshotSchema` verbatim.
 */
export function buildServerSnapshot(
  world: WorldState,
  options?: BuildServerSnapshotOptions,
): ServerSnapshot {
  const bp = world.arena.beltPlane;
  const hasBeltPlane = bp !== undefined;
  const arena: PackedArena = {
    mapId: world.arena.mapId,
    blastZone: quantizeBlastZone(world.arena.blastZone),
    playableBounds: quantizeBlastZone(world.arena.playableBounds),
    worldBounds: quantizeBlastZone(world.arena.worldBounds),
    ...(bp !== undefined
      ? {
          beltPlane: {
            minZ: quantize(bp.minZ, SNAPSHOT_QUANT_SCALE),
            maxZ: Math.max(
              quantize(bp.minZ, SNAPSHOT_QUANT_SCALE) + 1,
              quantize(bp.maxZ, SNAPSHOT_QUANT_SCALE),
            ),
            groundY: quantize(bp.groundY, SNAPSHOT_QUANT_SCALE),
            ...(bp.biomeTheme !== undefined ? { biomeTheme: bp.biomeTheme.slice(0, 32) } : {}),
          },
        }
      : {}),
    platforms: packSnapshotPlatforms(world.arena.platforms),
    props: packProps(world.arena.props, hasBeltPlane),
    lavaY: world.arena.lavaY !== null ? quantize(world.arena.lavaY, SNAPSHOT_QUANT_SCALE) : null,
    suddenDeath: world.arena.suddenDeath,
    radius: Math.max(0.1, quantize(world.arena.radius, SNAPSHOT_QUANT_SCALE)),
    baseRadius: Math.max(0.1, quantize(world.arena.baseRadius, SNAPSHOT_QUANT_SCALE)),
    minRadius: Math.max(0.1, quantize(world.arena.minRadius, SNAPSHOT_QUANT_SCALE)),
    shrinkWarning: world.arena.shrinkWarning,
    bumpBorder: world.arena.bumpBorder,
    gravityX: quantize(world.arena.gravityX, SNAPSHOT_QUANT_SCALE),
    gravityY: quantize(world.arena.gravityY, SNAPSHOT_QUANT_SCALE),
    frictionMult: Math.max(0.01, quantize(world.arena.frictionMult, RATIO_QUANT_SCALE)),
    themeTint: world.arena.themeTint,
    ...(world.arena.collapseBounds !== null
      ? {
          collapseBounds: quantizeBlastZone(world.arena.collapseBounds),
          collapseProgress: clamp(quantize(world.arena.collapseProgress, RATIO_QUANT_SCALE), 0, 1),
        }
      : {}),
  };

  const selectedPlayers = selectSnapshotPlayers(world.players);
  const players: PackedPlayer[] = [];
  for (let i = 0; i < selectedPlayers.length; i++) {
    const p = selectedPlayers[i];
    if (p) {
      players.push(packSnapshotPlayer(world, p));
    }
  }

  const pveState = buildPackedPveState(world);
  const extraEvents = options?.extraEvents;
  const events =
    extraEvents && extraEvents.length > 0 ? [...world.events, ...extraEvents] : [...world.events];

  return {
    tick: world.matchTick,
    roundTick: options?.roundTickOverride ?? world.roundTick,
    phase: world.phase,
    phaseTimeLeftSec: Math.max(0, quantize(world.phaseTimeLeftSec, SNAPSHOT_QUANT_SCALE)),
    round: world.round,
    totalRounds: world.totalRounds,
    arena,
    players,
    entities: packSnapshotEntities(world.entities, hasBeltPlane),
    zones: packSnapshotZones(world.zones),
    events,
    arenaEvents: packArenaEvents(world),
    ...(pveState !== undefined ? { pveState } : {}),
  };
}
