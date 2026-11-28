import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, computePuppetStrideBob, drawCartoonXEyes } from './celArtStyle.js';
import { actorAttackDrive } from './mascotTypes.js';

function drawEye(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  lid: number,
  near: boolean,
): void {
  ctx.save();
  ctx.translate(x, y);
  // The far socket is foreshortened. Its upper lid shares the slope of the brow.
  ctx.fillStyle = near ? '#FFF6DD' : '#E7D5B0';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 0.044;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-width, -height * 0.16);
  ctx.quadraticCurveTo(-width * 0.74, -height * (1.42 - lid), width * 0.1, -height * (0.93 - lid));
  ctx.quadraticCurveTo(width * 0.7, -height * (0.84 - lid), width, -height * 0.18);
  ctx.quadraticCurveTo(width * 0.76, height * 0.87, width * 0.08, height * 0.91);
  ctx.quadraticCurveTo(-width * 0.78, height * 0.98, -width, -height * 0.16);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.ellipse(
    width * 0.38,
    height * (0.08 + lid * 0.38),
    width * 0.39,
    height * (0.57 - lid * 0.26),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  if (near) {
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(width * 0.46, -height * 0.07, 0.024, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawSideViewMascotFace(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  edgePanic: boolean,
  time: number,
  forceDeadEyes: boolean,
): void {
  const bob = forceDeadEyes ? 0 : computePuppetStrideBob(p, r, time);
  const eyeY = -r * 0.22 + bob;
  if (
    forceDeadEyes ||
    p.lifecycle === 'FALLING' ||
    p.actionState === 'hitstun' ||
    p.actionState === 'dizzy'
  ) {
    drawCartoonXEyes(ctx, -r * 0.02, r * 0.36, eyeY, r * 0.13);
    return;
  }
  const drive = actorAttackDrive(p);
  const heavy = p.fighterId === 'aubergoliath';
  const lifted = p.fighterId === 'peachy' || p.fighterId === 'zestlock';
  const lid = edgePanic ? -0.25 : heavy ? 0.52 : drive < 0 ? 0.42 : drive > 0.65 ? 0.56 : 0;
  const height = heavy ? 0.112 : edgePanic ? 0.197 : lifted ? 0.161 : 0.144;
  ctx.save();
  ctx.translate(0, eyeY);
  ctx.scale(r, r);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  drawEye(ctx, -0.018, 0, heavy ? 0.19 : 0.157, height, lid, true);
  drawEye(ctx, 0.349, -0.016, 0.103, height * 0.86, lid, false);

  // A loaded brow drops toward the nose. A charge and its release have separate mouth poses.
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  const browY = -height - (edgePanic ? 0.095 : 0.017);
  ctx.moveTo(-0.226, browY - (heavy || drive !== 0 ? 0.105 : 0.028));
  ctx.quadraticCurveTo(-0.104, browY - (lifted ? 0.112 : 0.056), 0.137, browY + lid * 0.17);
  ctx.quadraticCurveTo(-0.015, browY + 0.012, -0.135, browY + 0.015);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 0.04;
  ctx.beginPath();
  if (edgePanic) {
    ctx.ellipse(0.22, 0.337, 0.073, 0.094, -0.16, 0, Math.PI * 2);
    ctx.fill();
  } else if (drive > 0.65) {
    ctx.moveTo(0.032, 0.303);
    ctx.quadraticCurveTo(0.2, 0.327, 0.388, 0.245);
    ctx.quadraticCurveTo(0.307, 0.432, 0.136, 0.383);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#F6DFB2';
    ctx.beginPath();
    ctx.moveTo(0.152, 0.333);
    ctx.lineTo(0.306, 0.302);
    ctx.stroke();
  } else {
    ctx.moveTo(0.042, 0.303);
    ctx.quadraticCurveTo(0.208, drive < 0 || heavy ? 0.251 : 0.392, 0.354, 0.26);
    ctx.stroke();
  }
  if (edgePanic) {
    ctx.fillStyle = '#77D3C6';
    ctx.beginPath();
    ctx.moveTo(-0.49, -0.47);
    ctx.quadraticCurveTo(-0.29, -0.16, -0.48, -0.14);
    ctx.quadraticCurveTo(-0.58, -0.17, -0.49, -0.47);
    ctx.fill();
    ctx.strokeStyle = CEL_INK;
    ctx.stroke();
  }
  ctx.restore();
}
