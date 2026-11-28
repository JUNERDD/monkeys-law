import {
  DT,
  MAX_STAGE_PLATFORMS,
  SKETCH_CHALK_MAX,
  SKETCH_COOLDOWN_TICKS,
  SKETCH_KIND_LABELS,
  SKETCH_MAX_COMMIT_DISTANCE_PX,
  SKETCH_MAX_CONSTRUCTS_PER_PLAYER,
  SKETCH_MAX_ROOM_CONSTRUCTS,
  SKETCH_MAX_ROOM_DEFINITIONS,
  SKETCH_SHIELD_TICKS,
  SKETCH_WALL_PROXIMITY_PX,
  buildCanonicalSketchStrokes,
  clamp,
  isSketchBrawlMode,
  isSketchConstructKind,
  normalizeStrokesForStorage,
  recognizeGamepadSketchPreset,
  recognizeSketchStrokes,
  resolveChalkSwatch,
  synthesizeSketchStats,
  type PlatformStyleTag,
  type SketchCommitPayload,
  type SketchVectorDef,
} from '@monkeys-law/shared';
import { detachRidersFromPlatform } from '../maps/dynamicPlatforms.js';
import type { InstantiatedPlatform } from '../stageLayouts.js';
import {
  findPlayer,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';

export interface CommitSketchResult {
  readonly ok: boolean;
  readonly reason?:
    | 'INVALID_MODE'
    | 'INVALID_PHASE'
    | 'PLAYER_UNAVAILABLE'
    | 'ON_COOLDOWN'
    | 'TOO_SMALL'
    | 'INSUFFICIENT_CHALK';
  readonly sketch?: SketchVectorDef;
}

export function isSketchNearSolidWall(world: WorldState, x: number, y: number): boolean {
  const pad = SKETCH_WALL_PROXIMITY_PX;
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.state === 'broken' || plat.sketchId !== undefined) {
      continue;
    }
    const left = plat.x - plat.w * 0.5 - pad;
    const right = plat.x + plat.w * 0.5 + pad;
    const top = plat.y - plat.h * 0.5 - pad;
    const bottom = plat.y + plat.h * 0.5 + pad;
    if (x >= left && x <= right && y >= top && y <= bottom) {
      return true;
    }
  }
  return false;
}

export function eraseSketchPlatformAtIndex(world: WorldState, index: number, emitFx = true): void {
  const plat = world.arena.platforms[index];
  if (!plat) return;
  detachRidersFromPlatform(world, plat.id);
  world.arena.platforms.splice(index, 1);
  if (emitFx) {
    world.events.push(
      { k: 'sfx', id: 'chalk_erase', x: plat.x, y: plat.y, vol: 0.7 },
      { k: 'fx', preset: 'chalk_dust', x: plat.x, y: plat.y, color: '#F8FAFC', count: 7 },
    );
  }
}

function enforceSketchConstructQuotas(world: WorldState, ownerId: string): void {
  const ownedIndices: number[] = [];
  const allIndices: number[] = [];
  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.sketchId === undefined) continue;
    allIndices.push(i);
    if (plat.sketchOwnerId === ownerId) {
      ownedIndices.push(i);
    }
  }

  // Evict oldest player-owned construct first when at per-player cap
  while (ownedIndices.length >= SKETCH_MAX_CONSTRUCTS_PER_PLAYER) {
    const idx = ownedIndices.shift()!;
    eraseSketchPlatformAtIndex(world, idx, true);
    for (let k = 0; k < ownedIndices.length; k++) {
      if (ownedIndices[k]! > idx) ownedIndices[k]!--;
    }
    const allPos = allIndices.indexOf(idx);
    if (allPos >= 0) allIndices.splice(allPos, 1);
    for (let k = 0; k < allIndices.length; k++) {
      if (allIndices[k]! > idx) allIndices[k]!--;
    }
  }

  // Evict oldest room-wide sketch construct when at room or wire platform cap
  while (
    allIndices.length > 0 &&
    (allIndices.length >= SKETCH_MAX_ROOM_CONSTRUCTS ||
      world.arena.platforms.length >= MAX_STAGE_PLATFORMS)
  ) {
    const idx = allIndices.shift()!;
    eraseSketchPlatformAtIndex(world, idx, true);
    for (let k = 0; k < allIndices.length; k++) {
      if (allIndices[k]! > idx) allIndices[k]!--;
    }
  }
}

function resolveConstructStyleTag(kind: 'platform' | 'wall' | 'spring'): PlatformStyleTag {
  if (kind === 'wall') return 'ink_wall';
  if (kind === 'spring') return 'ink_spring';
  return 'ink_platform';
}

function clampConstructPosition(
  world: WorldState,
  player: PlayerState,
  rawX: number,
  rawY: number,
): { readonly x: number; readonly y: number } {
  const dx = rawX - player.x;
  const dy = rawY - player.y;
  const dist = Math.hypot(dx, dy);
  let x = rawX;
  let y = rawY;
  if (dist > SKETCH_MAX_COMMIT_DISTANCE_PX && dist > 1e-4) {
    const scale = SKETCH_MAX_COMMIT_DISTANCE_PX / dist;
    x = player.x + dx * scale;
    y = player.y + dy * scale;
  }
  const bz = world.arena.blastZone;
  return {
    x: clamp(x, bz.left + 80, bz.right - 80),
    y: clamp(y, bz.top + 80, bz.bottom - 80),
  };
}

/**
 * Authoritatively recognizes, validates, charges chalk, and instantiates a player's
 * real-time Ink Forge sketch (tactical construct or peel-to-equip weapon).
 */
export function commitPlayerSketch(
  world: WorldState,
  playerId: string,
  payload: SketchCommitPayload,
): CommitSketchResult {
  if (!isSketchBrawlMode(world.matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (world.phase !== 'ROUND_ACTIVE' && world.phase !== 'LOBBY_WARMUP') {
    return { ok: false, reason: 'INVALID_PHASE' };
  }

  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE' || player.hitstunTicks > 2 || player.dizzyTicks > 0) {
    return { ok: false, reason: 'PLAYER_UNAVAILABLE' };
  }
  if (player.sketchCooldownTicks > 0) {
    return { ok: false, reason: 'ON_COOLDOWN' };
  }

  const rec = payload.gamepadPreset
    ? recognizeGamepadSketchPreset(payload.gamepadPreset, player.x, player.y)
    : payload.strokes
      ? recognizeSketchStrokes(payload.strokes)
      : null;

  if (!rec) {
    return { ok: false, reason: 'TOO_SMALL' };
  }

  const anchor = clampConstructPosition(world, player, rec.bounds.centerX, rec.bounds.centerY);
  const peeledFromWall = isSketchNearSolidWall(world, anchor.x, anchor.y);
  const stats = synthesizeSketchStats(rec, peeledFromWall);

  if (player.chalk + 1e-4 < stats.chalkCost) {
    if (!player.isBot && world.matchTick - player.lastSketchWarnTick >= 10) {
      player.lastSketchWarnTick = world.matchTick;
      world.events.push({
        k: 'float',
        text: `NEED ${stats.chalkCost} CHALK`,
        textZh: `需 ${stats.chalkCost} 灵墨`,
        x: player.x,
        y: player.y - player.radius - 16,
        color: '#94A3B8',
      });
    }
    return { ok: false, reason: 'INSUFFICIENT_CHALK' };
  }

  player.chalk = clamp(player.chalk - stats.chalkCost, 0, SKETCH_CHALK_MAX);
  player.sketchCooldownTicks = SKETCH_COOLDOWN_TICKS;
  player.sketchShieldTicks = SKETCH_SHIELD_TICKS;

  const swatch = resolveChalkSwatch(payload.color, player.joinedOrder);
  const storedStrokes = payload.gamepadPreset
    ? buildCanonicalSketchStrokes(rec.kind, rec.attachment)
    : normalizeStrokesForStorage(payload.strokes!);

  const sketchId = `sk_${world.nextSketchSeq++}`;
  const sketchDef: SketchVectorDef = {
    id: sketchId,
    ownerId: player.id,
    kind: rec.kind,
    attachment: rec.attachment,
    weaponKind: (stats.weaponKind as SketchVectorDef['weaponKind']) ?? null,
    color: swatch.color,
    accentColor: swatch.accent,
    sizeRatio: Math.round(stats.sizeRatio * 100) / 100,
    aspectRatio: Math.round(stats.aspectRatio * 100) / 100,
    peeledFromWall,
    strokes: storedStrokes,
  };

  world.sketches.push(sketchDef);
  while (world.sketches.length > SKETCH_MAX_ROOM_DEFINITIONS) {
    world.sketches.shift();
  }
  world.pendingDefinedSketches.push({
    sketch: sketchDef,
    peelX: anchor.x,
    peelY: anchor.y,
  });

  const label = SKETCH_KIND_LABELS[rec.kind];
  if (isSketchConstructKind(rec.kind) && stats.construct) {
    enforceSketchConstructQuotas(world, player.id);
    const c = stats.construct;
    const platKind =
      rec.kind === 'wall' ? 'breakable_wall' : rec.kind === 'spring' ? 'spring' : 'passthrough';
    const plat: InstantiatedPlatform = {
      id: `skp_${sketchId}`,
      x: anchor.x,
      y: anchor.y,
      w: c.platformW,
      h: c.platformH,
      kind: platKind,
      passThrough: rec.kind === 'platform',
      vx: 0,
      vy: 0,
      state: 'intact',
      hp: c.hp,
      maxHp: c.hp,
      destructible: true,
      material: 'crystal',
      styleTag: resolveConstructStyleTag(rec.kind as 'platform' | 'wall' | 'spring'),
      originX: anchor.x,
      originY: anchor.y,
      ...(rec.kind === 'spring' ? { bounceSpeed: Math.round(840 * c.bounceMult) } : {}),
      crumbleTimer: 0,
      respawnTimer: 0,
      rebuildTicks: 0,
      activeFlashTimer: 0.25,
      sketchOwnerId: player.id,
      sketchId,
      sketchTtlTicks: Math.max(30, Math.round(c.ttlSec / DT)),
      ...(c.canReflect ? { sketchReflects: true } : {}),
      ...(rec.kind === 'spring' ? { sketchSpringUsesLeft: 3 } : {}),
    };
    world.arena.platforms.push(plat);
    world.events.push(
      { k: 'sfx', id: 'chalk_draw', x: anchor.x, y: anchor.y, pitch: peeledFromWall ? 1.15 : 1.0 },
      { k: 'fx', preset: 'chalk_dust', x: anchor.x, y: anchor.y, color: swatch.color, count: 8 },
      {
        k: 'float',
        text: peeledFromWall ? `${label.en.toUpperCase()} -25%` : label.en.toUpperCase(),
        textZh: peeledFromWall ? `${label['zh-CN']} 省墨` : label['zh-CN'],
        x: anchor.x,
        y: anchor.y - c.platformH * 0.5 - 14,
        color: swatch.color,
      },
    );
  } else if (stats.weapon) {
    const w = stats.weapon;
    player.heldItem = w.weaponKind;
    player.heldItemUses = w.uses;
    player.heldItemMaxUses = w.uses;
    player.heldSketchId = sketchId;
    player.heldSketchSpec = w;
    player.itemFireCooldown = 0;
    recomputePlayerModifiers(world, player);

    world.events.push(
      { k: 'sfx', id: 'chalk_peel', x: anchor.x, y: anchor.y, pitch: peeledFromWall ? 1.12 : 0.96 },
      { k: 'fx', preset: 'chalk_dust', x: anchor.x, y: anchor.y, color: swatch.color, count: 10 },
      { k: 'fx', preset: 'stars', x: player.x, y: player.y, color: swatch.accent, count: 4 },
      {
        k: 'float',
        text: peeledFromWall ? `PEEL! ${label.en.toUpperCase()}` : label.en.toUpperCase(),
        textZh: peeledFromWall ? `撕墙！${label['zh-CN']}` : label['zh-CN'],
        x: player.x,
        y: player.y - player.radius - 18,
        color: swatch.color,
      },
    );
  }

  return { ok: true, sketch: sketchDef };
}
