import { CEL_INK, CEL_SHADOW_COLOR } from '../arenaTheme.js';

export type SpecialHazardVectorKind = 'turret' | 'portal' | 'black_hole' | 'tornado' | 'boulder';

/**
 * Pure 2D orthographic side-view hand-inked vector-cel hazard drawers for
 * `turret`, `portal`, `black_hole`, `tornado`, and `boulder` (ZERO raster atlas stamping!).
 */
export function drawSpecialHazardVector(
  ctx: CanvasRenderingContext2D,
  kind: SpecialHazardVectorKind,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.globalAlpha = baseAlpha;
  try {
    switch (kind) {
      case 'turret':
        drawAutoTurretVector(ctx, r);
        break;
      case 'portal':
        drawWarpPortalVector(ctx, r, time, baseAlpha);
        break;
      case 'black_hole':
        drawBlackHoleVector(ctx, r, time, baseAlpha);
        break;
      case 'tornado':
        drawTornadoVector(ctx, r, time);
        break;
      case 'boulder':
        drawRollingBoulderVector(ctx, r, time);
        break;
    }
  } finally {
    ctx.restore();
  }
}

function drawAutoTurretVector(ctx: CanvasRenderingContext2D, r: number): void {
  // Soft ground oval shadow
  ctx.save();
  ctx.fillStyle = CEL_SHADOW_COLOR;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.92, r * 1.05, Math.max(4.5, r * 0.24), 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Iron tripod legs
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.65, r * 0.85);
  ctx.lineTo(0, r * 0.08);
  ctx.lineTo(r * 0.65, r * 0.85);
  ctx.moveTo(0, r * 0.85);
  ctx.lineTo(0, r * 0.14);
  ctx.stroke();
  ctx.strokeStyle = '#525661';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Heavy iron turret breech box (2-tone flat cel)
  ctx.fillStyle = '#6B707C';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, -r * 0.62, r * 1.12, r * 0.86, 5);
  ctx.fill();
  ctx.fillStyle = '#4B4F5A';
  ctx.fillRect(-r * 0.7, -r * 0.16, r * 1.08, r * 0.38);
  ctx.beginPath();
  ctx.roundRect(-r * 0.72, -r * 0.62, r * 1.12, r * 0.86, 5);
  ctx.stroke();

  // Stubby side-view cannon barrel + brass muzzle ring
  ctx.fillStyle = '#585D69';
  ctx.beginPath();
  ctx.roundRect(r * 0.24, -r * 0.44, r * 0.88, r * 0.48, 3);
  ctx.fill();
  ctx.fillStyle = '#3C404A';
  ctx.fillRect(r * 0.26, -r * 0.18, r * 0.84, r * 0.2);
  ctx.beginPath();
  ctx.roundRect(r * 0.24, -r * 0.44, r * 0.88, r * 0.48, 3);
  ctx.stroke();

  ctx.fillStyle = '#DCA23A';
  ctx.beginPath();
  ctx.roundRect(r * 0.94, -r * 0.52, r * 0.24, r * 0.64, 3);
  ctx.fill();
  ctx.stroke();

  // Brass dome gear cap on top
  ctx.fillStyle = '#DCA23A';
  ctx.beginPath();
  ctx.arc(-r * 0.16, -r * 0.62, r * 0.34, Math.PI, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawWarpPortalVector(
  ctx: CanvasRenderingContext2D,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  // Subtle outer arcane glow
  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.22;
  ctx.fillStyle = '#9D5AE6';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Carved stone outer portal ring (2-tone cel)
  ctx.fillStyle = '#6F687D';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Inner violet vortex core
  ctx.fillStyle = '#5B2B9E';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rotating 2-tone cel swirl arcs
  ctx.save();
  ctx.rotate(time * 2.4);
  ctx.strokeStyle = '#C78BFF';
  ctx.lineWidth = 3.4;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.54, a, a + 1.25);
    ctx.stroke();
  }
  ctx.fillStyle = '#FFE066';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.26, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 4 cardinal stone rune notches
  ctx.fillStyle = '#E8BE48';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2;
    ctx.beginPath();
    ctx.arc(
      Math.cos(a) * r * 0.97,
      Math.sin(a) * r * 0.97,
      Math.max(2.6, r * 0.11),
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.stroke();
  }
}

function drawBlackHoleVector(
  ctx: CanvasRenderingContext2D,
  r: number,
  time: number,
  baseAlpha: number,
): void {
  const pulse = 1 + Math.sin(time * 8) * 0.06;
  ctx.save();
  ctx.globalAlpha = baseAlpha * 0.25;
  ctx.fillStyle = '#7E3AF2';
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.38 * pulse, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.rotate(-time * 2.6);
  ctx.strokeStyle = '#B785F5';
  ctx.lineWidth = 3;
  for (let i = 0; i < 3; i++) {
    const a = (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.05, a, a + 1.15);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = '#14111A';
  ctx.strokeStyle = '#C4A0F8';
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2);
  ctx.stroke();
}

function drawTornadoVector(ctx: CanvasRenderingContext2D, r: number, time: number): void {
  const sway = Math.sin(time * 8) * 0.08;
  ctx.save();
  ctx.rotate(sway);

  // Stacked wobbling 2-tone cel wind funnel bands
  const bands = 5;
  for (let i = bands - 1; i >= 0; i--) {
    const t = i / (bands - 1);
    const y = r * (0.85 - t * 1.75);
    const rx = r * (0.28 + t * 0.86);
    const ry = Math.max(4, r * (0.14 + t * 0.14));
    const ox = Math.sin(time * 12 + i * 1.4) * (3 + t * 4);
    ctx.fillStyle = i % 2 === 0 ? '#BCC8D0' : '#8D9CA6';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(ox, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawRollingBoulderVector(ctx: CanvasRenderingContext2D, r: number, time: number): void {
  ctx.save();
  ctx.rotate(time * 7.5);
  ctx.fillStyle = '#6E6862';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.58, -r * 0.85);
  ctx.lineTo(-r * 0.22, -r * 0.94);
  ctx.lineTo(-r * 0.88, -r * 0.42);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.closePath();
  ctx.fill();

  // Cel shadow plane
  ctx.fillStyle = '#4D4844';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.1);
  ctx.lineTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(r * 0.95, -r * 0.18);
  ctx.lineTo(r * 0.58, -r * 0.85);
  ctx.lineTo(-r * 0.22, -r * 0.94);
  ctx.lineTo(-r * 0.88, -r * 0.42);
  ctx.lineTo(-r * 0.82, r * 0.48);
  ctx.lineTo(-r * 0.12, r * 0.92);
  ctx.lineTo(r * 0.68, r * 0.72);
  ctx.closePath();
  ctx.stroke();

  // Crisp inner rock crack
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-r * 0.35, -r * 0.25);
  ctx.lineTo(r * 0.1, r * 0.05);
  ctx.lineTo(r * 0.35, -r * 0.12);
  ctx.stroke();
  ctx.restore();
}
