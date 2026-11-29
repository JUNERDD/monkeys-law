import {
  clamp,
  isCircleOverlappingZone,
  type PackedZone,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import type { WorldBounds } from '../arena/types.js';

/** Belt actors collide in simulation X/Y. Their lane depth is added only when painting. */
export function galeTouches(zone: PackedZone, x: number, y: number, radius: number): boolean {
  return zone.ttl > 0 && !!zone.strength && isCircleOverlappingZone(x, y, radius, zone);
}

/** A short roll of dust peels off a real deck or a slipping boot. */
export function drawGaleDust(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: number,
  length: number,
  lift: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(
    x + dir * length * 0.14,
    y - lift * 0.94,
    x + dir * length * 0.24,
    y + lift * 0.3,
    x + dir * length * 0.44,
    y - lift * 0.46,
  );
  ctx.bezierCurveTo(
    x + dir * length * 0.58,
    y - lift * 1.26,
    x + dir * length * 0.76,
    y - lift * 0.8,
    x + dir * length,
    y - lift * 0.37,
  );
  ctx.quadraticCurveTo(
    x + dir * length * 0.72,
    y - lift * 0.63,
    x + dir * length * 0.52,
    y - lift * 0.13,
  );
  ctx.quadraticCurveTo(x + dir * length * 0.29, y + 1, x, y);
  ctx.fill();
}

export function drawGaleContacts(
  ctx: CanvasRenderingContext2D,
  zone: PackedZone,
  frame: ServerSnapshot,
  viewport: WorldBounds | undefined,
  direction: number,
  time: number,
  alpha: number,
  quiet: boolean,
): void {
  const belt = frame.arena.beltPlane;
  let count = 0;
  for (const p of frame.players) {
    // Ledge hang skips the locomotion step. Fallen and queued actors have no wind impulse.
    if (
      p.lifecycle !== 'ALIVE' ||
      p.actionState === 'ledge_hang' ||
      !galeTouches(zone, p.x, p.y, p.radius)
    )
      continue;
    const y = p.y + (belt ? (p.z ?? 0) : 0);
    if (isOutsideViewport(viewport, p.x, y, p.radius + 65)) continue;
    const radius = p.radius;
    const gust = quiet ? 0.64 : 0.62 + 0.27 * Math.sin(time * 3.3 + p.x * 0.017);
    // Air splits around the upwind shoulder and rejoins on the lee side.
    const top = y - radius * 0.45;
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = '#EBE8C9';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(p.x - direction * radius * 1.22, top + radius * 0.24);
    ctx.bezierCurveTo(
      p.x - direction * radius * 0.79,
      top - radius * 0.48,
      p.x + direction * radius * 0.69,
      top - radius * (0.52 + gust * 0.23),
      p.x + direction * radius * (1.32 + gust * 0.3),
      top - radius * 0.12,
    );
    ctx.stroke();
    if (p.grounded && p.vx * direction > 7) {
      const slide = clamp((p.vx * direction) / 165, 0.18, 1);
      ctx.fillStyle = '#AD8F67';
      drawGaleDust(
        ctx,
        p.x + direction * radius * 0.28,
        y + radius - 0.5,
        direction,
        9 + slide * 24,
        2 + slide * 4,
      );
      ctx.fillStyle = '#E0CB98';
      drawGaleDust(
        ctx,
        p.x + direction * radius * 0.43,
        y + radius - 1.3,
        direction,
        5 + slide * 13,
        1 + slide * 2,
      );
    }
    if (++count >= 10) break;
  }
  // Static entities skip the engine motion step. Airborne pickups and hazards integrate the gust.
  for (const e of frame.entities) {
    if (e.static || !galeTouches(zone, e.x, e.y, e.radius)) continue;
    const y = e.y + (belt ? (e.z ?? 0) : 0);
    if (isOutsideViewport(viewport, e.x, y, e.radius + 45)) continue;
    const x = e.x + direction * e.radius * 0.55;
    const speed = clamp((e.vx * direction) / 180, 0, 1);
    ctx.globalAlpha = alpha * 0.8;
    ctx.strokeStyle = '#D5DDCB';
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(x, y - e.radius * 0.42);
    ctx.quadraticCurveTo(
      x + direction * e.radius * 0.74,
      y - e.radius * 0.47,
      x + direction * (e.radius + 7 + speed * 11),
      y - e.radius * 0.16,
    );
    ctx.stroke();
    if (++count >= 15) break;
  }
}
