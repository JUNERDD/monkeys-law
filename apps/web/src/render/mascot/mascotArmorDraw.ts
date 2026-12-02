import { clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, computePuppetStrideBob, getContourWidth } from './celArtStyle.js';

const PLATE_LIGHT = '#DCE6F2';
const PLATE_MID = '#94A3B8';
const PLATE_SHADE = '#475569';
const PLATE_SCUFF = '#334155';
const STRAP_BROWN = '#5C3A21';
const STRAP_DARK = '#3B2314';

function drawShoulderPauldron(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  trimColor: string,
  inkW: number,
  damaged: boolean,
  tilt: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(tilt);

  // Lower overlapping lame
  ctx.fillStyle = PLATE_SHADE;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(-w * 0.85, h * 0.15);
  ctx.quadraticCurveTo(0, -h * 0.2, w * 0.85, h * 0.18);
  ctx.lineTo(w * 0.72, h * 0.92);
  ctx.quadraticCurveTo(0, h * 1.12, -w * 0.74, h * 0.88);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper sculpted shoulder bell
  ctx.fillStyle = damaged ? PLATE_MID : PLATE_LIGHT;
  ctx.beginPath();
  ctx.moveTo(-w, h * 0.22);
  ctx.quadraticCurveTo(-w * 0.52, -h * 0.88, 0, -h * 0.78);
  ctx.quadraticCurveTo(w * 0.62, -h * 0.84, w, h * 0.15);
  if (damaged) {
    ctx.lineTo(w * 0.56, h * 0.42);
    ctx.lineTo(w * 0.34, h * 0.12);
    ctx.lineTo(w * 0.1, h * 0.46);
  }
  ctx.quadraticCurveTo(0, h * 0.58, -w, h * 0.22);
  ctx.closePath();
  ctx.fill();

  // 2-tone cel shadow wedge
  ctx.fillStyle = PLATE_SHADE;
  ctx.beginPath();
  ctx.moveTo(-w * 0.96, h * 0.2);
  ctx.quadraticCurveTo(-w * 0.45, -h * 0.68, -w * 0.1, -h * 0.74);
  ctx.lineTo(-w * 0.22, h * 0.42);
  ctx.closePath();
  ctx.fill();

  // Accent rim stripe + specular bevel
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = Math.max(1.5, inkW * 0.56);
  ctx.beginPath();
  ctx.moveTo(-w * 0.68, h * 0.16);
  ctx.quadraticCurveTo(0, h * 0.36, w * 0.68, h * 0.1);
  ctx.stroke();

  if (!damaged) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.ellipse(w * 0.24, -h * 0.28, w * 0.28, h * 0.16, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }

  // Outer ink contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.moveTo(-w, h * 0.22);
  ctx.quadraticCurveTo(-w * 0.52, -h * 0.88, 0, -h * 0.78);
  ctx.quadraticCurveTo(w * 0.62, -h * 0.84, w, h * 0.15);
  if (damaged) {
    ctx.lineTo(w * 0.56, h * 0.42);
    ctx.lineTo(w * 0.34, h * 0.12);
    ctx.lineTo(w * 0.1, h * 0.46);
  }
  ctx.quadraticCurveTo(0, h * 0.58, -w, h * 0.22);
  ctx.closePath();
  ctx.stroke();

  ctx.restore();
}

function drawBreastplateCuirass(
  ctx: CanvasRenderingContext2D,
  r: number,
  tw: number,
  topY: number,
  botY: number,
  trimColor: string,
  inkW: number,
  damaged: boolean,
): void {
  const midY = (topY + botY) * 0.5;
  ctx.save();
  ctx.fillStyle = damaged ? PLATE_MID : PLATE_LIGHT;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY + r * 0.04);
  ctx.quadraticCurveTo(0, topY + r * 0.18, tw * 0.88, topY + r * 0.03);
  ctx.lineTo(tw * 0.8, botY);
  ctx.quadraticCurveTo(0, botY + r * 0.16, -tw * 0.82, botY);
  ctx.closePath();
  ctx.fill();

  // 2-tone steel shadow on trailing side
  ctx.fillStyle = PLATE_SHADE;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY + r * 0.04);
  ctx.lineTo(-tw * 0.08, topY + r * 0.11);
  ctx.lineTo(-tw * 0.16, botY + r * 0.08);
  ctx.lineTo(-tw * 0.82, botY);
  ctx.closePath();
  ctx.fill();

  if (damaged) {
    // Scuffed battle-scarred patch across right chest
    ctx.fillStyle = PLATE_SCUFF;
    ctx.beginPath();
    ctx.moveTo(tw * 0.06, topY + r * 0.12);
    ctx.lineTo(tw * 0.62, topY + r * 0.18);
    ctx.lineTo(tw * 0.48, botY - r * 0.04);
    ctx.lineTo(-tw * 0.04, botY - r * 0.08);
    ctx.closePath();
    ctx.fill();
  } else {
    // Clean specular pectoral highlight slash
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(tw * 0.16, topY + r * 0.14);
    ctx.lineTo(tw * 0.62, topY + r * 0.12);
    ctx.lineTo(tw * 0.46, midY + r * 0.04);
    ctx.lineTo(tw * 0.08, midY - r * 0.02);
    ctx.closePath();
    ctx.fill();
  }

  // Fighter-accent trim chevron across breastplate
  ctx.strokeStyle = trimColor;
  ctx.lineWidth = Math.max(1.8, inkW * 0.68);
  ctx.beginPath();
  ctx.moveTo(-tw * 0.72, midY - r * 0.02);
  ctx.lineTo(0, botY - r * 0.02);
  ctx.lineTo(tw * 0.72, midY - r * 0.04);
  ctx.stroke();

  // Gouged jagged crack fissures when battle-damaged
  if (damaged) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = Math.max(1.8, inkW * 0.74);
    ctx.beginPath();
    ctx.moveTo(-tw * 0.24, topY + r * 0.08);
    ctx.lineTo(tw * 0.08, midY - r * 0.02);
    ctx.lineTo(-tw * 0.06, midY + r * 0.08);
    ctx.lineTo(tw * 0.26, botY + r * 0.06);
    ctx.moveTo(tw * 0.08, midY - r * 0.02);
    ctx.lineTo(tw * 0.56, midY - r * 0.08);
    ctx.stroke();
  }

  // Outer cel-ink contour + forged corner rivets
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY + r * 0.04);
  ctx.quadraticCurveTo(0, topY + r * 0.18, tw * 0.88, topY + r * 0.03);
  ctx.lineTo(tw * 0.8, botY);
  ctx.quadraticCurveTo(0, botY + r * 0.16, -tw * 0.82, botY);
  ctx.closePath();
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.1;
  for (let side = -1; side <= 1; side += 2) {
    const rx = side * tw * 0.58;
    ctx.beginPath();
    ctx.arc(rx, topY + r * 0.16, Math.max(1.4, r * 0.065), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

function drawShatteredArmorRemnants(
  ctx: CanvasRenderingContext2D,
  r: number,
  tw: number,
  topY: number,
  botY: number,
  inkW: number,
  time: number,
  reducedMotion: boolean,
): void {
  ctx.save();
  // Snapped leather harness straps dangling across the exposed torso
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(3.6, r * 0.15);
  ctx.beginPath();
  ctx.moveTo(-tw * 0.72, topY + r * 0.06);
  ctx.quadraticCurveTo(-tw * 0.2, botY - r * 0.08, -tw * 0.06, botY + r * 0.04);
  ctx.moveTo(tw * 0.72, topY + r * 0.04);
  ctx.quadraticCurveTo(tw * 0.48, topY + r * 0.28, tw * 0.36, topY + r * 0.34);
  ctx.stroke();

  ctx.strokeStyle = STRAP_BROWN;
  ctx.lineWidth = Math.max(1.8, r * 0.08);
  ctx.stroke();

  // Snapped frayed belt tag
  ctx.fillStyle = STRAP_DARK;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.14, botY - r * 0.04);
  ctx.lineTo(tw * 0.08, botY + r * 0.02);
  ctx.lineTo(0, botY + r * 0.16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Jagged broken collar / shoulder-guard remnants
  ctx.fillStyle = PLATE_SHADE;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.94, topY + r * 0.06);
  ctx.lineTo(-tw * 0.56, topY - r * 0.08);
  ctx.lineTo(-tw * 0.42, topY + r * 0.12);
  ctx.lineTo(-tw * 0.76, topY + r * 0.22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = PLATE_MID;
  ctx.beginPath();
  ctx.moveTo(tw * 0.54, topY + r * 0.02);
  ctx.lineTo(tw * 0.92, topY - r * 0.06);
  ctx.lineTo(tw * 0.78, topY + r * 0.18);
  ctx.lineTo(tw * 0.46, topY + r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2–3 rising cel-shaded smoke wisps curling off the exposed torso
  const t = reducedMotion ? 0.3 : time;
  for (let i = 0; i < 3; i++) {
    const phase = (((t * 1.15 + i * 0.33) % 1) + 1) % 1;
    const wx = (i - 1) * tw * 0.45 + Math.sin(phase * 5.2 + i * 2) * r * 0.12;
    const wy = topY + r * 0.12 - phase * r * 0.85;
    const sz = r * (0.14 + (1 - phase) * 0.1);
    ctx.globalAlpha = (1 - phase) * 0.78;
    ctx.fillStyle = i === 1 ? '#E2E8F0' : '#94A3B8';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(wx - sz, wy);
    ctx.quadraticCurveTo(wx - sz * 0.3, wy - sz * 1.2, wx + sz * 0.95, wy - sz * 0.2);
    ctx.quadraticCurveTo(wx + sz * 0.2, wy + sz * 0.85, wx - sz, wy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Renders pose-synced diegetic 2D cel-vector wearable armor directly on the hero puppet:
 * - Intact (`> 55%`): forged breastplate cuirass + layered front/back pauldrons.
 * - Battle-damaged (`1–55%`): skewed/dented pauldrons, gouged cracks, scuffed steel.
 * - Shattered (`armorBroken`): plates blown off, snapped harness straps, jagged collar remnants, rising smoke wisps.
 */
export function drawFighterWearableArmor(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  reducedMotion = false,
): void {
  if (p.lifecycle !== 'ALIVE' || p.enemyKind !== undefined) return;
  const maxHp = p.maxArmorHp;
  if (maxHp === undefined || maxHp <= 0) return;

  const hp = p.armorHp ?? 0;
  const isBroken = p.armorBroken === true || hp <= 0;
  const ratio = isBroken ? 0 : clamp(hp / maxHp, 0, 1);
  const bob = computePuppetStrideBob(p, r, reducedMotion ? 0 : time) * 0.55;
  const tw = r * 0.64;
  const topY = r * 0.22 + bob;
  const botY = r * 0.66 + bob;
  const inkW = getContourWidth(r, 0.86);
  const trimColor = p.color || '#F4C430';

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (isBroken) {
    drawShatteredArmorRemnants(ctx, r, tw, topY, botY, inkW, time, reducedMotion);
    ctx.restore();
    return;
  }

  const damaged = ratio <= 0.55;
  // Back shoulder pauldron
  drawShoulderPauldron(
    ctx,
    -tw * 0.86,
    topY + r * 0.06,
    r * 0.28,
    r * 0.22,
    trimColor,
    inkW,
    damaged,
    damaged ? -0.34 : -0.14,
  );

  // Forged breastplate cuirass
  drawBreastplateCuirass(ctx, r, tw, topY, botY, trimColor, inkW, damaged);

  // Front layered shoulder pauldron
  drawShoulderPauldron(
    ctx,
    tw * 0.78,
    topY + r * 0.03,
    r * 0.31,
    r * 0.24,
    trimColor,
    inkW,
    damaged,
    damaged ? 0.36 : 0.14,
  );

  ctx.restore();
}
