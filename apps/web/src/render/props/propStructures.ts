import type { PackedProp } from '@monkeys-law/shared';
import { CEL_INK } from '../arenaTheme.js';
import { drawFractureCracks } from './platformCommon.js';

/**
 * Pure 2D orthographic side-view hand-inked vector-cel treasure chest.
 */
export function drawTreasureChestProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  _time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const isPopped = damageRatio >= 0.65;
  const bodyTop = -hh * 0.14;
  const bodyH = hh * 1.14;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Chest lower wood box (2-tone flat cel)
  ctx.fillStyle = '#9E6636';
  ctx.beginPath();
  ctx.roundRect(-hw, bodyTop, prop.w, bodyH, 5);
  ctx.fill();
  ctx.fillStyle = '#764823';
  ctx.fillRect(-hw + 2, bodyTop + bodyH * 0.52, prop.w - 4, bodyH * 0.46);

  // Vertical wood plank seams (1.5px #181412)
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.5;
  for (const px of [-hw * 0.42, hw * 0.42]) {
    ctx.beginPath();
    ctx.moveTo(px, bodyTop + 2);
    ctx.lineTo(px, hh - 2);
    ctx.stroke();
  }

  // Brass corner straps on body
  ctx.fillStyle = '#DFB23B';
  ctx.fillRect(-hw + 1, bodyTop, 8, bodyH);
  ctx.fillRect(hw - 9, bodyTop, 8, bodyH);
  ctx.fillStyle = '#B58620';
  ctx.fillRect(-hw + 1, bodyTop + bodyH * 0.55, 8, bodyH * 0.45);
  ctx.fillRect(hw - 9, bodyTop + bodyH * 0.55, 8, bodyH * 0.45);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, bodyTop, prop.w, bodyH, 5);
  ctx.stroke();

  // Golden treasure glint peeking out when lid is cracked open
  if (isPopped) {
    ctx.fillStyle = '#FFE066';
    ctx.fillRect(-hw + 6, bodyTop - 6, prop.w - 12, 8);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(-hw + 6, bodyTop - 6, prop.w - 12, 8);
  }

  // Arched domed chest lid (tilts slightly upward when popped)
  ctx.save();
  if (isPopped) {
    ctx.translate(0, -6);
    ctx.rotate(-0.12);
  }
  ctx.fillStyle = '#B47942';
  ctx.beginPath();
  ctx.moveTo(-hw - 1, bodyTop + 2);
  ctx.lineTo(-hw + 3, -hh * 0.72);
  ctx.quadraticCurveTo(0, -hh * 1.18, hw - 3, -hh * 0.72);
  ctx.lineTo(hw + 1, bodyTop + 2);
  ctx.closePath();
  ctx.fill();

  // Brass lid bands
  ctx.fillStyle = '#DFB23B';
  ctx.fillRect(-hw + 4, -hh * 0.8, 8, bodyTop + hh * 0.8 + 1);
  ctx.fillRect(hw - 12, -hh * 0.8, 8, bodyTop + hh * 0.8 + 1);

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.moveTo(-hw - 1, bodyTop + 2);
  ctx.lineTo(-hw + 3, -hh * 0.72);
  ctx.quadraticCurveTo(0, -hh * 1.18, hw - 3, -hh * 0.72);
  ctx.lineTo(hw + 1, bodyTop + 2);
  ctx.closePath();
  ctx.stroke();

  // Heavy gold latch plate & diamond seal stud
  ctx.fillStyle = '#E8BE48';
  ctx.beginPath();
  ctx.roundRect(-7, bodyTop - 5, 14, 15, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.moveTo(0, bodyTop - 1.5);
  ctx.lineTo(3.2, bodyTop + 2.2);
  ctx.lineTo(0, bodyTop + 6);
  ctx.lineTo(-3.2, bodyTop + 2.2);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

/**
 * Pure 2D orthographic side-view medieval oak-and-iron fortress portcullis gate.
 */
export function drawCastleGateProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Heavy oak plank door (2-tone cel)
  ctx.fillStyle = '#7B5638';
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 5);
  ctx.fill();
  ctx.fillStyle = '#5C3E27';
  ctx.fillRect(0, -hh + 2, hw - 1, prop.h - 4);

  // Vertical timber plank joints
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 1.6;
  const plankCount = Math.max(3, Math.round(prop.w / 14));
  for (let i = 1; i < plankCount; i++) {
    const px = -hw + (prop.w * i) / plankCount;
    ctx.beginPath();
    ctx.moveTo(px, -hh + 3);
    ctx.lineTo(px, hh - 3);
    ctx.stroke();
  }

  // Heavy riveted charcoal-iron crossbands
  for (const by of [-hh * 0.62, 0, hh * 0.58]) {
    ctx.fillStyle = '#4E525C';
    ctx.fillRect(-hw + 1, by - 5, prop.w - 2, 11);
    ctx.fillStyle = '#363942';
    ctx.fillRect(-hw + 1, by + 1, prop.w - 2, 5);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-hw + 1, by - 5, prop.w - 2, 11);

    ctx.fillStyle = '#8F95A3';
    for (const rx of [-hw * 0.62, 0, hw * 0.62]) {
      ctx.beginPath();
      ctx.arc(rx, by, 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Bold 2.8px #181412 outer contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, prop.w, prop.h, 5);
  ctx.stroke();

  if (prop.state === 'cracked' || damageRatio > 0.15) {
    drawFractureCracks(ctx, prop.w * 0.9, prop.h * 0.85, Math.max(0.4, damageRatio), false);
  }
  ctx.restore();
}

/**
 * Pure 2D orthographic side-view wooden siege catapult mangonel.
 */
export function drawCatapultProp(
  ctx: CanvasRenderingContext2D,
  prop: PackedProp,
  damageRatio: number,
  time: number,
): void {
  const hw = prop.w * 0.5;
  const hh = prop.h * 0.5;
  const armAngle = -0.68 + Math.sin(time * 2.2 + prop.x) * 0.12;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;

  // Throwing arm & boulder cup behind upright frame
  ctx.save();
  ctx.translate(hw * 0.12, hh * 0.18);
  ctx.rotate(armAngle);
  ctx.fillStyle = '#9A6B3E';
  ctx.beginPath();
  ctx.roundRect(-6, -hh * 1.24, 12, hh * 1.24, 3);
  ctx.fill();
  ctx.stroke();

  // Leather sling cup + stone boulder
  ctx.fillStyle = '#6B6763';
  ctx.beginPath();
  ctx.arc(0, -hh * 1.26, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4B4846';
  ctx.beginPath();
  ctx.arc(2.5, -hh * 1.24, 7.5, -0.4, Math.PI * 0.9);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -hh * 1.26, 10, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Upright wooden A-frame
  ctx.fillStyle = '#75502F';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.35, hh * 0.3);
  ctx.lineTo(-hw * 0.08, -hh * 0.58);
  ctx.lineTo(hw * 0.14, -hh * 0.58);
  ctx.lineTo(hw * 0.32, hh * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal heavy oak chassis beam
  ctx.fillStyle = '#8E623A';
  ctx.beginPath();
  ctx.roundRect(-hw, hh * 0.08, prop.w, hh * 0.44, 4);
  ctx.fill();
  ctx.fillStyle = '#664325';
  ctx.fillRect(-hw + 2, hh * 0.3, prop.w - 4, hh * 0.2);
  ctx.beginPath();
  ctx.roundRect(-hw, hh * 0.08, prop.w, hh * 0.44, 4);
  ctx.stroke();

  // Side-view spoked siege wheels
  for (const wx of [-hw * 0.56, hw * 0.56]) {
    ctx.fillStyle = '#5C4028';
    ctx.beginPath();
    ctx.arc(wx, hh * 0.58, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = '#3E414A';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(wx - 9, hh * 0.58);
    ctx.lineTo(wx + 9, hh * 0.58);
    ctx.moveTo(wx, hh * 0.58 - 9);
    ctx.lineTo(wx, hh * 0.58 + 9);
    ctx.stroke();

    ctx.fillStyle = '#8F95A3';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(wx, hh * 0.58, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.lineWidth = 2.8;
  }

  if (prop.state === 'cracked' || damageRatio > 0.2) {
    drawFractureCracks(ctx, prop.w * 0.8, prop.h * 0.6, Math.max(0.4, damageRatio), false);
  }
  ctx.restore();
}
