import { CEL_INK, isActorMoving } from './celArtStyle.js';
import {
  drawCelHighlightRim,
  drawCelMetalBevel,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelBladeSheen,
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

export { drawArchAuditorRig } from './celBossRigAuditor.js';
export { drawGlitchNineRig } from './celBossRigGlitchNine.js';

/** 8. Forgemaster / Admiral Cinder Ignis (`furnace_anvil_admiral`, IV-A vs V-B variant!). */
export function drawCinderIgnisRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, mapId, maxSpriteScale } = params;
  const isAdmiralVB = mapId === 'clockwork_harbor' || (partMask & (1 << 12)) !== 0;
  const stride = isActorMoving(p) ? Math.sin(time * 10) * r * 0.14 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.55;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Articulated pile-driver heavy iron greaves
  drawCelGreavePair(ctx, r, stride, '#44403C', '#1C1917', '#D97706', 3.4, 1.24);

  // Part 0: Twin blast-furnace chimneys (IV-A) OR rotating bronze ship's helm + brass funnels (V-B)
  if (isRigPartEnabled(partMask, 0)) {
    if (isAdmiralVB) {
      ctx.save();
      ctx.translate(-r * 0.54, -r * 0.36);
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 6.4;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3.2;
      ctx.stroke();
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * r * 0.86, Math.sin(a) * r * 0.86);
        ctx.stroke();
      }
      ctx.restore();
    }
    for (const side of [-1, 1] as const) {
      const cx = side * r * 0.72 - r * 0.16;
      ctx.fillStyle = isAdmiralVB ? '#D97706' : '#57534E';
      ctx.beginPath();
      ctx.roundRect(cx, -r * 1.32, r * 0.32, r * 0.82, 4);
      ctx.fill();
      drawCelMetalBevel(ctx, cx, -r * 1.32, r * 0.32, r * 0.82);
      ctx.beginPath();
      ctx.roundRect(cx, -r * 1.32, r * 0.32, r * 0.82, 4);
      strokeCelContour(ctx, 3.2);
    }
  }

  // Part 1: Pre-baked living barrel-furnace belly torso with rivets & warm rim highlight
  if (isRigPartEnabled(partMask, 1)) {
    drawScaledRigPart(
      ctx,
      'boss',
      `boss:ignis_body:p${phase}:vb${isAdmiralVB ? 1 : 0}:c${isCycle2 ? 2 : 1}`,
      r,
      2.8,
      2.6,
      1.4,
      1.3,
      (c, qr) => {
        c.lineJoin = 'round';
        c.fillStyle = phase >= 2 ? '#9A3412' : '#44403C';
        c.beginPath();
        c.roundRect(-qr * 0.92, -qr * 0.68, qr * 1.84, qr * 1.32, qr * 0.32);
        c.fill();
        c.fillStyle = phase >= 2 ? '#7C2D12' : '#292524';
        c.beginPath();
        c.roundRect(-qr * 0.92, -qr * 0.68, qr * 0.68, qr * 1.32, [qr * 0.3, 0, 0, qr * 0.3]);
        c.fill();
        drawCelHighlightRim(
          c,
          -qr * 0.14,
          -qr * 0.62,
          qr * 0.84,
          qr * 0.16,
          4,
          'rgba(254,240,138,0.44)',
        );
        c.beginPath();
        c.roundRect(-qr * 0.92, -qr * 0.68, qr * 1.84, qr * 1.32, qr * 0.32);
        strokeCelContour(c, 3.5);
        drawCelPauldron(
          c,
          -qr * 0.82,
          -qr * 0.42,
          qr * 0.34,
          qr * 0.26,
          '#57534E',
          '#292524',
          '#F59E0B',
          2.8,
        );
        drawCelPauldron(
          c,
          qr * 0.82,
          -qr * 0.42,
          qr * 0.34,
          qr * 0.26,
          '#57534E',
          '#292524',
          '#F59E0B',
          2.8,
          0.18,
        );

        // Open-grate molten furnace belly core
        c.fillStyle = phase >= 2 ? '#FEF08A' : '#EA580C';
        c.beginPath();
        c.roundRect(-qr * 0.56, -qr * 0.28, qr * 1.12, qr * 0.74, 8);
        c.fill();
        if (phase < 2) {
          c.fillStyle = '#FACC15';
          c.fillRect(-qr * 0.46, -qr * 0.2, qr * 0.92, qr * 0.26);
        }
        c.beginPath();
        c.roundRect(-qr * 0.56, -qr * 0.28, qr * 1.12, qr * 0.74, 8);
        strokeCelContour(c, 3.2);
        if (phase < 2) {
          c.strokeStyle = CEL_INK;
          c.lineWidth = 2.8;
          for (let gx = -qr * 0.28; gx <= qr * 0.28; gx += qr * 0.28) {
            c.beginPath();
            c.moveTo(gx, -qr * 0.28);
            c.lineTo(gx, qr * 0.46);
            c.stroke();
          }
        }
        drawCelRivetRow(c, -qr * 0.64, qr * 0.56, qr * 0.64, qr * 0.56, 5, 2.0, '#F59E0B');
        if (isCycle2 && !isAdmiralVB) {
          c.strokeStyle = '#A3E635';
          c.lineWidth = 3.0;
          c.beginPath();
          c.moveTo(-qr * 0.8, -qr * 0.18);
          c.lineTo(-qr * 0.54, qr * 0.16);
          c.stroke();
        }
      },
      maxSpriteScale,
    );
  }

  // Part 2: Anvil welder head (IV-A) OR Ironclad Admiral bicorne helm (V-B)
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#57534E';
    if (isAdmiralVB) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.88);
      ctx.quadraticCurveTo(0, -r * 1.44, r * 0.72, -r * 0.88);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 3.3);
    }
    ctx.beginPath();
    ctx.roundRect(-r * 0.42, -r * 1.1, r * 0.88, r * 0.54, 6);
    ctx.fill();
    drawCelMetalBevel(ctx, -r * 0.42, -r * 1.1, r * 0.88, r * 0.54);
    ctx.beginPath();
    ctx.roundRect(-r * 0.42, -r * 1.1, r * 0.88, r * 0.54, 6);
    strokeCelContour(ctx, 3.3);
    drawCelGlowingVisor(ctx, -r * 0.08, -r * 0.9, r * 0.48, r * 0.14, '#FEF08A', deadEyes);
  }

  // Part 4: Giant Crown-Anvil Hammer (IV-A) OR Steam-Vent Ship Anchor Halberd (V-B)
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.88, -r * 0.06);
    ctx.rotate(swing);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-r * 0.08, -r * 1.24, r * 0.16, r * 1.9);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.strokeRect(-r * 0.08, -r * 1.24, r * 0.16, r * 1.9);
    if (isAdmiralVB) {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, r * 0.54, 0.25, Math.PI - 0.25);
      ctx.lineTo(0, -r * 1.15);
      ctx.closePath();
      ctx.fill();
      strokeCelContour(ctx, 3.3);
      if (isCycle2) {
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-r * 0.18, -r * 0.4, r * 0.36, r * 0.14);
      }
    } else {
      ctx.fillStyle = phase >= 2 ? '#F97316' : '#64748B';
      ctx.beginPath();
      ctx.roundRect(-r * 0.46, -r * 1.38, r * 0.92, r * 0.48, 5);
      ctx.fill();
      drawCelMetalBevel(ctx, -r * 0.46, -r * 1.38, r * 0.92, r * 0.48);
      ctx.beginPath();
      ctx.roundRect(-r * 0.46, -r * 1.38, r * 0.92, r * 0.48, 5);
      strokeCelContour(ctx, 3.3);
      drawCelBladeSheen(ctx, -r * 0.38, -r * 1.32, r * 0.38, -r * 1.32, 2.4);
    }
    ctx.restore();
  }
}
