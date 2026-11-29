import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { fixtureLine } from './beltLandmarkFixtures.js';

function openFire(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  mouthY: number,
  half: number,
  height: number,
  wind: number,
  flicker: number,
  ember: number,
): void {
  ctx.translate(0, mouthY);
  // The turned lip picks up light on its inside bevel, below the fuel.
  ctx.beginPath();
  ctx.moveTo(-half * 0.83, 2.5);
  ctx.quadraticCurveTo(-half * 0.15, 3.7, half * 0.64 + wind, 2.6);
  ctx.strokeStyle = b.flame[0];
  ctx.lineWidth = 1.2;
  ctx.stroke();
  if (ember < 0.46) {
    const lift = ember / 0.46;
    const sx = half * (0.33 + wind * 0.18 + lift * lift * 0.5);
    const sy = -height * (0.66 + 0.69 * lift);
    fixtureLine(ctx, b.flame[0], 1.15 - 0.55 * lift, sx, sy, sx + 0.7, sy - 1.5 + lift);
  }

  ctx.scale(half, height);
  const bend = wind * 0.29 + flicker * 0.11;
  const tip = 0.93 + flicker * 0.12 + wind * 0.06;
  // Separate tongues fold around the fuel, sharing a shallow bed inside the bowl.
  ctx.beginPath();
  ctx.moveTo(-0.88, -0.01);
  ctx.bezierCurveTo(-1.05, -0.2, -0.67, -0.34, -0.7 + bend * 0.5, -0.65 + flicker * 0.08);
  ctx.quadraticCurveTo(-0.45, -0.56, -0.4, -0.34);
  ctx.bezierCurveTo(-0.04, -0.56, -0.34 + bend, -0.72, 0.1 + bend, -tip);
  ctx.quadraticCurveTo(0.25 + bend, -tip - 0.05, 0.34 + bend, -tip - 0.12);
  ctx.bezierCurveTo(0.06 + bend, -0.62, 0.69, -0.59, 0.45, -0.26);
  ctx.quadraticCurveTo(0.68, -0.32, 0.82 + bend * 0.3, -0.5 - flicker * 0.09);
  ctx.bezierCurveTo(0.73, -0.29, 1.13, -0.16, 0.89, 0);
  ctx.quadraticCurveTo(0.12, 0.082, -0.88, -0.01);
  fillStrokeClosed(ctx, b.flame[0]);
  ctx.beginPath();
  ctx.moveTo(-0.53, 0);
  ctx.quadraticCurveTo(-0.6, -0.15, -0.3, -0.33 + flicker * 0.04);
  ctx.quadraticCurveTo(-0.34, -0.18, -0.19, -0.17);
  ctx.bezierCurveTo(0.08, -0.31, -0.09, -0.44, 0.16 + bend * 0.5, -0.63 - flicker * 0.06);
  ctx.bezierCurveTo(0.06, -0.33, 0.52, -0.29, 0.34, -0.13);
  ctx.quadraticCurveTo(0.51, -0.14, 0.56, -0.21);
  ctx.quadraticCurveTo(0.66, -0.076, 0.54, 0);
  ctx.quadraticCurveTo(-0.02, 0.066, -0.53, 0);
  fillStrokeClosed(ctx, b.flame[1]);
}

function crucibleFire(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  wind: number,
  beat: number,
): void {
  ctx.translate(0, -29);
  // Slag fills the wide mouth. Two low gas flames lick back over the melt.
  ctx.beginPath();
  ctx.moveTo(-16, -0.4);
  ctx.quadraticCurveTo(-12, -2.5, -9.4, -3);
  ctx.bezierCurveTo(-4.8, -6.7, -10 + wind, -7.4, -8 + wind, -11.8 + beat * 1.8);
  ctx.bezierCurveTo(-7, -7.2, -1.5, -7, -2.1, -2.5);
  ctx.quadraticCurveTo(4, -4.5, 4.9, -8);
  ctx.quadraticCurveTo(4.8, -13, 11 + wind * 2.1, -16.3 - beat * 1.5);
  ctx.bezierCurveTo(6 + wind, -8.5, 14, -8.7, 10.4, -3.4);
  ctx.quadraticCurveTo(14, -3.3, 16, -0.3);
  ctx.quadraticCurveTo(2.8, 2.8, -16, -0.4);
  fillStrokeClosed(ctx, b.flame[0]);
  ctx.beginPath();
  ctx.moveTo(-11.8, -0.2);
  ctx.quadraticCurveTo(-4.3, -0.8, -4.1, -5.2 + beat);
  ctx.quadraticCurveTo(-1.5, -4.1, -2.4, -1.8);
  ctx.bezierCurveTo(3.5, -1, 6.2, -3.9, 7.7, -8.1 + wind);
  ctx.quadraticCurveTo(9, -4.1, 6, -1.8);
  ctx.quadraticCurveTo(10, -2, 13.3, -0.2);
  ctx.quadraticCurveTo(2, 1.9, -11.8, -0.2);
  fillStrokeClosed(ctx, b.flame[1]);
  fixtureLine(ctx, b.flame[0], 1.2, -9.8, 2.7, 0.8 + wind, 3.1);
}

function incenseFlame(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  wind: number,
  beat: number,
): void {
  ctx.translate(0, -38);
  // A small bed of resin feeds a single ribbon, with a second lick escaping on its lee side.
  const tip = 4.3 + wind * 3.5;
  const top = -13.4 + beat * 1.7;
  ctx.beginPath();
  ctx.moveTo(-8, 0);
  ctx.bezierCurveTo(-8.5, -3.5, -3.7, -4, -3.8, -8.4 + beat);
  ctx.quadraticCurveTo(-1.8, -7.1, -2.2, -4.9);
  ctx.bezierCurveTo(2, -7, -1 + wind, -10.2, tip, top);
  ctx.quadraticCurveTo(tip + 1.4, top - 0.5, tip + 2.4, top - 1.9);
  ctx.bezierCurveTo(tip, -9.2, 4.7, -8.2, 4.8, -6.3);
  ctx.quadraticCurveTo(6.6, -4.3, 4.9, -2.4);
  ctx.quadraticCurveTo(7.1, -3, 8.5, -4.6 + wind);
  ctx.quadraticCurveTo(8.8, -1.5, 6.9, 0.1);
  ctx.quadraticCurveTo(-0.7, 1.4, -8, 0);
  fillStrokeClosed(ctx, b.flame[0]);
  ctx.beginPath();
  ctx.moveTo(-4.9, 0);
  ctx.quadraticCurveTo(-1.8, -1.8, -2, -3.2);
  ctx.bezierCurveTo(0.9, -1.6, 2.9, -5.3, 2.8 + wind, -7.9 + beat);
  ctx.quadraticCurveTo(5.4, -3.7, 2.1, -1.3);
  ctx.quadraticCurveTo(4.9, -1.7, 5.5, -0.2);
  ctx.quadraticCurveTo(1, 1.25, -4.9, 0);
  fillStrokeClosed(ctx, b.flame[1]);
  fixtureLine(ctx, b.flame[0], 1, -4, 3, 5.5 + wind, 2.8);
}

/** A small flame seated on a wick, with the reflection confined to a side pane or reveal. */
export function wickLight(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  h: number,
  halfPane: number,
  b: BeltBiomeSpec,
  wind: number,
  flicker: number,
): void {
  const tip = x + h * (0.12 + wind * 0.1);
  const top = y - h * (0.98 + flicker * 0.08);
  ctx.beginPath();
  ctx.moveTo(x - 1.3, y + 0.2);
  ctx.bezierCurveTo(x - 4.1, y - h * 0.26, x - 0.2, y - h * 0.65, tip, top);
  ctx.bezierCurveTo(tip - 1, y - h * 0.54, x + 4.7, y - h * 0.22, x + 1.25, y);
  fillStrokeClosed(ctx, b.flame[0]);
  fixtureLine(ctx, b.flame[1], 1.7, x - 0.2, y - 0.6, x + 0.45, y - h * 0.42);
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (0.44 + flicker * 0.12);
  fixtureLine(ctx, b.flame[1], 1, x + halfPane - 2.8, y - h * 0.74, x + halfPane - 3.2, y - 2);
  ctx.globalAlpha = alpha;
}

function capGlow(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  time: number,
  phase: number,
): void {
  const alpha = ctx.globalAlpha;
  ctx.globalAlpha = alpha * (0.53 + Math.sin(time * 1.5 + phase) * 0.13);
  ctx.beginPath();
  ctx.moveTo(-16, -33);
  ctx.quadraticCurveTo(-12, -30, -4, -31);
  ctx.moveTo(5, -24);
  ctx.quadraticCurveTo(10, -22, 15, -24.1);
  ctx.strokeStyle = b.flame[0];
  ctx.lineWidth = 1.5;
  ctx.stroke();
  for (let i = 0; i < 2; i++) {
    const t = (time * 0.33 + phase + i * 0.47) % 1;
    const x = (i === 0 ? -10 : 13) + Math.sin(t * 3.7 + phase) * 3 * t;
    const y = (i === 0 ? -34 : -25) - t * 16;
    ctx.globalAlpha = alpha * (1 - t) * 0.68;
    ctx.beginPath();
    ctx.ellipse(x, y, 0.9, 1.6, t - 0.4, 0, Math.PI * 2);
    ctx.fillStyle = b.flame[1];
    ctx.fill();
  }
}

export function drawLandmarkLight(
  ctx: CanvasRenderingContext2D,
  bx: number,
  baseY: number,
  b: BeltBiomeSpec,
  time: number,
): void {
  // The phase belongs to the physical light, so scrolling never restarts its motion.
  const phase = ((bx % 3631) + 3631) * 0.037;
  const wind = Math.sin(time * 3.1 + phase);
  const flicker = Math.sin(time * 7.3 + phase * 2.3);
  ctx.save();
  ctx.translate(bx, baseY);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (b.landmarkKind) {
    case 'brazier':
      openFire(ctx, b, -30, 11, 18, wind, flicker, (time * 0.72 + phase) % 1);
      break;
    case 'forge_cauldron':
      crucibleFire(ctx, b, wind, flicker);
      break;
    case 'astral_brazier':
      openFire(ctx, b, -44, 7.5, 19, wind * 0.65, flicker, (time * 0.43 + phase) % 1);
      break;
    case 'bazaar_brazier':
      incenseFlame(ctx, b, wind, flicker);
      break;
    case 'lantern_post':
      wickLight(ctx, 17, -33, 8.5, 7.5, b, wind, flicker);
      break;
    case 'shrine_lantern':
      wickLight(ctx, -1, -36, 7.8, 7.4, b, wind * 0.45, flicker);
      break;
    case 'harbor_beacon':
      wickLight(ctx, 0, -46, 10, 10, b, wind * 0.4, flicker * 0.6);
      break;
    case 'abyss_lantern':
      wickLight(ctx, 0, -39, 10.4, 9, b, wind * 0.35, flicker * 0.55);
      break;
    case 'spore_shroom':
      capGlow(ctx, b, time, phase);
      break;
    case 'frost_obelisk': {
      const sweep = (1 + Math.sin(time * 0.94 + phase)) * 0.5;
      // This short reflection tracks the long fracture, from the tip to the lower facet.
      const x = -4 + sweep * 2;
      const y = -46 + sweep * 21;
      fixtureLine(ctx, b.flame[0], 1.7, -4.7, -52, -1.2, -18);
      fixtureLine(ctx, b.flame[1], 1.5, x - 0.4, y - 3.5, x + 0.3, y + 3);
      break;
    }
    case 'holo_pylon': {
      const y = -39 + wind * 3.2;
      fixtureLine(ctx, b.flame[0], 2, -4, -43, -4, -32);
      fixtureLine(ctx, b.flame[1], 1.3, -2.7, y, 3.8, y - 1.7);
      fixtureLine(ctx, b.flame[0], 1.1, 5.7, y - 2, 6.2, y - 4);
      break;
    }
    case 'decree_obelisk':
      ctx.globalAlpha *= 0.7 + 0.2 * wind;
      ctx.beginPath();
      ctx.moveTo(1.5, -57);
      ctx.lineTo(-1.5, -53);
      ctx.lineTo(0, -51);
      ctx.lineTo(-3, -46.5);
      ctx.moveTo(-3, -43);
      ctx.lineTo(-4.3, -39);
      ctx.lineTo(0.5, -34.5);
      ctx.strokeStyle = b.flame[0];
      ctx.lineWidth = 1.6;
      ctx.stroke();
      fixtureLine(ctx, b.flame[1], 1.05, -3.7, -42.3, -4.3, -39.5);
      break;
  }
  ctx.restore();
}
