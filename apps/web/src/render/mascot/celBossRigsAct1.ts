import { CEL_INK, drawCelSpecularDot, isActorMoving } from './celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelBladeSheen,
  drawCelGauntlet,
  drawCelGlowingVisor,
  drawCelGreavePair,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawBrigandWeldRig } from './celBossRigBrigand.js';
export { drawThornveilRig } from './celBossRigThornveil.js';

/** 1. Warden Crag (`iron_gate_colossus`) — Inverted-trapezoid fortress gatekeeper. */
export function drawWardenCragRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const stride = isActorMoving(p) ? Math.sin(time * 10) * r * 0.14 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Articulated stone-and-iron armored greaves with knee guards & gold rivets
  drawCelGreavePair(ctx, r, stride, '#475569', '#1E293B', '#94A3B8', 3.4, 1.24);

  // Part 0: Riveted iron back brazier / flame cage
  if (isRigPartEnabled(partMask, 0)) {
    ctx.fillStyle = '#526072';
    ctx.beginPath();
    ctx.roundRect(-r * 1.06, -r * 0.94, r * 0.38, r * 0.98, 5);
    ctx.fill();
    drawCelMetalBevel(ctx, -r * 1.06, -r * 0.94, r * 0.38, r * 0.98);
    ctx.beginPath();
    ctx.roundRect(-r * 1.06, -r * 0.94, r * 0.38, r * 0.98, 5);
    strokeCelContour(ctx, 3.2);
    drawCelRivetRow(ctx, -r * 0.87, -r * 0.78, -r * 0.87, -r * 0.14, 3, 1.8, '#F59E0B');

    const flare = Math.sin(time * 12) * 2.5;
    ctx.fillStyle = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.beginPath();
    ctx.moveTo(-r * 1.06, -r * 0.94);
    ctx.quadraticCurveTo(-r * 0.96, -r * 1.38 - flare, -r * 0.86, -r * 1.44 - flare);
    ctx.quadraticCurveTo(-r * 0.74, -r * 1.26, -r * 0.68, -r * 0.94);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.8);
    drawCelFourPointStar(
      ctx,
      -r * 0.86,
      -r * 1.12,
      r * 0.14,
      isCycle2 ? '#FEF08A' : '#E9D5FF',
      1.3,
    );
  }

  // Part 1: Pre-baked fortress iron-gate torso with layered crenellated pauldrons & rivets
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:crag_torso:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      2.8,
      2.6,
      1.4,
      1.3,
      (c, qr) => {
        c.lineJoin = 'round';
        // Crenellated stone-and-iron fortress chassis
        c.fillStyle = '#526072';
        c.beginPath();
        c.moveTo(-qr * 1.06, -qr * 0.72);
        c.lineTo(-qr * 0.68, -qr * 0.72);
        c.lineTo(-qr * 0.68, -qr * 0.94);
        c.lineTo(-qr * 0.28, -qr * 0.94);
        c.lineTo(-qr * 0.28, -qr * 0.72);
        c.lineTo(qr * 0.28, -qr * 0.72);
        c.lineTo(qr * 0.28, -qr * 0.94);
        c.lineTo(qr * 0.68, -qr * 0.94);
        c.lineTo(qr * 0.68, -qr * 0.72);
        c.lineTo(qr * 1.06, -qr * 0.72);
        c.lineTo(qr * 0.84, qr * 0.68);
        c.lineTo(-qr * 0.84, qr * 0.68);
        c.closePath();
        c.fill();
        // Trailing 2-tone cel shadow plane
        c.fillStyle = '#253142';
        c.beginPath();
        c.moveTo(-qr * 1.06, -qr * 0.72);
        c.lineTo(-qr * 0.36, -qr * 0.72);
        c.lineTo(-qr * 0.44, qr * 0.68);
        c.lineTo(-qr * 0.84, qr * 0.68);
        c.closePath();
        c.fill();
        drawCelHighlightRim(
          c,
          qr * 0.28,
          -qr * 0.9,
          qr * 0.36,
          qr * 0.14,
          2,
          'rgba(255,250,235,0.5)',
        );
        c.beginPath();
        c.moveTo(-qr * 1.06, -qr * 0.72);
        c.lineTo(-qr * 0.68, -qr * 0.72);
        c.lineTo(-qr * 0.68, -qr * 0.94);
        c.lineTo(-qr * 0.28, -qr * 0.94);
        c.lineTo(-qr * 0.28, -qr * 0.72);
        c.lineTo(qr * 0.28, -qr * 0.72);
        c.lineTo(qr * 0.28, -qr * 0.94);
        c.lineTo(qr * 0.68, -qr * 0.94);
        c.lineTo(qr * 0.68, -qr * 0.72);
        c.lineTo(qr * 1.06, -qr * 0.72);
        c.lineTo(qr * 0.84, qr * 0.68);
        c.lineTo(-qr * 0.84, qr * 0.68);
        c.closePath();
        strokeCelContour(c, 3.4);

        // Layered beveled shoulder pauldrons
        drawCelPauldron(
          c,
          -qr * 0.84,
          -qr * 0.44,
          qr * 0.34,
          qr * 0.26,
          '#64748B',
          '#334155',
          '#F59E0B',
          2.8,
        );
        drawCelPauldron(
          c,
          qr * 0.84,
          -qr * 0.44,
          qr * 0.34,
          qr * 0.26,
          '#64748B',
          '#334155',
          '#F59E0B',
          2.8,
          0.18,
        );

        // Recessed iron portcullis gate plate + vertical slats & gold rivets
        c.fillStyle = '#6B7B90';
        c.fillRect(-qr * 0.62, -qr * 0.42, qr * 1.24, qr * 0.94);
        drawCelMetalBevel(c, -qr * 0.62, -qr * 0.42, qr * 1.24, qr * 0.94);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.8;
        c.strokeRect(-qr * 0.62, -qr * 0.42, qr * 1.24, qr * 0.94);
        c.lineWidth = 2.0;
        for (const bx of [-qr * 0.28, qr * 0.28]) {
          c.beginPath();
          c.moveTo(bx, -qr * 0.4);
          c.lineTo(bx, qr * 0.5);
          c.stroke();
        }
        drawCelRivetRow(c, -qr * 0.48, -qr * 0.3, qr * 0.48, -qr * 0.3, 5, 2.0, '#F59E0B');
        drawCelRivetRow(c, -qr * 0.48, qr * 0.4, qr * 0.48, qr * 0.4, 5, 1.8, '#F59E0B');

        if (isCycle2) {
          drawCelGemFacets(
            c,
            0,
            qr * 0.04,
            qr * 0.24,
            qr * 0.28,
            '#DC2626',
            '#7F1D1D',
            '#FCA5A5',
            2.4,
          );
        } else {
          // Cycle 1 carved wooden guard-ledger tag on waist
          c.fillStyle = '#FEF3C7';
          c.fillRect(-qr * 0.74, qr * 0.28, qr * 0.36, qr * 0.26);
          c.strokeStyle = CEL_INK;
          c.lineWidth = 2.4;
          c.strokeRect(-qr * 0.74, qr * 0.28, qr * 0.36, qr * 0.26);
        }
      },
      maxSpriteScale,
    );
  }

  // Part 5 (Phase 2): Diagonal gate blight crack erupting cel-inked flame
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    const coreColor = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 8.0;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.38);
    ctx.lineTo(-r * 0.06, 0);
    ctx.lineTo(r * 0.48, r * 0.42);
    ctx.stroke();
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 4.4;
    ctx.stroke();
    ctx.fillStyle = coreColor;
    for (let i = -1; i <= 1; i++) {
      const fx = i * r * 0.28;
      const fh = r * (0.45 + Math.sin(time * 16 + i) * 0.12);
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.14, -r * 0.85);
      ctx.lineTo(fx, -r * 0.85 - fh);
      ctx.lineTo(fx + r * 0.14, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.5);
    }
  }

  // Part 2: Deep-set beveled iron cauldron helm with crest & glowing visor
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-r * 0.38, -r * 1.14, r * 0.8, r * 0.66, r * 0.18);
    ctx.fill();
    ctx.fillStyle = '#253142';
    ctx.beginPath();
    ctx.roundRect(-r * 0.38, -r * 1.14, r * 0.3, r * 0.66, [r * 0.16, 0, 0, r * 0.16]);
    ctx.fill();
    drawCelHighlightRim(ctx, -r * 0.04, -r * 1.1, r * 0.38, r * 0.12, 3);
    ctx.beginPath();
    ctx.roundRect(-r * 0.38, -r * 1.14, r * 0.8, r * 0.66, r * 0.18);
    strokeCelContour(ctx, 3.3);
    drawCelRivetRow(ctx, -r * 0.22, -r * 1.0, r * 0.26, -r * 1.0, 3, 1.6, '#F59E0B');
    drawCelGlowingVisor(
      ctx,
      -r * 0.08,
      -r * 0.86,
      r * 0.44,
      r * 0.15,
      phase >= 2 ? '#FEF08A' : '#F59E0B',
      deadEyes,
    );
  }

  // Part 4: Oversized beveled, riveted stone-and-iron keyhole siege gauntlet
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.92, r * 0.12);
    ctx.rotate(swing);
    drawCelGauntlet(ctx, r * 0.24, 0, r * 0.92, r * 0.86, '#64748B', '#334155', '#94A3B8', 3.4);
    // Embossed gold keyhole lockplate on gauntlet back
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(-r * 0.04, -r * 0.26, r * 0.44, r * 0.54, 6);
    ctx.fill();
    strokeCelContour(ctx, 2.3);
    ctx.fillStyle = phase >= 2 ? '#FEF08A' : CEL_INK;
    ctx.beginPath();
    ctx.arc(r * 0.18, -r * 0.08, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(r * 0.11, -r * 0.02, r * 0.14, r * 0.2);
    drawCelBladeSheen(ctx, r * 0.6, -r * 0.34, r * 0.6, r * 0.34, 2.2);
    drawCelSpecularDot(ctx, r * 0.04, -r * 0.18, 2.0);
    ctx.restore();
  }
}
