import { CEL_INK, isActorMoving } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawThornveilRig } from './celBossRigThornveil.js';

/** 1. Warden Crag (`iron_gate_colossus`) — Inverted-trapezoid fortress gatekeeper. */
export function drawWardenCragRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const stride = isActorMoving(p) ? Math.sin(time * 10) * r * 0.14 : 0;
  const swing = computeWeaponWindupAngle(p) * 0.5;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Stone pillar legs (zero cartoon boots)
  ctx.fillStyle = '#334155';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.4;
  ctx.fillRect(-r * 0.62 - stride, r * 0.56, r * 0.44, r * 0.52);
  ctx.strokeRect(-r * 0.62 - stride, r * 0.56, r * 0.44, r * 0.52);
  ctx.fillRect(r * 0.18 + stride, r * 0.56, r * 0.44, r * 0.52);
  ctx.strokeRect(r * 0.18 + stride, r * 0.56, r * 0.44, r * 0.52);

  // Part 0: Back brazier / welder rig
  if (isRigPartEnabled(partMask, 0)) {
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.roundRect(-r * 1.04, -r * 0.92, r * 0.36, r * 0.96, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.beginPath();
    ctx.arc(-r * 0.86, -r * 0.98, r * 0.22 + Math.sin(time * 12) * 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Part 1: Pre-baked castle iron-gate torso with crenellated shoulders
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:crag_torso:${qr}:p${phase}:c${isCycle2 ? 2 : 1}`,
      qr * 2.6,
      qr * 2.4,
      qr * 1.3,
      qr * 1.2,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.4;
        c.fillStyle = '#475569';
        c.beginPath();
        c.moveTo(-r * 1.05, -r * 0.72);
        c.lineTo(-r * 0.68, -r * 0.72);
        c.lineTo(-r * 0.68, -r * 0.92);
        c.lineTo(-r * 0.28, -r * 0.92);
        c.lineTo(-r * 0.28, -r * 0.72);
        c.lineTo(r * 0.28, -r * 0.72);
        c.lineTo(r * 0.28, -r * 0.92);
        c.lineTo(r * 0.68, -r * 0.92);
        c.lineTo(r * 0.68, -r * 0.72);
        c.lineTo(r * 1.05, -r * 0.72);
        c.lineTo(r * 0.82, r * 0.66);
        c.lineTo(-r * 0.82, r * 0.66);
        c.closePath();
        c.fill();
        c.fillStyle = '#1E293B';
        c.fillRect(-r * 0.95, -r * 0.7, r * 0.56, r * 1.32);
        c.stroke();
        // Welded iron gate planks & gold rivets
        c.fillStyle = '#64748B';
        c.fillRect(-r * 0.62, -r * 0.42, r * 1.24, r * 0.94);
        c.strokeRect(-r * 0.62, -r * 0.42, r * 1.24, r * 0.94);
        c.fillStyle = '#F59E0B';
        for (let i = -2; i <= 2; i++) {
          c.beginPath();
          c.arc(i * r * 0.22, -r * 0.28, r * 0.06, 0, Math.PI * 2);
          c.fill();
        }
        if (isCycle2) {
          // Faded Crimson Briar emblem beneath gate
          c.fillStyle = '#B91C1C';
          c.beginPath();
          c.moveTo(0, -r * 0.22);
          c.lineTo(r * 0.22, r * 0.04);
          c.lineTo(0, r * 0.28);
          c.lineTo(-r * 0.22, r * 0.04);
          c.closePath();
          c.fill();
          c.stroke();
        } else {
          // Cycle 1 goofy dental-plan wooden tag on waist
          c.fillStyle = '#FEF3C7';
          c.fillRect(-r * 0.74, r * 0.28, r * 0.34, r * 0.26);
          c.strokeRect(-r * 0.74, r * 0.28, r * 0.34, r * 0.26);
        }
      },
      maxSpriteScale,
    );
  }

  // Part 5 (Phase 2): Diagonal gate blight crack erupting purple/amber flame
  if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
    const coreColor = isCycle2 ? '#F59E0B' : '#A855F7';
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = 5.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.38);
    ctx.lineTo(-r * 0.06, 0);
    ctx.lineTo(r * 0.48, r * 0.42);
    ctx.stroke();
    ctx.fillStyle = coreColor;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    for (let i = -1; i <= 1; i++) {
      const fx = i * r * 0.28;
      const fh = r * (0.45 + Math.sin(time * 16 + i) * 0.12);
      ctx.beginPath();
      ctx.moveTo(fx - r * 0.14, -r * 0.85);
      ctx.lineTo(fx, -r * 0.85 - fh);
      ctx.lineTo(fx + r * 0.14, -r * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Part 2: Deep-set iron cauldron helm between castle shoulders
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.roundRect(-r * 0.36, -r * 1.12, r * 0.78, r * 0.64, r * 0.18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : phase >= 2 ? '#FEF08A' : '#F59E0B';
    ctx.fillRect(-r * 0.08, -r * 0.86, r * 0.44, r * 0.14);
  }

  // Part 4: Oversized keyhole lock-gauntlet front arm
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.88, r * 0.12);
    ctx.rotate(swing);
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.roundRect(-r * 0.2, -r * 0.42, r * 0.86, r * 0.84, r * 0.16);
    ctx.fill();
    ctx.stroke();
    // Carved giant keyhole emblem on gauntlet face
    ctx.fillStyle = phase >= 2 ? '#FEF08A' : CEL_INK;
    ctx.beginPath();
    ctx.arc(r * 0.26, -r * 0.06, r * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(r * 0.18, r * 0.02, r * 0.16, r * 0.22);
    ctx.restore();
  }
}

/** 2. Corsair Kraggor (`river_barge_warlord`) — Wide riveted steam-raft + goblin captain. */
export function drawBrigandWeldRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const wheelSpin = time * (isActorMoving(p) ? 10 : 2);
  const swing = computeWeaponWindupAngle(p) * 0.6;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: Twin crooked boiler smokestacks
  if (isRigPartEnabled(partMask, 0)) {
    ctx.fillStyle = '#57534E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    for (const sx of [-r * 0.92, -r * 0.56]) {
      ctx.fillRect(sx, -r * 1.18, r * 0.24, r * 0.92);
      ctx.strokeRect(sx, -r * 1.18, r * 0.24, r * 0.92);
    }
    const puff = (time * 1.4) % 1;
    ctx.fillStyle = 'rgba(214, 211, 209, 0.72)';
    ctx.beginPath();
    ctx.arc(-r * 0.78, -r * 1.32 - puff * r * 0.4, r * (0.18 + puff * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }

  // Part 1: Riveted steam-raft chassis (Phase 1) vs upright overheated core (Phase 2)
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:weld_hull:${qr}:p${phase}:c${isCycle2 ? 2 : 1}`,
      qr * 3.0,
      qr * 2.2,
      qr * 1.5,
      qr * 1.1,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.4;
        if (phase >= 2) {
          // Overheated steam-piston torso after shedding hull
          c.fillStyle = '#B45309';
          c.beginPath();
          c.roundRect(-r * 0.76, -r * 0.44, r * 1.52, r * 1.24, 12);
          c.fill();
          c.stroke();
          c.fillStyle = '#F97316';
          c.fillRect(-r * 0.42, -r * 0.16, r * 0.84, r * 0.58);
          c.strokeRect(-r * 0.42, -r * 0.16, r * 0.84, r * 0.58);
        } else {
          // Wide armored iron-raft hull with pointed sluice-gate ram prow
          c.fillStyle = '#57534E';
          c.beginPath();
          c.moveTo(-r * 1.28, -r * 0.08);
          c.lineTo(r * 0.94, -r * 0.12);
          c.lineTo(r * 1.44, r * 0.36);
          c.lineTo(r * 1.02, r * 0.78);
          c.lineTo(-r * 1.18, r * 0.78);
          c.closePath();
          c.fill();
          c.fillStyle = '#292524';
          c.fillRect(-r * 1.16, r * 0.44, r * 2.18, r * 0.32);
          c.stroke();
          // Hazard stripes or Cycle-2 valley dam inscription
          c.fillStyle = isCycle2 ? '#D97706' : '#FACC15';
          c.fillRect(r * 0.2, r * 0.02, r * 0.68, r * 0.24);
          c.strokeRect(r * 0.2, r * 0.02, r * 0.68, r * 0.24);
        }
      },
      maxSpriteScale,
    );
    // Rolling iron paddle-tread wheels
    ctx.fillStyle = '#292524';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    for (const wx of [-r * 0.78, 0, r * 0.78]) {
      ctx.beginPath();
      ctx.arc(wx, r * 0.84, r * 0.26, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(wx + Math.cos(wheelSpin) * r * 0.2, r * 0.84 + Math.sin(wheelSpin) * r * 0.2);
      ctx.lineTo(wx - Math.cos(wheelSpin) * r * 0.2, r * 0.84 - Math.sin(wheelSpin) * r * 0.2);
      ctx.stroke();
    }
  }

  // Part 2: Goblin chief captain protruding from armored cockpit with welder visor
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#556B2F';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(r * 0.06, -r * 0.56, r * 0.48, r * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#3F3F46';
    ctx.fillRect(-r * 0.24, -r * 0.82, r * 0.74, r * 0.36);
    ctx.strokeRect(-r * 0.24, -r * 0.82, r * 0.74, r * 0.36);
    ctx.fillStyle = deadEyes ? '#EF4444' : '#F97316';
    ctx.beginPath();
    ctx.arc(r * 0.22, -r * 0.64, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
  }

  // Part 4/5: Giant hydraulic rivet claw / prow ram
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.65, -r * 0.24);
    ctx.rotate(swing);
    ctx.fillStyle = phase >= 2 ? '#EA580C' : '#B45309';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.16);
    ctx.lineTo(r * 1.1, -r * 0.34);
    ctx.lineTo(r * 0.74, 0);
    ctx.lineTo(r * 1.1, r * 0.34);
    ctx.lineTo(0, r * 0.16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
