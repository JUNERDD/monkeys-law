import { CEL_INK } from './celArtStyle.js';
import {
  computeWeaponWindupAngle,
  drawCachedRigPart,
  isRigPartEnabled,
  quantizeRigRadius,
  type BossRigDrawParams,
} from './bossRigCache.js';

export { drawCryovexRig, drawDuneSultanRig } from './celBossRigsAct2Extra.js';

/** 4. Lady Sheng (`bamboo_loom_weaver`) — Floating bamboo-crescent musician with 5 lanterns. */
export function drawMirageSirenRig(params: BossRigDrawParams): void {
  const { ctx, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const hover = Math.sin(time * 3.8) * r * 0.12;
  const sleeveWave = Math.sin(time * 6.2) * r * 0.22;
  ctx.save();
  ctx.translate(0, hover);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Part 0: 5 orbiting hexagonal paper lanterns behind her
  if (isRigPartEnabled(partMask, 0)) {
    const orbitR = r * (phase >= 2 ? 1.48 : 1.18);
    const flameCol = isCycle2 ? '#FDE047' : '#5EEAD4';
    for (let i = 0; i < 5; i++) {
      const a = time * (phase >= 2 ? 2.4 : 1.1) + (i * Math.PI * 2) / 5;
      const lx = Math.cos(a) * orbitR;
      const ly = -r * 0.36 + Math.sin(a) * orbitR * 0.56;
      ctx.fillStyle = phase >= 2 ? flameCol : '#FEF3C7';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.roundRect(lx - r * 0.14, ly - r * 0.2, r * 0.28, r * 0.4, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#E11D48';
      ctx.fillRect(lx - r * 0.04, ly + r * 0.2, r * 0.08, r * 0.14);
    }
  }

  // Part 3: Flowing wide water-sleeves (transform to echo wings in Phase 2)
  if (isRigPartEnabled(partMask, 3)) {
    ctx.fillStyle = phase >= 2 ? '#5EEAD4' : '#0F766E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    for (const side of [-1, 1] as const) {
      ctx.beginPath();
      ctx.moveTo(side * r * 0.26, -r * 0.42);
      ctx.quadraticCurveTo(
        side * r * 0.98,
        -r * 0.56 + sleeveWave * side,
        side * r * 1.42,
        r * 0.14 - sleeveWave * side,
      );
      ctx.lineTo(side * r * 0.78, r * 0.34);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  }

  // Part 1: Floating curved jade-bamboo crescent boat mount (zero feet!)
  if (isRigPartEnabled(partMask, 1)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:sheng_boat:${qr}`,
      qr * 2.8,
      qr * 2.0,
      qr * 1.4,
      qr * 1.0,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.2;
        c.fillStyle = '#0F766E';
        c.beginPath();
        c.moveTo(-r * 1.24, r * 0.18);
        c.quadraticCurveTo(0, r * 0.96, r * 1.24, r * 0.18);
        c.quadraticCurveTo(0, r * 0.56, -r * 1.24, r * 0.18);
        c.closePath();
        c.fill();
        c.stroke();
        // Slender emerald robe seated on bamboo crescent
        c.fillStyle = '#134E4A';
        c.beginPath();
        c.moveTo(-r * 0.34, -r * 0.54);
        c.lineTo(r * 0.34, -r * 0.54);
        c.lineTo(r * 0.46, r * 0.36);
        c.lineTo(-r * 0.46, r * 0.36);
        c.closePath();
        c.fill();
        c.stroke();
      },
      maxSpriteScale,
    );
  }

  // Part 2 & 4: High jade hairpin + sheer veil head + horizontal jade flute
  if (isRigPartEnabled(partMask, 2)) {
    ctx.fillStyle = '#FEF3C7';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(0, -r * 0.82, r * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#5EEAD4';
    ctx.fillRect(-r * 0.52, -r * 1.02, r * 1.04, r * 0.1);
    ctx.strokeRect(-r * 0.52, -r * 1.02, r * 1.04, r * 0.1);
    ctx.fillStyle = deadEyes ? '#EF4444' : '#134E4A';
    ctx.fillRect(-r * 0.18, -r * 0.78, r * 0.42, r * 0.24);
  }
  if (isRigPartEnabled(partMask, 4)) {
    ctx.fillStyle = '#5EEAD4';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-r * 0.16, -r * 0.48, r * 1.24, r * 0.14);
    ctx.strokeRect(-r * 0.16, -r * 0.48, r * 1.24, r * 0.14);
  }
  ctx.restore();
}

/** 5. Valkyrie Zephyr Aeris (`gale_valkyrie_wingframe`) — Wide segmented gale-wing lancer. */
export function drawZephyrAerisRig(params: BossRigDrawParams): void {
  const { ctx, p, r, time, phase, partMask, isCycle2, deadEyes, maxSpriteScale } = params;
  const qr = quantizeRigRadius(r);
  const flap = Math.sin(time * (phase >= 2 ? 14 : 7)) * 0.22;
  const swing = computeWeaponWindupAngle(p) * 0.45;
  ctx.save();
  ctx.translate(0, Math.sin(time * 5) * r * 0.1);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Parts 0 & 1: Wide 2.8r multi-blade steel/lightning valkyrie wings
  if (isRigPartEnabled(partMask, 0) || isRigPartEnabled(partMask, 1)) {
    const wingFill = phase >= 2 ? '#38BDF8' : '#E0F2FE';
    const wingTrim = phase >= 2 ? '#FDE047' : '#0284C7';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    for (const side of [-1, 1] as const) {
      ctx.save();
      ctx.translate(side * r * 0.24, -r * 0.42);
      ctx.rotate(side * (-0.25 + flap));
      for (let b = 0; b < 3; b++) {
        ctx.fillStyle = b === 0 ? wingTrim : wingFill;
        ctx.beginPath();
        ctx.moveTo(0, b * r * 0.16);
        ctx.lineTo(side * r * (1.32 - b * 0.2), -r * 0.48 + b * r * 0.34);
        ctx.lineTo(side * r * (0.98 - b * 0.18), -r * 0.12 + b * r * 0.36);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Part 2: Sleek streamlined cobalt/silver valkyrie armor + swallowtail skirt + aerial greaves
  if (isRigPartEnabled(partMask, 2)) {
    drawCachedRigPart(
      ctx,
      'boss',
      `boss:aeris_torso:${qr}:c${isCycle2 ? 2 : 1}`,
      qr * 2.2,
      qr * 2.4,
      qr * 1.1,
      qr * 1.2,
      (c) => {
        c.lineJoin = 'round';
        c.strokeStyle = CEL_INK;
        c.lineWidth = 3.2;
        c.fillStyle = '#0284C7';
        c.beginPath();
        c.moveTo(-r * 0.36, -r * 0.56);
        c.lineTo(r * 0.4, -r * 0.56);
        c.lineTo(r * 0.28, r * 0.26);
        c.lineTo(r * 0.48, r * 0.88);
        c.lineTo(r * 0.12, r * 0.52);
        c.lineTo(-r * 0.44, r * 0.92);
        c.lineTo(-r * 0.28, r * 0.26);
        c.closePath();
        c.fill();
        c.stroke();
        c.fillStyle = '#E0F2FE';
        c.fillRect(-r * 0.22, -r * 0.48, r * 0.52, r * 0.42);
        c.strokeRect(-r * 0.22, -r * 0.48, r * 0.52, r * 0.42);
        if (isCycle2) {
          // Singed courier pouch with peeking crimson-wax Vellum forgery
          c.fillStyle = '#78350F';
          c.fillRect(-r * 0.52, r * 0.04, r * 0.34, r * 0.3);
          c.strokeRect(-r * 0.52, r * 0.04, r * 0.34, r * 0.3);
          c.fillStyle = '#DC2626';
          c.fillRect(-r * 0.46, -r * 0.04, r * 0.22, r * 0.12);
        }
      },
      maxSpriteScale,
    );
  }

  // Part 3: Winged visor helm + long wind-blown golden ponytail
  if (isRigPartEnabled(partMask, 3)) {
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.fillStyle = '#FDE047';
    ctx.beginPath();
    ctx.moveTo(-r * 0.24, -r * 0.86);
    ctx.quadraticCurveTo(-r * 0.96, -r * 1.02 + flap * r, -r * 1.28, -r * 0.58);
    ctx.quadraticCurveTo(-r * 0.72, -r * 0.66, -r * 0.24, -r * 0.74);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#E0F2FE';
    ctx.beginPath();
    ctx.arc(r * 0.04, -r * 0.84, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = deadEyes ? '#EF4444' : isCycle2 ? '#FDE047' : '#1E3A8A';
    ctx.fillRect(r * 0.02, -r * 0.92, r * 0.38, r * 0.16);
  }

  // Part 4 & 5: 1.8x Tempest Lance + Phase-2 spinning arc rings
  if (isRigPartEnabled(partMask, 4)) {
    ctx.save();
    ctx.translate(r * 0.32, -r * 0.12);
    ctx.rotate(swing - 0.12);
    ctx.fillStyle = '#FDE047';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.54, -r * 0.08);
    ctx.lineTo(r * 1.48, 0);
    ctx.lineTo(-r * 0.54, r * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (phase >= 2 && isRigPartEnabled(partMask, 5)) {
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 3.0;
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(r * (0.2 + i * 0.35), 0, r * 0.12, r * 0.34, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  ctx.restore();
}
