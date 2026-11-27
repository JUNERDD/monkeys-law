import { CEL_INK, drawCartoonXEyes, drawChunkyTunic, getContourWidth } from './celArtStyle.js';

export function drawPointyHoodGoblin(
  ctx: CanvasRenderingContext2D,
  r: number,
  headY: number,
  deadEyes: boolean,
): void {
  const inkW = getContourWidth(r);
  drawChunkyTunic(ctx, r, '#4D7C0F', '#365314', '#292524', '#EF4444', 0.92);

  // Pointy goblin ear
  ctx.fillStyle = '#84CC16';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  ctx.moveTo(-r * 0.48, headY - r * 0.08);
  ctx.lineTo(-r * 1.02, headY - r * 0.28);
  ctx.lineTo(-r * 0.46, headY + r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const hr = r * 0.58;
  ctx.fillStyle = '#84CC16';
  ctx.beginPath();
  ctx.arc(0, headY, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#65A30D';
  ctx.beginPath();
  ctx.arc(0, headY, hr * 0.94, Math.PI * 0.6, Math.PI * 1.5);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.arc(0, headY, hr, 0, Math.PI * 2);
  ctx.stroke();

  // Slouchy pointed crimson hood
  ctx.fillStyle = '#DC2626';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.95, headY - hr * 0.18);
  ctx.quadraticCurveTo(-hr * 1.15, headY - hr * 1.35, -hr * 0.12, headY - hr * 1.48);
  ctx.quadraticCurveTo(hr * 0.58, headY - hr * 1.18, hr * 0.96, headY - hr * 0.24);
  ctx.quadraticCurveTo(0, headY - hr * 0.46, -hr * 0.95, headY - hr * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (deadEyes) {
    drawCartoonXEyes(ctx, hr * 0.08, hr * 0.56, headY + hr * 0.04, hr * 0.2);
  } else {
    for (const ex of [hr * 0.08, hr * 0.56]) {
      ctx.fillStyle = '#FEF08A';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, headY + hr * 0.04, hr * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(ex + hr * 0.05, headY + hr * 0.04, hr * 0.09, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

export function drawTatteredNecromancer(
  ctx: CanvasRenderingContext2D,
  r: number,
  headY: number,
  deadEyes: boolean,
  time: number,
): void {
  const inkW = getContourWidth(r);
  const sway = Math.sin(time * 6) * r * 0.08;

  ctx.fillStyle = '#4C1D95';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.beginPath();
  ctx.moveTo(-r * 0.58, r * 0.14);
  ctx.lineTo(r * 0.56, r * 0.14);
  ctx.lineTo(r * 0.72 + sway, r * 0.92);
  ctx.lineTo(r * 0.32, r * 0.76);
  ctx.lineTo(0, r * 0.94);
  ctx.lineTo(-r * 0.34, r * 0.76);
  ctx.lineTo(-r * 0.72 + sway, r * 0.92);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const hr = r * 0.62;
  ctx.fillStyle = '#581C87';
  ctx.beginPath();
  ctx.moveTo(-hr * 0.98, headY + hr * 0.56);
  ctx.quadraticCurveTo(-hr * 1.12, headY - hr * 0.68, -hr * 0.12, headY - hr * 1.32);
  ctx.quadraticCurveTo(hr * 0.84, headY - hr * 0.82, hr * 0.92, headY + hr * 0.52);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = CEL_INK;
  ctx.beginPath();
  ctx.ellipse(hr * 0.24, headY + hr * 0.06, hr * 0.54, hr * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  if (deadEyes) {
    drawCartoonXEyes(ctx, hr * 0.04, hr * 0.52, headY + hr * 0.02, hr * 0.18);
  } else {
    ctx.fillStyle = '#A3E635';
    ctx.beginPath();
    ctx.ellipse(hr * 0.06, headY + hr * 0.02, hr * 0.16, hr * 0.11, 0.25, 0, Math.PI * 2);
    ctx.ellipse(hr * 0.5, headY + hr * 0.02, hr * 0.16, hr * 0.11, -0.25, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawForestStalkerOrFrostSentinel(
  ctx: CanvasRenderingContext2D,
  kind: 'vine_stalker' | 'frost_sentinel',
  r: number,
  headY: number,
  deadEyes: boolean,
): void {
  const inkW = getContourWidth(r);
  const isFrost = kind === 'frost_sentinel';

  drawChunkyTunic(
    ctx,
    r,
    isFrost ? '#0284C7' : '#15803D',
    isFrost ? '#0369A1' : '#14532D',
    isFrost ? '#0C4A6E' : '#451A03',
    isFrost ? '#BAE6FD' : '#A3E635',
    isFrost ? 1.06 : 0.94,
  );

  ctx.fillStyle = isFrost ? '#BAE6FD' : '#4ADE80';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.85;
  ctx.beginPath();
  if (isFrost) {
    ctx.moveTo(-r * 0.45, headY - r * 0.36);
    ctx.lineTo(-r * 0.34, headY - r * 0.96);
    ctx.lineTo(0, headY - r * 0.54);
    ctx.lineTo(r * 0.18, headY - r * 1.06);
    ctx.lineTo(r * 0.46, headY - r * 0.38);
  } else {
    ctx.moveTo(-r * 0.36, headY - r * 0.38);
    ctx.quadraticCurveTo(-r * 0.72, headY - r * 1.02, -r * 0.12, headY - r * 0.76);
    ctx.quadraticCurveTo(r * 0.48, headY - r * 1.12, r * 0.54, headY - r * 0.44);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const hr = r * 0.6;
  ctx.fillStyle = isFrost ? '#0EA5E9' : '#166534';
  ctx.beginPath();
  ctx.roundRect(-hr * 0.92, headY - hr * 0.82, hr * 1.9, hr * 1.66, isFrost ? r * 0.18 : hr * 0.46);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.stroke();

  if (deadEyes) {
    drawCartoonXEyes(ctx, hr * 0.08, hr * 0.56, headY, hr * 0.2);
  } else if (isFrost) {
    ctx.fillStyle = '#E0F2FE';
    ctx.fillRect(-hr * 0.04, headY - hr * 0.16, hr * 0.92, hr * 0.32);
    ctx.strokeRect(-hr * 0.04, headY - hr * 0.16, hr * 0.92, hr * 0.32);
  } else {
    ctx.fillStyle = '#A3E635';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(hr * 0.08, headY, hr * 0.18, hr * 0.13, 0.2, 0, Math.PI * 2);
    ctx.ellipse(hr * 0.56, headY, hr * 0.18, hr * 0.13, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

export function drawMimicOrCourier(
  ctx: CanvasRenderingContext2D,
  kind: 'treasure_mimic' | 'peach_courier',
  r: number,
  headY: number,
  deadEyes: boolean,
  time: number,
): void {
  const inkW = getContourWidth(r);
  if (kind === 'treasure_mimic') {
    const chomp = Math.abs(Math.sin(time * 9)) * r * 0.24;
    ctx.fillStyle = '#92400E';
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = inkW;
    ctx.beginPath();
    ctx.roundRect(-r * 0.88, -r * 0.36, r * 1.76, r * 1.18, 6);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#B45309';
    ctx.beginPath();
    ctx.roundRect(-r * 0.9, -r * 0.88 - chomp, r * 1.8, r * 0.54, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#EAB308';
    ctx.fillRect(-r * 0.88, -r * 0.04, r * 1.76, r * 0.2);
    ctx.strokeRect(-r * 0.88, -r * 0.04, r * 1.76, r * 0.2);

    ctx.fillStyle = '#FFFDF5';
    ctx.beginPath();
    ctx.moveTo(-r * 0.58, -r * 0.34);
    ctx.lineTo(-r * 0.34, -r * 0.08);
    ctx.lineTo(-r * 0.1, -r * 0.34);
    ctx.lineTo(r * 0.16, -r * 0.08);
    ctx.lineTo(r * 0.42, -r * 0.34);
    ctx.lineTo(r * 0.64, -r * 0.08);
    ctx.lineTo(r * 0.78, -r * 0.34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (deadEyes) {
      drawCartoonXEyes(ctx, -r * 0.1, r * 0.42, -r * 0.6 - chomp, r * 0.16);
    } else {
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, -r * 0.62 - chomp, r * 0.16, 0, Math.PI * 2);
      ctx.arc(r * 0.44, -r * 0.62 - chomp, r * 0.16, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    return;
  }

  // Timid Peach Courier with mail satchel & cap
  ctx.fillStyle = '#A16207';
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW * 0.9;
  ctx.beginPath();
  ctx.roundRect(-r * 1.02, -r * 0.1, r * 0.66, r * 0.68, 5);
  ctx.fill();
  ctx.stroke();

  drawChunkyTunic(ctx, r, '#E11D48', '#9F1239', '#78350F', '#FDE047', 0.9);
  const hr = r * 0.6;
  ctx.fillStyle = '#FB7185';
  ctx.beginPath();
  ctx.arc(0, headY, hr, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = inkW;
  ctx.stroke();

  ctx.fillStyle = '#2563EB';
  ctx.beginPath();
  ctx.arc(0, headY - hr * 0.48, hr * 0.76, Math.PI, 0);
  ctx.lineTo(hr * 1.05, headY - hr * 0.44);
  ctx.lineTo(-hr * 0.76, headY - hr * 0.44);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (deadEyes) {
    drawCartoonXEyes(ctx, hr * 0.08, hr * 0.52, headY + hr * 0.06, hr * 0.18);
  } else {
    for (const ex of [hr * 0.08, hr * 0.52]) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ex, headY + hr * 0.06, hr * 0.21, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.arc(ex + hr * 0.05, headY + hr * 0.06, hr * 0.08, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
