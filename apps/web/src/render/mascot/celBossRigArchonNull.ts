import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGemFacets,
  drawCelHighlightRim,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelGauntlet, drawCelPauldron } from './celRigPrimitives.js';
import { drawScaledRigPart, isRigPartEnabled, type BossRigDrawParams } from './bossRigCache.js';

/** 13. Archon Null (`astral_halo_archon`) — Faceted obsidian crown & articulated runed gauntlets. */
export function drawArchonNullRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const hover = Math.sin(time * 3.2) * r * 0.14;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 1: Double-inked spinning golden astrolabe rings with orbiting cardinal nodes
  if (isRigPartEnabled(partMask, 1)) {
    const ringCol = isCycle2 ? '#FEF08A' : '#F59E0B';
    for (const [rx, ry, rot] of [
      [r * 1.34, r * 0.44, time * 0.65],
      [r * 0.46, r * 1.34, -time * 0.5],
    ] as const) {
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 7.2;
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.12, rx, ry, rot, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 3.4;
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const a = time * 1.1 + (i * Math.PI) / 2;
      const nx = Math.cos(a) * r * 1.28;
      const ny = -r * 0.12 + Math.sin(a) * r * 0.44;
      ctx.fillStyle = '#FFFBEB';
      ctx.beginPath();
      ctx.arc(nx, ny, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 2.0);
    }
  }

  // Part 6 (Phase 3): Solar eclipse / void singularity halo behind crown
  if (phase >= 3 && isRigPartEnabled(partMask, 6)) {
    ctx.fillStyle = isCycle2 ? '#FEF08A' : '#09090B';
    ctx.strokeStyle = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.lineWidth = 4.0;
    ctx.beginPath();
    ctx.arc(0, -r * 1.24, r * 0.54, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Part 2: Cached sculpted celestial-plate mantle, pauldrons & faceted void chest core
  if (isRigPartEnabled(partMask, 2)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:null_torso:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      2.8,
      2.8,
      1.4,
      1.4,
      (c, qr) => {
        c.lineJoin = 'round';
        c.fillStyle = isCycle2 ? '#FEF3C7' : '#312E81';
        c.beginPath();
        c.moveTo(-qr * 0.76, -qr * 0.58);
        c.lineTo(qr * 0.76, -qr * 0.58);
        c.lineTo(qr * 0.62, qr * 0.94);
        c.lineTo(0, qr * 1.18);
        c.lineTo(-qr * 0.62, qr * 0.94);
        c.closePath();
        c.fill();
        c.fillStyle = isCycle2 ? '#E5D3A1' : '#1E1B4B';
        c.beginPath();
        c.moveTo(-qr * 0.76, -qr * 0.58);
        c.lineTo(-qr * 0.1, -qr * 0.58);
        c.lineTo(-qr * 0.2, qr * 1.06);
        c.lineTo(-qr * 0.62, qr * 0.94);
        c.closePath();
        c.fill();
        drawCelHighlightRim(c, qr * 0.12, -qr * 0.52, qr * 0.54, qr * 0.14, 3, '#FEF08A');
        c.beginPath();
        c.moveTo(-qr * 0.76, -qr * 0.58);
        c.lineTo(qr * 0.76, -qr * 0.58);
        c.lineTo(qr * 0.62, qr * 0.94);
        c.lineTo(0, qr * 1.18);
        c.lineTo(-qr * 0.62, qr * 0.94);
        c.closePath();
        strokeCelContour(c, 3.6);

        // Layered gilded sovereign pauldrons
        drawCelPauldron(
          c,
          -qr * 0.72,
          -qr * 0.44,
          qr * 0.34,
          qr * 0.24,
          '#F59E0B',
          '#B45309',
          '#FEF08A',
          2.8,
        );
        drawCelPauldron(
          c,
          qr * 0.72,
          -qr * 0.44,
          qr * 0.34,
          qr * 0.24,
          '#F59E0B',
          '#B45309',
          '#FEF08A',
          2.8,
          0.18,
        );

        // Faceted chest void cavity & radiant star-core
        drawCelGemFacets(
          c,
          0,
          qr * 0.04,
          qr * 0.32,
          qr * 0.42,
          isCycle2 ? '#FACC15' : '#18181B',
          isCycle2 ? '#CA8A04' : '#09090B',
          isCycle2 ? '#FFFBEB' : '#6366F1',
          2.8,
        );
        drawCelFourPointStar(c, 0, qr * 0.04, qr * 0.18, isCycle2 ? '#FFFDF5' : '#FDE047', 1.4);
        drawCelRivetRow(c, -qr * 0.38, qr * 0.78, qr * 0.38, qr * 0.78, 3, 1.9, '#F59E0B');
      },
      maxSpriteScale,
    );
  }

  // Part 3: Faceted obsidian-and-gold astral sovereign crown with blazing star-eye
  if (isRigPartEnabled(partMask, 3)) {
    ctx.fillStyle = isCycle2 ? '#F59E0B' : '#27272A';
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.64);
    ctx.lineTo(-r * 0.56, -r * 1.24);
    ctx.lineTo(-r * 0.22, -r * 1.06);
    ctx.lineTo(0, -r * 1.62);
    ctx.lineTo(r * 0.22, -r * 1.06);
    ctx.lineTo(r * 0.56, -r * 1.24);
    ctx.lineTo(r * 0.38, -r * 0.64);
    ctx.closePath();
    ctx.fill();
    // Crown facet shade plane
    ctx.fillStyle = isCycle2 ? '#B45309' : '#09090B';
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.64);
    ctx.lineTo(-r * 0.56, -r * 1.24);
    ctx.lineTo(-r * 0.22, -r * 1.06);
    ctx.lineTo(0, -r * 1.62);
    ctx.lineTo(0, -r * 0.64);
    ctx.closePath();
    ctx.fill();
    // Gold spire trim & outline
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.54);
    ctx.lineTo(0, -r * 1.16);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.38, -r * 0.64);
    ctx.lineTo(-r * 0.56, -r * 1.24);
    ctx.lineTo(-r * 0.22, -r * 1.06);
    ctx.lineTo(0, -r * 1.62);
    ctx.lineTo(r * 0.22, -r * 1.06);
    ctx.lineTo(r * 0.56, -r * 1.24);
    ctx.lineTo(r * 0.38, -r * 0.64);
    ctx.closePath();
    strokeCelContour(ctx, 3.5);
    drawCelFourPointStar(ctx, 0, -r * 0.96, r * 0.2, deadEyes ? '#EF4444' : '#FEF08A', 1.5);
    if (!deadEyes) drawCelSpecularDot(ctx, 0, -r * 0.96, r * 0.08, r * 0.08);
  }

  // Parts 4 & 5: Articulated runed sovereign gauntlets with hovering wrist-ring glyphs
  if (isRigPartEnabled(partMask, 4) || isRigPartEnabled(partMask, 5)) {
    for (const side of [-1, 1] as const) {
      const gx = side * r * 1.22;
      const gy = r * 0.04 + Math.sin(time * 4 + side) * r * 0.14;
      ctx.save();
      ctx.translate(gx, gy);
      if (side < 0) ctx.scale(-1, 1);
      // Hovering golden rune wrist-ring
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, 0, r * 0.1, r * 0.32, 0, 0, Math.PI * 2);
      ctx.stroke();
      drawCelGauntlet(
        ctx,
        0,
        0,
        r * 0.54,
        r * 0.68,
        isCycle2 ? '#FEF08A' : '#F59E0B',
        isCycle2 ? '#CA8A04' : '#B45309',
        '#FFFBEB',
        3.2,
      );
      drawCelGemFacets(ctx, -r * 0.06, 0, r * 0.1, r * 0.14, '#6366F1', '#312E81', '#E0E7FF', 1.6);
      ctx.restore();
    }
  }
  ctx.restore();
}
