import { clamp, isCircleOverlappingZone } from '@monkeys-law/shared';
import type { ServerSnapshot, ZoneVisualKind } from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import type { ZoneSilhouetteContext } from './eventCommon.js';

/** Surface material comes off a moving boot only while its bearer is touching the field. */
export function drawZoneActorContacts(
  ctx: CanvasRenderingContext2D,
  field: ZoneSilhouetteContext,
  kind: ZoneVisualKind,
  frame: ServerSnapshot,
  viewport?: WorldBounds,
): void {
  const { zone } = field;
  const frost = kind === 'ice_sheet' && zone.effect === 'ice';
  const honey = kind === 'sticky_honey' && zone.effect === 'sticky';
  const boost = kind === 'overdrive_beacon' && zone.effect === 'speed';
  if ((!frost && !honey && !boost) || zone.phase === 'telegraph' || zone.ttl <= 0) return;
  const alpha = ctx.globalAlpha;
  for (const p of frame.players) {
    if (
      p.lifecycle !== 'ALIVE' ||
      p.actionState === 'ledge_hang' ||
      p.mountKind ||
      !p.grounded ||
      Math.abs(p.vx) < 12 ||
      !isCircleOverlappingZone(p.x, p.y, p.radius, zone)
    )
      continue;
    const y = p.y + (frame.arena.beltPlane ? (p.z ?? 0) : 0) + p.radius;
    if (isOutsideViewport(viewport, p.x, y, p.radius + 47)) continue;
    const dir = Math.sign(p.vx);
    const x = p.x - zone.x - dir * p.radius * 0.39;
    const foot = y - zone.y;
    const run = clamp(Math.abs(p.vx) / 280, 0.19, 1.25);
    const t = field.time * 3.1 + p.x * 0.007;
    const phase = t - Math.floor(t);
    const tail = -dir * (4 + run * (honey ? 10 : 23));
    const lift = (honey ? 3.1 : 1.7) + 2.1 * phase;
    ctx.globalAlpha = field.maxStrokeAlpha * (0.82 + 0.17 * Math.sin(phase * Math.PI));
    ctx.fillStyle = honey ? '#E6AD4F' : frost ? '#D4E9E0' : '#E7D9A3';
    ctx.beginPath();
    ctx.moveTo(x, foot);
    if (honey) {
      ctx.bezierCurveTo(x + tail * 0.38, foot - lift, x + tail * 0.56, foot - lift, x + tail, foot);
      ctx.quadraticCurveTo(x + tail * 0.69, foot + 1.4, x + tail * 0.59, foot - 0.5);
    } else {
      ctx.quadraticCurveTo(x + tail * 0.5, foot - 1, x + tail, foot - lift);
      ctx.quadraticCurveTo(x + tail * 0.71, foot + 0.8, x + tail * 0.35, foot + 1);
    }
    ctx.closePath();
    ctx.fill();
    if (frost) {
      ctx.beginPath();
      ctx.moveTo(x + tail * 0.82, foot - lift * 1.2);
      ctx.lineTo(x + tail * 0.96, foot - lift * 1.96);
      ctx.lineTo(x + tail * 0.92, foot - lift * 1.05);
      ctx.fill();
    }
  }
  ctx.globalAlpha = alpha;
}
