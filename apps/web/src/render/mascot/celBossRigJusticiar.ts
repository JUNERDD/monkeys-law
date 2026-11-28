import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelBladeSheen,
  drawCelCloakShape,
  drawCelGlowingVisor,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  sampleSecondaryLag,
  type BossRigDrawParams,
} from './bossRigCache.js';

/**
 * 12. Justiciar Solenne (`obsidian_blind_swordmaster`) — Gilded obsidian visor-helm sovereign
 * with flowing crimson decree scarf, layered half-cape & hollow-core tribunal greatsword.
 */
export function drawJusticiarVowRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 5) * 0.25, 22, 0.74);
  const swing = computeWeaponWindupAngle(p) * 0.65;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0 & 5: Rotating gilded decree-scale halo (snaps into 6 floating gold blades in Phase 2!)
  if (isRigPartEnabled(partMask, 0)) {
    ctx.save();
    ctx.translate(0, -r * 0.56);
    if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
      for (let i = 0; i < 6; i++) {
        const a = -2.4 + (i / 5) * 1.8;
        ctx.save();
        ctx.rotate(a);
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.76);
        ctx.lineTo(r * 0.11, -r * 1.5);
        ctx.lineTo(-r * 0.11, -r * 1.5);
        ctx.closePath();
        ctx.fill();
        strokeCelContour(ctx, 2.7);
        drawCelBladeSheen(ctx, r * 0.03, -r * 0.86, r * 0.04, -r * 1.44, 1.8);
        ctx.restore();
      }
    } else {
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 7.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3.8;
      ctx.stroke();
    }
    ctx.restore();
  }

  // Part 1: Asymmetric ivory-and-gold left half-cape with 2-tone cel fold
  if (isRigPartEnabled(partMask, 1)) {
    drawCelCloakShape(
      ctx,
      [
        [-r * 0.26, -r * 0.58],
        [-r * 0.64, -r * 0.44],
        [-r * 1.02, r * 0.88 + lag * r * 0.24],
        [-r * 0.22, r * 0.68],
      ],
      [
        [-r * 0.42, -r * 0.52],
        [-r * 0.64, -r * 0.44],
        [-r * 1.02, r * 0.88 + lag * r * 0.24],
        [-r * 0.52, r * 0.74],
      ],
      '#F8FAFC',
      '#CBD5E1',
      '#FDE047',
      r,
    );
  }

  // Part 2: Cached sculpted obsidian-and-gold armored long-coat + gilded pauldron
  if (isRigPartEnabled(partMask, 2)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:justiciar_coat:c${isCycle2 ? 2 : 1}`,
      r,
      2.4,
      2.8,
      1.2,
      1.3,
      (c, qr) => {
        c.lineJoin = 'round';
        // Slate-obsidian split armored long-coat (contrasting lit slate vs deep shadow — zero black blob!)
        c.fillStyle = '#333B4F';
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.64);
        c.lineTo(qr * 0.44, -qr * 0.64);
        c.lineTo(qr * 0.54, qr * 0.96);
        c.lineTo(qr * 0.12, qr * 0.66);
        c.lineTo(-qr * 0.12, qr * 0.66);
        c.lineTo(-qr * 0.54, qr * 0.96);
        c.closePath();
        c.fill();
        c.fillStyle = '#181B26';
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.64);
        c.lineTo(-qr * 0.04, -qr * 0.64);
        c.lineTo(-qr * 0.14, qr * 0.66);
        c.lineTo(-qr * 0.54, qr * 0.96);
        c.closePath();
        c.fill();
        // Gilded coat lapels & waist decree belt
        c.strokeStyle = '#F59E0B';
        c.lineWidth = 2.8;
        c.beginPath();
        c.moveTo(-qr * 0.34, -qr * 0.6);
        c.lineTo(0, -qr * 0.14);
        c.lineTo(qr * 0.34, -qr * 0.6);
        c.stroke();
        c.fillStyle = '#B91C1C';
        c.fillRect(-qr * 0.44, qr * 0.14, qr * 0.88, qr * 0.16);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.2;
        c.strokeRect(-qr * 0.44, qr * 0.14, qr * 0.88, qr * 0.16);
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.64);
        c.lineTo(qr * 0.44, -qr * 0.64);
        c.lineTo(qr * 0.54, qr * 0.96);
        c.lineTo(qr * 0.12, qr * 0.66);
        c.lineTo(-qr * 0.12, qr * 0.66);
        c.lineTo(-qr * 0.54, qr * 0.96);
        c.closePath();
        strokeCelContour(c, 3.3);
        // Asymmetric broken gold-scale pauldron + Crimson Briar chest gem
        drawCelPauldron(
          c,
          -qr * 0.44,
          -qr * 0.5,
          qr * 0.3,
          qr * 0.24,
          '#F59E0B',
          '#B45309',
          '#FEF08A',
          2.7,
        );
        drawCelGemFacets(
          c,
          0,
          -qr * 0.34,
          qr * 0.16,
          qr * 0.2,
          '#DC2626',
          '#7F1D1D',
          '#FCA5A5',
          2.0,
        );
        drawCelRivetRow(c, -qr * 0.26, qr * 0.22, qr * 0.26, qr * 0.22, 3, 1.7, '#FDE047');
      },
      maxSpriteScale,
    );
  }

  // Part 3: Ornate gilded obsidian visor-helm/crown + billowing crimson decree scarf
  if (isRigPartEnabled(partMask, 3)) {
    // Flowing crimson decree scarf with gold-stitched hem
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 8.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.22, -r * 0.72);
    ctx.quadraticCurveTo(-r * 0.96, -r * 0.98 + lag * r * 0.3, -r * 1.56, -r * 0.52);
    ctx.stroke();
    ctx.strokeStyle = '#DC2626';
    ctx.lineWidth = 4.6;
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Sculpted obsidian visor-helm dome with 2-tone cel bevel
    ctx.fillStyle = '#333B4F';
    ctx.beginPath();
    ctx.arc(0, -r * 0.96, r * 0.38, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#181B26';
    ctx.beginPath();
    ctx.arc(0, -r * 0.96, r * 0.35, Math.PI * 0.52, Math.PI * 1.52);
    ctx.fill();
    drawCelHighlightRim(ctx, r * 0.04, -r * 1.24, r * 0.22, r * 0.1, 2, '#FEF08A');
    ctx.beginPath();
    ctx.arc(0, -r * 0.96, r * 0.38, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.2);

    // Ornate gilded laurel-crown crest on visor-helm
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.02);
    ctx.lineTo(-r * 0.58, -r * 1.44);
    ctx.lineTo(-r * 0.18, -r * 1.22);
    ctx.lineTo(0, -r * 1.56);
    ctx.lineTo(r * 0.18, -r * 1.22);
    ctx.lineTo(r * 0.56, -r * 1.42);
    ctx.lineTo(r * 0.4, -r * 1.02);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 2.8);

    // Gilded tribunal visor bar (Cycle 1 sealed visor glow vs Cycle 2 open amber eyes)
    if (isCycle2) {
      ctx.fillStyle = deadEyes ? '#EF4444' : '#FDE047';
      ctx.beginPath();
      ctx.arc(r * 0.06, -r * 0.94, r * 0.085, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.94, r * 0.085, 0, Math.PI * 2);
      ctx.fill();
      if (!deadEyes) drawCelSpecularDot(ctx, r * 0.26, -r * 0.97, 1.4);
    } else {
      drawCelGlowingVisor(ctx, -r * 0.04, -r * 1.02, r * 0.4, r * 0.14, '#F59E0B', deadEyes);
    }
  }

  // Part 4: Ornate hollow-core obsidian & gilded decree greatsword with bright edge sheen
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.38, -r * 0.18);
    ctx.rotate(swing - 0.18);
    drawCelGripWrap(ctx, -r * 0.34, 0, r * 0.34, r * 0.14, 3, '#7F1D1D', '#F59E0B');
    // Sculpted gold crossguard
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.roundRect(-r * 0.04, -r * 0.28, r * 0.14, r * 0.56, 3);
    ctx.fill();
    strokeCelContour(ctx, 2.7);
    // Broad obsidian-and-silver blade
    ctx.fillStyle = isCycle2 ? '#E2E8F0' : '#333B4F';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.16);
    ctx.lineTo(r * 1.72, 0);
    ctx.lineTo(r * 0.08, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = isCycle2 ? '#94A3B8' : '#181B26';
    ctx.beginPath();
    ctx.moveTo(r * 0.08, 0);
    ctx.lineTo(r * 1.72, 0);
    ctx.lineTo(r * 0.08, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(r * 0.08, -r * 0.16);
    ctx.lineTo(r * 1.72, 0);
    ctx.lineTo(r * 0.08, r * 0.16);
    ctx.closePath();
    strokeCelContour(ctx, 3.2);
    // Gleaming molten central fuller & bright top edge sheen
    ctx.strokeStyle = phase >= 2 ? '#EF4444' : '#F59E0B';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(r * 0.18, 0);
    ctx.lineTo(r * 1.38, 0);
    ctx.stroke();
    drawCelBladeSheen(ctx, r * 0.16, -r * 0.12, r * 1.62, -r * 0.01, 2.2);
    ctx.restore();
  }
}
