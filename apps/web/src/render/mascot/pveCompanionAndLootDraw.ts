import { PVE_MOUNT_BY_ID } from '@monkeys-law/shared';
import type { PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE } from './celArtStyle.js';

export { drawHeroCompanion } from './pveCompanionDraw.js';
export { drawPveLootEntity } from './pveLootDraw.js';

/**
 * Draws the golden Titan Mode cel aura and/or Armored Battle Mount underneath a PvE hero
 * in pure `2.6px #181412`-inked flat 2-tone cel vectors (zero `vfx-atlas` stamps).
 */
export function drawHeroMountAndTitanAura(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  visualR: number,
  time: number,
  zOff = 0,
): void {
  const renderY = p.y + zOff;
  if ((p.titanTicks ?? 0) > 0) {
    const pulse = 0.88 + Math.sin(time * 18) * 0.12;
    const auraR = visualR * 1.42 * pulse;
    ctx.save();
    ctx.translate(p.x, renderY);
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 0.84;
    ctx.strokeStyle = '#FFE14D';
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 + time * 4.5;
      const rOuter = auraR * (i % 2 === 0 ? 1.16 : 0.9);
      const fx = Math.cos(a) * rOuter;
      const fy = Math.sin(a) * rOuter - 4;
      if (i === 0) ctx.moveTo(fx, fy);
      else ctx.lineTo(fx, fy);
    }
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }

  if (!p.mountKind) return;
  const mount = PVE_MOUNT_BY_ID[p.mountKind];
  const gallopY = Math.abs(Math.sin(time * 16 + p.x * 0.04)) * 3.5;
  const mw = visualR * 2.5;
  const mh = visualR * 1.65;
  const legSwing = Math.sin(time * 18) * 5;

  ctx.save();
  ctx.translate(p.x, renderY + visualR * 0.5 - gallopY);
  ctx.scale(p.facing, 1);

  ctx.fillStyle = '#2B2420';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-mw * 0.3 + legSwing, mh * 0.16, 8, 13, 3);
  ctx.roundRect(mw * 0.14 - legSwing, mh * 0.16, 8, 13, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = mount.primaryColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, mw * 0.44, mh * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(24, 20, 18, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0, mh * 0.08, mw * 0.41, mh * 0.28, 0, 0.15, Math.PI - 0.15);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(0, 0, mw * 0.44, mh * 0.36, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = mount.accentColor;
  ctx.beginPath();
  ctx.ellipse(-mw * 0.04, -mh * 0.16, mw * 0.24, mh * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (p.mountKind === 'war_boar' || p.mountKind === 'frost_yak') {
    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(mw * 0.32, mh * 0.06);
    ctx.quadraticCurveTo(mw * 0.56, mh * 0.04, mw * 0.54, -mh * 0.24);
    ctx.quadraticCurveTo(mw * 0.44, -mh * 0.04, mw * 0.26, -mh * 0.02);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (p.mountKind === 'ram_beetle') {
    ctx.fillStyle = mount.accentColor;
    ctx.beginPath();
    ctx.moveTo(mw * 0.34, -mh * 0.02);
    ctx.quadraticCurveTo(mw * 0.62, -mh * 0.08, mw * 0.54, -mh * 0.42);
    ctx.lineTo(mw * 0.4, -mh * 0.22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#FFE14D';
    ctx.beginPath();
    ctx.moveTo(mw * 0.36, -mh * 0.14);
    ctx.lineTo(mw * 0.62, -mh * 0.04);
    ctx.lineTo(mw * 0.36, mh * 0.06);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.beginPath();
  ctx.arc(mw * 0.24, -mh * 0.1, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.arc(mw * 0.26, -mh * 0.1, 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
