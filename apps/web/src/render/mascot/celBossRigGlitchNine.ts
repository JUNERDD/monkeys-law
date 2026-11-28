import { drawCelSpecularDot } from './celArtStyle.js';
import {
  drawCelFourPointStar,
  drawCelGemFacets,
  drawCelHighlightRim,
  strokeCelContour,
} from './celDetailPrimitives.js';
import { drawCelGauntlet } from './celRigPrimitives.js';
import { drawScaledRigPart, isRigPartEnabled, type BossRigDrawParams } from './bossRigCache.js';

/** 9. Glitch Nine (`pixel_wireframe_phantom`) — Hooded arcane-ink visor phantom & glyph cards. */
export function drawGlitchNineRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const hover = Math.sin(time * 5.2) * r * 0.12;
  const jitterX = phase >= 2 ? Math.sin(time * 42) * 2.5 : 0;
  ctx.save();
  ctx.translate(jitterX, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: 8 orbiting beveled cel-inked arcane glyph cards
  if (isRigPartEnabled(partMask, 0)) {
    for (let i = 0; i < 8; i++) {
      const a = time * 1.4 + (i * Math.PI * 2) / 8;
      const px = Math.cos(a) * r * 1.36;
      const py = -r * 0.18 + Math.sin(a) * r * 0.8;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.sin(time * 3 + i) * 0.24);
      ctx.fillStyle = isCycle2 ? '#E0F2FE' : '#F5EDE0';
      ctx.beginPath();
      ctx.roundRect(-r * 0.14, -r * 0.19, r * 0.28, r * 0.38, 3);
      ctx.fill();
      strokeCelContour(ctx, 2.3);
      ctx.fillStyle = i % 2 === 0 ? '#22D3EE' : '#9333EA';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.09);
      ctx.lineTo(r * 0.07, 0);
      ctx.lineTo(0, r * 0.09);
      ctx.lineTo(-r * 0.07, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Phase 2 curved cel-inked cyan/magenta cloak echo silhouettes (zero flat boxes!)
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    for (const [ox, col] of [
      [-6, '#22D3EE'],
      [6, '#EC4899'],
    ] as const) {
      ctx.save();
      ctx.globalAlpha = 0.34;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(ox, -r * 1.3);
      ctx.quadraticCurveTo(ox + r * 0.86, -r * 0.4, ox + r * 0.72, r * 0.62);
      ctx.lineTo(ox - r * 0.72, r * 0.62);
      ctx.quadraticCurveTo(ox - r * 0.86, -r * 0.4, ox, -r * 1.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Part 1: Cached layered arcane-ink cloak with 2-tone cel folds & luminous cyan lapels
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:glitch_cloak:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      2.6,
      2.8,
      1.3,
      1.3,
      (c, qr) => {
        c.lineJoin = 'round';
        // Flowing violet-indigo tattered cloak body
        c.fillStyle = '#5B21B6';
        c.beginPath();
        c.moveTo(-qr * 0.6, -qr * 0.42);
        c.lineTo(qr * 0.6, -qr * 0.42);
        c.lineTo(qr * 0.82, qr * 0.6);
        c.lineTo(qr * 0.24, qr * 0.42);
        c.lineTo(0, qr * 0.74);
        c.lineTo(-qr * 0.28, qr * 0.42);
        c.lineTo(-qr * 0.82, qr * 0.6);
        c.closePath();
        c.fill();
        // Deep trailing cel shadow fold
        c.fillStyle = '#2E1065';
        c.beginPath();
        c.moveTo(-qr * 0.6, -qr * 0.42);
        c.lineTo(-qr * 0.06, -qr * 0.42);
        c.lineTo(-qr * 0.24, qr * 0.46);
        c.lineTo(-qr * 0.82, qr * 0.6);
        c.closePath();
        c.fill();
        // Luminous cyan cloak lapels + center collar diamond
        c.fillStyle = '#22D3EE';
        c.beginPath();
        c.moveTo(-qr * 0.44, -qr * 0.42);
        c.lineTo(0, qr * 0.08);
        c.lineTo(qr * 0.44, -qr * 0.42);
        c.lineTo(qr * 0.26, -qr * 0.42);
        c.lineTo(0, -qr * 0.14);
        c.lineTo(-qr * 0.26, -qr * 0.42);
        c.closePath();
        c.fill();
        strokeCelContour(c, 2.4);
        c.beginPath();
        c.moveTo(-qr * 0.6, -qr * 0.42);
        c.lineTo(qr * 0.6, -qr * 0.42);
        c.lineTo(qr * 0.82, qr * 0.6);
        c.lineTo(qr * 0.24, qr * 0.42);
        c.lineTo(0, qr * 0.74);
        c.lineTo(-qr * 0.28, qr * 0.42);
        c.lineTo(-qr * 0.82, qr * 0.6);
        c.closePath();
        strokeCelContour(c, 3.3);
        // Hovering faceted hem-shards
        for (let i = -2; i <= 2; i++) {
          drawCelGemFacets(
            c,
            i * qr * 0.26,
            qr * 0.82 + ((i + 3) % 2) * qr * 0.14,
            qr * 0.1,
            qr * 0.13,
            '#A855F7',
            '#4C1D95',
            '#67E8F9',
            1.9,
          );
        }
      },
      maxSpriteScale,
    );
  }

  // Part 2: Sculpted hooded arcane-ink visor head (matching golden boss-glitch-nine!)
  if (isRigPartEnabled(partMask, 2)) {
    ctx.save();
    ctx.translate(0, -r * 0.82);
    ctx.rotate(Math.sin(time * 3.5) * 0.08);
    // Pointed cel-shaded royal-violet cowl hood
    ctx.fillStyle = '#7E22CE';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.44);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.42, -r * 0.04, -r * 0.66);
    ctx.quadraticCurveTo(r * 0.74, -r * 0.42, r * 0.62, r * 0.44);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#4C1D95';
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.44);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.42, -r * 0.04, -r * 0.66);
    ctx.quadraticCurveTo(-r * 0.18, -r * 0.12, -r * 0.2, r * 0.44);
    ctx.closePath();
    ctx.fill();
    drawCelHighlightRim(ctx, r * 0.06, -r * 0.5, r * 0.34, r * 0.12, 3, '#A5F3FC');
    ctx.beginPath();
    ctx.moveTo(-r * 0.62, r * 0.44);
    ctx.quadraticCurveTo(-r * 0.76, -r * 0.42, -r * 0.04, -r * 0.66);
    ctx.quadraticCurveTo(r * 0.74, -r * 0.42, r * 0.62, r * 0.44);
    ctx.closePath();
    strokeCelContour(ctx, 3.3);

    // Recessed obsidian arcane visor mask + glowing cyan sigil eyes & grin
    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(-r * 0.42, -r * 0.22, r * 0.88, r * 0.58, r * 0.2);
    ctx.fill();
    strokeCelContour(ctx, 2.8);
    const glow = deadEyes ? '#EC4899' : '#22D3EE';
    drawCelFourPointStar(ctx, -r * 0.14, 0, r * 0.14, glow, 1.2);
    drawCelFourPointStar(ctx, r * 0.22, 0, r * 0.14, glow, 1.2);
    if (!deadEyes) {
      ctx.strokeStyle = glow;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(r * 0.04, r * 0.12, r * 0.16, 0.15, Math.PI - 0.15);
      ctx.stroke();
      drawCelSpecularDot(ctx, -r * 0.26, -r * 0.12, 1.8);
    }
    ctx.restore();
  }

  // Parts 3 & 4: Articulated floating arcane-ink gauntlets (4 hands in Phase 2!)
  if (isRigPartEnabled(partMask, 3) || isRigPartEnabled(partMask, 4)) {
    const handCount = phase >= 2 ? 4 : 2;
    for (let i = 0; i < handCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const tierY = i >= 2 ? -r * 0.56 : r * 0.1;
      const hx = side * r * (1.12 + (i >= 2 ? 0.2 : 0));
      const hy = tierY + Math.sin(time * 8 + i) * r * 0.14;
      drawCelGauntlet(
        ctx,
        hx,
        hy,
        r * 0.48,
        r * 0.46,
        side > 0 ? '#7E22CE' : '#5B21B6',
        '#2E1065',
        side > 0 ? '#22D3EE' : '#EC4899',
        2.9,
      );
    }
  }
  ctx.restore();
}
