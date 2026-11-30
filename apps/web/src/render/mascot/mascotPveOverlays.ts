import { ENEMY_ARCHETYPES, REVIVE_RING_RADIUS, clamp } from '@monkeys-law/shared';
import type { PackedArena, PackedPlayer } from '@monkeys-law/shared';
import type { BeltPlaneSpec } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CANVAS_VERMILION, arenaAssets } from '../arenaTheme.js';
import { drawRangeOnSurfaces } from '../props/surfaceRange.js';
import { CEL_GROUND_SHADOW, CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';
export { drawBossEnrageAura, drawBossPhaseAura } from './mascotBossPower.js';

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
    const supportY = p.grounded ? p.y + p.radius : beltPlane.groundY;
    const jumpHeight = Math.max(0, supportY - (p.y + visualR));
    const jumpShrink = clamp(1 - jumpHeight / 280, 0.42, 1);
    y = supportY + zOff;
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

export function drawRescueSignal(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  time: number,
  zOff = 0,
  arena?: PackedArena,
): void {
  const progress = clamp(p.downedReviveProgress ?? 0, 0, 1);
  const r = Math.max(12, p.radius);
  ctx.save();
  ctx.translate(p.x, p.y + zOff);
  ctx.fillStyle = progress > 0 ? '#9CD4AE' : '#E1BC75';
  drawRangeOnSurfaces(
    ctx,
    p.x,
    p.y,
    REVIVE_RING_RADIUS,
    arena?.platforms,
    arena?.beltPlane?.groundY,
  );

  const x = -p.facing * r * 0.76;
  const y = -r * 0.85 - 6;
  const flutter = Math.sin(time * 3.4 + p.x * 0.03) * 1.8;
  // A linen pennant holds the rescue cue beside the fallen fighter. Its hem records progress.
  ctx.translate(x, y);
  ctx.strokeStyle = CEL_INK;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-13, 1);
  ctx.lineTo(-16, r * 1.54 + 5);
  ctx.stroke();
  ctx.fillStyle = '#364A42';
  ctx.beginPath();
  ctx.moveTo(-13, -12);
  ctx.quadraticCurveTo(-3, -16, 17, -11 + flutter);
  ctx.lineTo(22, -10 + flutter);
  ctx.lineTo(18, -4 + flutter);
  ctx.lineTo(22, 4 + flutter);
  ctx.quadraticCurveTo(7, 0, -14, 5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = progress > 0 ? '#94DEB8' : '#D4AD70';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-12, 2);
  ctx.quadraticCurveTo(-10 + 16 * progress, 0, -10 + 28 * progress, 1 + flutter * progress);
  ctx.stroke();
  ctx.font = CANVAS_FONT_BADGE;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FFF2CF';
  ctx.fillText(progress > 0 ? `${Math.round(progress * 100)}%` : 'SOS', 1.5, -5);
  ctx.restore();
}
