import {
  createOffscreen2d,
  fillStrokeClosed,
  hashUnit,
  releaseOffscreenSurface,
  type BeltBiomeSpec,
} from './beltBiomePalettes.js';

interface CachedSkyVista {
  readonly key: string;
  readonly surface: CanvasImageSource;
  readonly logicalW: number;
  readonly logicalH: number;
}

const skyVistaCacheByCtx = new WeakMap<CanvasRenderingContext2D, CachedSkyVista>();

export function clearBeltSkyVistaCache(ctx: CanvasRenderingContext2D): void {
  const entry = skyVistaCacheByCtx.get(ctx);
  if (!entry) return;
  releaseOffscreenSurface(entry.surface);
  skyVistaCacheByCtx.delete(ctx);
}

function drawCelCloudCluster(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.fillStyle = b.cloud[0];
  ctx.strokeStyle = b.farInk;
  ctx.lineWidth = 1.6 / Math.max(0.6, scale);
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(-58, 12);
  ctx.quadraticCurveTo(-62, -4, -40, -6);
  ctx.quadraticCurveTo(-30, -24, -6, -20);
  ctx.quadraticCurveTo(14, -30, 34, -12);
  ctx.quadraticCurveTo(58, -12, 60, 12);
  ctx.closePath();
  ctx.fill();

  // Flat cel underside shadow strip
  ctx.fillStyle = b.cloud[1];
  ctx.beginPath();
  ctx.moveTo(-56, 12);
  ctx.quadraticCurveTo(-18, 2, 18, 5);
  ctx.lineTo(58, 12);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-58, 12);
  ctx.quadraticCurveTo(-62, -4, -40, -6);
  ctx.quadraticCurveTo(-30, -24, -6, -20);
  ctx.quadraticCurveTo(14, -30, 34, -12);
  ctx.quadraticCurveTo(58, -12, 60, 12);
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawCelestialBody(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  const cx = b.id === 'arcade' || b.id === 'abyss' ? w * 0.78 : w * 0.72;
  const cy = Math.max(36, h * 0.28);
  const r = Math.min(34, Math.max(20, h * 0.13));

  ctx.save();
  // Soft 2-ring flat cel atmospheric halo (zero muddy radial blur)
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = b.celestial[1];
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 0.24;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 1.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  if (b.id === 'arcade' || b.variant === 'crypt') {
    // Crisp hand-inked crescent moon
    ctx.fillStyle = b.celestial[0];
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = b.sky[0];
    ctx.beginPath();
    ctx.arc(cx + r * 0.38, cy - r * 0.18, r * 0.86, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = b.celestial[0];
    ctx.strokeStyle = b.farInk;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  if (b.variant === 'astral' || b.variant === 'gauntlet') {
    // Tilted celestial planetary rings + tiny star glints
    ctx.strokeStyle = b.celestial[1];
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, r * 1.95, r * 0.44, -0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = b.celestial[0];
    for (let i = 0; i < 18; i++) {
      const sx = hashUnit(i * 19.3 + 4.1) * w;
      const sy = 12 + hashUnit(i * 31.7 + 1.9) * (h * 0.56);
      const sr = i % 3 === 0 ? 2.4 : 1.4;
      ctx.globalAlpha = 0.45 + (i % 3) * 0.18;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (b.id === 'glacier') {
    // Crisp flat-cel alpine aurora ribbons
    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = '#9EE8E8';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(w * 0.08, h * 0.26);
    ctx.quadraticCurveTo(w * 0.34, h * 0.08, w * 0.58, h * 0.24);
    ctx.stroke();
  } else if (b.id === 'abyss' && b.variant !== 'crypt') {
    // Diagonal underwater caustic shafts
    ctx.globalAlpha = 0.12;
    ctx.fillStyle = b.celestial[0];
    for (let i = 0; i < 4; i++) {
      const rx = w * (0.14 + i * 0.22);
      ctx.beginPath();
      ctx.moveTo(rx, 0);
      ctx.lineTo(rx + 42, 0);
      ctx.lineTo(rx - 36, h);
      ctx.lineTo(rx - 86, h);
      ctx.closePath();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawDistantBiomeSilhouettes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  const baseY = h + 4;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (b.id === 'arcade') {
    // Stepped retro-arcade twilight skyline towers (zero sliding)
    const count = 16;
    const step = w / count;
    for (let i = 0; i < count; i++) {
      const tw = step * (0.72 + hashUnit(i * 11.3) * 0.45);
      const th = h * (0.28 + hashUnit(i * 17.9 + 2) * 0.34);
      const tx = i * step;
      const ty = baseY - th;
      ctx.fillStyle = i % 2 === 0 ? b.farHill[1] : b.farHill[0];
      ctx.fillRect(tx, ty, tw, th);
      ctx.strokeStyle = b.farInk;
      ctx.lineWidth = 1.6;
      ctx.strokeRect(tx, ty, tw, th);
      // Tiny recessed lit window bands
      ctx.fillStyle = i % 3 === 0 ? b.accent[0] : b.accent[1];
      ctx.globalAlpha = 0.32;
      for (let wy = ty + 12; wy < baseY - 26; wy += 16) {
        ctx.fillRect(tx + 8, wy, Math.max(6, tw - 16), 3);
      }
      ctx.globalAlpha = 1;
    }
    return;
  }

  // Far mountain / ridge skyline
  const segs = 12;
  const step = w / segs;
  ctx.beginPath();
  ctx.moveTo(-16, baseY);
  for (let i = 0; i <= segs; i++) {
    const px = i * step;
    const sharp = b.id === 'glacier' || b.id === 'foundry';
    const ridgeH = sharp
      ? h * (0.34 + (i % 2 === 0 ? 0.24 : 0.08) + hashUnit(i * 9.7) * 0.1)
      : h * (0.28 + Math.sin((i / segs) * Math.PI * 3) * 0.11 + hashUnit(i * 7.3) * 0.1);
    ctx.lineTo(px, baseY - ridgeH);
  }
  ctx.lineTo(w + 16, baseY);
  fillStrokeClosed(ctx, b.farHill[1], b.farInk, 1.8);

  if (b.isSnowy) {
    for (let i = 0; i <= segs; i += 2) {
      const px = i * step;
      const ridgeH = h * (0.34 + 0.24 + hashUnit(i * 9.7) * 0.1);
      const py = baseY - ridgeH;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 28, py + 30);
      ctx.lineTo(px + 6, py + 22);
      ctx.lineTo(px - 24, py + 28);
      fillStrokeClosed(ctx, b.accent[0]);
    }
  } else if (b.id === 'ramparts' || b.id === 'citadel' || b.id === 'abyss') {
    // Distant castle keeps, floating citadel spires, or sunken temple obelisks
    const slots = [0.16, 0.44, 0.78];
    for (let idx = 0; idx < slots.length; idx++) {
      const tx = w * slots[idx]!;
      const tw = b.id === 'citadel' ? 30 : 42;
      const th = h * (b.id === 'citadel' ? 0.54 : 0.44) + (idx % 2) * 16;
      const ty = baseY - th;
      ctx.fillStyle = b.farHill[0];
      ctx.strokeStyle = b.farInk;
      ctx.lineWidth = 1.6;
      ctx.fillRect(tx - tw * 0.5, ty, tw, th);
      ctx.strokeRect(tx - tw * 0.5, ty, tw, th);
      ctx.beginPath();
      if (b.id === 'citadel') {
        ctx.moveTo(tx - tw * 0.68, ty);
        ctx.lineTo(tx, ty - 38);
        ctx.lineTo(tx + tw * 0.68, ty);
      } else {
        ctx.rect(tx - tw * 0.6, ty - 12, tw * 1.2, 14);
      }
      fillStrokeClosed(ctx, b.farHill[0], b.farInk, 1.6);
    }
  } else if (b.id === 'foundry') {
    // Distant smokestack / volcanic caldera vent glow
    ctx.fillStyle = b.accent[0];
    ctx.globalAlpha = 0.28;
    ctx.beginPath();
    ctx.ellipse(w * 0.34, baseY - h * 0.42, 64, 24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  // Lower atmospheric foothills band
  const lowSegs = 14;
  const lowStep = w / lowSegs;
  ctx.beginPath();
  ctx.moveTo(-16, baseY);
  for (let i = 0; i <= lowSegs; i++) {
    const px = i * lowStep;
    const lh = h * (0.17 + (i % 2) * 0.08 + hashUnit(i * 15.1 + 3) * 0.06);
    ctx.lineTo(px, baseY - lh);
  }
  ctx.lineTo(w + 16, baseY);
  fillStrokeClosed(ctx, b.farHill[0], b.farInk, 1.7);
}

function paintStationarySkyVista(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  b: BeltBiomeSpec,
): void {
  // Smooth multi-stop atmospheric sky gradient (baked ONCE into OffscreenCanvas!)
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, b.sky[0]);
  grad.addColorStop(0.54, b.sky[1]);
  grad.addColorStop(1, b.sky[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawCelestialBody(ctx, w, h, b);

  // Hand-inked flat cel clouds resting calmly in upper sky
  const cloudSpots: readonly [number, number, number][] = [
    [0.14, 0.24, 0.92],
    [0.42, 0.18, 1.08],
    [0.64, 0.32, 0.84],
    [0.88, 0.22, 0.95],
  ];
  for (const [fx, fy, sc] of cloudSpots) {
    drawCelCloudCluster(ctx, w * fx, Math.max(24, h * fy), sc, b);
  }

  drawDistantBiomeSilhouettes(ctx, w, h, b);

  // Subtle horizon mist veil separating distant vista from crisp 1.0x world architecture
  const mist = ctx.createLinearGradient(0, h * 0.62, 0, h);
  mist.addColorStop(0, 'rgba(255, 255, 255, 0)');
  mist.addColorStop(1, b.isNight ? 'rgba(18, 16, 26, 0.28)' : 'rgba(235, 232, 218, 0.24)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.62, w, h * 0.38);
}

/**
 * Returns a HiDPI pre-baked stationary (`0.0x` scroll) sky + distant horizon vista surface.
 * Zero horizontal scrolling and zero vertical stretching during player movement.
 */
export function getOrBakeBeltSkyVista(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  width: number,
  skyH: number,
  bakeScale: number,
): CachedSkyVista | null {
  const wKey = Math.max(320, Math.ceil(width / 32) * 32);
  const hKey = Math.max(128, Math.ceil(skyH / 16) * 16);
  const key = `${b.variant}:${wKey}x${hKey}@${bakeScale}`;
  const existing = skyVistaCacheByCtx.get(ctx);
  if (existing && existing.key === key) return existing;

  const off = createOffscreen2d(wKey * bakeScale, hKey * bakeScale);
  if (!off) return null;

  off.ctx.save();
  if (bakeScale !== 1) off.ctx.scale(bakeScale, bakeScale);
  paintStationarySkyVista(off.ctx, wKey, hKey, b);
  off.ctx.restore();

  releaseOffscreenSurface(existing?.surface);
  const baked: CachedSkyVista = {
    key,
    surface: off.surface,
    logicalW: wKey,
    logicalH: hKey,
  };
  skyVistaCacheByCtx.set(ctx, baked);
  return baked;
}
