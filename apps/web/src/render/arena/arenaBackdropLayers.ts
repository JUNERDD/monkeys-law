import { clamp, getPlatformSurfaceYAtX } from '@monkeys-law/shared';
import type {
  PackedArena,
  PackedEntity,
  PackedPlatform,
  PackedPlayer,
  PackedProp,
} from '@monkeys-law/shared';
import { CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { isBeltCollisionFloor } from '../props/platformCommon.js';
import { getActorVisualOffset } from '../mascotDraw.js';
import type { MascotSpringStore } from '../mascotDraw.js';
import type { ArenaCamera } from './arenaCamera.js';
import { getCachedDangerGradient, getCachedVignetteGradient } from './backdropGradientCache.js';
import { drawPvpStageBackdrop, readArenaBeltPlane } from './beltScrollBackdrop.js';
import { drawBeltPanoramaBackdrop } from './beltBiomePanorama.js';
import type { BeltPlaneSpec, ResolvedGraphicsProfile, WorldBounds } from './types.js';

const scratchShadowPlatforms: PackedPlatform[] = [];

function readDepthZ(obj: { readonly z?: number }, hasBeltPlane: boolean): number {
  return hasBeltPlane && typeof obj.z === 'number' && Number.isFinite(obj.z) ? obj.z : 0;
}

/** Light has no cast shadow. Resting items already paint contact at their actual feet. */
function castsEntityShadow(ent: PackedEntity): boolean {
  if (ent.shape === 'beam' || ent.shape === 'column') return false;
  if (ent.pickupKind || ent.lootKind) return ent.vy !== 0;
  return (
    ent.visualKind !== 'lightning_bolt' &&
    ent.visualKind !== 'rail_beam' &&
    ent.visualKind !== 'solar_beam' &&
    ent.visualKind !== 'magma_geyser'
  );
}

function drawShadowBelow(
  ctx: CanvasRenderingContext2D,
  x: number,
  bottomY: number,
  halfSpan: number,
  viewport: WorldBounds | undefined,
  beltPlane: BeltPlaneSpec | null,
  zOff = 0,
): void {
  if (isOutsideViewport(viewport, x, bottomY + zOff + 110, halfSpan, 150)) return;
  let bestY = Infinity;
  for (let i = 0; i < scratchShadowPlatforms.length; i++) {
    const p = scratchShadowPlatforms[i]!;
    const top = getPlatformSurfaceYAtX(p, x);
    if (x >= p.x - p.w * 0.5 + 4 && x <= p.x + p.w * 0.5 - 4 && top >= bottomY - 8 && top < bestY) {
      bestY = top;
    }
  }
  const dist = Number.isFinite(bestY)
    ? Math.max(0, bestY - bottomY)
    : beltPlane
      ? ((bestY = beltPlane.groundY + zOff), Math.max(0, beltPlane.groundY - bottomY))
      : Infinity;
  if (dist > 260) return;
  const f = clamp(1 - dist / 260, 0.2, 1);
  ctx.globalAlpha = 0.38 * f;
  ctx.beginPath();
  ctx.ellipse(x, bestY + 2, halfSpan * 0.92 * f, Math.max(3, 5.5 * f), 0, 0, Math.PI * 2);
  ctx.fill();
}

export function drawLayer0StageBackdrop(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  arena: PackedArena,
  theme: MapVisualTheme,
  nowMs: number,
  reducedMotion: boolean,
  profile?: ResolvedGraphicsProfile,
  disableParallax = false,
  dpr = 1,
): void {
  const { width, height } = camera;
  const time = reducedMotion ? 1.5 : nowMs * 0.001;
  const beltPlane = readArenaBeltPlane(arena);

  if (beltPlane) drawBeltPanoramaBackdrop(ctx, camera, arena, theme, beltPlane, dpr, profile);
  else drawPvpStageBackdrop(ctx, camera, arena, theme, profile, disableParallax);

  if (profile?.enableBackdropMotes ?? true) {
    ctx.save();
    const isRising = theme.themeStyle === 'foundry' || theme.themeStyle === 'abyss';
    const isSnow = theme.themeStyle === 'glacier';
    for (let i = 0; i < 6; i++) {
      const seed = i * 53.7;
      const fx = ((seed + time * (isRising ? 12 : isSnow ? 8 : 18)) % 100) / 100;
      const rawFy = isRising
        ? 1 - ((seed * 0.37 + time * 0.11) % 1)
        : isSnow
          ? (seed * 0.31 + time * 0.09) % 1
          : (seed * 0.29 + Math.sin(time * 0.5 + i) * 0.08) % 1;
      ctx.fillStyle = theme.moteColors[i % 2] ?? '#FFFFFF';
      ctx.globalAlpha = 0.11 + Math.sin(time * 2.2 + i) * 0.02;
      ctx.beginPath();
      ctx.arc(fx * width, (((rawFy % 1) + 1) % 1) * height, 1.5 + (i % 3) * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (arena.themeTint) {
    ctx.save();
    ctx.globalAlpha = 0.13;
    ctx.fillStyle = arena.themeTint;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  if (profile?.enableBackdropVignette ?? true) {
    ctx.fillStyle = getCachedVignetteGradient(ctx, width, height, theme.id, theme.vignetteEdge);
    ctx.fillRect(0, 0, width, height);
  }
}

export function drawLayer1StageBoundaries(
  ctx: CanvasRenderingContext2D,
  arena: PackedArena,
  players: readonly PackedPlayer[],
  nowMs: number,
): void {
  const bz = arena.blastZone;
  const time = nowMs * 0.001;
  if (Math.abs(arena.gravityX) > 25) {
    const dir = arena.gravityX > 0 ? 1 : -1;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    let idx = 0;
    for (let sy = bz.top + 160; sy < bz.bottom - 100; sy += 165) {
      const phase = (time * 1.4 + idx * 0.13) % 1;
      const sx = bz.left + phase * (bz.right - bz.left) * dir + (dir < 0 ? bz.right - bz.left : 0);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx + dir * 92, sy);
      ctx.stroke();
      idx += 1;
    }
    ctx.restore();
  }

  if (arena.bumpBorder) {
    const pulse = 0.65 + Math.sin(time * 14) * 0.3;
    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${pulse.toFixed(3)})`;
    ctx.lineWidth = 12;
    ctx.strokeRect(bz.left + 20, bz.top + 20, bz.right - bz.left - 40, bz.bottom - bz.top - 40);
    ctx.strokeStyle = '#FEF08A';
    ctx.lineWidth = 3;
    ctx.setLineDash([22, 14]);
    ctx.lineDashOffset = -time * 160;
    ctx.strokeRect(bz.left + 20, bz.top + 20, bz.right - bz.left - 40, bz.bottom - bz.top - 40);
    ctx.restore();
    return;
  }

  let closest = Infinity;
  for (const p of players) {
    if (p.lifecycle !== 'ALIVE') continue;
    closest = Math.min(closest, p.x - bz.left, bz.right - p.x, p.y - bz.top, bz.bottom - p.y);
  }
  if (closest < 280 || arena.shrinkWarning || arena.suddenDeath) {
    const urgency = arena.suddenDeath
      ? 0.55 + Math.sin(time * 8) * 0.2
      : clamp(1 - closest / 280, 0.12, 0.6);
    ctx.save();
    ctx.strokeStyle = `rgba(239, 68, 68, ${urgency.toFixed(3)})`;
    ctx.lineWidth = 6;
    ctx.setLineDash([24, 16]);
    ctx.strokeRect(bz.left, bz.top, bz.right - bz.left, bz.bottom - bz.top);
    ctx.restore();
  }
}

export function drawLayer3PlatformShadows(
  ctx: CanvasRenderingContext2D,
  players: readonly PackedPlayer[],
  props: readonly PackedProp[],
  entities: readonly PackedEntity[],
  platforms: readonly PackedPlatform[],
  viewport?: WorldBounds,
  arena?: PackedArena,
): void {
  const beltPlane = arena ? readArenaBeltPlane(arena) : null;
  scratchShadowPlatforms.length = 0;
  try {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i]!;
      if (p.state === 'broken' || p.kind === 'breakable_wall') continue;
      if (beltPlane && isBeltCollisionFloor(p, beltPlane.groundY)) continue;
      if (isOutsideViewport(viewport, p.x, p.y, p.w * 0.5, p.h * 0.5 + 260)) continue;
      scratchShadowPlatforms.push(p);
    }
    if (scratchShadowPlatforms.length === 0 && !beltPlane) return;

    ctx.save();
    try {
      const hasBelt = beltPlane !== null;
      ctx.fillStyle = '#100D0A';
      for (const prop of props) {
        if (prop.vy === 0) continue;
        drawShadowBelow(
          ctx,
          prop.x,
          prop.y + prop.h * 0.5,
          prop.w * 0.55,
          viewport,
          beltPlane,
          readDepthZ(prop, hasBelt),
        );
      }
      for (const ent of entities) {
        if (!castsEntityShadow(ent)) continue;
        drawShadowBelow(
          ctx,
          ent.x,
          ent.y + ent.radius,
          ent.radius,
          viewport,
          beltPlane,
          readDepthZ(ent, hasBelt),
        );
      }
      if (!beltPlane) {
        for (const p of players) {
          if (p.lifecycle === 'ALIVE') {
            drawShadowBelow(ctx, p.x, p.y + p.radius, p.radius, viewport, null, 0);
          }
        }
      }
    } finally {
      ctx.restore();
    }
  } finally {
    scratchShadowPlatforms.length = 0;
  }
}

const chevronOffset = { offsetX: 0, offsetY: 0 };

export function drawLocalPlayerChevron(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  springs: MascotSpringStore,
  nowMs: number,
  hasBeltPlane = false,
  reducedMotion = false,
): void {
  const { offsetX, offsetY } = getActorVisualOffset(
    p,
    springs.get(p.id),
    nowMs,
    reducedMotion,
    chevronOffset,
  );
  ctx.save();
  ctx.translate(
    p.x + offsetX,
    p.y +
      readDepthZ(p, hasBeltPlane) +
      offsetY -
      p.radius -
      46 +
      (reducedMotion ? 0 : Math.sin(nowMs * 0.008) * 3),
  );
  ctx.fillStyle = CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 7);
  ctx.lineTo(-7, -4);
  ctx.lineTo(7, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

export function drawLayer8EdgeVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  arena: PackedArena,
  localPlayer: PackedPlayer | null,
  nowMs: number,
  enableVignette = true,
): void {
  const isDanger =
    arena.suddenDeath ||
    arena.shrinkWarning ||
    (localPlayer !== null && localPlayer.lifecycle === 'ALIVE' && localPlayer.damagePct >= 120);
  if (!isDanger) return;

  const pulse = 0.5 + Math.sin(nowMs * 0.008) * 0.5;
  ctx.save();
  ctx.globalAlpha = arena.suddenDeath ? 0.24 + pulse * 0.14 : 0.12 + pulse * 0.08;
  if (enableVignette) {
    ctx.fillStyle = getCachedDangerGradient(ctx, width, height);
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.strokeStyle = 'rgba(212, 59, 24, 1)';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, Math.max(0, width - 8), Math.max(0, height - 8));
  }
  ctx.restore();
}
