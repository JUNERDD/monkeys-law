import {
  COLLAPSE_MIASMA_DPS_MAX,
  COLLAPSE_MIASMA_DPS_MIN,
  COLLAPSE_OVERTIME_CLOSEOUT_SEC,
  COLLAPSE_OVERTIME_DPS,
  COLLAPSE_PLATFORM_CRACK_LEAD_SEC,
  DT,
  MOD_RADIUS_FLOOR,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  getMapCatalogEntry,
  isPveMatchMode,
  type BlastZone,
  type MapCollapseProfile,
} from '@monkeys-law/shared';
import { detachRidersFromPlatform } from '../maps/dynamicPlatforms.js';
import { clearTransientCombatState, type PlatformState, type WorldState } from '../world.js';
import { pushCoalescedShake } from './combatTypes.js';
import { applyPassiveCorrosionDamage } from './knockbackAndShield.js';
import {
  computeCollapseBoundsForProfile,
  isPointOutsideCollapseBounds,
} from './stageCollapseGeometry.js';

export { computeCollapseBoundsForProfile };

const COLLAPSE_WARNING_LEAD_SEC = 8;
const MAX_COLLAPSE_FX_PER_TICK = 3;

function findPreservedCorePlatformId(
  platforms: readonly PlatformState[],
  profile: MapCollapseProfile,
): string | null {
  let sanctuaryId: string | null = null;
  let sanctuaryDist = Number.POSITIVE_INFINITY;
  let fallbackId: string | null = null;
  let fallbackDist = Number.POSITIVE_INFINITY;

  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!plat || plat.state === 'broken' || plat.kind !== 'solid' || plat.sketchId !== undefined) {
      continue;
    }
    const dist = Math.hypot(plat.x, plat.y - 220);
    const inSanctuary =
      plat.y >= profile.finalTopY &&
      plat.y <= profile.finalBottomY &&
      plat.x + plat.w * 0.5 >= -profile.finalHalfWidth &&
      plat.x - plat.w * 0.5 <= profile.finalHalfWidth;
    if (inSanctuary && dist < sanctuaryDist) {
      sanctuaryDist = dist;
      sanctuaryId = plat.id;
    }
    if (dist < fallbackDist) {
      fallbackDist = dist;
      fallbackId = plat.id;
    }
  }
  return sanctuaryId ?? fallbackId;
}

function stepCollapsedPlatforms(
  world: WorldState,
  bounds: BlastZone,
  profile: MapCollapseProfile,
): void {
  const corePlatformId = findPreservedCorePlatformId(world.arena.platforms, profile);
  let crackFx = 0;
  let pulseFx = 0;
  let shatterFx = 0;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.id === corePlatformId || plat.sketchId !== undefined) continue;

    if (!plat.collapsedByZone && isPointOutsideCollapseBounds(plat.x, plat.y, bounds)) {
      plat.collapsedByZone = true;
      if (plat.state !== 'broken') {
        const prev = plat.state === 'cracked' && plat.crumbleTimer > 0 ? plat.crumbleTimer : 99;
        plat.state = 'cracked';
        plat.crumbleTimer = Math.min(prev, COLLAPSE_PLATFORM_CRACK_LEAD_SEC);
        if (crackFx < MAX_COLLAPSE_FX_PER_TICK) {
          crackFx += 1;
          world.events.push(
            { k: 'sfx', id: 'stone_crack', x: plat.x, y: plat.y, pitch: 0.85 },
            { k: 'fx', preset: 'debris_stone', x: plat.x, y: plat.y, count: 6 },
            { k: 'fx', preset: 'smoke', x: plat.x, y: plat.y, color: profile.hazardHex, count: 3 },
          );
        }
      }
    }

    if (plat.collapsedByZone && plat.state !== 'broken') {
      if (plat.state !== 'cracked') plat.state = 'cracked';
      plat.crumbleTimer = Math.max(0, plat.crumbleTimer - DT);
      if (plat.crumbleTimer <= 1e-6) {
        plat.crumbleTimer = 0;
        plat.state = 'broken';
        plat.vx = 0;
        plat.vy = 0;
        if (shatterFx < MAX_COLLAPSE_FX_PER_TICK) {
          shatterFx += 1;
          world.events.push(
            { k: 'sfx', id: 'stone_shatter', x: plat.x, y: plat.y, vol: 0.78 },
            { k: 'fx', preset: 'debris_stone', x: plat.x, y: plat.y, count: 10 },
            { k: 'fx', preset: 'smoke', x: plat.x, y: plat.y, color: profile.hazardHex, count: 4 },
            { k: 'fx', preset: 'sparks', x: plat.x, y: plat.y, color: profile.hazardHex, count: 4 },
          );
        }
        detachRidersFromPlatform(world, plat.id);
      } else if ((world.roundTick + i * 5) % 18 === 0 && pulseFx < MAX_COLLAPSE_FX_PER_TICK) {
        pulseFx += 1;
        const isMetallic = plat.material === 'steel' || plat.material === 'crystal';
        world.events.push(
          { k: 'fx', preset: 'debris_stone', x: plat.x, y: plat.y, count: 3 },
          {
            k: 'fx',
            preset: isMetallic ? 'sparks' : 'smoke',
            x: plat.x,
            y: plat.y,
            color: profile.hazardHex,
            count: 3,
          },
        );
      }
    }
  }
}

function stepMiasmaAndOvertimeTremor(
  world: WorldState,
  bounds: BlastZone,
  profile: MapCollapseProfile,
  progress: number,
  overtimeProgress: number,
): void {
  if (world.roundTick % 15 === 0) {
    const dps =
      overtimeProgress > 0
        ? COLLAPSE_OVERTIME_DPS
        : COLLAPSE_MIASMA_DPS_MIN + (COLLAPSE_MIASMA_DPS_MAX - COLLAPSE_MIASMA_DPS_MIN) * progress;
    const damage = dps * 0.5;
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (!p || p.lifecycle !== 'ALIVE' || !isPointOutsideCollapseBounds(p.x, p.y, bounds)) {
        continue;
      }
      applyPassiveCorrosionDamage(world, {
        attacker: null,
        victim: p,
        damage,
        fxColor: profile.hazardHex,
      });
    }
  }

  if (overtimeProgress <= 0 || world.roundTick % 30 !== 0) return;

  let anyTremor = false;
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (
      !p ||
      p.lifecycle !== 'ALIVE' ||
      p.invulnTicks > 0 ||
      !isPointOutsideCollapseBounds(p.x, p.y, bounds)
    ) {
      continue;
    }
    const signX = Math.abs(p.x) > 8 ? (p.x > 0 ? 1 : -1) : world.combatRng() < 0.5 ? -1 : 1;
    const mag = 540 + overtimeProgress * 640 + Math.min(500, p.damagePct * 2.5);
    const v = clampVector2D(
      p.vx + signX * mag * 0.85,
      Math.min(p.vy, 0) - mag * 0.62,
      TERMINAL_SPEED,
    );
    p.vx = v.x;
    p.vy = v.y;
    p.grounded = false;
    p.standingPlatformId = null;
    p.ledgePlatformId = null;
    p.ledgeSide = null;
    p.ledgeHangTicks = 0;
    p.ledgeGrabRefreshed = true;
    p.hitstunTicks = Math.max(p.hitstunTicks, 12);
    p.actionState = 'hitstun';
    p.actionTick = 0;
    p.actionDurationTicks = p.hitstunTicks;
    clearTransientCombatState(p);
    world.events.push({
      k: 'fx',
      preset: 'shockwave',
      x: p.x,
      y: p.y,
      color: profile.hazardHex,
      count: 1,
    });
    anyTremor = true;
  }
  if (anyTremor) pushCoalescedShake(world, 0.24, 110);
}

/**
 * Advances the per-map PvP poison-zone and progressive platform collapse during `ROUND_ACTIVE`.
 */
export function stepStageCollapse(world: WorldState): void {
  world.arena.suddenDeath = false;
  if (world.phase !== 'ROUND_ACTIVE' || isPveMatchMode(world.matchMode) || world.pve !== null) {
    world.arena.collapseBounds = null;
    world.arena.collapseProgress = 0;
    world.arena.shrinkWarning = false;
    return;
  }

  const profile = getMapCatalogEntry(world.arena.mapId).collapseProfile;
  world.arena.collapseElapsedSec += DT * Math.max(0.25, world.arena.shrinkRateMult);
  const elapsed = world.arena.collapseElapsedSec;

  if (elapsed < profile.startSec) {
    world.arena.collapseBounds = null;
    world.arena.collapseProgress = 0;
    world.arena.shrinkWarning = elapsed >= profile.startSec - COLLAPSE_WARNING_LEAD_SEC;
    return;
  }

  world.arena.shrinkWarning = true;
  if (!world.arena.collapseAnnounced) {
    world.arena.collapseAnnounced = true;
    world.events.push(
      { k: 'voice', id: 'announce_event' },
      { k: 'voice', id: 'announce_stage_collapse' },
      { k: 'sfx', id: 'event_alert' },
      { k: 'sfx', id: 'gong' },
      {
        k: 'announce',
        tone: 'warning',
        icon: '☠️',
        text: 'STAGE COLLAPSE! Poison zone closing in!',
        textZh: '战场崩塌！毒圈正在收缩！',
      },
    );
    pushCoalescedShake(world, 0.42, 220);
  }

  const progress = clamp((elapsed - profile.startSec) / Math.max(1, profile.durationSec), 0, 1);
  const overtimeStart = profile.startSec + profile.durationSec;
  const overtimeProgress =
    elapsed > overtimeStart
      ? clamp((elapsed - overtimeStart) / COLLAPSE_OVERTIME_CLOSEOUT_SEC, 0, 1)
      : 0;

  if (overtimeProgress > 0 && !world.arena.collapseOvertimeAnnounced) {
    world.arena.collapseOvertimeAnnounced = true;
    world.events.push(
      { k: 'sfx', id: 'event_alert' },
      {
        k: 'announce',
        tone: 'warning',
        icon: '☠️',
        text: 'FINAL COLLAPSE! Nowhere left to hide!',
        textZh: '终极塌缩！全图毒雾降临！',
      },
    );
    pushCoalescedShake(world, 0.36, 180);
  }

  world.arena.collapseProgress = progress;
  const bounds = computeCollapseBoundsForProfile(
    world.arena.playableBounds,
    world.arena.baseBlastZone,
    profile,
    progress,
    overtimeProgress,
  );
  world.arena.collapseBounds = bounds;

  stepCollapsedPlatforms(world, bounds, profile);
  stepMiasmaAndOvertimeTremor(world, bounds, profile, progress, overtimeProgress);

  const bzProgress = clamp(progress * 0.85 + overtimeProgress * 0.15, 0, 1);
  const base = world.arena.baseBlastZone;
  const targetLeft = -profile.finalHalfWidth - 460 + overtimeProgress * 180;
  const targetRight = profile.finalHalfWidth + 460 - overtimeProgress * 180;
  const targetTop = profile.finalTopY - 480 + overtimeProgress * 180;
  const targetBottom = profile.finalBottomY + 380 - overtimeProgress * 120;
  world.arena.blastZone = {
    left: Math.min(
      -profile.finalHalfWidth - 260,
      base.left + (targetLeft - base.left) * bzProgress,
    ),
    right: Math.max(
      profile.finalHalfWidth + 260,
      base.right + (targetRight - base.right) * bzProgress,
    ),
    top: Math.min(profile.finalTopY - 260, base.top + (targetTop - base.top) * bzProgress),
    bottom: Math.max(
      profile.finalBottomY + 240,
      base.bottom + (targetBottom - base.bottom) * bzProgress,
    ),
  };

  const radiusFloor = Math.max(MOD_RADIUS_FLOOR, world.arena.minRadius);
  world.arena.radius = Math.max(
    radiusFloor,
    world.arena.baseRadius - (world.arena.baseRadius - radiusFloor) * bzProgress,
  );
}
