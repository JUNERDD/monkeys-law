import { CEL_INK, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelBladeSheen, drawCelGlowingVisor, drawCelPauldron } from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';

/** 2. Corsair Kraggor (`river_barge_warlord`) — Wide riveted steam-raft + goblin captain. */
export function drawBrigandWeldRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const wheelSpin = time * (isActorMoving(p) ? 10 : 2);
  const swing = computeWeaponWindupAngle(p) * 0.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: Twin riveted brass-collared boiler smokestacks + cel-inked steam puff
  if (isRigPartEnabled(partMask, 0)) {
    for (const sx of [-r * 0.94, -r * 0.56]) {
      ctx.fillStyle = '#6B6560';
      ctx.fillRect(sx, -r * 1.18, r * 0.26, r * 0.92);
      drawCelMetalBevel(ctx, sx, -r * 1.18, r * 0.26, r * 0.92);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 3.1;
      ctx.strokeRect(sx, -r * 1.18, r * 0.26, r * 0.92);
      ctx.fillStyle = '#D97706';
      ctx.fillRect(sx - r * 0.04, -r * 1.24, r * 0.34, r * 0.12);
      ctx.strokeRect(sx - r * 0.04, -r * 1.24, r * 0.34, r * 0.12);
    }
    const puff = (time * 1.4) % 1;
    ctx.fillStyle = 'rgba(245, 240, 232, 0.78)';
    ctx.beginPath();
    ctx.arc(-r * 0.78, -r * 1.36 - puff * r * 0.4, r * (0.18 + puff * 0.16), 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.0);
  }

  // Part 1: Riveted steam-raft chassis (Phase 1) vs upright overheated core (Phase 2)
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:weld_hull:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      3.2,
      2.4,
      1.6,
      1.2,
      (c, qr) => {
        c.lineJoin = 'round';
        if (phase >= 2) {
          c.fillStyle = '#B45309';
          c.beginPath();
          c.roundRect(-qr * 0.78, -qr * 0.44, qr * 1.56, qr * 1.24, 12);
          c.fill();
          c.fillStyle = '#78350F';
          c.beginPath();
          c.roundRect(-qr * 0.78, -qr * 0.44, qr * 0.56, qr * 1.24, [12, 0, 0, 12]);
          c.fill();
          drawCelHighlightRim(c, -qr * 0.1, -qr * 0.38, qr * 0.74, qr * 0.16, 4);
          c.beginPath();
          c.roundRect(-qr * 0.78, -qr * 0.44, qr * 1.56, qr * 1.24, 12);
          strokeCelContour(c, 3.4);
          c.fillStyle = '#F97316';
          c.fillRect(-qr * 0.44, -qr * 0.16, qr * 0.88, qr * 0.58);
          c.fillStyle = '#FDE047';
          c.fillRect(-qr * 0.34, -qr * 0.08, qr * 0.68, qr * 0.24);
          c.strokeStyle = CEL_INK;
          c.lineWidth = 2.8;
          c.strokeRect(-qr * 0.44, -qr * 0.16, qr * 0.88, qr * 0.58);
          drawCelRivetRow(c, -qr * 0.64, -qr * 0.3, qr * 0.64, -qr * 0.3, 5, 2.0, '#FDE047');
        } else {
          c.fillStyle = '#6B6560';
          c.beginPath();
          c.moveTo(-qr * 1.28, -qr * 0.08);
          c.lineTo(qr * 0.94, -qr * 0.12);
          c.lineTo(qr * 1.46, qr * 0.36);
          c.lineTo(qr * 1.02, qr * 0.78);
          c.lineTo(-qr * 1.18, qr * 0.78);
          c.closePath();
          c.fill();
          c.fillStyle = '#3F3A36';
          c.fillRect(-qr * 1.16, qr * 0.4, qr * 2.2, qr * 0.36);
          drawCelHighlightRim(c, -qr * 0.8, -qr * 0.04, qr * 1.6, qr * 0.12, 3);
          c.beginPath();
          c.moveTo(-qr * 1.28, -qr * 0.08);
          c.lineTo(qr * 0.94, -qr * 0.12);
          c.lineTo(qr * 1.46, qr * 0.36);
          c.lineTo(qr * 1.02, qr * 0.78);
          c.lineTo(-qr * 1.18, qr * 0.78);
          c.closePath();
          strokeCelContour(c, 3.4);
          drawCelRivetRow(c, -qr * 1.06, qr * 0.58, qr * 0.9, qr * 0.58, 6, 2.0, '#D97706');
          // Hazard bumper plate with diagonal stripes
          c.fillStyle = isCycle2 ? '#D97706' : '#FACC15';
          c.fillRect(qr * 0.18, qr * 0.02, qr * 0.72, qr * 0.26);
          c.strokeStyle = CEL_INK;
          c.lineWidth = 2.6;
          c.strokeRect(qr * 0.18, qr * 0.02, qr * 0.72, qr * 0.26);
          c.fillStyle = CEL_INK;
          c.fillRect(qr * 0.32, qr * 0.04, qr * 0.12, qr * 0.22);
          c.fillRect(qr * 0.6, qr * 0.04, qr * 0.12, qr * 0.22);
        }
        drawCelPauldron(
          c,
          -qr * 0.78,
          -qr * 0.06,
          qr * 0.32,
          qr * 0.24,
          '#57534E',
          '#292524',
          '#FACC15',
          2.6,
        );
      },
      maxSpriteScale,
    );

    // Rolling iron paddle-tread wheels with brass hubs
    for (const wx of [-r * 0.78, 0, r * 0.78]) {
      ctx.fillStyle = '#3F3A36';
      ctx.beginPath();
      ctx.arc(wx, r * 0.84, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 3.1);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(wheelSpin) * r * 0.2, r * 0.84 + Math.sin(wheelSpin) * r * 0.2);
      ctx.lineTo(wx - Math.cos(wheelSpin) * r * 0.2, r * 0.84 - Math.sin(wheelSpin) * r * 0.2);
      ctx.stroke();
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.arc(wx, r * 0.84, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.8);
    }
  }

  // Part 2: Goblin chief captain with pointy ears & riveted welder visor
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#65A30D';
    ctx.beginPath();
    ctx.moveTo(-r * 0.34, -r * 0.62);
    ctx.lineTo(-r * 0.82, -r * 0.78);
    ctx.lineTo(-r * 0.36, -r * 0.42);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.6);
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.56, r * 0.48, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4D7C0F';
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.56, r * 0.45, r * 0.43, 0, Math.PI * 0.55, Math.PI * 1.5);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.56, r * 0.48, r * 0.46, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.2);
    ctx.fillStyle = '#52525B';
    ctx.fillRect(-r * 0.26, -r * 0.84, r * 0.76, r * 0.38);
    drawCelMetalBevel(ctx, -r * 0.26, -r * 0.84, r * 0.76, r * 0.38);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    ctx.strokeRect(-r * 0.26, -r * 0.84, r * 0.76, r * 0.38);
    drawCelGlowingVisor(ctx, r * 0.06, -r * 0.72, r * 0.34, r * 0.16, '#F97316', deadEyes);
    drawCelSpecularDot(ctx, r * 0.14, -r * 0.67, 2.0);
  }

  // Part 4: Giant hydraulic rivet claw with white-hot bevel edge
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.66, -r * 0.22);
    ctx.rotate(swing);
    ctx.fillStyle = phase >= 2 ? '#EA580C' : '#D97706';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.18);
    ctx.lineTo(r * 1.14, -r * 0.36);
    ctx.lineTo(r * 0.76, 0);
    ctx.lineTo(r * 1.14, r * 0.36);
    ctx.lineTo(0, r * 0.18);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 3.3);
    drawCelBladeSheen(ctx, r * 0.18, -r * 0.18, r * 1.06, -r * 0.32, 2.4, '#FFFBEB');
    ctx.restore();
  }
}
