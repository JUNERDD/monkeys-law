import { CANVAS_VERMILION, CEL_INK } from '../arenaTheme.js';
import { safePositiveDim } from './eventCommon.js';
import type { EntitySilhouetteDrawer } from './eventCommon.js';

export { drawLightningBoltSilhouette } from './entityLightningDraw.js';

const ANVIL_SPEEDLINE_MULTS = [-0.66, 0, 0.66] as const;
const ANVIL_RIVET_MULTS = [-0.46, 0, 0.46] as const;

/**
 * Hand-inked 3-tone beveled forged-iron anvil with specular face glint, rivets, and
 * downward tapered speedlines.
 */
export const drawAnvilSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const w = safePositiveDim(ent.w, r * 2.4, 8, 3600);
  const h = safePositiveDim(ent.h, r * 1.9, 8, 2400);
  const hw = w * 0.5;
  const hh = h * 0.5;

  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Crisp tapered falling speedlines above anvil
    ctx.fillStyle = 'rgba(255, 253, 245, 0.78)';
    for (let i = 0; i < ANVIL_SPEEDLINE_MULTS.length; i++) {
      const lx = hw * ANVIL_SPEEDLINE_MULTS[i]!;
      const len = 14 + ((time * 95 + i * 7) % 14);
      ctx.beginPath();
      ctx.moveTo(lx, -hh - 6 - len);
      ctx.lineTo(lx + 2.2, -hh - 6);
      ctx.lineTo(lx - 2.2, -hh - 6);
      ctx.closePath();
      ctx.fill();
    }

    // 1) Base forged iron body
    ctx.fillStyle = '#5F6675';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 1.1, -hh * 0.52);
    ctx.lineTo(-hw * 0.48, -hh);
    ctx.lineTo(hw * 0.96, -hh);
    ctx.lineTo(hw * 0.96, -hh * 0.28);
    ctx.lineTo(hw * 0.44, -hh * 0.06);
    ctx.lineTo(hw * 0.38, hh * 0.48);
    ctx.lineTo(hw * 0.88, hh * 0.72);
    ctx.lineTo(hw * 0.88, hh);
    ctx.lineTo(-hw * 0.82, hh);
    ctx.lineTo(-hw * 0.82, hh * 0.72);
    ctx.lineTo(-hw * 0.34, hh * 0.48);
    ctx.lineTo(-hw * 0.4, -hh * 0.14);
    ctx.closePath();
    ctx.fill();

    // 2) Deep forged shadow bevel along waist and underside
    ctx.fillStyle = '#383D47';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.36, -hh * 0.14);
    ctx.lineTo(hw * 0.94, -hh * 0.28);
    ctx.lineTo(hw * 0.44, -hh * 0.06);
    ctx.lineTo(hw * 0.38, hh * 0.48);
    ctx.lineTo(hw * 0.88, hh * 0.72);
    ctx.lineTo(hw * 0.88, hh);
    ctx.lineTo(-hw * 0.82, hh);
    ctx.lineTo(-hw * 0.82, hh * 0.72);
    ctx.lineTo(-hw * 0.34, hh * 0.48);
    ctx.closePath();
    ctx.fill();

    // 3) Bright machined steel top striking face & beveled horn highlight
    ctx.fillStyle = '#B8C2D0';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.98, -hh * 0.56);
    ctx.lineTo(-hw * 0.46, -hh + 1.5);
    ctx.lineTo(hw * 0.92, -hh + 1.5);
    ctx.lineTo(hw * 0.88, -hh * 0.68);
    ctx.lineTo(-hw * 0.5, -hh * 0.68);
    ctx.closePath();
    ctx.fill();

    // Crisp specular diagonal glint across striking table
    ctx.fillStyle = '#F8FAFC';
    ctx.beginPath();
    ctx.moveTo(-hw * 0.16, -hh + 2.5);
    ctx.lineTo(hw * 0.12, -hh + 2.5);
    ctx.lineTo(-hw * 0.04, -hh * 0.7);
    ctx.lineTo(-hw * 0.28, -hh * 0.7);
    ctx.closePath();
    ctx.fill();

    // Re-stroke bold outer warm-ink contour cleanly on top
    ctx.beginPath();
    ctx.moveTo(-hw * 1.1, -hh * 0.52);
    ctx.lineTo(-hw * 0.48, -hh);
    ctx.lineTo(hw * 0.96, -hh);
    ctx.lineTo(hw * 0.96, -hh * 0.28);
    ctx.lineTo(hw * 0.44, -hh * 0.06);
    ctx.lineTo(hw * 0.38, hh * 0.48);
    ctx.lineTo(hw * 0.88, hh * 0.72);
    ctx.lineTo(hw * 0.88, hh);
    ctx.lineTo(-hw * 0.82, hh);
    ctx.lineTo(-hw * 0.82, hh * 0.72);
    ctx.lineTo(-hw * 0.34, hh * 0.48);
    ctx.lineTo(-hw * 0.4, -hh * 0.14);
    ctx.closePath();
    ctx.stroke();

    // Inner bevel crease & stamped base rivets
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-hw * 0.42, -hh * 0.66);
    ctx.lineTo(hw * 0.92, -hh * 0.66);
    ctx.moveTo(-hw * 0.76, hh * 0.74);
    ctx.lineTo(hw * 0.82, hh * 0.74);
    ctx.stroke();

    ctx.fillStyle = '#9BA3B0';
    for (let i = 0; i < ANVIL_RIVET_MULTS.length; i++) {
      const rx = hw * ANVIL_RIVET_MULTS[i]!;
      ctx.fillRect(rx - 2, hh * 0.82, 4, 3.2);
    }
  } finally {
    ctx.restore();
  }
};

/**
 * Pure 2D orthographic side-view hand-inked vector-cel molten meteor boulder.
 */
export const drawMeteorSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const speed = Math.hypot(ent.vx, ent.vy);
  const ang = speed > 10 ? Math.atan2(ent.vy, ent.vx) : Math.atan2(ent.dirY ?? 1, ent.dirX ?? 0.35);

  ctx.save();
  try {
    ctx.rotate(ang);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    const flicker = Math.sin(time * 28) * 0.14;
    const tailLen = r * (2.8 + flicker);
    ctx.fillStyle = '#FF6A1A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(r * 0.28, -r * 0.92);
    ctx.quadraticCurveTo(-tailLen * 0.5, -r * 0.68, -tailLen, 0);
    ctx.quadraticCurveTo(-tailLen * 0.5, r * 0.68, r * 0.28, r * 0.92);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFC233';
    ctx.beginPath();
    ctx.moveTo(r * 0.2, -r * 0.5);
    ctx.quadraticCurveTo(-tailLen * 0.35, -r * 0.32, -tailLen * 0.66, 0);
    ctx.quadraticCurveTo(-tailLen * 0.35, r * 0.32, r * 0.2, r * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#575250';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(r * 1.04, -r * 0.14);
    ctx.lineTo(r * 0.64, -r * 0.86);
    ctx.lineTo(-r * 0.18, -r * 0.94);
    ctx.lineTo(-r * 0.9, -r * 0.46);
    ctx.lineTo(-r * 0.8, r * 0.5);
    ctx.lineTo(-r * 0.1, r * 0.92);
    ctx.lineTo(r * 0.72, r * 0.74);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#3B3736';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r * 1.04, -r * 0.14);
    ctx.lineTo(r * 0.72, r * 0.74);
    ctx.lineTo(-r * 0.1, r * 0.92);
    ctx.lineTo(-r * 0.8, r * 0.5);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(r * 1.04, -r * 0.14);
    ctx.lineTo(r * 0.64, -r * 0.86);
    ctx.lineTo(-r * 0.18, -r * 0.94);
    ctx.lineTo(-r * 0.9, -r * 0.46);
    ctx.lineTo(-r * 0.8, r * 0.5);
    ctx.lineTo(-r * 0.1, r * 0.92);
    ctx.lineTo(r * 0.72, r * 0.74);
    ctx.closePath();
    ctx.stroke();

    ctx.strokeStyle = '#FFC233';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(r * 0.52, -r * 0.34);
    ctx.lineTo(0, -r * 0.04);
    ctx.lineTo(r * 0.36, r * 0.36);
    ctx.moveTo(0, -r * 0.04);
    ctx.lineTo(-r * 0.46, r * 0.16);
    ctx.stroke();
  } finally {
    ctx.restore();
  }
};

export const drawMagmaGeyserSilhouette: EntitySilhouetteDrawer = (ctx, ent, r, time) => {
  const w = ent.w ?? Math.max(64, r * 2.6);
  const h = ent.h ?? Math.max(220, r * 7);
  const hw = w * 0.5;
  const hh = h * 0.5;

  ctx.save();
  try {
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    ctx.fillStyle = '#FF6A1A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;

    ctx.beginPath();
    ctx.moveTo(-hw * 0.82, hh);
    const steps = 6;
    for (let i = 1; i <= steps; i++) {
      const py = hh - (h * i) / steps;
      const wave = Math.sin(time * 18 + i * 1.3) * hw * 0.14;
      ctx.lineTo(-hw * (0.72 - i * 0.03) + wave, py);
    }
    ctx.quadraticCurveTo(0, -hh - 18, hw * 0.54, -hh);
    for (let i = steps - 1; i >= 0; i--) {
      const py = hh - (h * i) / steps;
      const wave = Math.cos(time * 17 + i * 1.4) * hw * 0.14;
      ctx.lineTo(hw * (0.72 - i * 0.03) + wave, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#FFC233';
    ctx.fillRect(-hw * 0.24, -hh + 12, hw * 0.48, h - 24);

    ctx.fillStyle = '#38343A';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-hw * 1.05, hh + 6);
    ctx.lineTo(-hw * 0.72, hh - 16);
    ctx.lineTo(hw * 0.72, hh - 16);
    ctx.lineTo(hw * 1.05, hh + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sharp rising cel diamond embers (no circular dots)
    ctx.fillStyle = '#FFE066';
    for (let i = 0; i < 4; i++) {
      const phase = (time * 2.4 + i * 0.27) % 1;
      const ex = Math.sin(time * 8 + i * 2) * hw * 0.5;
      const ey = hh - phase * h;
      ctx.beginPath();
      ctx.moveTo(ex, ey - 5.2);
      ctx.lineTo(ex + 3.2, ey);
      ctx.lineTo(ex, ey + 5.2);
      ctx.lineTo(ex - 3.2, ey);
      ctx.closePath();
      ctx.fill();
    }
  } finally {
    ctx.restore();
  }
};

/**
 * Pure 2D orthographic side-view hand-inked vector-cel spiked iron buzzsaw blade.
 */
export const drawHazardSawSilhouette: EntitySilhouetteDrawer = (ctx, _ent, r, time) => {
  const spin = time * 14;
  ctx.save();
  try {
    ctx.rotate(spin);

    const teeth = 12;
    ctx.fillStyle = '#B8C0CA';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i < teeth; i++) {
      const a0 = (i * Math.PI * 2) / teeth;
      const aTip = a0 + ((Math.PI * 2) / teeth) * 0.46;
      const aRoot = a0 + ((Math.PI * 2) / teeth) * 0.72;
      const ox = Math.cos(aTip) * r * 1.16;
      const oy = Math.sin(aTip) * r * 1.16;
      const rx = Math.cos(aRoot) * r * 0.78;
      const ry = Math.sin(aRoot) * r * 0.78;
      if (i === 0) ctx.moveTo(Math.cos(a0) * r * 0.78, Math.sin(a0) * r * 0.78);
      ctx.lineTo(ox, oy);
      ctx.lineTo(rx, ry);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8993A0';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.fillStyle = CANVAS_VERMILION;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.44, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#31353E';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } finally {
    ctx.restore();
  }
};
