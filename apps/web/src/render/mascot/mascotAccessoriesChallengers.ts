import type { ChallengerFighterId } from '@monkeys-law/shared';
import { CEL_INK, getContourWidth } from './celArtStyle.js';
import type { FighterHandRig } from './mascotTypes.js';

/**
 * Draws signature default weapons for the 4 Challenger Fighters when unarmed.
 */
export function drawChallengerDefaultAccessory(
  ctx: CanvasRenderingContext2D,
  fighterId: ChallengerFighterId,
  r: number,
  rig: FighterHandRig,
  time: number,
): void {
  ctx.save();
  ctx.translate(rig.front.x, rig.front.y);
  ctx.rotate(rig.front.angle - 0.28);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.86);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  if (fighterId === 'aeris_playable') {
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-r * 0.36, -r * 0.07, r * 0.86, r * 0.14);
    ctx.strokeRect(-r * 0.36, -r * 0.07, r * 0.86, r * 0.14);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(r * 0.44, -r * 0.22);
    ctx.lineTo(r * 1.48, 0);
    ctx.lineTo(r * 0.44, r * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighterId === 'glitch_playable') {
    const pulse = Math.sin(time * 10) * 0.12;
    ctx.rotate(pulse);
    ctx.strokeStyle = '#22D3EE';
    ctx.lineWidth = 2.6;
    ctx.strokeRect(r * 0.16, -r * 0.28, r * 0.62, r * 0.56);
    ctx.fillStyle = '#22D3EE';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.48, -r * 0.16);
    ctx.lineTo(r * 1.18, 0);
    ctx.lineTo(r * 0.48, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (fighterId === 'solenne_playable') {
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.15);
    ctx.lineTo(r * 1.38, -r * 0.08);
    ctx.lineTo(r * 1.54, 0);
    ctx.lineTo(r * 1.38, r * 0.08);
    ctx.lineTo(r * 0.08, r * 0.15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#4338CA';
    ctx.fillRect(-r * 0.42, -r * 0.09, r * 1.24, r * 0.18);
    ctx.strokeRect(-r * 0.42, -r * 0.09, r * 1.24, r * 0.18);
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(r * 0.82, -r * 0.24);
    ctx.quadraticCurveTo(r * 1.36, -r * 0.22, r * 1.54, 0);
    ctx.quadraticCurveTo(r * 1.36, r * 0.22, r * 0.82, r * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}
