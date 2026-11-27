/**
 * Special PvE & Easter-Egg backdrop/foreground auras for interactive destructible stage props.
 */

export function drawCorruptedPropAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const pulse = 0.55 + Math.sin(time * 8.5) * 0.45;
  const rx = w * 0.8 + pulse * 4;
  const ry = h * 0.68 + pulse * 4;
  ctx.save();
  ctx.globalAlpha = 0.14 + pulse * 0.12;
  ctx.fillStyle = '#9333EA';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.45 + pulse * 0.2;
  ctx.strokeStyle = '#C084FC';
  ctx.lineWidth = 2.2;
  ctx.setLineDash([7, 5]);
  ctx.lineDashOffset = -time * 28;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.94, ry * 0.94, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.restore();
}

export function drawGoldenPawShrineAura(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const pulse = 0.5 + Math.sin(time * 5.4) * 0.5;
  const r = Math.max(w, h) * 0.74;
  ctx.save();
  ctx.globalAlpha = 0.12 + pulse * 0.1;
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(0, 0, r + pulse * 3.5, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 0.52;
  ctx.strokeStyle = '#FEF08A';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.95, 0, Math.PI * 2);
  ctx.stroke();

  ctx.fillStyle = '#FEF08A';
  for (let i = 0; i < 2; i++) {
    const a = time * 2.4 + i * Math.PI;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * (r + 3), Math.sin(a) * (r * 0.68), 2.1, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawOracleMonolithRunes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
  foreground: boolean,
): void {
  const pulse = 0.55 + Math.sin(time * 4.4) * 0.4;
  ctx.save();
  if (!foreground) {
    ctx.globalAlpha = 0.12 + pulse * 0.08;
    ctx.fillStyle = '#22D3EE';
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.9, h * 0.72, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  ctx.globalAlpha = 0.5 + pulse * 0.2;
  ctx.fillStyle = '#A5F3FC';
  ctx.strokeStyle = '#06B6D4';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 3; i++) {
    const a = time * 1.9 + (i * Math.PI * 2) / 3;
    const rx = Math.cos(a) * (w * 0.7 + 7);
    const ry = -h * 0.25 + Math.sin(time * 2.8 + i * 1.5) * (h * 0.32);
    ctx.beginPath();
    ctx.moveTo(rx, ry - 4);
    ctx.lineTo(rx + 3, ry);
    ctx.lineTo(rx, ry + 4);
    ctx.lineTo(rx - 3, ry);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
}

export function drawArcadeResonanceRing(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  time: number,
): void {
  const pulse = 0.5 + Math.sin(time * 9.5) * 0.5;
  const r = Math.max(w, h) * 0.72;
  ctx.save();
  ctx.globalAlpha = 0.45 + pulse * 0.18;
  ctx.strokeStyle = '#22D3EE';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, r + pulse * 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
