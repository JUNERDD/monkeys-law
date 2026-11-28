import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, hashUnit, type BeltBiomeSpec } from './beltBiomePalettes.js';

function drawThreeBladeGrassTuft(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  s: number,
  b: BeltBiomeSpec,
): void {
  ctx.strokeStyle = CEL_INK;
  ctx.fillStyle = b.tuft[0];
  ctx.lineWidth = 1.4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x - 6 * s, y);
  ctx.quadraticCurveTo(x - 8 * s, y - 6 * s, x - 10 * s, y - 8 * s);
  ctx.quadraticCurveTo(x - 4 * s, y - 5 * s, x - 2 * s, y - s);
  ctx.quadraticCurveTo(x, y - 9 * s, x + s, y - 11 * s);
  ctx.quadraticCurveTo(x + 3 * s, y - 6 * s, x + 3 * s, y - s);
  ctx.quadraticCurveTo(x + 7 * s, y - 6 * s, x + 10 * s, y - 7 * s);
  ctx.quadraticCurveTo(x + 7 * s, y - 3 * s, x + 5 * s, y);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawHorizonCurbBorder(
  ctx: CanvasRenderingContext2D,
  w: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  ctx.fillStyle = b.curb[1];
  ctx.fillRect(0, 0, w, 16);
  ctx.fillStyle = b.curb[0];
  ctx.fillRect(0, 0, w, 10);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4, 15);
  ctx.lineTo(w + 4, 15);
  ctx.stroke();

  const segW = b.id === 'river' ? 48 : 64;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += segW) {
    const jx = x + ((x / segW + variant) % 2) * 6;
    ctx.moveTo(jx, 1);
    ctx.lineTo(jx, 15);
  }
  ctx.stroke();

  if (b.id === 'arcade' || b.id === 'citadel' || b.id === 'sunspire' || b.id === 'obsidian') {
    ctx.fillStyle = b.accent[0];
    ctx.globalAlpha = b.id === 'arcade' ? 0.52 : 0.65;
    ctx.fillRect(0, b.id === 'arcade' ? 11 : 9, w, 3);
    ctx.globalAlpha = 1;
  } else if (b.id === 'foundry' || b.id === 'harbor') {
    ctx.fillStyle = b.id === 'harbor' ? '#2E3842' : '#2B2D36';
    for (let rx = 20; rx < w; rx += 64) {
      ctx.beginPath();
      ctx.arc(rx, 7, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.fillStyle = 'rgba(18, 14, 12, 0.18)';
  ctx.fillRect(0, 16, w, 12);
}

function drawLowerWalkableCurb(
  ctx: CanvasRenderingContext2D,
  w: number,
  curbY: number,
  totalH: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  if (curbY >= totalH - 12) return;
  ctx.fillStyle = b.fg[0];
  ctx.fillRect(0, curbY + 12, w, Math.max(0, totalH - curbY - 12));

  ctx.fillStyle = b.curb[0];
  ctx.fillRect(0, curbY, w, 14);
  ctx.fillStyle = b.curb[1];
  ctx.fillRect(0, curbY + 9, w, 7);
  drawInkCrossHatch(ctx, 0, curbY + 10, w, 12, 14, 0.22);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-4, curbY);
  ctx.lineTo(w + 4, curbY);
  ctx.moveTo(-4, curbY + 15);
  ctx.lineTo(w + 4, curbY + 15);
  ctx.stroke();

  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let x = 0; x < w; x += 64) {
    const jx = x + (variant === 1 ? 18 : 8);
    ctx.moveTo(jx, curbY + 1);
    ctx.lineTo(jx, curbY + 15);
  }
  ctx.stroke();

  if (b.id === 'arcade' || b.id === 'citadel' || b.id === 'sunspire' || b.id === 'obsidian') {
    ctx.fillStyle = b.id === 'arcade' ? b.accent[1] : b.accent[0];
    ctx.globalAlpha = 0.58;
    ctx.fillRect(0, curbY + 3, w, 3);
    ctx.globalAlpha = 1;
  }

  const isTimber = b.id === 'river' || b.id === 'canopy' || b.id === 'bamboo';
  for (let i = 0; i < 4; i++) {
    const bx = i * 256 + (variant === 0 ? 96 : 156);
    ctx.fillStyle = isTimber ? b.wood[0] : b.curb[0];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(bx - 11, curbY - 10, 22, 22, 4);
    ctx.fill();
    ctx.fillStyle = isTimber ? b.wood[1] : b.curb[1];
    ctx.fillRect(bx + 1, curbY - 8, 8, 18);
    ctx.beginPath();
    ctx.roundRect(bx - 11, curbY - 10, 22, 22, 4);
    ctx.stroke();
  }
}

function drawBiomeRoadSurfaceDetails(
  ctx: CanvasRenderingContext2D,
  w: number,
  playableBottom: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const seedOff = variant * 137.3;
  const span = Math.max(48, playableBottom - 44);

  ctx.fillStyle = b.patch[0];
  ctx.globalAlpha = 0.34;
  ctx.fillRect(0, 28 + span * 0.24, w, span * 0.48);
  ctx.globalAlpha = 1;

  for (let i = 0; i < 10; i++) {
    const px = hashUnit(i * 13.7 + 2.1 + seedOff) * w;
    const py = 34 + hashUnit(i * 29.3 + 4.7 + seedOff) * Math.max(36, span - 24);
    const rx = 38 + hashUnit(i * 17.9 + seedOff) * 52;
    const ry = 9 + hashUnit(i * 23.1 + seedOff) * 13;
    ctx.fillStyle = i % 2 === 0 ? b.patch[0] : b.patch[1];
    ctx.globalAlpha = b.id === 'foundry' && i % 2 === 1 ? 0.45 : 0.62;
    for (const off of [-w, 0, w]) {
      const cx = px + off;
      if (cx + rx < 0 || cx - rx > w) continue;
      ctx.beginPath();
      ctx.ellipse(cx, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  if (b.variant === 'six_bridges') {
    // Six-Realm Sky-Bridge gilded span trusses + six-hued realm inlay medallions
    const realmMedallions = ['#22C55E', '#38BDF8', '#FACC15', '#F97316', '#14B8A6', '#A855F7'];
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.0;
    for (let x = 64; x < w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 18);
      ctx.lineTo(x, playableBottom - 4);
      ctx.stroke();
    }
    for (let i = 0; i < 6; i++) {
      const mx = (i + 0.5) * (w / 6);
      const my = 24 + span * 0.5;
      ctx.fillStyle = realmMedallions[(i + variant * 3) % realmMedallions.length]!;
      ctx.beginPath();
      ctx.ellipse(mx, my, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (b.id === 'foundry' || b.id === 'glacier' || b.id === 'obsidian') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (let i = 0; i < 9; i++) {
      const baseX = hashUnit(i * 19.1 + 7 + seedOff) * w;
      const cy = 32 + hashUnit(i * 31.7 + 3 + seedOff) * Math.max(36, span - 20);
      const len = 34 + hashUnit(i * 11.3 + seedOff) * 44;
      for (const off of [-w, 0, w]) {
        const cx = baseX + off;
        if (cx + len < -8 || cx > w + 8) continue;
        ctx.strokeStyle = b.id === 'obsidian' ? b.accent[1] : b.accent[0];
        ctx.globalAlpha = b.id === 'foundry' ? 0.48 : 0.42;
        ctx.lineWidth = 4.2;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + len * 0.38, cy + 5);
        ctx.lineTo(cx + len * 0.72, cy - 3);
        ctx.lineTo(cx + len, cy + 4);
        ctx.stroke();
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  } else if (b.id === 'arcade') {
    ctx.strokeStyle = CEL_INK;
    ctx.globalAlpha = 0.28;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let x = 64; x < w; x += 128) {
      ctx.moveTo(x, 22);
      ctx.lineTo(x, playableBottom - 6);
    }
    ctx.moveTo(0, 22 + span * 0.5);
    ctx.lineTo(w, 22 + span * 0.5);
    ctx.stroke();
    ctx.globalAlpha = 0.34;
    ctx.fillStyle = b.accent[0];
    for (let x = 32; x < w; x += 128) ctx.fillRect(x, 22 + span * 0.5 - 2, 40, 4);
    ctx.globalAlpha = 1;
  } else if (b.id === 'river' || b.id === 'harbor') {
    ctx.strokeStyle = CEL_INK;
    ctx.globalAlpha = 0.24;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    const plankStep = b.id === 'harbor' ? 64 : 48;
    for (let x = 32; x < w; x += plankStep) {
      ctx.moveTo(x, 20);
      ctx.lineTo(x, playableBottom - 4);
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 8; i++) {
      const fx = hashUnit(i * 23.9 + 11 + seedOff) * (w - 80) + 20;
      const fy = 36 + hashUnit(i * 47.1 + 5 + seedOff) * Math.max(30, span - 30);
      const fw = 28 + (i % 3) * 10;
      const fh = 11 + (i % 2) * 5;
      ctx.fillStyle = i % 2 === 0 ? b.curb[0] : b.patch[0];
      ctx.globalAlpha = 0.42;
      ctx.beginPath();
      ctx.roundRect(fx, fy, fw, fh, 3);
      ctx.fill();
      ctx.globalAlpha = 0.55;
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  if (
    b.id !== 'foundry' &&
    b.id !== 'arcade' &&
    b.id !== 'harbor' &&
    b.id !== 'obsidian' &&
    b.variant !== 'six_bridges'
  ) {
    for (let i = 0; i < 12; i++) {
      const tx = ((i + 0.3 + hashUnit(i * 7.1 + seedOff) * 0.4) / 12) * w;
      drawThreeBladeGrassTuft(ctx, tx, 20 + (i % 3) * 2, 0.88 + (i % 2) * 0.14, b);
    }
    for (let i = 0; i < 8; i++) {
      const baseX = hashUnit(i * 41.3 + 5.9 + seedOff) * w;
      const ty = 48 + hashUnit(i * 53.1 + 1.3 + seedOff) * Math.max(32, span - 42);
      const s = 0.68 + hashUnit(i * 9.7 + seedOff) * 0.24;
      for (const off of [-w, 0, w]) {
        const tx = baseX + off;
        if (tx + 14 < 0 || tx - 14 > w) continue;
        drawThreeBladeGrassTuft(ctx, tx, ty, s, b);
      }
    }
  }

  ctx.lineWidth = 1.4;
  ctx.strokeStyle = CEL_INK;
  for (let i = 0; i < 12; i++) {
    const baseX = hashUnit(i * 61.7 + 11 + seedOff) * w;
    const py = 28 + hashUnit(i * 73.3 + 3 + seedOff) * Math.max(36, span - 16);
    const rx = 3.8 + hashUnit(i * 17.1 + seedOff) * 2.8;
    const ry = 2.2 + hashUnit(i * 21.7 + seedOff) * 1.4;
    ctx.fillStyle = i % 3 === 0 ? b.pebble[0] : b.pebble[1];
    for (const off of [-w, 0, w]) {
      const px = baseX + off;
      if (px + rx + 2 < 0 || px - rx - 2 > w) continue;
      ctx.beginPath();
      ctx.ellipse(px, py, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }
}

export function paintMatteGroundFieldTile(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  laneSpan: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const lowerCurbY = Math.min(h - 24, Math.max(112, laneSpan + 24));
  ctx.fillStyle = b.ground[0];
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = b.ground[1];
  ctx.fillRect(0, lowerCurbY * 0.68, w, Math.max(0, lowerCurbY * 0.32));

  drawHorizonCurbBorder(ctx, w, b, variant);
  drawBiomeRoadSurfaceDetails(ctx, w, lowerCurbY, b, variant);
  drawLowerWalkableCurb(ctx, w, lowerCurbY, h, b, variant);
}
