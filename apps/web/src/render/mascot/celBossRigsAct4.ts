import { CEL_INK, drawCelSpecularDot } from './celArtStyle.js';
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

export { drawArchonNullRig } from './celBossRigArchonNull.js';
export { drawJusticiarVowRig } from './celBossRigJusticiar.js';

/** 11. Leviathan Maelstrom (`abyssal_vortex_leviathan`) — 4-segment sea-serpent sovereign. */
export function drawMaelstromRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: 4-segment sinusoidal coiled sea-serpent tail with 2-tone scales & fin ridges
  if (isRigPartEnabled(partMask, 0)) {
    for (let s = 3; s >= 0; s--) {
      const sx = -r * (0.28 + s * 0.42);
      const sy = r * 0.66 + Math.sin(time * 5 + s * 1.1) * r * 0.16;
      const sr = r * (0.46 - s * 0.08);
      const rot = Math.sin(time * 5 + s) * 0.2;
      ctx.fillStyle = '#0E7490';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.25, sr * 0.72, rot, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#082F49';
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.2, sr * 0.68, rot, 0.2, Math.PI + 0.2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.25, sr * 0.72, rot, 0, Math.PI * 2);
      strokeCelContour(ctx, 3.4);
      // Seafoam dorsal fin spine
      ctx.fillStyle = '#2DD4BF';
      ctx.beginPath();
      ctx.moveTo(sx - sr * 0.3, sy - sr * 0.65);
      ctx.lineTo(sx, sy - sr * 1.05);
      ctx.lineTo(sx + sr * 0.34, sy - sr * 0.62);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 2.2);
    }
  }

  // Part 1: Pre-baked broad abyssal hull torso with embedded ship anchor & coral shoulder
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:mael_torso:p${phase}:c${isCycle2 ? 2 : 1}`,
      r,
      3.0,
      2.6,
      1.5,
      1.3,
      (c, qr) => {
        c.lineJoin = 'round';
        // Layered coral-reef shoulder growth
        c.fillStyle = '#2DD4BF';
        c.beginPath();
        c.moveTo(-qr * 0.68, -qr * 0.48);
        c.lineTo(-qr * 1.18, -qr * 0.98);
        c.lineTo(-qr * 0.76, -qr * 0.86);
        c.lineTo(-qr * 0.64, -qr * 1.26);
        c.lineTo(-qr * 0.32, -qr * 0.64);
        c.closePath();
        c.fill();
        strokeCelContour(c, 3.2);

        // Massive 2-tone cel sea-king hull torso
        c.fillStyle = '#0E7490';
        c.beginPath();
        c.ellipse(0, 0, qr * 0.94, qr * 0.86, 0, 0, Math.PI * 2);
        c.fill();
        c.fillStyle = '#082F49';
        c.beginPath();
        c.ellipse(0, 0, qr * 0.9, qr * 0.82, 0, Math.PI * 0.5, Math.PI * 1.52);
        c.fill();
        drawCelHighlightRim(
          c,
          qr * 0.08,
          -qr * 0.72,
          qr * 0.6,
          qr * 0.18,
          4,
          'rgba(153,246,228,0.52)',
        );
        c.beginPath();
        c.ellipse(0, 0, qr * 0.94, qr * 0.86, 0, 0, Math.PI * 2);
        strokeCelContour(c, 3.6);
        drawCelPauldron(
          c,
          qr * 0.74,
          -qr * 0.32,
          qr * 0.32,
          qr * 0.24,
          '#155E75',
          '#082F49',
          '#2DD4BF',
          2.8,
          0.22,
        );

        // Beveled embedded rusted ship anchor & sunken decree tablet in chest
        c.fillStyle = '#92400E';
        c.fillRect(-qr * 0.36, -qr * 0.34, qr * 0.72, qr * 0.68);
        drawCelMetalBevel(c, -qr * 0.36, -qr * 0.34, qr * 0.72, qr * 0.68);
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.0;
        c.strokeRect(-qr * 0.36, -qr * 0.34, qr * 0.72, qr * 0.68);
        drawCelRivetRow(c, -qr * 0.26, -qr * 0.24, qr * 0.26, -qr * 0.24, 3, 1.8, '#FACC15');
        if (isCycle2) {
          c.fillStyle = '#FACC15';
          c.fillRect(-qr * 0.2, -qr * 0.12, qr * 0.4, qr * 0.14);
          c.strokeRect(-qr * 0.2, -qr * 0.12, qr * 0.4, qr * 0.14);
        }
      },
      maxSpriteScale,
    );
  }

  // Part 2: Angler-fin dragon head with dorsal fin flare in Phase 2
  if (isRigPartEnabled(partMask, 2)) {
    if (phase >= 2) {
      ctx.fillStyle = '#2DD4BF';
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.76);
      ctx.lineTo(-r * 0.86, -r * 1.44);
      ctx.lineTo(0, -r * 1.24);
      ctx.lineTo(r * 0.64, -r * 1.48);
      ctx.lineTo(r * 0.38, -r * 0.76);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 3.2);
    }
    ctx.fillStyle = '#0E7490';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, -r * 0.82, r * 0.54, r * 0.44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#082F49';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, -r * 0.82, r * 0.5, r * 0.4, 0, Math.PI * 0.5, Math.PI * 1.5);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(r * 0.08, -r * 0.82, r * 0.54, r * 0.44, 0, 0, Math.PI * 2);
    strokeCelContour(ctx, 3.5);
    ctx.fillStyle = deadEyes ? '#EF4444' : '#5EEAD4';
    ctx.beginPath();
    ctx.arc(r * 0.3, -r * 0.86, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
    strokeCelContour(ctx, 2.0);
    if (!deadEyes) drawCelSpecularDot(ctx, r * 0.34, -r * 0.9, 1.6);
  }

  // Part 4: Giant chained abyssal trident with bright specular prongs
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.86, -r * 0.1);
    ctx.rotate(swing);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-r * 0.08, -r * 1.32, r * 0.16, r * 2.1);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.strokeRect(-r * 0.08, -r * 1.32, r * 0.16, r * 2.1);
    ctx.fillStyle = '#2DD4BF';
    for (const tx of [-r * 0.32, 0, r * 0.32]) {
      ctx.beginPath();
      ctx.moveTo(tx - r * 0.1, -r * 1.18);
      ctx.lineTo(tx, -r * 1.7);
      ctx.lineTo(tx + r * 0.1, -r * 1.18);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 3.0);
      drawCelBladeSheen(ctx, tx + r * 0.02, -r * 1.62, tx + r * 0.05, -r * 1.24, 1.8);
    }
    ctx.restore();
  }

  // Part 5 (Phase 2): Abyssal vortex swirl
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    ctx.strokeStyle = '#2DD4BF';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, time * 3, time * 3 + Math.PI * 1.35);
    ctx.stroke();
  }
}
