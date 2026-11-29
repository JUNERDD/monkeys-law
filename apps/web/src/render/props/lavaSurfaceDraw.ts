import type { BlastZone } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';

const SURFACE_STEP = 54;
const FLOW_CELL = 166;

// The damage plane is horizontal at lavaY. Ripples stay within five world units of contact.
function ripple(x: number, time: number): number {
  return Math.sin(x * 0.014 - time * 1.7) * 3.2 + Math.sin(x * 0.033 + time * 2.3) * 1.7;
}

function cellSeed(index: number): number {
  const first = Math.imul(index + 1093, 0x9e3779b1);
  const hash = Math.imul(first ^ (first >>> 17), 0x85ebca6b);
  return (hash ^ (hash >>> 13)) >>> 0;
}

function currentDepth(x: number, time: number, deep: boolean): number {
  return deep
    ? 65 + 17 * Math.sin(x * 0.009 - time * 0.38) + 11 * Math.cos(x * 0.018 + time * 0.46)
    : 18 + 8 * Math.sin(x * 0.017 - time * 0.76) + 4 * Math.cos(x * 0.034 + time * 1.14);
}

function traceCurrent(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  time: number,
  deep: boolean,
): void {
  const step = deep ? 132 : 79;
  let x = right;
  let y = currentDepth(x, time, deep);
  ctx.lineTo(x, y);
  for (let i = Math.ceil(right / step) - 1; x > left; i--) {
    const next = Math.max(left, i * step);
    const mid = (x + next) * 0.5;
    const end = currentDepth(next, time, deep);
    ctx.quadraticCurveTo(mid, 2 * currentDepth(mid, time, deep) - 0.5 * (y + end), next, end);
    x = next;
    y = end;
  }
}

function drawMelt(
  ctx: CanvasRenderingContext2D,
  left: number,
  right: number,
  bottom: number,
  time: number,
): void {
  // The two subsurface currents start below every possible ripple. Only the bright skin traces contact.
  if (bottom > 5) {
    ctx.fillStyle = '#7C3D37';
    ctx.fillRect(left, 5, right - left, bottom - 5);
  }
  ctx.fillStyle = '#B95234';
  ctx.beginPath();
  ctx.moveTo(left, 5);
  ctx.lineTo(right, 5);
  traceCurrent(ctx, left, right, time, true);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#E78342';
  ctx.beginPath();
  let x = left;
  let y = ripple(x, time);
  ctx.moveTo(x, y);
  for (let i = Math.floor(x / SURFACE_STEP) + 1; x < right; i++) {
    const next = Math.min(right, i * SURFACE_STEP);
    const mid = (x + next) * 0.5;
    const end = ripple(next, time);
    ctx.quadraticCurveTo(mid, 2 * ripple(mid, time) - 0.5 * (y + end), next, end);
    x = next;
    y = end;
  }
  traceCurrent(ctx, left, right, time, false);
  ctx.closePath();
  ctx.fill();
}

/** A streak of hotter material turns into the surrounding melt and thins at either end. */
function drawFilament(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  span: number,
  bend: number,
  width: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(
    x + span * 0.12,
    y - bend * 0.65,
    x + span * 0.25,
    y - bend,
    x + span * 0.45,
    y - bend * 0.31,
  );
  ctx.bezierCurveTo(
    x + span * 0.67,
    y + bend * 0.42,
    x + span * 0.76,
    y + bend * 0.51,
    x + span,
    y - bend * 0.18,
  );
  ctx.bezierCurveTo(
    x + span * 0.78,
    y + bend * 0.55 + width,
    x + span * 0.65,
    y + bend * 0.48 + width,
    x + span * 0.43,
    y - bend * 0.31 + width,
  );
  ctx.quadraticCurveTo(x + span * 0.21, y - bend * 1.12 + width, x, y);
  ctx.fill();
}

function drawCrust(
  ctx: CanvasRenderingContext2D,
  start: number,
  span: number,
  time: number,
  seed: number,
): void {
  const reverse = (seed & 256) > 0;
  const x = reverse ? start + span : start;
  const width = reverse ? -span : span;
  const depth = 3 + ((seed >>> 12) & 15);
  const lip = ripple(x, time) + depth;
  const mid = ripple(x + width * 0.46, time) + depth;
  const end = ripple(x + width, time) + depth;
  const thickness = 8 + ((seed >>> 6) & 15);
  const shoulder = 0.14 + (seed & 7) * 0.035;
  ctx.fillStyle = '#914B35';
  ctx.beginPath();
  ctx.moveTo(x, lip);
  ctx.quadraticCurveTo(
    x + width * 0.1,
    lip - thickness * 0.34,
    x + width * shoulder,
    mid - thickness * 0.28,
  );
  ctx.lineTo(x + width * (shoulder + 0.12), mid - thickness * 0.11);
  ctx.quadraticCurveTo(
    x + width * 0.75,
    end - thickness * 0.45,
    x + width * 0.84,
    end - thickness * 0.22,
  );
  ctx.lineTo(x + width, end + 1);
  ctx.lineTo(x + width * 0.89, end + thickness * 0.33);
  ctx.lineTo(x + width * 0.66, end + thickness * 0.42);
  ctx.lineTo(x + width * 0.55, mid + thickness * 0.79);
  ctx.quadraticCurveTo(
    x + width * 0.34,
    mid + thickness * 0.75,
    x + width * 0.25,
    mid + thickness * 0.45,
  );
  ctx.lineTo(x + width * 0.09, lip + thickness * 0.36);
  ctx.closePath();
  ctx.fill();
  // A broken face of cooled basalt leaves a hot split through to the material beneath.
  ctx.fillStyle = '#67483D';
  ctx.beginPath();
  ctx.moveTo(x + width * 0.04, lip);
  ctx.quadraticCurveTo(
    x + width * 0.15,
    lip - thickness * 0.32,
    x + width * shoulder,
    mid - thickness * 0.24,
  );
  ctx.lineTo(x + width * 0.46, mid - 0.5);
  ctx.lineTo(x + width * 0.3, mid + thickness * 0.15);
  ctx.lineTo(x + width * 0.49, mid + thickness * 0.2);
  ctx.lineTo(x + width * 0.37, mid + thickness * 0.41);
  ctx.lineTo(x + width * 0.17, lip + thickness * 0.15);
  ctx.closePath();
  ctx.fill();
  if (seed & 8) {
    // The fissure forks along the raft's broken edge.
    const joint = x + width * (0.54 + 0.025 * (seed & 7));
    ctx.strokeStyle = '#DD9459';
    ctx.lineWidth = Math.min(1.65, span * 0.018);
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(x + width * 0.91, end);
    ctx.quadraticCurveTo(x + width * 0.78, end + thickness * 0.15, joint, mid + 1.5);
    ctx.lineTo(x + width * 0.5, mid + thickness * 0.24);
    ctx.moveTo(joint, mid + 1.5);
    ctx.lineTo(joint - width * 0.12, mid - thickness * 0.05);
    ctx.stroke();
  }
}

function drawHotCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  length: number,
  time: number,
  width: number,
): void {
  const y = ripple(x, time) + 1.8;
  const endY = ripple(x + length, time) + 1.8;
  const mid = x + length * 0.5;
  const controlY = 2 * (ripple(mid, time) + 1.8) - 0.5 * (y + endY);
  ctx.fillStyle = '#FFCC76';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(mid, controlY - 0.75, x + length, endY);
  ctx.quadraticCurveTo(mid, controlY + width, x, y);
  ctx.fill();
}

function drawUpwelling(ctx: CanvasRenderingContext2D, x: number, time: number, seed: number): void {
  const cycle = time * (0.21 + ((seed >>> 16) & 3) * 0.023) + (seed % 103) * 0.071;
  const phase = (cycle - Math.floor(cycle)) * 2.65;
  if (phase >= 1) return;
  const swell = Math.sin(Math.PI * phase);
  const y = ripple(x, time) + 0.8;
  const lift = swell * (12 + ((seed >>> 4) & 7));
  const lean = (seed & 1 ? 1 : -1) * (6 + 6 * phase);
  ctx.fillStyle = '#E99453';
  ctx.beginPath();
  ctx.moveTo(x - 12, y + 3);
  ctx.quadraticCurveTo(x - 3, y + 1, x - 2 + lean * 0.14, y - lift * 0.58);
  ctx.quadraticCurveTo(x + lean * 0.15, y - lift, x + lean, y - lift * 0.96);
  ctx.quadraticCurveTo(x + lean * 0.29 + 1, y - lift * 0.67, x + 2.8, y - lift * 0.26);
  ctx.quadraticCurveTo(x + 5, y + 0.8, x + 13, y + 2.5);
  ctx.quadraticCurveTo(x + 1, y + 5.7, x - 12, y + 3);
  ctx.fill();
  if (phase < 0.24 || phase > 0.96) return;
  const flight = (phase - 0.24) / 0.72;
  const peak = Math.sin(Math.PI * flight);
  const dx = x + lean * (0.74 + flight * 1.8);
  const dy = y - (1 - flight) * 11 - peak * 15;
  const size = 1.2 + peak * 1.8;
  const tail = size * (2 * flight - 1) * 1.65;
  ctx.fillStyle = '#F4B66C';
  ctx.beginPath();
  ctx.moveTo(dx - size, dy + tail);
  ctx.quadraticCurveTo(dx + size * 0.8, dy - size * 1.8, dx + size * 0.86, dy);
  ctx.quadraticCurveTo(dx + size, dy + size * 1.7, dx - size, dy + tail);
  ctx.fill();
}

/** Magma Foundry's moving damage plane. World-anchored cells survive camera pans and zooms. */
export function drawLavaHazard(
  ctx: CanvasRenderingContext2D,
  lavaY: number,
  blastZone: BlastZone,
  nowMs: number,
  viewport?: WorldBounds,
): void {
  const rawLeft = blastZone.left - 180;
  const rawRight = blastZone.right + 180;
  const floor = blastZone.bottom + 260;
  if (
    viewport &&
    (lavaY - 36 > viewport.bottom ||
      viewport.top > floor ||
      viewport.left > rawRight ||
      viewport.right < rawLeft)
  )
    return;
  const left = viewport
    ? Math.max(rawLeft, Math.floor((viewport.left - 132) / SURFACE_STEP) * SURFACE_STEP)
    : rawLeft;
  const right = viewport
    ? Math.min(rawRight, Math.ceil((viewport.right + 132) / SURFACE_STEP) * SURFACE_STEP)
    : rawRight;
  const bottom = viewport ? Math.min(floor, viewport.bottom + 80) : floor;
  if (left >= right || bottom <= lavaY - 36) return;
  const time = nowMs * 0.001;
  ctx.save();
  ctx.translate(0, lavaY);
  if (viewport && viewport.top >= lavaY + 100) {
    ctx.fillStyle = '#7C3D37';
    ctx.fillRect(left, viewport.top - lavaY, right - left, bottom - viewport.top);
  } else {
    if (floor < lavaY + 100) {
      ctx.beginPath();
      ctx.rect(left, -36, right - left, floor - lavaY + 36);
      ctx.clip();
    }
    drawMelt(ctx, left, right, bottom - lavaY, time);
    const visibleLeft = viewport?.left ?? left;
    const visibleRight = viewport?.right ?? right;
    const first = Math.floor(visibleLeft / FLOW_CELL) - 1;
    const last = Math.floor(visibleRight / FLOW_CELL);
    for (let cell = first; cell <= last; cell++) {
      const seed = cellSeed(cell);
      const x = cell * FLOW_CELL + 8 + (seed & 31) + 4 * Math.sin(time * 0.41 + cell);
      const width = 64 + ((seed >>> 16) & 95);
      const reach = x + width * 1.4 + 16;
      if (x - 12 < rawLeft || reach > rawRight || reach < visibleLeft || x - 12 > visibleRight)
        continue;
      const drift = Math.sin(time * 0.93 + cell) * 3;
      const turn = seed & 1 ? 1 : -1;
      const depth = 20 + ((seed >>> 22) & 31);
      ctx.fillStyle = seed & 16 ? '#DD7C43' : '#9B4A35';
      drawFilament(
        ctx,
        x + width * 0.16,
        depth + drift,
        width * 1.24,
        turn * (6 + (seed & 7)),
        3 + ((seed >>> 11) & 3),
      );
      if (seed & 4) drawHotCrest(ctx, x + width * 0.16, width * 0.67, time, 2.8 + 0.3 * drift);
      if ((seed >>> 7) % 5 < 3) {
        drawCrust(ctx, x, width, time, seed);
      } else {
        ctx.fillStyle = '#FFD183';
        const y = 7 + ripple(x + width * 0.2, time);
        drawFilament(ctx, x - 8, y + 3, width * 0.84, turn * (3 + 0.6 * drift), 3.5);
        if (seed & 2) drawCrust(ctx, x + width * 0.82, width * 0.45, time, seed);
      }
      if ((seed >>> 11) % 3 === 0) drawUpwelling(ctx, x + width * 1.1, time, seed);
    }
  }
  ctx.restore();
}
