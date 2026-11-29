// The two flanks share samples. Each curve uses at most five quadratic spans.
const leftX = new Float64Array(11);
const rightX = new Float64Array(11);
const sampleY = new Float64Array(11);

function traceMeltStream(
  ctx: CanvasRenderingContext2D,
  hw: number,
  height: number,
  side: number,
  phase: number,
  width: number,
  from: number,
  to: number,
  steps: 3 | 4 | 5,
): void {
  const n = steps * 2;
  for (let i = 0; i <= n; i++) {
    const along = i / n;
    const t = from + (to - from) * along;
    const eddy = Math.sin(phase - t * 14 + side) + 0.32 * Math.sin(phase * 1.7 - t * 27);
    const x = hw * (side * (0.18 + 0.36 * t) + eddy * (0.08 + 0.22 * t));
    // Free melt pinches to a tip at either side of a break; only the vent has a broad base.
    const neck = Math.min(1, from === 0 ? 1 : along * 5, (1 - along) * 4);
    const w = width * neck * (1 - t) * (0.64 + 0.24 * Math.sin(phase - t * 15));
    leftX[i] = x - w;
    rightX[i] = x + w;
    sampleY[i] = -height * t;
  }
  ctx.beginPath();
  ctx.moveTo(leftX[0]!, sampleY[0]!);
  for (let i = 2; i <= n; i += 2) {
    ctx.quadraticCurveTo(leftX[i - 1]!, sampleY[i - 1]!, leftX[i]!, sampleY[i]!);
  }
  ctx.lineTo(rightX[n]!, sampleY[n]!);
  for (let i = n - 2; i >= 0; i -= 2) {
    ctx.quadraticCurveTo(rightX[i + 1]!, sampleY[i + 1]!, rightX[i]!, sampleY[i]!);
  }
  ctx.closePath();
}

/** Melt is continuous only close to its vent. Higher up, the flow necks and sheds separate clots. */
export function drawMagmaJet(
  ctx: CanvasRenderingContext2D,
  hw: number,
  height: number,
  phase: number,
  alpha: number,
): void {
  ctx.strokeStyle = '#744336';
  ctx.lineWidth = 1.7;
  for (let i = 0; i < 3; i++) {
    const side = i - 1;
    const pulse = phase + i * 2.3;
    const h = height * (i === 1 ? 1 : 0.51 + 0.2 * Math.sin(pulse * 0.42));
    const w = hw * (i === 1 ? 0.32 : 0.25);
    const breakAt = 0.49 + 0.1 * Math.sin(pulse);
    ctx.globalAlpha = alpha * (i === 1 ? 0.95 : 0.82);
    ctx.fillStyle = i === 1 ? '#EF8A48' : '#C06444';
    traceMeltStream(ctx, hw, h, side, pulse, w, 0, breakAt, 4);
    ctx.fill();
    ctx.stroke();
    traceMeltStream(ctx, hw, h, side, pulse, w, breakAt + 0.042, 1, 5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i === 1 ? '#FFE2A0' : '#F6AE63';
    traceMeltStream(ctx, hw, h, side, pulse, w * 0.27, 0.02, breakAt * 0.82, 3);
    ctx.fill();
  }

  // Molten fragments peel off with the jet and cool as their vertical speed falls.
  for (let i = 0; i < 12; i++) {
    const clock = phase * 0.105 + i * 0.618;
    const t = clock - Math.floor(clock);
    const side = i % 2 === 0 ? -1 : 1;
    const x = side * hw * (0.22 + t * (0.41 + (i % 3) * 0.13));
    const y = -height * (2 * t - t * t) * (0.36 + (i % 4) * 0.2);
    const r = Math.min(hw * 0.15, 8) * (0.53 + 0.18 * (i % 3)) * (1.04 - t * 0.35);
    const stretch = r * (1.52 + (1 - t) * 1.7);
    ctx.globalAlpha = alpha * Math.min(1, t * 12, (1 - t) * 6);
    ctx.fillStyle = t > 0.74 ? '#86564A' : '#DF7848';
    ctx.beginPath();
    ctx.moveTo(x, y - stretch);
    ctx.bezierCurveTo(
      x + r * 1.3,
      y - r,
      x + r,
      y + r * 0.8,
      x - side * r * 0.5,
      y + stretch * 0.9,
    );
    ctx.quadraticCurveTo(x - r * 1.48, y, x, y - stretch);
    ctx.fill();
    if (i % 3 !== 0 && t < 0.78) {
      ctx.fillStyle = '#FFE1A0';
      ctx.beginPath();
      ctx.moveTo(x - r * 0.12, y - stretch * 0.62);
      ctx.quadraticCurveTo(x + r * 0.57, y, x - r * 0.32, y + r);
      ctx.quadraticCurveTo(x - r * 0.09, y, x - r * 0.12, y - stretch * 0.62);
      ctx.fill();
    }
  }

  // The low splash is wider than its jets and exposes the rock between them.
  const h = Math.min(height * 0.08, hw * 0.62);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#B95C3E';
  ctx.beginPath();
  ctx.moveTo(-hw * 0.94, 0);
  ctx.quadraticCurveTo(-hw * 0.48, -h * 0.2, -hw * 0.65, -h * 0.83);
  ctx.quadraticCurveTo(-hw * 0.3, -h * 0.58, -hw * 0.32, -h * 0.21);
  ctx.quadraticCurveTo(-hw * 0.06, -h * 1.18, hw * 0.08, -h);
  ctx.quadraticCurveTo(hw * 0.05, -h * 0.41, hw * 0.38, -h * 0.33);
  ctx.quadraticCurveTo(hw * 0.64, -h * 0.6, hw * 0.66, -h * 0.98);
  ctx.quadraticCurveTo(hw * 0.91, -h * 0.53, hw * 0.57, -h * 0.12);
  ctx.lineTo(hw * 0.97, 0);
  ctx.closePath();
  ctx.fill();
}
