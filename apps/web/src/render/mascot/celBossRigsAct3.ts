import { CEL_INK, isActorMoving } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawArchAuditorRig } from './celBossRigAuditor.js';

/** 8. Forgemaster / Admiral Cinder Ignis (`furnace_anvil_admiral`, IV-A vs V-B variant!). */
export function drawCinderIgnisRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, mapId, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const isAdmiralVB = mapId === 'clockwork_harbor' || (partMask & (1 << 12)) !== 0;
  const stride = isActorMoving(p) ? Math.sin(time * 10) * r * 0.14 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.55;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Pile-driver heavy iron legs
  ctx.fillStyle = '#292524';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.5;
  ctx.fillRect(-r * 0.62 - stride, r * 0.54, r * 0.46, r * 0.48);
  ctx.strokeRect(-r * 0.62 - stride, r * 0.54, r * 0.46, r * 0.48);
  ctx.fillRect(r * 0.18 + stride, r * 0.54, r * 0.46, r * 0.48);
  ctx.strokeRect(r * 0.18 + stride, r * 0.54, r * 0.46, r * 0.48);

  // Part 0: Twin blast-furnace chimneys (IV-A) OR rotating ship's helm + brass funnels (V-B)
  if (isRigPartEnabled(partMask, 0)) {
    if (isAdmiralVB) {
      // Giant rotating bronze ship's helm wheel on back
      ctx.save();
      ctx.translate(-r * 0.54, -r * 0.36);
      ctx.rotate(time * 1.4);
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 6.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#D97706';
      ctx.lineWidth = 3.0;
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
    ctx.fillStyle = isAdmiralVB ? '#D97706' : '#3F3A36';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.roundRect(side * r * 0.72 - r * 0.16, -r * 1.32, r * 0.32, r * 0.82, 4);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Part 1: Pre-baked living barrel-furnace belly torso
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:ignis_body:${qr}:p${phase}:vb${isAdmiralVB ? 1 : 0}:c${isCycle2 ? 2 : 1}`,
      qr * 2.6,
      qr * 2.4,
      qr * 1.3,
      qr * 1.2,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.5;
        c.fillStyle = phase >= 2 ? '#9A3412' : '#292524';
        c.beginPath();
        c.roundRect(-r * 0.92, -r * 0.68, r * 1.84, r * 1.32, r * 0.32);
        c.fill();
        c.stroke();
        // Open-grate molten furnace belly core
        c.fillStyle = phase >= 2 ? '#FEF08A' : '#EA580C';
        c.beginPath();
        c.roundRect(-r * 0.56, -r * 0.28, r * 1.12, r * 0.74, 8);
        c.fill();
        c.stroke();
        if (phase < 2) {
          c.lineWidth = 2.8;
          for (let gx = -r * 0.28; gx <= r * 0.28; gx += r * 0.28) {
            c.beginPath();
            c.moveTo(gx, -r * 0.28);
            c.lineTo(gx, r * 0.46);
            c.stroke();
          }
        }
        if (isCycle2 && !isAdmiralVB) {
          // Zestlock lime-acid fracture line across furnace wall
          c.strokeStyle = '#A3E635';
          c.lineWidth = 3.0;
          c.beginPath();
          c.moveTo(-r * 0.8, -r * 0.18);
          c.lineTo(-r * 0.54, r * 0.16);
          c.stroke();
        }
      },
      maxSpriteScale,
    );
  }

  // Part 2: Anvil welder head (IV-A) OR Ironclad Admiral bicorne helm (V-B)
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#3F3A36';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    if (isAdmiralVB) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, -r * 0.88);
      ctx.quadraticCurveTo(0, -r * 1.44, r * 0.72, -r * 0.88);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.roundRect(-r * 0.42, -r * 1.1, r * 0.88, r * 0.54, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : '#FEF08A';
    ctx.fillRect(-r * 0.08, -r * 0.9, r * 0.48, r * 0.14);
  }

  // Part 4: Giant Crown-Anvil Hammer (IV-A) OR Steam-Vent Ship Anchor Halberd (V-B)
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.88, -r * 0.06);
    ctx.rotate(swing);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-r * 0.08, -r * 1.24, r * 0.16, r * 1.9);
    ctx.strokeRect(-r * 0.08, -r * 1.24, r * 0.16, r * 1.9);
    if (isAdmiralVB) {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(0, -r * 0.95, r * 0.54, 0.25, Math.PI - 0.25);
      ctx.lineTo(0, -r * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      if (isCycle2) {
        ctx.fillStyle = '#DC2626';
        ctx.fillRect(-r * 0.18, -r * 0.4, r * 0.36, r * 0.14);
      }
    } else {
      ctx.fillStyle = phase >= 2 ? '#F97316' : '#57534E';
      ctx.beginPath();
      ctx.roundRect(-r * 0.46, -r * 1.38, r * 0.92, r * 0.48, 5);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }
}

/** 9. Glitch Nine (`pixel_wireframe_phantom`) — Floating CRT monitor & RGB-split cyber phantom. */
export function drawGlitchNineRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes } = params;
  const hover = Math.sin(time * 5.2) * r * 0.12;
  const jitterX = phase >= 2 ? Math.sin(time * 42) * 3 : 0;
  ctx.save();
  ctx.translate(jitterX, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: Orbiting ring of 8 torn Monkey's Paw notebook pages (0x01..0x08)
  if (isRigPartEnabled(partMask, 0)) {
    for (let i = 0; i < 8; i++) {
      const a = time * 1.4 + (i * Math.PI * 2) / 8;
      const px = Math.cos(a) * r * 1.34;
      const py = -r * 0.18 + Math.sin(a) * r * 0.78;
      ctx.fillStyle = isCycle2 ? '#E0F2FE' : '#F5F0E1';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.fillRect(px - r * 0.12, py - r * 0.16, r * 0.24, r * 0.32);
      ctx.strokeRect(px - r * 0.12, py - r * 0.16, r * 0.24, r * 0.32);
      if (isCycle2) {
        ctx.fillStyle = '#22D3EE';
        ctx.beginPath();
        ctx.arc(px, py, r * 0.05, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Phase 2 RGB cel-offset afterimage silhouettes (+/-6px cyan/magenta)
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    for (const [ox, col] of [
      [-6, '#22D3EE'],
      [6, '#EC4899'],
    ] as const) {
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = col;
      ctx.fillRect(ox - r * 0.56, -r * 0.4, r * 1.12, r * 1.05);
      ctx.restore();
    }
  }

  // Part 1: Fractured floating-pixel cyber coat (zero legs, dissolves into scanlines)
  if (isRigPartEnabled(partMask, 1)) {
    ctx.fillStyle = '#1E1B4B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.38);
    ctx.lineTo(r * 0.58, -r * 0.38);
    ctx.lineTo(r * 0.76, r * 0.56);
    ctx.lineTo(r * 0.22, r * 0.38);
    ctx.lineTo(0, r * 0.68);
    ctx.lineTo(-r * 0.28, r * 0.38);
    ctx.lineTo(-r * 0.76, r * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Floating pixel diamond hem shards
    ctx.fillStyle = '#9333EA';
    for (let i = -2; i <= 2; i++) {
      ctx.fillRect(i * r * 0.24 - r * 0.08, r * 0.7 + ((i + 3) % 2) * r * 0.14, r * 0.16, r * 0.16);
      ctx.strokeRect(
        i * r * 0.24 - r * 0.08,
        r * 0.7 + ((i + 3) % 2) * r * 0.14,
        r * 0.16,
        r * 0.16,
      );
    }
  }

  // Part 2: Tilted detached retro arcade CRT monitor head
  if (isRigPartEnabled(partMask, 2)) {
    ctx.save();
    ctx.translate(0, -r * 0.88);
    ctx.rotate(Math.sin(time * 3.5) * 0.12);
    ctx.fillStyle = '#312E81';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.roundRect(-r * 0.54, -r * 0.42, r * 1.08, r * 0.82, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(-r * 0.42, -r * 0.32, r * 0.84, r * 0.62);
    ctx.fillStyle = deadEyes ? '#EC4899' : '#22D3EE';
    ctx.fillRect(-r * 0.28, -r * 0.08, r * 0.18, r * 0.18);
    ctx.fillRect(r * 0.1, -r * 0.08, r * 0.22, r * 0.18);
    ctx.restore();
  }

  // Parts 3 & 4: Detached giant floating wireframe hands (4 hands in Phase 2!)
  if (isRigPartEnabled(partMask, 3) || isRigPartEnabled(partMask, 4)) {
    const handCount = phase >= 2 ? 4 : 2;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.0;
    for (let i = 0; i < handCount; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      const tierY = i >= 2 ? -r * 0.55 : r * 0.1;
      const hx = side * r * (1.1 + (i >= 2 ? 0.22 : 0));
      const hy = tierY + Math.sin(time * 8 + i) * r * 0.14;
      ctx.fillStyle = side > 0 ? '#22D3EE' : '#EC4899';
      ctx.beginPath();
      ctx.roundRect(hx - r * 0.22, hy - r * 0.22, r * 0.44, r * 0.44, 6);
      ctx.fill();
      ctx.stroke();
    }
  }
  ctx.restore();
}
