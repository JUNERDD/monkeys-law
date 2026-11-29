import { fillStrokeClosed, type BeltBiomeSpec } from '../arena/beltBiomePalettes.js';
import { CEL_INK } from '../arenaTheme.js';

/** Two open bays carry the wall-walk from the distant curtain into the near portal's springer. */
export function paintCastleGateReturn(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  dock: number,
): void {
  const far = -68 - Math.min(108, Math.max(24, (-dock - 25) * 0.92));
  const span = -46 - far;
  const x = (t: number) => far + span * t;
  const foot = (t: number) => dock + 7 + (-33 - dock - 7) * t;
  const roof = (t: number) => dock - 70 + (-143 - dock + 70) * t;
  const bays = span > 94 ? 2 : 1;
  ctx.beginPath();
  ctx.moveTo(x(0), roof(0));
  ctx.lineTo(x(1), roof(1));
  ctx.lineTo(x(1), foot(1));
  for (let i = bays - 1; i >= 0; i--) {
    const left = (i + 0.13) / bays,
      right = (i + 0.83) / bays,
      mid = (left + right) / 2;
    ctx.lineTo(x(right), foot(right));
    ctx.lineTo(x(right), foot(right) - 36);
    ctx.bezierCurveTo(
      x(right),
      roof(right) + 17,
      x(mid) + 4,
      roof(mid) + 12,
      x(mid),
      roof(mid) + 13,
    );
    ctx.bezierCurveTo(
      x(left) + 4,
      roof(left) + 13,
      x(left),
      roof(left) + 29,
      x(left),
      foot(left) - 32,
    );
    ctx.lineTo(x(left), foot(left));
  }
  ctx.lineTo(x(0), foot(0));
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.5);

  for (let i = 0; i < bays; i++) {
    const left = (i + 0.13) / bays,
      right = (i + 0.83) / bays,
      mid = (left + right) / 2;
    ctx.beginPath();
    ctx.moveTo(x(left), foot(left));
    ctx.lineTo(x(left), foot(left) - 32);
    ctx.bezierCurveTo(x(left), roof(left) + 26, x(mid) - 4, roof(mid) + 12, x(mid), roof(mid) + 13);
    ctx.bezierCurveTo(
      x(right) - 2,
      roof(right) + 17,
      x(right),
      roof(right) + 31,
      x(right),
      foot(right) - 36,
    );
    ctx.lineTo(x(right) + 1, foot(right) + 1);
    ctx.lineTo(x(right) - 3, foot(right) + 2);
    ctx.lineTo(x(right) - 3, foot(right) - 35);
    ctx.bezierCurveTo(
      x(right) - 4,
      roof(right) + 27,
      x(mid) + 3,
      roof(mid) + 17,
      x(mid) - 2,
      roof(mid) + 18,
    );
    ctx.bezierCurveTo(
      x(left) + 3,
      roof(left) + 21,
      x(left) + 4,
      roof(left) + 32,
      x(left) + 4,
      foot(left) - 30,
    );
    ctx.lineTo(x(left) + 4, foot(left) + 2);
    fillStrokeClosed(ctx, b.wall[1], 'rgba(38,36,32,0.70)', 1.15);
    // Short spring blocks and broken mortar pick out the load-bearing piers.
    ctx.strokeStyle = 'rgba(61,57,50,0.68)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (const t of [left, right]) {
      const edge = t === left ? -6 : 6;
      ctx.moveTo(x(t) + edge, foot(t) - 34);
      ctx.lineTo(x(t), foot(t) - 32);
      ctx.moveTo(x(t) + edge + 1, foot(t) - 16);
      ctx.lineTo(x(t), foot(t) - 14);
    }
    ctx.moveTo(x(mid) - 3, roof(mid) + 3);
    ctx.lineTo(x(mid) - 1, roof(mid) + 11);
    ctx.stroke();
  }

  // A shallow slate coping shows the roof thickness against the existing ramparts.
  ctx.beginPath();
  ctx.moveTo(x(0) - 3, roof(0) - 3);
  ctx.lineTo(x(0) + 8, roof(0) - 10);
  ctx.lineTo(x(1) + 9, roof(1) - 9);
  ctx.lineTo(x(1) + 5, roof(1) + 1);
  ctx.lineTo(x(1) - 2, roof(1) + 6);
  ctx.lineTo(x(0) - 3, roof(0) + 4);
  fillStrokeClosed(ctx, b.id === 'ramparts' ? '#66787B' : b.fg[1], CEL_INK, 2);
  ctx.beginPath();
  ctx.moveTo(x(0) + 2, roof(0) - 3);
  ctx.lineTo(x(1) + 6, roof(1) - 4);
  ctx.strokeStyle = b.id === 'ramparts' ? '#A0A599' : b.wall[2];
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(34,41,42,0.65)';
  ctx.lineWidth = 1.15;
  ctx.beginPath();
  for (let i = 1; i < 8; i++) {
    const t = i / 8;
    ctx.moveTo(x(t) + 6, roof(t) - 7);
    ctx.lineTo(x(t), roof(t) - 2);
    ctx.lineTo(x(t), roof(t) + 2);
  }
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x(0) - 2, foot(0) - 7);
  ctx.lineTo(x(0) + 8, foot(0) - 4);
  ctx.lineTo(x(0) + 8, foot(0) + 2);
  ctx.lineTo(x(0) - 3, foot(0));
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 1.6);
}
