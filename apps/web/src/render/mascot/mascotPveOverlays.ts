import { ENEMY_ARCHETYPES, clamp } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import type { BeltPlaneSpec } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CANVAS_VERMILION, arenaAssets } from '../arenaTheme.js';
import { CEL_GROUND_SHADOW, CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';

/**
 * Grounds every actor with a clean soft dark oval shadow `rgba(15, 12, 10, 0.40)`.
 * In 2.5D `beltPlane` mode, anchors the shadow directly at `(p.x, beltPlane.groundY + zOff)`
 * and shrinks/fades smoothly as the actor jumps upward off their depth lane!
 */
export function drawTeamUnderRing(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  _time: number,
  beltPlane?: BeltPlaneSpec,
): void {
  const rigShadowMult = p.enemyKind
    ? (ENEMY_ARCHETYPES[p.enemyKind]?.visualRig.groundShadowScaleX ?? 1)
    : 1;
  const baseRx =
    visualR * (p.role === 'boss' ? Math.min(1.68, Math.max(1.18, 0.88 * rigShadowMult)) : 0.94);
  const baseRy = Math.max(5.5, visualR * 0.27);
  let y = p.y + visualR * 0.92;
  let rx = baseRx;
  let ry = baseRy;
  let alphaMult = 1;

  if (beltPlane) {
    const zOff = p.z ?? 0;
    const depthScale = clamp(1 + zOff * 0.00045, 0.88, 1.12);
    const jumpHeight = Math.max(0, beltPlane.groundY - (p.y + visualR));
    const jumpShrink = clamp(1 - jumpHeight / 280, 0.42, 1);
    y = beltPlane.groundY + zOff;
    rx = baseRx * depthScale * jumpShrink;
    ry = Math.max(3.5, baseRy * depthScale * jumpShrink);
    alphaMult = clamp(1 - jumpHeight / 340, 0.42, 1);
  }

  ctx.save();
  if (alphaMult < 1) {
    ctx.globalAlpha *= alphaMult;
  }
  ctx.fillStyle = CEL_GROUND_SHADOW;
  ctx.beginPath();
  ctx.ellipse(p.x, y, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBossEnrageAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  const pulse = 1 + Math.sin(time * 22) * 0.08;
  const baseY = p.y + visualR * 0.86;
  ctx.save();
  ctx.translate(p.x, baseY);

  // Hand-inked cel-shaded fiery rage wisps behind enraged boss (zero neon circles!)
  ctx.globalAlpha = 0.82;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  for (let i = -1; i <= 1; i++) {
    const fx = i * visualR * 0.64;
    const h = visualR * (1.1 + ((i + 2) % 2) * 0.34) * pulse;
    const sway = Math.sin(time * 18 + i) * 6;
    ctx.fillStyle = i === 0 ? '#FFE14D' : '#F97316';
    ctx.beginPath();
    ctx.moveTo(fx - 7, 0);
    ctx.quadraticCurveTo(fx + sway - 3, -h * 0.55, fx + sway * 0.4, -h);
    ctx.quadraticCurveTo(fx + sway + 6, -h * 0.5, fx + 7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBossPhaseAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
): void {
  const pulse = 0.5 + Math.sin(time * 7.5) * 0.5;
  ctx.save();
  ctx.translate(p.x, p.y - visualR * 0.15);
  ctx.globalAlpha = 0.42 + pulse * 0.25;
  ctx.fillStyle = (p.bossPhase ?? 1) >= 3 ? '#F59E0B' : '#C084FC';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 4; i++) {
    const a = time * 2.4 + (i * Math.PI) / 2;
    const sx = Math.cos(a) * visualR * 1.12;
    const sy = Math.sin(a) * visualR * 0.65;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 5);
    ctx.lineTo(sx + 3.5, sy);
    ctx.lineTo(sx, sy + 5);
    ctx.lineTo(sx - 3.5, sy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawBossCrown(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  enraged: boolean,
  time: number,
): void {
  const bob = Math.sin(time * 5) * 1.8;
  ctx.save();
  ctx.translate(x, y + bob);
  ctx.fillStyle = enraged ? '#E53935' : CANVAS_GOLD;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-14, 0);
  ctx.lineTo(-16, -13);
  ctx.lineTo(-7, -7);
  ctx.lineTo(0, -17);
  ctx.lineTo(7, -7);
  ctx.lineTo(16, -13);
  ctx.lineTo(14, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = enraged ? '#FFE14D' : CANVAS_VERMILION;
  ctx.beginPath();
  ctx.arc(0, -6.5, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawBossPortraitBadge(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
): void {
  if (!p.enemyKind) return;
  const archetype = ENEMY_ARCHETYPES[p.enemyKind];
  const portrait = arenaAssets.getBossPortrait(p.enemyKind);
  const badgeR = p.role === 'boss' ? 14 : 11;
  const bx = p.x - Math.max(36, visualR * 1.05);
  const by = p.y - visualR - 22;

  ctx.save();
  ctx.translate(bx, by);
  ctx.fillStyle = archetype?.primaryColor ?? '#312E81';
  ctx.beginPath();
  ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
  ctx.fill();

  if (portrait && typeof ctx.drawImage === 'function') {
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, badgeR - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(portrait, -badgeR + 2, -badgeR + 2, (badgeR - 2) * 2, (badgeR - 2) * 2);
    ctx.restore();
  } else {
    ctx.fillStyle = archetype?.accentColor ?? CANVAS_GOLD;
    ctx.beginPath();
    ctx.moveTo(0, -badgeR * 0.55);
    ctx.lineTo(badgeR * 0.5, 0);
    ctx.lineTo(0, badgeR * 0.55);
    ctx.lineTo(-badgeR * 0.5, 0);
    ctx.closePath();
    ctx.fill();
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, badgeR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawTinyEliteSkullIcon(ctx: CanvasRenderingContext2D, cx: number, cy: number): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(0, -1, 4.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillRect(-2.4, 2, 4.8, 2.2);
  ctx.strokeRect(-2.4, 2, 4.8, 2.2);
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(-1.6, -1.2, 1.1, 0, Math.PI * 2);
  ctx.arc(1.6, -1.2, 1.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Compact `34px` `#181412`-inked red HP bar shown ONLY on damaged non-boss enemies (`hp < maxHp`).
 * `elite` / `miniboss` enemies display a tiny cartoon skull icon beside the bar; `boss` uses bottom HUD.
 */
export function drawFloatingPveHpBar(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  zOff = 0,
): void {
  const maxHp = p.maxHp ?? 0;
  const hp = p.hp ?? 0;
  if (maxHp <= 0 || p.role === 'boss' || p.team === 'heroes' || p.role === 'hero') return;
  if (hp >= maxHp) return;

  const ratio = clamp(hp / maxHp, 0, 1);
  const barW = 34;
  const barH = 5;
  const bx = p.x - barW * 0.5;
  const by = p.y + zOff - visualR - 14;

  ctx.save();
  // Dark inked backing
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.roundRect(bx - 1.5, by - 1.5, barW + 3, barH + 3, 2.5);
  ctx.fill();

  const fillColor = p.role === 'courier' || p.team === 'neutral' ? '#FDE047' : '#E53935';
  if (ratio > 0) {
    ctx.fillStyle = fillColor;
    ctx.beginPath();
    ctx.roundRect(bx, by, barW * ratio, barH, 1.5);
    ctx.fill();

    // Crisp cel highlight strip along top of HP bar
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.fillRect(bx + 1, by + 0.5, Math.max(0, barW * ratio - 2), 1.5);
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.roundRect(bx - 1, by - 1, barW + 2, barH + 2, 2.5);
  ctx.stroke();

  if (p.role === 'miniboss' || p.role === 'elite') {
    drawTinyEliteSkullIcon(ctx, bx - 7.5, by + barH * 0.5);
  }
  ctx.restore();
}

export function drawDownedReviveRing(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  time: number,
  zOff = 0,
): void {
  const progress = clamp(p.downedReviveProgress ?? 0, 0, 1);
  const pulse = 0.5 + Math.sin(time * 6) * 0.5;
  const ringR = 42;

  ctx.save();
  ctx.translate(p.x, p.y + zOff);

  ctx.globalAlpha = 0.18 + pulse * 0.12;
  ctx.fillStyle = progress > 0 ? '#10B981' : '#FFE14D';
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.88;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 4.2;
  ctx.setLineDash([7, 5]);
  ctx.beginPath();
  ctx.arc(0, 0, ringR, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  if (progress > 0.005) {
    ctx.strokeStyle = '#34D399';
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, ringR, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * progress);
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#E53935';
  ctx.fillRect(-3.5, -8.5, 7, 17);
  ctx.fillRect(-8.5, -3.5, 17, 7);

  const label = progress > 0 ? `${Math.round(progress * 100)}%` : 'SOS';
  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.roundRect(-22, ringR - 6, 44, 16, 5);
  ctx.fill();
  ctx.fillStyle = '#FFFDF5';
  ctx.fillText(label, 0, ringR + 2);

  ctx.restore();
}
