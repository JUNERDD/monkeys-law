import {
  ARMOR_MAX_CAP_HP,
  DAMAGE_PCT_MAX,
  DAMAGE_PCT_MIN,
  DT,
  MAX_PVE_HERO_STOCKS,
  SNAPSHOT_QUANT_SCALE,
  ULTIMATE_CHARGE_MAX,
  clamp,
  isPveMatchMode,
  quantize,
} from '@monkeys-law/shared';
import type { WorldArenaView, WorldPlayerView, WorldView } from '@monkeys-law/shared';
import type { WorldState } from '../world.js';
import {
  RATIO_QUANT_SCALE,
  packProps,
  packWorldEntities,
  packWorldPlatforms,
  packWorldZones,
  quantizeBlastZone,
} from './packers.js';

/**
 * Serializes a read-only `WorldView` snapshot passed once per tick to all active Mod slots.
 */
export function buildWorldView(world: WorldState): WorldView {
  const hasBeltPlane = world.arena.beltPlane !== undefined;
  const arena: WorldArenaView = {
    radius: quantize(world.arena.radius, SNAPSHOT_QUANT_SCALE),
    baseRadius: quantize(world.arena.baseRadius, SNAPSHOT_QUANT_SCALE),
    minRadius: quantize(world.arena.minRadius, SNAPSHOT_QUANT_SCALE),
    frictionMult: quantize(world.arena.frictionMult, RATIO_QUANT_SCALE),
    shrinkRateMult: quantize(world.arena.shrinkRateMult, RATIO_QUANT_SCALE),
    gravityX: quantize(world.arena.gravityX, SNAPSHOT_QUANT_SCALE),
    gravityY: quantize(world.arena.gravityY, SNAPSHOT_QUANT_SCALE),
    bumpBorder: world.arena.bumpBorder,
    themeTint: world.arena.themeTint,
    mapId: world.arena.mapId,
    blastZone: quantizeBlastZone(world.arena.blastZone),
    playableBounds: quantizeBlastZone(world.arena.playableBounds),
    worldBounds: quantizeBlastZone(world.arena.worldBounds),
    platforms: packWorldPlatforms(world.arena.platforms),
    props: packProps(world.arena.props, hasBeltPlane),
    lavaY: world.arena.lavaY !== null ? quantize(world.arena.lavaY, SNAPSHOT_QUANT_SCALE) : null,
    suddenDeath: world.arena.suddenDeath,
    ...(world.arena.collapseBounds !== null
      ? {
          collapseBounds: quantizeBlastZone(world.arena.collapseBounds),
          collapseProgress: clamp(quantize(world.arena.collapseProgress, RATIO_QUANT_SCALE), 0, 1),
        }
      : {}),
  };

  const isPvpMode = !isPveMatchMode(world.matchMode) && world.pve === null;
  const players: WorldPlayerView[] = [];
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p || p.lifecycle === 'SPECTATOR_QUEUED') {
      continue;
    }
    const includePveMeta = world.pve !== null || p.team !== 'ffa' || p.maxHp > 0;
    players.push({
      id: p.id,
      name: p.name,
      x: quantize(p.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(p.y, SNAPSHOT_QUANT_SCALE),
      vx: quantize(p.vx, SNAPSHOT_QUANT_SCALE),
      vy: quantize(p.vy, SNAPSHOT_QUANT_SCALE),
      aimX: quantize(p.aimX, RATIO_QUANT_SCALE),
      aimY: quantize(p.aimY, RATIO_QUANT_SCALE),
      radius: quantize(p.radius, SNAPSHOT_QUANT_SCALE),
      alive: p.lifecycle === 'ALIVE',
      falling: p.lifecycle === 'FALLING',
      dashing: p.dashTimer > 0,
      dashCooldown: quantize(p.dashCooldown, RATIO_QUANT_SCALE),
      abilityCooldown: quantize(p.abilityCooldown, RATIO_QUANT_SCALE),
      score: p.score,
      isBot: p.isBot,
      badgeEmoji: p.mods.badgeEmoji,
      damagePct: clamp(quantize(p.damagePct, SNAPSHOT_QUANT_SCALE), DAMAGE_PCT_MIN, DAMAGE_PCT_MAX),
      stocks: clamp(Math.trunc(p.stocks), 0, MAX_PVE_HERO_STOCKS),
      grounded: p.grounded,
      facing: p.facing,
      jumpsLeft: clamp(Math.trunc(p.jumpsLeft), 0, 4),
      shielding: p.actionState === 'shield',
      fighterId: p.fighterId,
      heldItem: p.heldItem,
      heldItemUses: Math.max(0, Math.trunc(p.heldItemUses)),
      ultimateCharge: clamp(
        quantize(p.ultimateCharge, SNAPSHOT_QUANT_SCALE),
        0,
        ULTIMATE_CHARGE_MAX,
      ),
      comboCount: Math.max(0, Math.trunc(p.comboCount)),
      ...(includePveMeta ? { team: p.team, role: p.role } : {}),
      ...(p.maxHp > 0
        ? {
            hp: Math.max(0, quantize(p.hp, SNAPSHOT_QUANT_SCALE)),
            maxHp: Math.max(1, quantize(p.maxHp, SNAPSHOT_QUANT_SCALE)),
          }
        : {}),
      ...(world.arena.beltPlane !== undefined ? { z: quantize(p.z, SNAPSHOT_QUANT_SCALE) } : {}),
      ...(isPvpMode
        ? {
            armorHp: clamp(quantize(p.armorHp, SNAPSHOT_QUANT_SCALE), 0, ARMOR_MAX_CAP_HP),
            maxArmorHp: clamp(quantize(p.maxArmorHp, SNAPSHOT_QUANT_SCALE), 1, ARMOR_MAX_CAP_HP),
            armorBroken: p.armorBroken,
          }
        : {}),
    });
  }

  let pveView: WorldView['pve'];
  if (world.pve !== null) {
    const boss = world.players.find(
      (pl) => pl.role === 'boss' && (pl.lifecycle === 'ALIVE' || pl.lifecycle === 'FALLING'),
    );
    const bossHpPct =
      boss && boss.maxHp > 0
        ? clamp(quantize((boss.hp / boss.maxHp) * 100, SNAPSHOT_QUANT_SCALE), 0, 100)
        : null;
    pveView = {
      missionId: world.pve.missionId,
      zoneIndex: world.pve.scrollZoneIndex,
      waveIndex: world.pve.waveIndex,
      bossId: boss?.enemyKind ?? null,
      bossHpPct,
      bossPhase: boss?.bossPhase ?? 1,
    };
  }

  return {
    tick: world.roundTick,
    matchTick: world.matchTick,
    dt: DT,
    round: world.round,
    totalRounds: world.totalRounds,
    timeLeftSec: quantize(Math.max(0, world.phaseTimeLeftSec), RATIO_QUANT_SCALE),
    wisherId: world.wisherId,
    arena,
    players,
    entities: packWorldEntities(world.entities, hasBeltPlane),
    zones: packWorldZones(world.zones),
    ...(pveView !== undefined ? { pve: pveView } : {}),
  };
}
