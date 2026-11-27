import { clamp } from '@monkeys-law/shared';
import type { GamePhase, PackedArena, PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { CANVAS_GOLD, CANVAS_INK } from '../arenaTheme.js';
import type { ArenaCamera } from './arenaCamera.js';

interface MinimapLavaGradEntry {
  key: string;
  grad: CanvasGradient;
}

const minimapLavaGradByCtx = new WeakMap<CanvasRenderingContext2D, MinimapLavaGradEntry>();
const MINIMAP_BROKEN_DASH: readonly number[] = [3, 3];

const MAP_BRASS = '#D4A44A';
const MAP_BRASS_HI = '#FEF08A';
const MAP_SHADOW = '#12100E';

function getCachedMinimapLavaGradient(
  ctx: CanvasRenderingContext2D,
  ly: number,
  bottomY: number,
): CanvasGradient {
  const key = `${Math.round(ly * 2)}:${Math.round(bottomY * 2)}`;
  const cached = minimapLavaGradByCtx.get(ctx);
  if (cached && cached.key === key) {
    return cached.grad;
  }
  const grad = ctx.createLinearGradient(0, ly, 0, bottomY);
  grad.addColorStop(0, 'rgba(251, 146, 60, 0.88)');
  grad.addColorStop(1, 'rgba(220, 38, 38, 0.82)');
  minimapLavaGradByCtx.set(ctx, { key, grad });
  return grad;
}

function drawBrassRivet(ctx: CanvasRenderingContext2D, rx: number, ry: number): void {
  ctx.fillStyle = MAP_BRASS;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(rx, ry, 2.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = MAP_BRASS_HI;
  ctx.beginPath();
  ctx.arc(rx - 0.7, ry - 0.7, 0.85, 0, Math.PI * 2);
  ctx.fill();
}

function drawCartographerPlaqueFrame(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  mapW: number,
  mapH: number,
): void {
  // Inner antique brass hairline trim
  ctx.strokeStyle = MAP_BRASS;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x0 + 2.5, y0 + 2.5, mapW - 5, mapH - 5, 8);
  ctx.stroke();

  // Warm top-edge brass specular glint
  ctx.strokeStyle = 'rgba(254, 240, 138, 0.48)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + 14, y0 + 3.5);
  ctx.lineTo(x0 + mapW - 14, y0 + 3.5);
  ctx.stroke();

  // Chunky warm-ink outer cel border
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(x0, y0, mapW, mapH, 10);
  ctx.stroke();

  // Top-center forged brass clasp
  const claspW = 24;
  const claspX = x0 + (mapW - claspW) * 0.5;
  ctx.fillStyle = MAP_BRASS;
  ctx.strokeStyle = CANVAS_INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(claspX, y0 - 1.5, claspW, 4.5, 2.2);
  ctx.fill();
  ctx.stroke();

  // 4 forged brass corner rivets
  const inset = 7.5;
  drawBrassRivet(ctx, x0 + inset, y0 + inset);
  drawBrassRivet(ctx, x0 + mapW - inset, y0 + inset);
  drawBrassRivet(ctx, x0 + inset, y0 + mapH - inset);
  drawBrassRivet(ctx, x0 + mapW - inset, y0 + mapH - inset);
}

/**
 * Layer 7.5: Hand-inked Cartographer's Tactical Map Plaque (zero per-frame gradient allocations).
 */
export function drawStageMinimap(
  ctx: CanvasRenderingContext2D,
  camera: ArenaCamera,
  arena: PackedArena,
  players: readonly PackedPlayer[],
  phase: GamePhase,
  localPlayerId: string | null,
  nowMs: number,
  pveState?: PackedPveState,
): void {
  const { width, height, safeInsets, activeScale, camWorldX, camWorldY } = camera;
  if (width < 560 || height < 360) {
    return;
  }

  const bz = arena.blastZone;
  const bzW = Math.max(200, bz.right - bz.left);
  const bzH = Math.max(200, bz.bottom - bz.top);
  const aspect = bzW / bzH;
  const sizeBonus = clamp((bzW - 4400) / 3200, 0, 1) * 32;
  const aspectBonus = clamp((aspect - 1.9) * 24, 0, 18);
  const mapW = clamp(
    Math.round(width * 0.145 + sizeBonus + aspectBonus),
    156,
    Math.min(236, Math.round(width * 0.24)),
  );
  const mapH = clamp(Math.round(mapW / Math.max(1.2, aspect)), 82, 126);

  const topOffset = phase === 'LOBBY_WARMUP' || width >= 1280 ? 60 : 106;
  const x0 = width - mapW - 14;
  const y0 = topOffset;
  if (y0 + mapH + 104 > height) {
    return;
  }

  const pad = 9;
  const innerW = mapW - pad * 2;
  const innerH = mapH - pad * 2;
  const mapOriginX = x0 + pad;
  const mapOriginY = y0 + pad;
  const invBzW = 1 / bzW;
  const invBzH = 1 / bzH;
  const scaleX = innerW * invBzW;
  const scaleY = innerH * invBzH;
  const time = nowMs * 0.001;

  ctx.save();

  // Hard stepped warm-ink shadow beneath the tactical map plaque
  ctx.fillStyle = MAP_SHADOW;
  ctx.beginPath();
  ctx.roundRect(x0, y0 + 3.5, mapW, mapH, 10);
  ctx.fill();

  // Warm dark-slate parchment map backing
  ctx.fillStyle = 'rgba(20, 27, 22, 0.90)';
  ctx.beginPath();
  ctx.roundRect(x0, y0, mapW, mapH, 10);
  ctx.fill();

  // Clipped interior cartography region
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x0 + 3, y0 + 3, mapW - 6, mapH - 6, 7);
  ctx.clip();

  // Subtle warm top-vellum band + cartographer compass crosshairs
  ctx.fillStyle = 'rgba(244, 196, 48, 0.06)';
  ctx.fillRect(x0 + 3, y0 + 3, mapW - 6, 12);

  ctx.strokeStyle = 'rgba(212, 164, 74, 0.10)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x0 + mapW * 0.5, y0 + 5);
  ctx.lineTo(x0 + mapW * 0.5, y0 + mapH - 5);
  ctx.moveTo(x0 + 5, y0 + mapH * 0.5);
  ctx.lineTo(x0 + mapW - 5, y0 + mapH * 0.5);
  ctx.stroke();

  if (arena.lavaY !== null) {
    const ly = mapOriginY + clamp((arena.lavaY - bz.top) * invBzH, 0, 1) * innerH;
    const lavaH = Math.max(2, y0 + mapH - ly);
    ctx.fillStyle = getCachedMinimapLavaGradient(ctx, ly, y0 + mapH);
    ctx.fillRect(x0 + 3, ly, mapW - 6, lavaH);
  }

  for (const plat of arena.platforms) {
    const px = mapOriginX + clamp((plat.x - plat.w * 0.5 - bz.left) * invBzW, 0, 1) * innerW;
    const py = mapOriginY + clamp((plat.y - plat.h * 0.5 - bz.top) * invBzH, 0, 1) * innerH;
    const pw = Math.max(3, plat.w * scaleX);
    const ph = Math.max(2.4, plat.h * scaleY);

    if (plat.state === 'broken') {
      ctx.save();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash(MINIMAP_BROKEN_DASH);
      ctx.strokeRect(px, py, pw, ph);
      ctx.restore();
      continue;
    }

    if (plat.state === 'cracked') {
      ctx.fillStyle = '#FB923C';
    } else if (plat.kind === 'spring' || plat.kind === 'bumper' || plat.kind === 'moving') {
      ctx.fillStyle = '#38BDF8';
    } else if (plat.kind === 'breakable_floor' || plat.kind === 'breakable_wall') {
      ctx.fillStyle = '#FACC15';
    } else if (plat.passThrough) {
      ctx.fillStyle = '#C89B54';
    } else {
      ctx.fillStyle = '#EFE7D2';
    }
    ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = CANVAS_INK;
    ctx.lineWidth = 1;
    ctx.strokeRect(px, py, pw, ph);
  }

  const props = arena.props ?? [];
  for (const prop of props) {
    const px = mapOriginX + clamp((prop.x - bz.left) * invBzW, 0, 1) * innerW;
    const py = mapOriginY + clamp((prop.y - bz.top) * invBzH, 0, 1) * innerH;
    if (prop.corrupted === true) {
      ctx.fillStyle = '#C084FC';
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'barrel') {
      ctx.fillStyle = prop.state === 'ignited' && Math.sin(time * 24) > 0 ? '#FFFFFF' : '#EF4444';
      ctx.beginPath();
      ctx.arc(px, py, prop.state === 'ignited' ? 2.6 : 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'crystal') {
      ctx.fillStyle = '#22D3EE';
      ctx.beginPath();
      ctx.arc(px, py, 2.1, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'crate') {
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(px - 1.5, py - 1.5, 3, 3);
    } else {
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(px - 1.2, py - 3, 2.4, 6);
    }
  }

  const obj = pveState?.objective;
  if (obj && obj.focusX !== undefined && obj.focusY !== undefined) {
    const fx = mapOriginX + clamp((obj.focusX - bz.left) * invBzW, 0, 1) * innerW;
    const fy = mapOriginY + clamp((obj.focusY - bz.top) * invBzH, 0, 1) * innerH;
    const pulseR = 6.2 + Math.sin(time * 7) * 2.2;
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(fx, fy, pulseR, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#A5F3FC';
    ctx.beginPath();
    ctx.arc(fx, fy, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Warm brass camera viewport viewfinder frame
  const safeW = Math.max(160, width - safeInsets.left - safeInsets.right);
  const safeH = Math.max(140, height - safeInsets.top - safeInsets.bottom);
  const halfVisW = (safeW * 0.5) / Math.max(0.001, activeScale);
  const halfVisH = (safeH * 0.5) / Math.max(0.001, activeScale);
  const camLeft = mapOriginX + clamp((camWorldX - halfVisW - bz.left) * invBzW, 0, 1) * innerW;
  const camRight = mapOriginX + clamp((camWorldX + halfVisW - bz.left) * invBzW, 0, 1) * innerW;
  const camTop = mapOriginY + clamp((camWorldY - halfVisH - bz.top) * invBzH, 0, 1) * innerH;
  const camBottom = mapOriginY + clamp((camWorldY + halfVisH - bz.top) * invBzH, 0, 1) * innerH;

  ctx.strokeStyle = 'rgba(244, 196, 48, 0.58)';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(camLeft, camTop, Math.max(4, camRight - camLeft), Math.max(4, camBottom - camTop));

  for (const p of players) {
    if (p.lifecycle !== 'ALIVE') continue;
    const px = mapOriginX + clamp((p.x - bz.left) * invBzW, 0, 1) * innerW;
    const py = mapOriginY + clamp((p.y - bz.top) * invBzH, 0, 1) * innerH;
    const isLocal = localPlayerId !== null && p.id === localPlayerId;

    if (p.role === 'boss' || p.role === 'miniboss') {
      const d = p.role === 'boss' ? 5.2 : 4.2;
      ctx.fillStyle = p.bossEnraged ? '#EF4444' : CANVAS_GOLD;
      ctx.strokeStyle = p.role === 'boss' ? '#DC2626' : CANVAS_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py - d);
      ctx.lineTo(px + d, py);
      ctx.lineTo(px, py + d);
      ctx.lineTo(px - d, py);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      continue;
    }

    if (p.team === 'enemies') {
      ctx.fillStyle = '#EF4444';
      ctx.beginPath();
      ctx.arc(px, py, p.role === 'elite' ? 2.6 : 2.1, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }

    if (p.team === 'neutral' || p.role === 'courier') {
      ctx.fillStyle = '#FDE047';
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(px, py, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      continue;
    }

    if (isLocal) {
      const haloR = 5.4 + Math.sin(time * 7) * 1.1;
      ctx.strokeStyle = MAP_BRASS_HI;
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(px, py, haloR, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = p.color;
    ctx.strokeStyle = CANVAS_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, isLocal ? 3.8 : 3.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();

  // Outer forged cartographer plaque bezel, brass trim, clasp & corner rivets
  drawCartographerPlaqueFrame(ctx, x0, y0, mapW, mapH);

  ctx.restore();
}
