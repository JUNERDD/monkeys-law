import type { PackedPlatform, PlatformMaterial } from '@monkeys-law/shared';
import { CANVAS_CARD_WHITE, CANVAS_VERMILION, CEL_INK } from '../arenaTheme.js';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawCompactHpBar, drawFractureCracks } from './platformCommon.js';

export function drawMovingPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(8, plat.h * 0.5);

  const flameH = 8 + Math.sin(time * 22) * 3;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  for (const offset of [-hw * 0.52, hw * 0.52]) {
    ctx.fillStyle = theme.movingGlow;
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(offset - 7, hh - 1);
    ctx.lineTo(offset + 7, hh - 1);
    ctx.lineTo(offset, hh + flameH);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = theme.movingBody;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, 8);
  ctx.fill();

  ctx.fillStyle = 'rgba(24, 20, 18, 0.16)';
  ctx.fillRect(-hw + 2, 0, plat.w - 4, hh - 1);

  ctx.fillStyle = theme.movingGlow;
  ctx.beginPath();
  ctx.roundRect(-hw + 4, -hh + 2, plat.w - 8, 4, 2.5);
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, 8);
  ctx.stroke();
  ctx.restore();
}

export function drawConveyorPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(9, plat.h * 0.5);
  const speed = plat.conveyorSpeed ?? 120;
  const dir = speed >= 0 ? 1 : -1;

  ctx.fillStyle = theme.conveyorDeck;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, hh);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-hw + 4, -hh + 2, plat.w - 8, hh * 2 - 4, Math.max(4, hh - 2));
  ctx.clip();

  const spacing = 26;
  const shift = (((time * speed * 0.75) % spacing) + spacing) % spacing;
  ctx.strokeStyle = theme.conveyorArrow;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (let x = -hw - spacing + shift; x <= hw + spacing; x += spacing) {
    ctx.beginPath();
    ctx.moveTo(x - dir * 5, -hh * 0.45);
    ctx.lineTo(x + dir * 4, 0);
    ctx.lineTo(x - dir * 5, hh * 0.45);
    ctx.stroke();
  }
  ctx.restore();

  for (const rx of [-hw + hh, hw - hh]) {
    ctx.fillStyle = '#8F96A3';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(rx, 0, Math.max(4, hh * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, hh);
  ctx.stroke();
}

export function drawCrumblingPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  material: PlatformMaterial,
  theme: MapVisualTheme,
  damageRatio: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(8, plat.h * 0.5);

  ctx.fillStyle = plat.state === 'cracked' ? '#8C4C32' : theme.crumblingDeck;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, 6);
  ctx.fill();

  ctx.fillStyle = 'rgba(24, 20, 18, 0.18)';
  ctx.fillRect(-hw + 2, 0, plat.w - 4, hh - 1);

  if (plat.state === 'cracked' || damageRatio > 0.2) {
    drawFractureCracks(
      ctx,
      plat.w,
      hh * 2,
      Math.max(0.6, damageRatio),
      material === 'glass' || material === 'crystal',
    );
  } else {
    ctx.strokeStyle = 'rgba(24, 20, 18, 0.42)';
    ctx.lineWidth = 1.6;
    for (let x = -hw + 18; x < hw - 10; x += 20) {
      ctx.beginPath();
      ctx.moveTo(x, -hh + 3);
      ctx.lineTo(x, hh - 3);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh, plat.w, hh * 2, 6);
  ctx.stroke();

  if (plat.hp !== undefined && plat.maxHp !== undefined && plat.hp < plat.maxHp) {
    drawCompactHpBar(ctx, plat.w, hh * 2, plat.hp / plat.maxHp);
  }
}

export function drawSpringPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
): void {
  const hw = plat.w * 0.5;
  const hh = Math.max(9, plat.h * 0.5);
  const isActive = plat.state === 'active';
  const bounceLift = isActive ? -6 : Math.sin(time * 4) * 1.2;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(-hw * 0.55, hh);
  ctx.lineTo(hw * 0.55, hh * 0.35);
  ctx.lineTo(-hw * 0.55, -hh * 0.15 + bounceLift * 0.5);
  ctx.lineTo(hw * 0.55, -hh * 0.6 + bounceLift);
  ctx.stroke();
  ctx.strokeStyle = '#B8C0CC';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  ctx.fillStyle = '#4A4E59';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.roundRect(-hw * 0.85, hh - 6, plat.w * 0.85, 7, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isActive ? '#E8B838' : theme.springCap;
  ctx.beginPath();
  ctx.roundRect(-hw, -hh + bounceLift, plat.w, 10, 5);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#FFFDF5';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-8, -hh + bounceLift + 6.5);
  ctx.lineTo(0, -hh + bounceLift + 2.5);
  ctx.lineTo(8, -hh + bounceLift + 6.5);
  ctx.stroke();
  ctx.restore();
}

export function drawBumperPlatform(
  ctx: CanvasRenderingContext2D,
  plat: PackedPlatform,
  theme: MapVisualTheme,
  time: number,
): void {
  const r = Math.max(14, Math.min(plat.w, plat.h) * 0.5);
  const isActive = plat.state === 'active';
  const pulse = isActive ? 1.14 : 1 + Math.sin(time * 6) * 0.03;

  ctx.save();
  ctx.scale(pulse, pulse);

  ctx.fillStyle = isActive ? '#F0C442' : theme.bumperRing;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = CANVAS_CARD_WHITE;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = isActive ? '#55B9D6' : CANVAS_VERMILION;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.beginPath();
  ctx.arc(-r * 0.14, -r * 0.14, r * 0.12, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
