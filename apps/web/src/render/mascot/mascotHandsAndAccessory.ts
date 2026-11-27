import { clamp } from '@monkeys-law/shared';
import type { MapPickupKind, PackedPlayer } from '@monkeys-law/shared';
import { drawHeldWeaponVector } from '../weapons/weaponVectorDraw.js';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot, getContourWidth } from './celArtStyle.js';
import { drawExactSilhouetteHitFlash } from './hitFlashScratch.js';
import { drawFighterMascotBody } from './mascotBodiesSpecial.js';
import type { FighterHandRig, HandPalette, HandPose } from './mascotTypes.js';

export function drawCartoonHand(
  ctx: CanvasRenderingContext2D,
  pose: HandPose,
  r: number,
  palette: HandPalette,
  side: 'back' | 'front',
): void {
  const handR = Math.max(4.4, r * 0.26) * pose.scale;
  const shoulderX = side === 'front' ? r * 0.22 : -r * 0.24;
  const shoulderY = r * 0.14;
  const distFromCenter = Math.hypot(pose.x, pose.y);
  const inkW = getContourWidth(r, side === 'front' ? 0.92 : 0.84);

  ctx.save();

  if (distFromCenter > r * 0.68) {
    const dx = pose.x - shoulderX;
    const dy = pose.y - shoulderY;
    const len = Math.hypot(dx, dy);
    if (len > r * 0.35) {
      const startFrac = clamp((len - r * 0.5) / len, 0.2, 0.72);
      const sx = shoulderX + dx * startFrac;
      const sy = shoulderY + dy * startFrac;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = Math.max(5.2, handR * 0.88);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(pose.x, pose.y);
      ctx.stroke();

      ctx.strokeStyle = palette.stub;
      ctx.lineWidth = Math.max(2.4, handR * 0.44);
      ctx.stroke();
    }
  }

  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);

  // Wrist cuff
  ctx.fillStyle = palette.cuff;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(2.2, inkW * 0.85);
  ctx.beginPath();
  ctx.roundRect(-handR * 1.04, -handR * 0.62, handR * 0.56, handR * 1.24, 2.2);
  ctx.fill();
  ctx.stroke();

  // Chunky gloved/gauntlet hand
  ctx.fillStyle = palette.glove;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  if (pose.style === 'open') {
    ctx.ellipse(handR * 0.1, 0, handR * 1.06, handR * 0.82, 0, 0, Math.PI * 2);
  } else if (pose.style === 'grip') {
    ctx.ellipse(handR * 0.04, 0, handR * 0.92, handR * 0.86, 0, 0, Math.PI * 2);
  } else {
    ctx.ellipse(handR * 0.06, 0, handR * 0.98, handR * 0.86, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();

  // Thumb knuckle
  ctx.beginPath();
  ctx.ellipse(handR * 0.14, -handR * 0.66, handR * 0.42, handR * 0.3, -0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (side === 'front' && pose.style !== 'open') {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.beginPath();
    ctx.moveTo(handR * 0.26, -handR * 0.24);
    ctx.lineTo(handR * 0.26, handR * 0.3);
    ctx.stroke();
  }

  drawCelSpecularDot(ctx, handR * 0.3, -handR * 0.26, Math.max(1.3, handR * 0.22));
  ctx.restore();
}

function drawCelBlade(
  ctx: CanvasRenderingContext2D,
  x0: number,
  xMid: number,
  xTip: number,
  topW: number,
  botW: number,
  fill: string,
  shadow: string,
): void {
  const trace = (): void => {
    ctx.beginPath();
    ctx.moveTo(x0, -topW * 0.78);
    ctx.lineTo(xMid, -topW);
    ctx.lineTo(xTip, 0);
    ctx.lineTo(xMid, botW);
    ctx.lineTo(x0, botW * 0.85);
    ctx.closePath();
  };
  ctx.fillStyle = fill;
  trace();
  ctx.fill();
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.moveTo(x0, 0);
  ctx.lineTo(xTip, 0);
  ctx.lineTo(xMid, botW);
  ctx.lineTo(x0, botW * 0.85);
  ctx.closePath();
  ctx.fill();
  trace();
  ctx.stroke();
}

function drawEnemyDefaultWeapon(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  rig: FighterHandRig,
  time: number,
): void {
  const kind = p.enemyKind;
  if (!kind || kind === 'treasure_mimic' || kind === 'peach_courier') return;

  ctx.save();
  ctx.translate(rig.front.x, rig.front.y);
  ctx.rotate(rig.front.angle - 0.32);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.88);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (kind === 'bomb_goblin') {
    const br = r * 0.4;
    ctx.fillStyle = '#27272A';
    ctx.beginPath();
    ctx.arc(br * 0.55, 0, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, br * 0.35, -br * 0.35, br * 0.22);
    ctx.strokeStyle = '#D97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(br * 0.55, -br);
    ctx.quadraticCurveTo(br * 0.9, -br * 1.45, br * 1.15, -br * 1.15);
    ctx.stroke();
    ctx.fillStyle = Math.sin(time * 24) > 0 ? '#FFE14D' : '#EF4444';
    ctx.beginPath();
    ctx.arc(br * 1.15, -br * 1.15, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (kind === 'necromancer_adept') {
    ctx.fillStyle = '#5C3A21';
    ctx.fillRect(-r * 0.2, -r * 0.08, r * 1.25, r * 0.16);
    ctx.strokeRect(-r * 0.2, -r * 0.08, r * 1.25, r * 0.16);
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.arc(r * 1.16, 0, r * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawCelSpecularDot(ctx, r * 1.1, -r * 0.08, r * 0.09);
    ctx.restore();
    return;
  }

  const isBoss = p.role === 'boss' || kind === 'siege_brute';
  const len = r * (isBoss ? 1.55 : 1.28);
  const bw = r * (isBoss ? 0.34 : 0.22);
  const bladeColor =
    kind === 'frost_sentinel' || kind === 'cryovex'
      ? '#BAE6FD'
      : kind === 'cinder_ignis'
        ? '#FB923C'
        : kind === 'archon_null' || kind === 'dark_clone'
          ? '#A78BFA'
          : '#CBD5E1';
  const bladeShadow =
    kind === 'frost_sentinel' || kind === 'cryovex'
      ? '#38BDF8'
      : kind === 'cinder_ignis'
        ? '#C2410C'
        : '#94A3B8';

  ctx.fillStyle = '#78350F';
  ctx.fillRect(-r * 0.3, -r * 0.09, r * 0.38, r * 0.18);
  ctx.strokeRect(-r * 0.3, -r * 0.09, r * 0.38, r * 0.18);

  drawCelBlade(ctx, 0, len * 0.8, len, bw, bw * 0.82, bladeColor, bladeShadow);

  ctx.fillStyle = kind === 'ironpaw_raider' ? '#52525B' : '#EAB308';
  ctx.fillRect(-r * 0.08, -bw * 1.25, r * 0.18, bw * 2.5);
  ctx.strokeRect(-r * 0.08, -bw * 1.25, r * 0.18, bw * 2.5);
  ctx.restore();
}

/**
 * Attaches hero signature gear (Bramble's Thornblade, Zestlock's flask) or PvE enemy/boss
 * cel blades directly into the actor's dominant hand when not carrying a stage pickup.
 */
export function drawDefaultFighterAccessory(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  rig: FighterHandRig,
  time: number,
): void {
  if (p.enemyKind) {
    drawEnemyDefaultWeapon(ctx, p, r, rig, time);
    return;
  }

  if (p.fighterId === 'bramble') {
    // Leaf-hilted crimson-and-emerald Thornblade broadsword
    ctx.save();
    ctx.translate(rig.front.x, rig.front.y);
    ctx.rotate(rig.front.angle - 0.28);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = getContourWidth(r, 0.86);
    ctx.lineJoin = 'round';
    drawCelBlade(ctx, r * 0.14, r * 0.94, r * 1.24, r * 0.19, r * 0.18, '#EF4444', '#B91C1C');

    ctx.fillStyle = '#22C55E';
    ctx.beginPath();
    ctx.ellipse(r * 0.1, -r * 0.22, r * 0.14, r * 0.24, -0.35, 0, Math.PI * 2);
    ctx.ellipse(r * 0.1, r * 0.22, r * 0.14, r * 0.24, 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.arc(-r * 0.08, 0, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (p.fighterId === 'zestlock') {
    ctx.save();
    ctx.translate(rig.front.x + r * 0.08, rig.front.y - r * 0.06);
    ctx.rotate(rig.front.angle * 0.35);
    ctx.fillStyle = '#ECFCCB';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#84CC16';
    ctx.beginPath();
    ctx.arc(0, r * 0.04, r * 0.22, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.fill();

    const fizz = (time * 3) % 1;
    ctx.fillStyle = '#BEF264';
    ctx.beginPath();
    ctx.arc(0, -r * 0.26 - fizz * r * 0.32, r * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

/**
 * Crisp 2-frame `#FFFDF5` white silhouette flash on struck actors for instant hit confirmation.
 */
export function drawVictimHitFlashOverlay(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  hitFlashMs: number,
  time = 0,
  handRig?: FighterHandRig,
  handPalette?: HandPalette,
  edgePanic = false,
): void {
  const alpha = clamp(hitFlashMs / 60, 0.42, 0.88);
  if (
    drawExactSilhouetteHitFlash(ctx, r, alpha, (scratchCtx) => {
      if (handRig && handPalette) {
        drawCartoonHand(scratchCtx, handRig.back, r, handPalette, 'back');
      }
      drawFighterMascotBody(scratchCtx, p, r, edgePanic, time);
      if (handRig && handPalette) {
        drawCartoonHand(scratchCtx, handRig.front, r, handPalette, 'front');
      }
    })
  ) {
    return;
  }

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFFDF5';
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2.6;

  ctx.beginPath();
  if (p.role === 'boss' || p.enemyKind === 'siege_brute') {
    ctx.ellipse(0, 0, r * 1.04, r * 0.96, 0, 0, Math.PI * 2);
  } else if (p.fighterId === 'gilded' && !p.enemyKind) {
    ctx.roundRect(-r * 0.72, -r * 0.62, r * 1.44, r * 1.46, r * 0.3);
  } else {
    ctx.ellipse(0, -r * 0.04, r * 0.82, r * 0.92, 0, 0, Math.PI * 2);
  }
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/**
 * Renders unified crisp `2.6px #181412`-inked 2-tone cel vector weapons in fighter hands
 * (zero downscaled raster weapon PNGs or `vfx-atlas` stamps).
 */
export function drawHeldWeaponInHand(
  ctx: CanvasRenderingContext2D,
  r: number,
  weaponKind: MapPickupKind,
  handRig: FighterHandRig,
  time: number,
  maxSpriteScale?: number,
): void {
  ctx.save();
  ctx.translate(handRig.weaponAnchorX, handRig.weaponAnchorY);
  drawHeldWeaponVector(
    ctx,
    weaponKind,
    r,
    handRig.weaponAngle,
    handRig.weaponSwingActive,
    handRig.weaponSwingFade,
    time,
    maxSpriteScale,
  );
  ctx.restore();
}
