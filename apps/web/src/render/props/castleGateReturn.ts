import { BELT_GATE_REAR_JOIN_DEPTH, PROP_STATS, getBeltGateEdgeX } from '@monkeys-law/shared';
import { fillStrokeClosed, type BeltBiomeSpec } from '../arena/beltBiomePalettes.js';
import { CEL_INK } from '../arenaTheme.js';

function paintStoneWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  height: number,
  farWidth = 16,
  nearWidth = 16,
): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const roof0 = y0 - height;
  const roof1 = y1 - height;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0 - 5, y0 + 7);
  ctx.lineTo(x1 - 5, y1 + 7);
  ctx.lineTo(x1 + nearWidth + 2, y1 + 4);
  ctx.lineTo(x0 + farWidth + 2, y0 + 4);
  ctx.fillStyle = 'rgba(39,35,29,0.2)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(x0, roof0);
  ctx.lineTo(x1, roof1);
  ctx.lineTo(x1, y1);
  ctx.lineTo(x0, y0);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.8);
  ctx.beginPath();
  ctx.moveTo(x1, roof1);
  ctx.lineTo(x1 + nearWidth, roof1 - 7);
  ctx.lineTo(x1 + nearWidth, y1 - 8);
  ctx.lineTo(x1, y1);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.1);

  const courses = Math.ceil(height / 18);
  ctx.strokeStyle = 'rgba(48,46,41,0.48)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  for (let row = 0; row < courses; row++) {
    const top = (row / courses) * height;
    const bottom = ((row + 1) / courses) * height;
    if (row > 0) {
      ctx.moveTo(x0 + 1, roof0 + top);
      ctx.lineTo(x1 - 1, roof1 + top);
    }
    for (let i = 0; i < 4; i++) {
      const seam = (i + (row % 2 === 0 ? 0.32 : 0.78)) * 0.25;
      ctx.moveTo(x0 + dx * seam, roof0 + dy * seam + top);
      ctx.lineTo(x0 + dx * seam - 0.4, roof0 + dy * seam + bottom - 1.5);
    }
  }
  ctx.stroke();

  const cap = b.id === 'ramparts' ? '#63787D' : b.fg[1];
  ctx.beginPath();
  ctx.moveTo(x0 - 3, roof0 + 3);
  ctx.lineTo(x0 + farWidth - 3, roof0 - 9);
  ctx.lineTo(x1 + nearWidth + 3, roof1 - 9);
  ctx.lineTo(x1 + 1, roof1 + 3);
  fillStrokeClosed(ctx, cap, CEL_INK, 2.6);
  ctx.strokeStyle = b.wall[2];
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x0 + 7, roof0 - 2);
  ctx.lineTo(x1 + nearWidth - 6, roof1 - 2);
  for (let i = 1; i < 5; i++) {
    const t = i * 0.2;
    ctx.moveTo(x0 + dx * t, roof0 + dy * t + 2);
    ctx.lineTo(x0 + dx * t + farWidth + (nearWidth - farWidth) * t - 2, roof0 + dy * t - 7);
  }
  ctx.stroke();
}

const authoredGate = { x: 0, w: PROP_STATS.castle_gate.w };

export function paintCastleGateClosedReturn(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  rear: number,
  h: number,
): void {
  const join = -BELT_GATE_REAR_JOIN_DEPTH;
  if (rear >= join) return;
  const depthScale = PROP_STATS.castle_gate.h / h;
  const farLeft = getBeltGateEdgeX(authoredGate, rear, rear, -1);
  const farRight = getBeltGateEdgeX(authoredGate, rear, rear, 1);
  const nearLeft = getBeltGateEdgeX(authoredGate, rear, join, -1);
  const nearRight = getBeltGateEdgeX(authoredGate, rear, join, 1);
  paintStoneWall(
    ctx,
    b,
    farLeft,
    rear * depthScale,
    nearLeft,
    join * depthScale,
    62,
    farRight - farLeft,
    nearRight - nearLeft,
  );
}

export function paintCastleGateFrontWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  front: number,
): void {
  const curb = front + 7;
  paintStoneWall(ctx, b, 53, 34, -18, curb - 6, 74);

  ctx.beginPath();
  ctx.moveTo(-28, curb + 3);
  ctx.lineTo(-27, curb - 76);
  ctx.lineTo(1, curb - 76);
  ctx.lineTo(2, curb + 3);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.8);
  ctx.beginPath();
  ctx.moveTo(1, curb - 76);
  ctx.lineTo(13, curb - 83);
  ctx.lineTo(14, curb - 5);
  ctx.lineTo(2, curb + 3);
  fillStrokeClosed(ctx, b.wall[1], CEL_INK, 2.1);
  ctx.beginPath();
  ctx.moveTo(-32, curb - 1);
  ctx.lineTo(6, curb - 1);
  ctx.lineTo(8, curb + 7);
  ctx.lineTo(-34, curb + 7);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
  ctx.beginPath();
  ctx.moveTo(-31, curb - 73);
  ctx.lineTo(-17, curb - 86);
  ctx.lineTo(17, curb - 86);
  ctx.lineTo(6, curb - 73);
  fillStrokeClosed(ctx, b.curb[1], CEL_INK, 2.5);
  ctx.strokeStyle = 'rgba(48,46,41,0.48)';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  for (let i = 1; i <= 3; i++) {
    const y = curb - i * 18;
    ctx.moveTo(-27, y);
    ctx.lineTo(1, y);
    ctx.lineTo(12, y - 6);
  }
  ctx.stroke();
}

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
