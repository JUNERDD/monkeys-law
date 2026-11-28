import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelGemFacets,
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelInkHatching,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelBladeSheen, drawCelPauldron } from './celRigPrimitives.js';
import { drawScaledRigPart, isRigPartEnabled, type BossRigDrawParams } from './bossRigCache.js';

/** 10. Arch-Lich Malledger (`ossuary_ledger_lich`) — Sculpted mitre, robes & chartreuse quill-scythe. */
export function drawArchAuditorRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const hover = Math.sin(time * 3.4) * r * 0.1;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: 6 fanned curled parchment decree-scrolls with roller dowels & crimson wax seals
  if (isRigPartEnabled(partMask, 0)) {
    for (let i = 0; i < 6; i++) {
      const spread = -1.14 + (i / 5) * 2.28;
      const wave = Math.sin(time * 5 + i) * 0.1;
      const len = r * (1.28 - Math.abs(i - 2.5) * 0.08);
      ctx.save();
      ctx.translate(0, -r * 0.36);
      ctx.rotate(spread + wave);
      ctx.fillStyle = '#F5EDE0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.11, -len);
      ctx.lineTo(r * 0.11, -len);
      ctx.lineTo(r * 0.13, -r * 0.22);
      ctx.lineTo(-r * 0.13, -r * 0.22);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#DCD2BC';
      ctx.fillRect(-r * 0.11, -len, r * 0.08, len - r * 0.22);
      strokeCelContour(ctx, 2.5);
      // Wooden scroll roller finial + wax seal
      ctx.fillStyle = '#78350F';
      ctx.beginPath();
      ctx.roundRect(-r * 0.16, -len - r * 0.07, r * 0.32, r * 0.11, 3);
      ctx.fill();
      strokeCelContour(ctx, 2.1);
      ctx.fillStyle = '#B91C1C';
      ctx.beginPath();
      ctx.arc(0, -len + r * 0.22, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
      strokeCelContour(ctx, 1.8);
      ctx.restore();
    }
  }

  // Part 1: Cached layered royal-violet robe folds, carved bone pulpit & open Grand Ledger
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:auditor_pulpit:p${phase}`,
      r,
      2.6,
      3.0,
      1.3,
      1.5,
      (c, qr) => {
        c.lineJoin = 'round';
        // Layered royal-purple robe with deep shadow fold & warm rim
        c.fillStyle = '#581C87';
        c.beginPath();
        c.moveTo(-qr * 0.48, -qr * 0.72);
        c.lineTo(qr * 0.48, -qr * 0.72);
        c.lineTo(qr * 0.66, qr * 0.42);
        c.lineTo(-qr * 0.66, qr * 0.42);
        c.closePath();
        c.fill();
        c.fillStyle = '#3B0764';
        c.beginPath();
        c.moveTo(-qr * 0.48, -qr * 0.72);
        c.lineTo(-qr * 0.06, -qr * 0.72);
        c.lineTo(-qr * 0.18, qr * 0.42);
        c.lineTo(-qr * 0.66, qr * 0.42);
        c.closePath();
        c.fill();
        // Gilded liturgical center stole
        c.fillStyle = '#EAB308';
        c.fillRect(-qr * 0.14, -qr * 0.68, qr * 0.28, qr * 0.94);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.2;
        c.strokeRect(-qr * 0.14, -qr * 0.68, qr * 0.28, qr * 0.94);
        c.beginPath();
        c.moveTo(-qr * 0.48, -qr * 0.72);
        c.lineTo(qr * 0.48, -qr * 0.72);
        c.lineTo(qr * 0.66, qr * 0.42);
        c.lineTo(-qr * 0.66, qr * 0.42);
        c.closePath();
        strokeCelContour(c, 3.4);
        drawCelPauldron(
          c,
          -qr * 0.5,
          -qr * 0.56,
          qr * 0.26,
          qr * 0.2,
          '#6B21A8',
          '#3B0764',
          '#EAB308',
          2.6,
        );
        drawCelPauldron(
          c,
          qr * 0.5,
          -qr * 0.56,
          qr * 0.26,
          qr * 0.2,
          '#6B21A8',
          '#3B0764',
          '#EAB308',
          2.6,
          0.18,
        );

        // Carved ossuary bone pulpit with subtle ink hatching & brass rivets
        c.fillStyle = '#EAE4D3';
        c.beginPath();
        c.moveTo(-qr * 0.82, qr * 0.22);
        c.lineTo(qr * 0.82, qr * 0.22);
        c.lineTo(qr * 0.5, qr * 1.04);
        c.lineTo(-qr * 0.5, qr * 1.04);
        c.closePath();
        c.fill();
        c.fillStyle = '#C9C0AA';
        c.beginPath();
        c.moveTo(-qr * 0.82, qr * 0.22);
        c.lineTo(-qr * 0.12, qr * 0.22);
        c.lineTo(-qr * 0.18, qr * 1.04);
        c.lineTo(-qr * 0.5, qr * 1.04);
        c.closePath();
        c.fill();
        drawCelInkHatching(c, -qr * 0.5, qr * 0.34, qr * 1.0, qr * 0.6, 8, 0.7);
        c.beginPath();
        c.moveTo(-qr * 0.82, qr * 0.22);
        c.lineTo(qr * 0.82, qr * 0.22);
        c.lineTo(qr * 0.5, qr * 1.04);
        c.lineTo(-qr * 0.5, qr * 1.04);
        c.closePath();
        strokeCelContour(c, 3.4);
        drawCelRivetRow(c, -qr * 0.64, qr * 0.34, qr * 0.64, qr * 0.34, 5, 1.8, '#D97706');

        // Open Grand Ledger book with curved pages & crimson ribbon bookmark
        c.fillStyle = '#FFFBEB';
        c.beginPath();
        c.moveTo(-qr * 0.62, qr * 0.06);
        c.quadraticCurveTo(-qr * 0.28, -qr * 0.04, 0, qr * 0.08);
        c.quadraticCurveTo(qr * 0.28, -qr * 0.04, qr * 0.62, qr * 0.06);
        c.lineTo(qr * 0.56, qr * 0.34);
        c.lineTo(-qr * 0.56, qr * 0.34);
        c.closePath();
        c.fill();
        strokeCelContour(c, 2.7);
        c.fillStyle = '#DC2626';
        c.fillRect(-qr * 0.04, qr * 0.12, qr * 0.1, qr * 0.44);
        c.strokeRect(-qr * 0.04, qr * 0.12, qr * 0.1, qr * 0.44);
      },
      maxSpriteScale,
    );
  }

  // Part 2: Sculpted skull + tiered Gothic iron-and-violet mitre crown
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#F5F0E1';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.88, r * 0.36, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#D6CEBA';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.88, r * 0.33, r * 0.39, 0, Math.PI * 0.52, Math.PI * 1.52);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.88, r * 0.36, r * 0.42, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.2);

    // Sculpted Gothic mitre with flanking iron spires & chartreuse jewel
    ctx.fillStyle = '#4C1D95';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.06);
    ctx.lineTo(-r * 0.36, -r * 1.52);
    ctx.lineTo(-r * 0.18, -r * 1.24);
    ctx.lineTo(0, -r * 1.82);
    ctx.lineTo(r * 0.18, -r * 1.24);
    ctx.lineTo(r * 0.36, -r * 1.52);
    ctx.lineTo(r * 0.42, -r * 1.06);
    ctx.closePath();
    ctx.fill();
    drawCelHighlightRim(ctx, -r * 0.34, -r * 1.14, r * 0.68, r * 0.1, 2, '#EAB308');
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 1.06);
    ctx.lineTo(-r * 0.36, -r * 1.52);
    ctx.lineTo(-r * 0.18, -r * 1.24);
    ctx.lineTo(0, -r * 1.82);
    ctx.lineTo(r * 0.18, -r * 1.24);
    ctx.lineTo(r * 0.36, -r * 1.52);
    ctx.lineTo(r * 0.42, -r * 1.06);
    ctx.closePath();
    strokeCelContour(ctx, 3.1);
    drawCelGemFacets(
      ctx,
      0,
      -r * 1.32,
      r * 0.13,
      r * 0.18,
      isCycle2 ? '#E0F2FE' : '#BEF264',
      isCycle2 ? '#0284C7' : '#4D7C0F',
      '#FFFFFF',
      1.8,
    );
    ctx.fillStyle = deadEyes ? '#EF4444' : isCycle2 ? '#E0F2FE' : '#A3E635';
    ctx.beginPath();
    ctx.arc(r * 0.14, -r * 0.9, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 1.9);
    drawCelSpecularDot(ctx, r * 0.17, -r * 0.93, 1.5);
  }

  // Part 4: Glowing chartreuse-flame quill-scythe with feather spine & specular arc
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.64, -r * 0.12);
    ctx.fillStyle = '#EAE4D3';
    ctx.fillRect(-r * 0.08, -r * 1.18, r * 0.16, r * 1.92);
    drawCelGripWrap(ctx, -r * 0.08, r * 0.05, r * 0.16, r * 0.42, 3, '#581C87', '#EAB308');
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.9;
    ctx.strokeRect(-r * 0.08, -r * 1.18, r * 0.16, r * 1.92);

    const flameCol = isCycle2 ? '#7DD3FC' : '#BEF264';
    const flameDeep = isCycle2 ? '#0284C7' : '#65A30D';
    ctx.fillStyle = flameCol;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.24);
    ctx.quadraticCurveTo(r * 0.98, -r * 1.16, r * 0.78, -r * 0.38);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.88, 0, -r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = flameDeep;
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.06);
    ctx.quadraticCurveTo(r * 0.62, -r * 0.98, r * 0.78, -r * 0.38);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.88, 0, -r * 0.9);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.24);
    ctx.quadraticCurveTo(r * 0.98, -r * 1.16, r * 0.78, -r * 0.38);
    ctx.quadraticCurveTo(r * 0.52, -r * 0.88, 0, -r * 0.9);
    ctx.closePath();
    strokeCelContour(ctx, 3.1);
    drawCelBladeSheen(ctx, r * 0.12, -r * 1.16, r * 0.78, -r * 0.52, 2.4, '#FFFDF5');
    // Feather vane notch lines on quill blade
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = CEL_INNER_LINE;
    ctx.beginPath();
    ctx.moveTo(r * 0.24, -r * 1.14);
    ctx.lineTo(r * 0.34, -r * 0.98);
    ctx.moveTo(r * 0.52, -r * 1.06);
    ctx.lineTo(r * 0.56, -r * 0.84);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
