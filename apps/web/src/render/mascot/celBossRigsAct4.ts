import { CEL_INK } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  sampleSecondaryLag,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawArchonNullRig } from './celBossRigArchonNull.js';

/** 11. Leviathan Maelstrom (`abyssal_vortex_leviathan`) — 4-segment sea-serpent sea sovereign. */
export function drawMaelstromRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.6;

  // Part 0: 4-segment sinusoidal coiled sea-serpent tail (2.6r wide, ZERO legs!)
  if (isRigPartEnabled(partMask, 0)) {
    ctx.fillStyle = '#082F49';
    for (let s = 3; s >= 0; s--) {
      const sx = -r * (0.28 + s * 0.42);
      const sy = r * 0.66 + Math.sin(time * 5 + s * 1.1) * r * 0.16;
      const sr = r * (0.46 - s * 0.08);
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 1.25, sr * 0.72, Math.sin(time * 5 + s) * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Part 1: Pre-baked broad abyssal hull torso with embedded rusted ship anchor & coral shoulder
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:mael_torso:${qr}:p${phase}:c${isCycle2 ? 2 : 1}`,
      qr * 2.8,
      qr * 2.4,
      qr * 1.4,
      qr * 1.2,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.6;
        // Left coral-reef shoulder growth
        c.fillStyle = '#2DD4BF';
        c.beginPath();
        c.moveTo(-r * 0.68, -r * 0.48);
        c.lineTo(-r * 1.16, -r * 0.96);
        c.lineTo(-r * 0.76, -r * 0.86);
        c.lineTo(-r * 0.64, -r * 1.24);
        c.lineTo(-r * 0.32, -r * 0.64);
        c.closePath();
        c.fill();
        c.stroke();
        // Massive sea-king hull torso
        c.fillStyle = '#0E7490';
        c.beginPath();
        c.ellipse(0, 0, r * 0.92, r * 0.84, 0, 0, Math.PI * 2);
        c.fill();
        c.stroke();
        // Embedded rusted ship anchor & sunken decree tablet in chest
        c.fillStyle = '#78350F';
        c.fillRect(-r * 0.34, -r * 0.32, r * 0.68, r * 0.64);
        c.strokeRect(-r * 0.34, -r * 0.32, r * 0.68, r * 0.64);
        if (isCycle2) {
          c.fillStyle = '#FACC15';
          c.fillRect(-r * 0.2, -r * 0.14, r * 0.4, r * 0.12);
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
      ctx.stroke();
    }
    ctx.fillStyle = '#082F49';
    ctx.beginPath();
    ctx.ellipse(r * 0.08, -r * 0.82, r * 0.52, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : '#2DD4BF';
    ctx.beginPath();
    ctx.arc(r * 0.3, -r * 0.86, r * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }

  // Part 4: Giant chained abyssal trident
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.86, -r * 0.1);
    ctx.rotate(swing);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-r * 0.08, -r * 1.32, r * 0.16, r * 2.1);
    ctx.strokeRect(-r * 0.08, -r * 1.32, r * 0.16, r * 2.1);
    ctx.fillStyle = '#2DD4BF';
    for (const tx of [-r * 0.3, 0, r * 0.3]) {
      ctx.beginPath();
      ctx.moveTo(tx - r * 0.09, -r * 1.18);
      ctx.lineTo(tx, -r * 1.66);
      ctx.lineTo(tx + r * 0.09, -r * 1.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Part 5 (Phase 2): Toxic-lead abyssal vortex swirl
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    ctx.strokeStyle = '#06B6D4';
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, time * 3, time * 3 + Math.PI * 1.35);
    ctx.stroke();
  }
}

/** 12. Justiciar Solenne (`obsidian_blind_swordmaster`) — Tall blade saint with 1.6r blindfold. */
export function drawJusticiarVowRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes } = params;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 5) * 0.25, 22, 0.74);
  const swing = computeWeaponWindupAngle(p) * 0.65;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.3;

  // Part 0 & 5: Rotating broken-chain scale halo (snaps into 6 floating gold blades in Phase 2!)
  if (isRigPartEnabled(partMask, 0)) {
    ctx.save();
    ctx.translate(0, -r * 0.56);
    if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
      ctx.fillStyle = '#F59E0B';
      for (let i = 0; i < 6; i++) {
        const a = -2.4 + (i / 5) * 1.8;
        ctx.save();
        ctx.rotate(a);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.76);
        ctx.lineTo(r * 0.1, -r * 1.48);
        ctx.lineTo(-r * 0.1, -r * 1.48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    } else {
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.96, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Part 1: Asymmetric white left half-cape
  if (isRigPartEnabled(partMask, 1)) {
    ctx.fillStyle = '#F1F5F9';
    ctx.beginPath();
    ctx.moveTo(-r * 0.28, -r * 0.58);
    ctx.quadraticCurveTo(-r * 1.1, r * 0.08 + lag * r * 0.28, -r * 0.96, r * 0.92);
    ctx.lineTo(-r * 0.22, r * 0.68);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Part 2: Sleek split obsidian armored long-coat + high iron boots
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#18181B';
    ctx.beginPath();
    ctx.moveTo(-r * 0.42, -r * 0.64);
    ctx.lineTo(r * 0.42, -r * 0.64);
    ctx.lineTo(r * 0.52, r * 0.96);
    ctx.lineTo(r * 0.12, r * 0.68);
    ctx.lineTo(-r * 0.12, r * 0.68);
    ctx.lineTo(-r * 0.52, r * 0.96);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Broken Crimson Briar emblem on chest
    ctx.fillStyle = '#991B1B';
    ctx.fillRect(-r * 0.12, -r * 0.42, r * 0.24, r * 0.22);
  }

  // Part 3: White hair + 1.6r billowing obsidian blindfold ribbons (severed in Cycle 2!)
  if (isRigPartEnabled(partMask, 3)) {
    ctx.fillStyle = '#F1F5F9';
    ctx.beginPath();
    ctx.arc(0, -r * 0.94, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Billowing gold-inscribed obsidian blindfold tails
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 6.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.96);
    ctx.quadraticCurveTo(-r * 0.94, -r * 1.18 + lag * r * 0.3, -r * 1.56, -r * 0.72);
    ctx.stroke();
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    if (isCycle2) {
      // Unbound open amber-gold eyes!
      ctx.fillStyle = deadEyes ? '#EF4444' : '#F59E0B';
      ctx.beginPath();
      ctx.arc(r * 0.08, -r * 0.94, r * 0.08, 0, Math.PI * 2);
      ctx.arc(r * 0.24, -r * 0.94, r * 0.08, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#18181B';
      ctx.fillRect(-r * 0.34, -r * 1.04, r * 0.7, r * 0.2);
      ctx.strokeStyle = '#FDE047';
      ctx.lineWidth = 1.8;
      ctx.strokeRect(-r * 0.34, -r * 1.04, r * 0.7, r * 0.2);
    }
  }

  // Part 4: Ultra-long hollow-core obsidian chain greatsword
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.38, -r * 0.18);
    ctx.rotate(swing - 0.18);
    ctx.fillStyle = isCycle2 ? '#E2E8F0' : '#18181B';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.3;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.14);
    ctx.lineTo(r * 1.65, 0);
    ctx.lineTo(0, r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = phase >= 2 ? '#EF4444' : '#F59E0B';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.12, 0);
    ctx.lineTo(r * 1.38, 0);
    ctx.stroke();
    ctx.restore();
  }
}
