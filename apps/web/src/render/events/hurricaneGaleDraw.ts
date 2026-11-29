import {
  clamp,
  getPlatformSurfaceYAtX,
  type PackedArena,
  type PackedZone,
  type ServerSnapshot,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import type { ZoneSilhouetteContext } from './eventCommon.js';
import { drawGaleContacts, drawGaleDust } from './hurricaneGaleContact.js';

export function isHurricaneGale(zone: PackedZone): boolean {
  return (
    zone.ownerModId === '__engine__' &&
    (zone.tag === 'hurricane_gale' || zone.id.startsWith('eng_ev_wind_'))
  );
}

function hash(cell: number, row: number): number {
  const h = Math.imul(cell ^ Math.imul(row + 19, 16871), 1597334677);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** A narrow wake with a rolled lip. The paper-thin tail points back against the current. */
function airWake(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  d: number,
  len: number,
  bend: number,
  weight: number,
): void {
  const tail = x - d * len;
  ctx.moveTo(tail, y + bend * 0.87);
  ctx.bezierCurveTo(
    tail + d * len * 0.47,
    y + bend * 0.73,
    x - d * len * 0.34,
    y - bend * 1.05,
    x - d * len * 0.12,
    y - bend * 0.66,
  );
  ctx.quadraticCurveTo(x + d * len * 0.05, y - bend * 0.39, x, y + weight);
  ctx.quadraticCurveTo(
    x + d * len * 0.02,
    y - bend * 0.27,
    x - d * len * 0.17,
    y - bend * 0.41 + weight,
  );
  ctx.bezierCurveTo(
    x - d * len * 0.37,
    y - bend * 0.46 + weight,
    tail + d * len * 0.39,
    y + bend * 0.89,
    tail,
    y + bend * 0.87,
  );
  ctx.closePath();
}

function caughtLeaf(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  d: number,
  turn: number,
  foliage: boolean,
): void {
  const width = 1.3 + Math.abs(turn) * 2.2;
  ctx.fillStyle = foliage ? '#9F995A' : '#C4B498';
  ctx.beginPath();
  ctx.moveTo(x - d * 5.3, y + turn * 3);
  ctx.quadraticCurveTo(x - d * 1.8, y - width * 1.5, x + d * 4.9, y - turn * 2);
  ctx.quadraticCurveTo(x + d * 0.7, y + width, x - d * 5.3, y + turn * 3);
  ctx.fill();
  ctx.strokeStyle = foliage ? '#625D39' : '#7C7768';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(x - d * 5.4, y + turn * 3);
  ctx.lineTo(x + d * 1.8, y - turn);
  ctx.stroke();
}

export function drawHurricaneGale(
  ctx: CanvasRenderingContext2D,
  field: ZoneSilhouetteContext,
  viewport: WorldBounds | undefined,
  arena: PackedArena | undefined,
  frame: ServerSnapshot | undefined,
  reducedMotion: boolean,
  lowDetail: boolean,
): void {
  const { zone, hw, hh, time } = field;
  if (!zone.strength || zone.ttl <= 0) return;
  let phase = zone.phase;
  let dirX = zone.dirX;
  let telegraph = zone.telegraphProgress;
  if ((phase === undefined || dirX === undefined) && frame?.arenaEvents) {
    for (const event of frame.arenaEvents) {
      if (event.kind !== 'hurricane_gale') continue;
      phase ??= event.phase;
      dirX ??= event.dirX;
      telegraph ??= event.progress;
      break;
    }
  }
  if (dirX === undefined && zone.visualKind === 'wind_tunnel') dirX = 1;
  // Earlier packets can identify the event without saying which direction it took.
  if (!dirX) return;
  const direction = (dirX < 0 ? -1 : 1) * (zone.strength < 0 ? -1 : 1);
  const warning = phase === 'telegraph';
  const active = phase === 'active' || phase === 'decay';
  const left = zone.x - hw,
    right = zone.x + hw,
    top = zone.y - hh,
    bottom = zone.y + hh;
  const viewL = Math.max(left, viewport?.left ?? left),
    viewR = Math.min(right, viewport?.right ?? right);
  if (viewL >= viewR) return;
  const edge = clamp(zone.ttl / 0.75, 0, 1);
  const charge = clamp(telegraph ?? 0.5, 0, 1);
  const strength = clamp(Math.abs(zone.strength) / 340, 0.2, 1);
  const ink = field.maxStrokeAlpha * (warning ? 0.56 + 0.3 * charge : 1.03) * strength * edge;
  const foliage =
    arena?.beltPlane?.biomeTheme === 'keep' ||
    arena?.beltPlane?.biomeTheme === 'canopy' ||
    arena?.mapId === 'emerald_canopy';
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.save();
  ctx.beginPath();
  if (field.isRectShape) ctx.rect(left, top, hw * 2, hh * 2);
  else ctx.arc(zone.x, zone.y, field.r, 0, Math.PI * 2);
  ctx.clip();
  const lanes = warning || lowDetail || reducedMotion ? 2 : 4;
  for (let row = 0; row < lanes; row++) {
    const spacing = warning ? 265 : row % 2 ? 194 : 253;
    const speed = warning ? 39 : row % 2 ? 174 : 132;
    const travel = direction * time * speed;
    const first = Math.floor((viewL - travel - 120) / spacing);
    const last = Math.min(first + 25, Math.ceil((viewR - travel + 120) / spacing));
    for (let c = first; c <= last; c++) {
      const v = hash(c, row),
        w = hash(c + 7, row + 3);
      const x = (c + 0.15 + v * 0.62) * spacing + travel;
      if (x < viewL - 95 || x > viewR + 95) continue;
      const lane = (row + 0.14 + w * 0.7) / lanes;
      const y =
        top +
        hh * 2 * lane +
        Math.sin(time * (warning ? 0.7 : 1.6) + v * 13) * Math.min(hh * 0.047, 9);
      const len = Math.min(hw * 0.7, (warning ? 23 : 34) + v * (warning ? 26 : 61));
      const bend = (w > 0.45 ? 1 : -1) * Math.min(hh * 0.17, 6 + v * 15);
      ctx.globalAlpha = ink;
      ctx.fillStyle = row % 2 ? '#F3EACE' : '#D4E2D4';
      ctx.beginPath();
      airWake(ctx, x, y, direction, len, bend, 1.3 + v * 2);
      ctx.fill();
      if (!lowDetail && !reducedMotion && w > 0.59) {
        ctx.globalAlpha = ink * 0.76;
        ctx.fillStyle = '#537069';
        ctx.beginPath();
        airWake(
          ctx,
          x - direction * len * 0.18,
          y + bend * 0.45 + 3,
          direction,
          len * 0.47,
          bend * 0.54,
          1.2,
        );
        ctx.fill();
      }
      if (v > 0.58 && (!warning || w > 0.68)) {
        ctx.globalAlpha = ink * 1.25;
        caughtLeaf(
          ctx,
          x + direction * 3,
          y + 2,
          direction,
          Math.sin(time * 4.1 + w * 21),
          foliage,
        );
      }
    }
  }
  // The real side edges shed tight curls; short glancing cuts mark elevation without filling its face.
  ctx.globalAlpha = ink;
  ctx.strokeStyle = warning ? '#D4B78C' : '#97B7A9';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    const x = zone.x + side * hw;
    if (x < viewL - 24 || x > viewR + 24) continue;
    for (let i = 0; i < 3; i++) {
      const y = zone.y + hh * (i * 0.58 - 0.57);
      ctx.moveTo(x - side * 15, y - 9);
      ctx.quadraticCurveTo(x, y - 8, x, y);
      ctx.quadraticCurveTo(x - side * 1.3, y + 6, x - side * 5, y + 10);
    }
  }
  // At the upper and lower limits a gust grazes the boundary, curls back and dissolves.
  // Each eddy is local, so the long belt never becomes a horizontal stripe across the view.
  if (field.isRectShape) {
    for (let side = -1; side <= 1; side += 2) {
      const boundary = zone.y + side * hh;
      if (viewport && (boundary < viewport.top - 24 || boundary > viewport.bottom + 24)) continue;
      const groupWidth = side < 0 ? 507 : 641;
      const first = Math.floor(viewL / groupWidth) - 1;
      const last = Math.min(first + 13, Math.ceil(viewR / groupWidth));
      for (let cell = first; cell <= last; cell++) {
        const seed = hash(cell, side + 11);
        const x = (cell + 0.18 + 0.58 * seed) * groupWidth;
        if (x < viewL - 45 || x > viewR + 45) continue;
        const curl = 5 + seed * 7;
        const y = boundary - side * 0.8;
        ctx.moveTo(x - direction * (33 + seed * 21), y - side * (curl + 5));
        ctx.bezierCurveTo(x - direction * 23, y - side * curl, x - direction * 8, y, x, y);
        ctx.quadraticCurveTo(x + direction * 11, y, x + direction * 13, y - side * curl * 0.76);
        ctx.quadraticCurveTo(
          x + direction * 11,
          y - side * curl * 1.1,
          x + direction * 7,
          y - side * curl * 0.85,
        );
      }
    }
  }
  ctx.stroke();
  if (active && arena) {
    ctx.globalAlpha = ink;
    const n = lowDetail ? 3 : 6;
    let painted = 0;
    for (const platform of arena.platforms) {
      if (platform.state === 'broken' || platform.kind === 'bumper' || platform.kind === 'spring')
        continue;
      const a = Math.max(platform.x - platform.w / 2, left),
        b = Math.min(platform.x + platform.w / 2, right);
      if (b - a < 35 || b < viewL || a > viewR) continue;
      const phaseX = (time * 0.48 + hash(platform.x | 0, 3)) % 1;
      const x = a + (b - a) * (0.12 + 0.75 * (direction > 0 ? phaseX : 1 - phaseX));
      if (x < viewL - 35 || x > viewR + 35) continue;
      const y = getPlatformSurfaceYAtX(platform, x);
      if (y < top || y > bottom) continue;
      ctx.fillStyle = foliage ? '#C6B187' : '#B6AC97';
      drawGaleDust(ctx, x, y - 1, direction, 15 + 17 * phaseX, 3 + 4 * phaseX);
      if (++painted >= n) break;
    }
  }
  ctx.restore();
  if (active && frame)
    drawGaleContacts(
      ctx,
      zone,
      frame,
      viewport,
      direction,
      time,
      Math.min(0.5, ink * 1.2),
      reducedMotion,
    );
  ctx.restore();
}
