import { clamp, isChallengerFighterId } from '@monkeys-law/shared';
import type { MapPickupKind, PackedPlayer } from '@monkeys-law/shared';
import { drawHeldWeaponVector } from '../weapons/weaponVectorDraw.js';
import type { RigRenderContext } from './bossRigCache.js';
import { CEL_INK, getContourWidth } from './celArtStyle.js';
import { drawCelBladeSheen } from './celRigPrimitives.js';
import { drawExactSilhouetteHitFlash } from './hitFlashScratch.js';
import { drawChallengerDefaultAccessory } from './mascotBodiesChallengers.js';
import { drawFighterMascotBody } from './mascotBodiesSpecial.js';
import type { FighterHandRig, HandPalette, HandPose } from './mascotTypes.js';

export function drawCartoonHand(
  ctx: CanvasRenderingContext2D,
  pose: HandPose,
  r: number,
  palette: HandPalette,
  side: 'back' | 'front',
  reflectedLight?: string,
  titanTicks = 0,
): void {
  const handR = Math.max(3.2, r * (side === 'front' ? 0.21 : 0.18)) * pose.scale;
  const shoulderX = side === 'front' ? r * 0.22 : -r * 0.24;
  const shoulderY = r * (side === 'front' ? 0.36 : 0.24);
  const distFromCenter = Math.hypot(pose.x, pose.y);
  const inkW = getContourWidth(r, side === 'front' ? 0.7 : 0.64);

  ctx.save();

  if (distFromCenter > r * 0.38) {
    const dx = pose.x - shoulderX;
    const dy = pose.y - shoulderY;
    const bend = Math.max(0, 1 - Math.hypot(dx, dy) / (r * 1.25));
    const elbowX = shoulderX + dx * 0.48 - handR * bend * 0.6;
    const elbowY = shoulderY + dy * 0.48 + handR * bend * 1.25;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = handR * 1.03;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(shoulderX, shoulderY);
    ctx.quadraticCurveTo(elbowX, elbowY, pose.x, pose.y);
    ctx.stroke();
    ctx.strokeStyle = palette.stub;
    ctx.lineWidth = handR * 0.54;
    ctx.stroke();
  }

  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.angle);

  // Wrist cuff
  ctx.fillStyle = palette.cuff;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = Math.max(1.4, inkW * 0.85);
  ctx.beginPath();
  ctx.roundRect(-handR * 1.04, -handR * 0.62, handR * 0.56, handR * 1.24, 2.2);
  ctx.fill();
  ctx.stroke();

  if (titanTicks > 0) {
    ctx.save();
    ctx.globalAlpha *= clamp(titanTicks / 21, 0, 1);
    ctx.fillStyle = '#F3BC69';
    ctx.beginPath();
    ctx.moveTo(-handR * 0.97, -handR * 0.42);
    ctx.quadraticCurveTo(-handR * 0.88, -handR * 0.61, -handR * 0.56, -handR * 0.51);
    ctx.lineTo(-handR * 0.56, handR * 0.37);
    ctx.quadraticCurveTo(-handR * 0.72, handR * 0.22, -handR * 0.97, -handR * 0.42);
    ctx.fill();
    ctx.restore();
  }
  // The gauntlet plate breaks at the knuckles. Fingers splay on an open hand.
  const reach = pose.style === 'open' ? 1.26 : pose.style === 'grip' ? 0.8 : 1.06;
  ctx.fillStyle = palette.glove;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-handR * 0.68, -handR * 0.52);
  ctx.quadraticCurveTo(-handR * 0.18, -handR * 0.97, handR * reach * 0.62, -handR * 0.8);
  ctx.lineTo(handR * reach * 0.96, -handR * 0.47);
  if (pose.style === 'open') {
    ctx.lineTo(handR * 0.75, -handR * 0.04);
    ctx.lineTo(handR * reach, handR * 0.1);
  }
  ctx.quadraticCurveTo(handR * reach * 1.11, handR * 0.34, handR * reach * 0.77, handR * 0.63);
  ctx.quadraticCurveTo(handR * 0.14, handR * 0.93, -handR * 0.54, handR * 0.65);
  ctx.quadraticCurveTo(-handR * 0.94, handR * 0.26, -handR * 0.68, -handR * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = 'rgba(52, 36, 38, 0.48)';
  ctx.beginPath();
  ctx.moveTo(-handR * 0.61, handR * 0.14);
  ctx.quadraticCurveTo(handR * 0.06, handR * 0.65, handR * reach * 0.89, handR * 0.27);
  ctx.quadraticCurveTo(handR * reach * 0.55, handR * 0.93, -handR * 0.51, handR * 0.57);
  ctx.fill();
  if (side === 'front') {
    // A folded thumb sits across the grip. Its upper edge catches the light.
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = Math.max(1.1, handR * 0.19);
    ctx.beginPath();
    ctx.moveTo(-handR * 0.36, -handR * 0.39);
    ctx.quadraticCurveTo(handR * 0.08, -handR * 0.67, handR * 0.38, -handR * 0.28);
    if (pose.style === 'grip') ctx.lineTo(handR * 0.15, handR * 0.13);
    ctx.stroke();
    ctx.strokeStyle = reflectedLight ?? '#DFC393';
    ctx.lineWidth = Math.max(1, handR * 0.2);
    ctx.beginPath();
    ctx.moveTo(-handR * 0.46, -handR * 0.58);
    ctx.lineTo(handR * 0.04, -handR * 0.69);
    ctx.stroke();
  }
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

/**
 * Attaches hero signature gear (Bramble's Thornblade, Zestlock's flask, or Challenger weapons)
 * directly into the actor's dominant hand when not carrying a stage pickup.
 */
export function drawDefaultFighterAccessory(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  rig: FighterHandRig,
  time: number,
): void {
  if (p.enemyKind) {
    // Tier 1/2/3 enemy and boss rigs own their integrated bespoke weapons directly.
    return;
  }
  if (isChallengerFighterId(p.fighterId)) {
    drawChallengerDefaultAccessory(ctx, p.fighterId, r, rig, time);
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
    drawCelBlade(ctx, r * 0.14, r * 1.04, r * 1.47, r * 0.23, r * 0.16, '#D96655', '#8C3941');
    ctx.fillStyle = '#FFD69E';
    ctx.beginPath();
    ctx.moveTo(r * 0.31, -r * 0.06);
    ctx.lineTo(r * 1.31, -r * 0.035);
    ctx.lineTo(r * 0.48, r * 0.04);
    ctx.closePath();
    ctx.fill();
    drawCelBladeSheen(ctx, r * 0.35, -r * 0.17, r * 0.99, -r * 0.2, 1.7);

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
  renderCtx?: RigRenderContext,
): void {
  const alpha = clamp(hitFlashMs / 60, 0.42, 0.88);
  const drawHands = !p.enemyKind && handRig && handPalette;
  if (
    drawExactSilhouetteHitFlash(ctx, r, alpha, (scratchCtx) => {
      if (drawHands) {
        drawCartoonHand(scratchCtx, handRig.back, r, handPalette, 'back');
      }
      drawFighterMascotBody(scratchCtx, p, r, edgePanic, time, false, renderCtx);
      if (drawHands) {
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
