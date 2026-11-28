import { clamp } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelBladeSheen, drawCelPauldron } from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  drawScaledRigPart,
  isRigPartEnabled,
  type BossRigDrawParams,
} from './bossRigCache.js';

/**
 * 14. High Censor Vellum (`unwritten_quill_usurper`) — 3-Phase Act V True Final Boss:
 * - Phase 1 (Chancellery Censor): gaunt slate clerk with gilded monocle, Grand Ledger & quill spear.
 * - Phase 2 (Six-Clause Usurper): massive 2.9r origami parchment wings dripping ink, dual stitched
 *   carnival/blank mask, caged crimson Root-Ledger core & 4 writhing Redaction ribbons.
 * - Phase 3 (Unwritten Sovereign): bleached-white high-contrast line-art collapse reclaimed by
 *   vibrant Spirit-Ink strokes as HP drops below 45%.
 */
export function drawCensorVellumRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, deadEyes, maxSpriteScale } = params;
  const hover = phase >= 2 ? Math.sin(time * 3.6) * r * 0.12 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.55;
  const hpRatio = p.maxHp && p.maxHp > 0 && p.hp !== undefined ? clamp(p.hp / p.maxHp, 0, 1) : 1;
  const isPhase3Blank = phase >= 3;

  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Phase 3 Blank-Page Reality Collapse Aura
  if (isPhase3Blank && isRigPartEnabled(partMask, 6)) {
    ctx.save();
    ctx.fillStyle = '#F8F7F2';
    ctx.beginPath();
    ctx.arc(0, -r * 0.1, r * 1.48, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 3.6);
    if (hpRatio < 0.45) {
      const inkPalette = ['#EF4444', '#38BDF8', '#FACC15', '#22C55E', '#A855F7'] as const;
      ctx.lineWidth = 3.0;
      for (let i = 0; i < inkPalette.length; i++) {
        const a = time * 1.6 + (i * Math.PI * 2) / inkPalette.length;
        ctx.strokeStyle = inkPalette[i]!;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.45, Math.sin(a) * r * 0.45);
        ctx.lineTo(Math.cos(a + 0.35) * r * 1.4, Math.sin(a + 0.35) * r * 1.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Part 3 (Phase 2 & 3): Massive 2.9r origami parchment wings with fold creases & ink tips
  if (phase >= 2 && isRigPartEnabled(partMask, 3)) {
    const wingFlap = Math.sin(time * 5.2) * 0.16;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.22, -r * 0.32);
      ctx.rotate(side * (-0.18 + wingFlap));
      for (let k = 0; k < 4; k++) {
        const tipX = side * r * (1.46 - k * 0.14);
        const tipY = -r * 0.72 + k * r * 0.34;
        const lowX = side * r * (1.16 - k * 0.12);
        const lowY = -r * 0.18 + k * r * 0.36;
        ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : k % 2 === 0 ? '#F5F0E1' : '#E5DEC9';
        ctx.beginPath();
        ctx.moveTo(0, k * r * 0.16 - r * 0.2);
        ctx.lineTo(tipX, tipY);
        ctx.lineTo(lowX, lowY);
        ctx.closePath();
        ctx.fill();
        strokeCelContour(ctx, 3.1);
        // Origami crease fold line
        ctx.strokeStyle = CEL_INK;
        ctx.lineWidth = CEL_INNER_LINE;
        ctx.beginPath();
        ctx.moveTo(0, k * r * 0.16 - r * 0.2);
        ctx.lineTo((tipX + lowX) * 0.5, (tipY + lowY) * 0.5);
        ctx.stroke();
        // Dripping ink blotch tip
        ctx.fillStyle = CEL_INK;
        ctx.beginPath();
        ctx.ellipse(lowX, lowY + r * 0.04, r * 0.06, r * 0.14, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  // Part 5 (Phase 2 & 3): 4 writhing black Redaction-Bar ribbons
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    for (let i = 0; i < 4; i++) {
      const side = i < 2 ? -1 : 1;
      const idx = i % 2;
      const wave = Math.sin(time * 8 + i * 1.7) * r * 0.22;
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(side * r * 0.32, r * (0.1 + idx * 0.28));
      ctx.quadraticCurveTo(
        side * r * 0.96,
        r * (-0.1 + idx * 0.4) + wave,
        side * r * 1.38,
        r * (0.35 + idx * 0.32) - wave,
      );
      ctx.stroke();
      ctx.strokeStyle = isPhase3Blank ? '#FFFFFF' : '#DC2626';
      ctx.lineWidth = 2.0;
      ctx.stroke();
    }
  }

  // Part 0: Pre-baked cel-shaded torso robe with 2-tone shadow fold, collar bevels & sash
  if (isRigPartEnabled(partMask, 0)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:vellum_body:p${phase}`,
      r,
      2.6,
      3.0,
      1.3,
      1.5,
      (c, qr) => {
        c.lineJoin = 'round';
        const wBot = qr * (phase === 1 ? 0.56 : 0.74);
        c.fillStyle = isPhase3Blank ? '#FFFFFF' : phase === 1 ? '#3F3F46' : '#F5F0E1';
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.72);
        c.lineTo(qr * 0.44, -qr * 0.72);
        c.lineTo(wBot, qr * 0.98);
        c.lineTo(-wBot, qr * 0.98);
        c.closePath();
        c.fill();
        if (!isPhase3Blank) {
          c.fillStyle = phase === 1 ? '#27272A' : '#DCD2BC';
          c.beginPath();
          c.moveTo(-qr * 0.44, -qr * 0.72);
          c.lineTo(-qr * 0.06, -qr * 0.72);
          c.lineTo(-qr * 0.2, qr * 0.98);
          c.lineTo(-wBot, qr * 0.98);
          c.closePath();
          c.fill();
          drawCelHighlightRim(
            c,
            qr * 0.14,
            -qr * 0.66,
            qr * 0.26,
            qr * 1.46,
            3,
            'rgba(255,253,245,0.34)',
          );
        }
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.72);
        c.lineTo(qr * 0.44, -qr * 0.72);
        c.lineTo(wBot, qr * 0.98);
        c.lineTo(-wBot, qr * 0.98);
        c.closePath();
        strokeCelContour(c, 3.6);
        // Crimson censor sash & gilded bevel clasps
        c.fillStyle = isPhase3Blank ? '#F8F7F2' : '#DC2626';
        c.fillRect(-qr * 0.16, -qr * 0.68, qr * 0.32, qr * 1.56);
        if (!isPhase3Blank) drawCelMetalBevel(c, -qr * 0.16, -qr * 0.68, qr * 0.32, qr * 1.56);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 2.8;
        c.strokeRect(-qr * 0.16, -qr * 0.68, qr * 0.32, qr * 1.56);
        if (!isPhase3Blank) {
          drawCelPauldron(
            c,
            -qr * 0.46,
            -qr * 0.56,
            qr * 0.24,
            qr * 0.18,
            '#B91C1C',
            '#7F1D1D',
            '#EAB308',
            2.5,
          );
          drawCelPauldron(
            c,
            qr * 0.46,
            -qr * 0.56,
            qr * 0.24,
            qr * 0.18,
            '#B91C1C',
            '#7F1D1D',
            '#EAB308',
            2.5,
            0.18,
          );
          drawCelRivetRow(c, -qr * 0.1, qr * 0.62, qr * 0.1, qr * 0.62, 2, 1.7, '#EAB308');
        }
      },
      maxSpriteScale,
    );
  }

  // Part 1: Caged pulsing Root-Ledger crimson lantern core in chest
  if (isRigPartEnabled(partMask, 1)) {
    const pulse = 1 + Math.sin(time * 9) * 0.14;
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#F43F5E';
    ctx.beginPath();
    ctx.arc(0, -r * 0.14, r * 0.25 * pulse, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 3.0);
    if (!isPhase3Blank) drawCelSpecularDot(ctx, r * 0.06, -r * 0.22, r * 0.08, r * 0.06);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-r * 0.1, -r * 0.39);
    ctx.lineTo(-r * 0.1, r * 0.11);
    ctx.moveTo(r * 0.1, -r * 0.39);
    ctx.lineTo(r * 0.1, r * 0.11);
    ctx.stroke();
  }

  // Part 4 (Head): P1 clerk with gilded monocle vs P2/P3 stitched dual carnival/blank face mask
  if (phase === 1 || isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#F5F0E1';
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.98, r * 0.37, r * 0.45, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!isPhase3Blank) {
      ctx.fillStyle = '#DCD2BC';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.98, r * 0.34, r * 0.42, 0, Math.PI * 0.5, Math.PI * 1.5);
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(0, -r * 0.98, r * 0.37, r * 0.45, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.4);

    if (phase === 1) {
      ctx.strokeStyle = '#EAB308';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 1.0, r * 0.14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = deadEyes ? '#EF4444' : '#DC2626';
      ctx.beginPath();
      ctx.arc(r * 0.14, -r * 1.0, r * 0.06, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.43);
      ctx.lineTo(0, -r * 0.53);
      ctx.stroke();
      if (!isPhase3Blank) {
        ctx.strokeStyle = '#DC2626';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(r * 0.16, -r * 0.88, r * 0.14, 0.1, Math.PI - 0.1);
        ctx.stroke();
      }
    }
  }

  // Part 2: Towering Obsidian Gold-Nibbed Quill Spear with feathered barbs & gleaming nib
  if (isRigPartEnabled(partMask, 2)) {
    ctx.save();
    ctx.translate(r * 0.56, -r * 0.12);
    ctx.rotate(swing - 0.22);
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#27272A';
    ctx.beginPath();
    ctx.moveTo(-r * 0.18, -r * 1.58);
    ctx.quadraticCurveTo(r * 0.44, -r * 1.24, r * 0.1, -r * 0.46);
    ctx.lineTo(-r * 0.12, -r * 0.46);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 3.2);
    ctx.fillStyle = '#3F3F46';
    ctx.fillRect(-r * 0.06, -r * 1.38, r * 0.12, r * 1.98);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.strokeRect(-r * 0.06, -r * 1.38, r * 0.12, r * 1.98);
    ctx.fillStyle = isPhase3Blank ? '#FFFFFF' : '#F59E0B';
    ctx.beginPath();
    ctx.moveTo(-r * 0.17, r * 0.56);
    ctx.lineTo(r * 0.17, r * 0.56);
    ctx.lineTo(0, r * 1.22);
    ctx.closePath();
    ctx.fill();
    strokeCelContour(ctx, 3.1);
    if (!isPhase3Blank) drawCelBladeSheen(ctx, r * 0.06, r * 0.62, r * 0.01, r * 1.12, 2.0);
    ctx.restore();
  }
  ctx.restore();
}
