import { clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer, PveScrollBounds } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import {
  AIR_WALL_SHATTER_SEC,
  drawLockedZoneCurtain,
  drawProximityWallFlare,
  drawRunePylon,
  drawUnlockShatterEffect,
  drawZCurbProximityShimmer,
} from './airWallBarrierShapes.js';
import { resolveBeltBiome } from './beltBiomePalettes.js';
import { readArenaBeltPlane } from './beltScrollBackdrop.js';
import { registerPanoramaCacheCleaner } from './beltScrollRoadCache.js';
import type { WorldBounds } from './types.js';

const LOCKED_PROXIMITY_DIST = 140;
const UNLOCKED_PROXIMITY_DIST = 110;
const Z_CURB_PROXIMITY_DIST = 30;

interface AirWallAnimState {
  prevLocked: boolean;
  prevMaxX: number;
  shatterAgeSec: number;
  shatterX: number;
  lastNowMs: number;
}

const airWallStateByCtx = new WeakMap<CanvasRenderingContext2D, AirWallAnimState>();

export function clearAirWallBarrierState(ctx: CanvasRenderingContext2D): void {
  airWallStateByCtx.delete(ctx);
}

registerPanoramaCacheCleaner(clearAirWallBarrierState);

function getAirWallState(ctx: CanvasRenderingContext2D, nowMs: number): AirWallAnimState {
  let st = airWallStateByCtx.get(ctx);
  if (!st) {
    st = {
      prevLocked: false,
      prevMaxX: 0,
      shatterAgeSec: AIR_WALL_SHATTER_SEC + 1,
      shatterX: 0,
      lastNowMs: nowMs,
    };
    airWallStateByCtx.set(ctx, st);
  }
  return st;
}

/**
 * Renders visible cel-vector air walls in `1.0x` world space matching exact engine clamping bounds:
 * - Locked PvE encounter barriers (`scrollBounds.locked`) at `minX` & `maxX` with rune pylons,
 *   chevron energy curtain, hero proximity flare, and `0.35s` unlock shatter on `true -> false`.
 * - Unlocked backstop / stage-edge / walkable Z-curb proximity shimmers so no barrier feels invisible.
 */
export function drawAirWallBarriers(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  players: readonly PackedPlayer[],
  theme: MapVisualTheme,
  nowMs: number,
  scrollBounds: PveScrollBounds | null,
  viewport?: WorldBounds,
): void {
  const belt = readArenaBeltPlane(arena);
  const wb = arena.worldBounds ?? arena.blastZone;
  const biome = resolveBeltBiome(theme.themeStyle, belt?.biomeTheme);
  const time = nowMs * 0.001;

  const state = getAirWallState(ctx, nowMs);
  const rawDtSec = state.lastNowMs > 0 ? clamp((nowMs - state.lastNowMs) * 0.001, 0, 0.1) : 0;
  state.lastNowMs = nowMs;
  if (state.shatterAgeSec <= AIR_WALL_SHATTER_SEC) state.shatterAgeSec += rawDtSec;

  const isLocked = scrollBounds?.locked === true;
  if (state.prevLocked && scrollBounds && !scrollBounds.locked) {
    state.shatterAgeSec = 0;
    state.shatterX = state.prevMaxX;
  }
  state.prevLocked = isLocked;
  if (scrollBounds) state.prevMaxX = Math.min(wb.right, scrollBounds.maxX);

  const leftWallX = scrollBounds ? Math.max(wb.left, scrollBounds.minX) : wb.left;
  const rightWallX = scrollBounds ? Math.min(wb.right, scrollBounds.maxX) : wb.right;
  const topY = belt ? belt.groundY + belt.minZ : wb.top + 140;
  const botY = belt ? belt.groundY + belt.maxZ : wb.bottom - 140;
  // Ground belt-scroll barrier posts & curtains inside the upper road curb (never poking onto palisades)
  const upperCurbY = belt ? topY - 12 : topY;
  const barrierTopY = belt ? Math.min(botY - 28, upperCurbY + 46) : topY;

  let leftProx = 0;
  let leftProxY = (barrierTopY + botY) * 0.5;
  let rightProx = 0;
  let rightProxY = (barrierTopY + botY) * 0.5;
  const xThresh = isLocked ? LOCKED_PROXIMITY_DIST : UNLOCKED_PROXIMITY_DIST;

  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.lifecycle !== 'ALIVE' || p.team === 'enemies' || p.team === 'neutral') continue;
    const py = belt ? p.y + (typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0) : p.y;
    const contactRadius = scrollBounds ? p.radius : 0;
    const dLeft = Math.abs(p.x - contactRadius - leftWallX);
    if (dLeft <= xThresh) {
      const prox = clamp(1 - dLeft / xThresh, 0, 1);
      if (prox > leftProx) {
        leftProx = prox;
        leftProxY = clamp(py, topY, botY);
      }
    }
    const dRight = Math.abs(rightWallX - (p.x + contactRadius));
    if (dRight <= xThresh) {
      const prox = clamp(1 - dRight / xThresh, 0, 1);
      if (prox > rightProx) {
        rightProx = prox;
        rightProxY = clamp(py, topY, botY);
      }
    }

    if (belt && typeof p.z === 'number' && Number.isFinite(p.z)) {
      const dTopZ = p.z - belt.minZ;
      if (dTopZ >= -4 && dTopZ <= Z_CURB_PROXIMITY_DIST) {
        drawZCurbProximityShimmer(
          ctx,
          p.x,
          topY,
          1,
          clamp(1 - Math.max(0, dTopZ) / Z_CURB_PROXIMITY_DIST, 0.2, 1),
          biome.accent[0],
        );
      }
      const dBotZ = belt.maxZ - p.z;
      if (dBotZ >= -4 && dBotZ <= Z_CURB_PROXIMITY_DIST) {
        drawZCurbProximityShimmer(
          ctx,
          p.x,
          botY,
          -1,
          clamp(1 - Math.max(0, dBotZ) / Z_CURB_PROXIMITY_DIST, 0.2, 1),
          biome.accent[0],
        );
      }
    }
  }

  if (isLocked && belt) {
    if (!viewport || (leftWallX >= viewport.left - 80 && leftWallX <= viewport.right + 80)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(leftWallX - 64, upperCurbY, 128, botY - upperCurbY + 32);
      ctx.clip();
      drawLockedZoneCurtain(
        ctx,
        leftWallX,
        barrierTopY,
        botY,
        1,
        time,
        biome.curb[0],
        leftProx,
        leftProxY,
      );
      ctx.restore();
    }
    if (!viewport || (rightWallX >= viewport.left - 80 && rightWallX <= viewport.right + 80)) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(rightWallX - 64, upperCurbY, 128, botY - upperCurbY + 32);
      ctx.clip();
      drawLockedZoneCurtain(
        ctx,
        rightWallX,
        barrierTopY,
        botY,
        -1,
        time,
        biome.curb[0],
        rightProx,
        rightProxY,
      );
      ctx.restore();
    }
  } else {
    if (belt && scrollBounds) {
      if (!viewport || (leftWallX >= viewport.left - 60 && leftWallX <= viewport.right + 60)) {
        drawRunePylon(ctx, leftWallX, barrierTopY, biome.accent[0], biome.curb[0], leftProx);
        drawRunePylon(ctx, leftWallX, botY, biome.accent[0], biome.curb[0], leftProx);
      }
      if (!viewport || (rightWallX >= viewport.left - 60 && rightWallX <= viewport.right + 60)) {
        drawRunePylon(ctx, rightWallX, barrierTopY, biome.accent[0], biome.curb[0], rightProx);
        drawRunePylon(ctx, rightWallX, botY, biome.accent[0], biome.curb[0], rightProx);
      }
    }
    if (leftProx > 0.01) {
      drawProximityWallFlare(
        ctx,
        leftWallX,
        leftProxY,
        1,
        leftProx,
        biome.accent[0],
        '#FEF08A',
        time,
      );
    }
    if (rightProx > 0.01) {
      drawProximityWallFlare(
        ctx,
        rightWallX,
        rightProxY,
        -1,
        rightProx,
        biome.accent[0],
        '#FEF08A',
        time,
      );
    }
  }

  if (belt && state.shatterAgeSec >= 0 && state.shatterAgeSec <= AIR_WALL_SHATTER_SEC) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(state.shatterX - 120, upperCurbY, 240, botY - upperCurbY + 60);
    ctx.clip();
    drawUnlockShatterEffect(ctx, state.shatterX, barrierTopY, botY, state.shatterAgeSec);
    ctx.restore();
  }
}
