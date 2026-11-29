import { CEL_INK } from '../arenaTheme.js';
import {
  drawInkCrossHatch,
  fillStrokeClosed,
  hashUnit,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';
import { drawCourtyardApron } from './beltCourtyardPaving.js';

const APRON_INK = 'rgba(24, 20, 18, 0.76)';

function drawBridgeViaductApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  topY: number,
  apronH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const span = 256;
  const archR = 76;
  const pierW = 52;
  const bottomY = topY + apronH + 4;

  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, topY, w, apronH);

  // Subtle low-contrast abyss mist ribbon drifting near bottom margin
  const mistY = topY + Math.min(apronH - 22, Math.max(54, apronH * 0.62));
  ctx.fillStyle = b.fg[1];
  ctx.globalAlpha = 0.32;
  ctx.beginPath();
  ctx.moveTo(-16, bottomY);
  for (let x = 0; x <= w; x += 64) {
    ctx.lineTo(x, mistY + Math.sin((x / w) * Math.PI * 4 + variant * 1.6) * 8);
  }
  ctx.lineTo(w + 16, bottomY);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  // Recessed stone fascia beam directly below road curb
  ctx.fillStyle = b.fg[1];
  ctx.fillRect(-4, topY, w + 8, 18);
  ctx.strokeStyle = APRON_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, topY + 18);
  ctx.lineTo(w + 4, topY + 18);
  ctx.stroke();

  // Four vaulted viaduct stone arches + tapered piers per 1024px strip
  for (let i = 0; i < 4; i++) {
    const bayLeft = i * span;
    const archCx = bayLeft + span * 0.5;
    ctx.fillStyle = b.fg[1];
    ctx.fillRect(bayLeft - pierW * 0.5, topY + 16, pierW, apronH - 12);
    ctx.fillStyle = b.fg[0];
    ctx.fillRect(bayLeft + 6, topY + 18, pierW * 0.5 - 8, apronH - 16);
    drawInkCrossHatch(ctx, bayLeft + 6, topY + 24, 16, Math.max(16, apronH - 36), 9, 0.25);
    ctx.strokeStyle = APRON_INK;
    ctx.lineWidth = 2.0;
    ctx.strokeRect(bayLeft - pierW * 0.5, topY + 16, pierW, apronH - 12);

    ctx.strokeStyle = b.fg[1];
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(archCx, topY + 12 + archR * 0.58, archR, Math.PI * 1.06, Math.PI * 1.94);
    ctx.stroke();
    ctx.strokeStyle = APRON_INK;
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(archCx, topY + 12 + archR * 0.58, archR - 5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();

    ctx.fillStyle = b.curb[1];
    ctx.globalAlpha = 0.5;
    ctx.fillRect(archCx - 7, topY + 8, 14, 15);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = APRON_INK;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(archCx - 7, topY + 8, 14, 15);

    if ((i + variant) % 2 === 0 && apronH >= 52) {
      const sagY = topY + Math.min(apronH - 16, 62);
      ctx.strokeStyle = APRON_INK;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bayLeft + pierW * 0.5 + 4, topY + 26);
      ctx.quadraticCurveTo(archCx, sagY, bayLeft + span - pierW * 0.5 - 4, topY + 26);
      ctx.stroke();
      ctx.strokeStyle = b.curb[1];
      ctx.globalAlpha = 0.36;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  ctx.fillStyle = b.fg[1];
  ctx.globalAlpha = 0.28;
  for (let i = 0; i < 4; i++) {
    const cx = i * 256 + (variant === 0 ? 118 : 148);
    const cy = topY + Math.min(apronH - 10, Math.max(58, apronH * 0.74));
    ctx.beginPath();
    ctx.arc(cx - 26, cy, 18, Math.PI, 0);
    ctx.arc(cx, cy - 4, 24, Math.PI, 0);
    ctx.arc(cx + 28, cy, 16, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRetainingEmbankmentApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  topY: number,
  apronH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const seedOff = variant * 73.1;
  const masonryH = Math.min(apronH * 0.54, 62);
  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, topY, w, apronH);
  ctx.fillStyle = b.fg[1];
  ctx.fillRect(0, topY, w, masonryH);

  const rows = masonryH >= 42 ? 3 : 2;
  const rowH = masonryH / rows;
  ctx.strokeStyle = APRON_INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  for (let r = 1; r <= rows; r++) {
    const ry = topY + r * rowH;
    ctx.moveTo(-4, ry);
    ctx.lineTo(w + 4, ry);
    const stagger = (r % 2) * 32 + variant * 12;
    for (let x = stagger; x < w; x += 64) {
      ctx.moveTo(x, ry - rowH);
      ctx.lineTo(x, ry);
    }
  }
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 250, 238, 0.06)';
  ctx.fillRect(0, topY + 1, w, 4);
  drawInkCrossHatch(ctx, 0, topY + masonryH - 12, w, 12, 14, 0.24);

  const isTimber = b.id === 'river' || b.id === 'canopy' || b.id === 'bamboo';
  for (let i = 0; i < 4; i++) {
    const px = i * 256 + (variant === 0 ? 54 : 186);
    const pw = isTimber ? 16 : 24;
    const ph = Math.min(apronH - 8, masonryH + 18);
    ctx.fillStyle = isTimber ? b.wood[1] : b.fg[1];
    ctx.fillRect(px - pw * 0.5, topY + 2, pw, ph);
    ctx.fillStyle = b.fg[0];
    ctx.fillRect(px + 2, topY + 4, pw * 0.5 - 3, ph - 4);
    ctx.strokeStyle = APRON_INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(px - pw * 0.5, topY + 2, pw, ph);
  }

  ctx.fillStyle = b.tuft[1];
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 7; i++) {
    const mx = ((i + 0.35 + hashUnit(i * 19.3 + seedOff) * 0.3) / 7) * w;
    ctx.beginPath();
    ctx.arc(mx, topY + 3, 10 + (i % 3) * 4, 0, Math.PI);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Silhouetted foreground grass tufts & understated wildflower specks along embankment foot
  const footY = topY + Math.min(apronH - 6, masonryH + 26);
  ctx.fillStyle = b.fg[1];
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 10; i++) {
    const tx = ((i + 0.25 + hashUnit(i * 13.7 + seedOff) * 0.5) / 10) * w;
    const s = 0.85 + (i % 3) * 0.22;
    ctx.beginPath();
    ctx.moveTo(tx - 9 * s, footY);
    ctx.quadraticCurveTo(tx - 11 * s, footY - 10 * s, tx - 14 * s, footY - 13 * s);
    ctx.quadraticCurveTo(tx - 5 * s, footY - 8 * s, tx - 2 * s, footY - 2);
    ctx.quadraticCurveTo(tx + s, footY - 14 * s, tx + 3 * s, footY - 17 * s);
    ctx.quadraticCurveTo(tx + 5 * s, footY - 9 * s, tx + 6 * s, footY - 2);
    ctx.quadraticCurveTo(tx + 11 * s, footY - 9 * s, tx + 14 * s, footY - 11 * s);
    ctx.quadraticCurveTo(tx + 10 * s, footY - 4 * s, tx + 8 * s, footY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if ((i + variant) % 3 === 0) {
      ctx.fillStyle = b.accent[1];
      ctx.globalAlpha = 0.36;
      ctx.beginPath();
      ctx.arc(tx + 3 * s, footY - 16 * s, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.fillStyle = b.fg[1];
    }
  }
}

function drawIndustrialOrDockApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  topY: number,
  apronH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const beamH = Math.min(28, apronH * 0.36);
  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, topY, w, apronH);
  ctx.fillStyle = b.fg[1];
  ctx.fillRect(0, topY, w, beamH);
  ctx.strokeStyle = APRON_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, topY + beamH);
  ctx.lineTo(w + 4, topY + beamH);
  ctx.stroke();

  if (b.id === 'harbor') {
    for (let i = 0; i < 6; i++) {
      const px = i * 170 + (variant === 0 ? 64 : 112);
      ctx.fillStyle = b.wood[1];
      ctx.fillRect(px - 10, topY + 6, 20, apronH - 6);
      ctx.strokeRect(px - 10, topY + 6, 20, apronH - 6);
    }
    ctx.strokeStyle = b.accent[1];
    ctx.globalAlpha = 0.16;
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 8; i++) {
      const rx = ((i + 0.2) / 8) * w;
      const ry = topY + beamH + 18 + (i % 3) * 18;
      if (ry > topY + apronH - 8) continue;
      ctx.beginPath();
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + 46, ry);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return;
  }

  const trussH = Math.min(apronH - beamH - 6, 54);
  ctx.strokeStyle = APRON_INK;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  for (let x = 0; x < w; x += 128) {
    ctx.moveTo(x, topY + beamH);
    ctx.lineTo(x + 64, topY + beamH + trussH);
    ctx.lineTo(x + 128, topY + beamH);
  }
  ctx.stroke();
  ctx.strokeStyle = b.fg[1];
  ctx.lineWidth = 2.0;
  ctx.stroke();
  ctx.fillStyle = APRON_INK;
  for (let x = 16; x < w; x += 32) {
    ctx.beginPath();
    ctx.arc(x, topY + beamH * 0.5, 2.0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawSandOrIceOrCryptApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  topY: number,
  apronH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, topY, w, apronH);
  if (b.id === 'glacier') {
    ctx.fillStyle = b.fg[1];
    ctx.fillRect(0, topY, w, 18);
    for (let i = 0; i < 12; i++) {
      const ix = i * 85 + (variant === 0 ? 24 : 52);
      const len = Math.min(18 + (i % 3) * 14, apronH - 20);
      ctx.beginPath();
      ctx.moveTo(ix - 10, topY + 14);
      ctx.lineTo(ix, topY + 14 + len);
      ctx.lineTo(ix + 10, topY + 14);
      fillStrokeClosed(ctx, b.fg[1], APRON_INK, 1.6);
    }
    return;
  }
  const bayH = Math.min(apronH - 10, 68);
  ctx.fillStyle = b.fg[1];
  ctx.fillRect(0, topY, w, bayH);
  drawInkCrossHatch(ctx, 0, topY + bayH - 14, w, 14, 14, 0.24);
  for (let i = 0; i < 4; i++) {
    const cx = i * 256 + 128;
    ctx.beginPath();
    ctx.moveTo(cx - 46, topY + bayH);
    ctx.lineTo(cx - 46, topY + 26);
    ctx.quadraticCurveTo(cx, topY + 6, cx + 46, topY + 26);
    ctx.lineTo(cx + 46, topY + bayH);
    fillStrokeClosed(ctx, b.fg[0], APRON_INK, 1.8);
  }
}

/** Paints a low-contrast, pre-baked cel-shaded foreground stage apron / chasm depth band. */
export function drawBeltForegroundApron(
  ctx: CanvasRenderingContext2D,
  w: number,
  curbBottomY: number,
  totalH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const apronH = Math.max(0, totalH - curbBottomY);
  if (apronH < 12) return;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if (b.variant === 'ramparts') {
    drawCourtyardApron(ctx, w, curbBottomY, apronH, b, variant);
  } else if (b.variant === 'six_bridges' || b.id === 'citadel') {
    drawBridgeViaductApron(ctx, w, curbBottomY, apronH, b, variant);
  } else if (b.id === 'foundry' || b.id === 'arcade' || b.id === 'harbor') {
    drawIndustrialOrDockApron(ctx, w, curbBottomY, apronH, b, variant);
  } else if (b.id === 'glacier' || b.id === 'sunspire' || b.id === 'abyss' || b.id === 'obsidian') {
    drawSandOrIceOrCryptApron(ctx, w, curbBottomY, apronH, b, variant);
  } else {
    drawRetainingEmbankmentApron(ctx, w, curbBottomY, apronH, b, variant);
  }
  ctx.restore();
}
