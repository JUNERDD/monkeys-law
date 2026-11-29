import { clamp } from '@monkeys-law/shared';
import { CANVAS_GOLD } from '../arenaTheme.js';
import { drawFlowStrands, traceEventFootprint } from './eventFootprint.js';
import type { ZoneSilhouetteDrawer } from './eventCommon.js';

export const drawIceSheetZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  ctx.globalAlpha = z.maxFillAlpha * 0.77;
  ctx.fillStyle = '#8DBBBF';
  ctx.beginPath();
  ctx.moveTo(-hw, hh * 0.26);
  ctx.lineTo(-hw * 0.76, -hh * 0.36);
  ctx.lineTo(-hw * 0.56, -hh * 0.29);
  ctx.lineTo(-hw * 0.24, -hh * 0.62);
  ctx.lineTo(hw * 0.46, -hh * 0.35);
  ctx.lineTo(hw * 0.82, -hh * 0.46);
  ctx.lineTo(hw, hh * 0.12);
  ctx.lineTo(hw * 0.58, hh * 0.49);
  ctx.lineTo(-hw * 0.58, hh * 0.62);
  ctx.closePath();
  ctx.fill();
  const floes = clamp(Math.ceil(hw / 92), 2, 7);
  const spread = Math.min(32, hw / (floes + 1));
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.strokeStyle = '#E5ECDD';
  ctx.lineWidth = 2.1;
  ctx.beginPath();
  for (let i = 0; i < floes; i++) {
    const x = -hw + (i + 0.5) * ((2 * hw) / floes);
    const y = Math.cos(i * 3.6) * hh * 0.16;
    ctx.moveTo(x - spread, y + hh * 0.14);
    ctx.lineTo(x - spread * 0.12, y - hh * 0.045);
    ctx.lineTo(x + spread * 0.1, y);
    ctx.lineTo(x + spread, y - hh * 0.19);
    ctx.moveTo(x - spread * 0.12, y - hh * 0.045);
    ctx.lineTo(x - spread * 0.26, y - hh * 0.16);
  }
  ctx.stroke();
};

export const drawWindTunnelZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const { zone, hw, hh } = z;
  if (zone.strength === 0 && (zone.effect === 'repel' || zone.effect === 'custom')) return;
  const warning = zone.phase === 'telegraph';
  const sign = zone.strength < 0 ? -1 : 1;
  ctx.save();
  traceEventFootprint(ctx, hw, hh, z.isRectShape);
  ctx.clip();
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.fillStyle = warning ? '#F8E6B6' : '#D9EEE0';
  if (
    zone.effect === 'repel' &&
    zone.visualKind !== 'wind_tunnel' &&
    zone.dirX === undefined &&
    zone.dirY === undefined
  ) {
    // Undirected repulsion acts along the radius from the field center.
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const angle = (i * Math.PI) / 3;
      const t = (z.time * 0.55 + i * 0.39) % 1;
      const radius = 0.18 + (sign > 0 ? t : 1 - t) * 0.69;
      const x = Math.cos(angle) * hw;
      const y = Math.sin(angle) * hh;
      const width = Math.min(3.2, hw * 0.09, hh * 0.09) * Math.sin(t * Math.PI);
      ctx.moveTo(x * radius, y * radius);
      ctx.quadraticCurveTo(
        x * radius - Math.sin(angle) * width,
        y * radius + Math.cos(angle) * width,
        x * (radius - sign * 0.17),
        y * (radius - sign * 0.17),
      );
      ctx.closePath();
    }
    ctx.fill();
  } else {
    const dx = zone.dirX ?? 1;
    const dy = zone.dirY ?? 0;
    // The simulation falls back to world +X for a near-zero direction before applying strength.
    const angle =
      Math.hypot(dx, dy) > 1e-4 ? Math.atan2(dy * sign, dx * sign) : sign < 0 ? Math.PI : 0;
    const ax = Math.abs(Math.cos(angle));
    const ay = Math.abs(Math.sin(angle));
    const along = ax * hw + ay * hh;
    const across = ay * hw + ax * hh;
    const count = warning ? 4 : clamp(Math.ceil(along / 135), 3, 19);
    ctx.rotate(angle);
    drawFlowStrands(ctx, along, across, (z.time * (warning ? 50 : 86)) / along, count);
    if (!warning) {
      ctx.fillStyle = '#5E9E9B';
      drawFlowStrands(ctx, along, across * 0.87, (z.time * 64) / along + 0.37, count);
    }
  }
  ctx.restore();
};

export const drawTrampolinePadZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  const springH = Math.min(30, hh * 0.74);
  const foot =
    z.groundOffsetY !== undefined && Math.abs(z.groundOffsetY) <= hh ? z.groundOffsetY : hh * 0.48;
  const crown = foot - springH * (1.22 + Math.sin(z.time * 5) * 0.15);
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.strokeStyle = '#58645D';
  ctx.lineWidth = 2.7;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (let side = -1; side <= 1; side += 2) {
    const x = side * hw * 0.69;
    const coil = Math.min(hw * 0.12, 9);
    ctx.moveTo(x, foot);
    ctx.quadraticCurveTo(x - coil, foot - springH * 0.27, x + coil, foot - springH * 0.43);
    ctx.quadraticCurveTo(x + coil * 1.2, foot - springH * 0.53, x - coil, foot - springH * 0.64);
    ctx.lineTo(x, crown + 4);
  }
  ctx.stroke();
  ctx.fillStyle = '#B65E48';
  ctx.strokeStyle = '#6B4638';
  ctx.beginPath();
  ctx.moveTo(-hw + 1, crown);
  ctx.quadraticCurveTo(0, crown - springH * 0.26, hw - 1, crown);
  ctx.lineTo(hw * 0.83, crown + springH * 0.32);
  ctx.quadraticCurveTo(0, crown + springH * 0.08, -hw * 0.85, crown + springH * 0.32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = CANVAS_GOLD;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.62, crown);
  ctx.quadraticCurveTo(-hw * 0.16, crown - springH * 0.12, hw * 0.37, crown - 1);
  ctx.stroke();
};

export const drawGravityVortexZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const r = z.isRectShape ? Math.min(z.hw, z.hh) : z.r;
  ctx.globalAlpha = z.maxFillAlpha * 0.8;
  ctx.fillStyle = '#80758F';
  traceEventFootprint(ctx, r, r, false);
  ctx.fill();
  ctx.save();
  ctx.rotate(z.time * 0.86);
  for (let i = 0; i < 3; i++) {
    ctx.rotate((Math.PI * 2) / 3);
    const reach = r * (1 - i * 0.07);
    ctx.globalAlpha = z.maxStrokeAlpha;
    ctx.fillStyle = i === 0 ? '#B3A0CC' : '#786C91';
    ctx.beginPath();
    ctx.moveTo(-reach, 0);
    ctx.bezierCurveTo(
      -reach * 0.74,
      -reach * 0.88,
      reach * 0.32,
      -reach * 0.78,
      reach * 0.27,
      -reach * 0.21,
    );
    ctx.quadraticCurveTo(reach * 0.11, -reach * 0.57, -reach * 0.39, -reach * 0.37);
    ctx.quadraticCurveTo(-reach * 0.8, -reach * 0.26, -reach, 0);
    ctx.fill();
  }
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.fillStyle = '#393646';
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 0.18, r * 0.13, -0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
};

export const drawAcidPoolZone: ZoneSilhouetteDrawer = (ctx, z) => {
  const hw = z.isRectShape ? z.hw : z.r;
  const hh = z.isRectShape ? z.hh : z.r;
  const floor = z.groundOffsetY;
  const y = floor !== undefined && Math.abs(floor) <= hh ? floor : hh * 0.29;
  const rx = !z.isRectShape && floor === y ? Math.sqrt(Math.max(0, hw * hw - y * y)) : hw;
  const depth = Math.min(hh * 0.56, 22);
  ctx.save();
  ctx.translate(0, y);
  ctx.globalAlpha = z.maxFillAlpha;
  ctx.fillStyle = '#879F54';
  ctx.strokeStyle = '#536648';
  ctx.lineWidth = 2.25;
  ctx.beginPath();
  ctx.moveTo(-rx, 0);
  ctx.bezierCurveTo(-rx * 0.84, -depth, -rx * 0.62, -depth * 0.27, -rx * 0.48, -depth * 0.66);
  ctx.bezierCurveTo(-rx * 0.29, -depth * 1.12, rx * 0.08, -depth * 0.28, rx * 0.36, -depth * 0.7);
  ctx.quadraticCurveTo(rx * 0.75, -depth * 1.03, rx, -depth * 0.16);
  ctx.quadraticCurveTo(rx * 0.72, depth * 0.48, rx * 0.48, depth * 0.22);
  ctx.bezierCurveTo(rx * 0.16, depth * 0.12, -rx * 0.42, depth * 0.73, -rx, 0);
  ctx.fill();
  ctx.stroke();
  ctx.globalAlpha = z.maxStrokeAlpha;
  ctx.fillStyle = '#DFE5A1';
  for (let i = 0; i < 3; i++) {
    const t = (((z.time * 0.84 + i * 0.37) % 1) + 1) % 1;
    const x = (i - 1) * rx * 0.58 + Math.sin(t * 2.8 + i) * 3;
    const fy = -depth * 0.2 - t * Math.min(34, hh);
    const size = (0.38 + Math.sin(t * Math.PI) * 0.62) * Math.min(4, rx * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, fy - size * 1.47);
    ctx.quadraticCurveTo(x + size * 1.5, fy + size, x, fy + size);
    ctx.quadraticCurveTo(x - size * 1.25, fy + size * 0.55, x, fy - size * 1.47);
    ctx.fill();
  }
  ctx.restore();
};
