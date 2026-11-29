import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';

export function fixtureLine(
  ctx: CanvasRenderingContext2D,
  color: string,
  width: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}

export function stoneFoot(ctx: CanvasRenderingContext2D, half: number, b: BeltBiomeSpec): void {
  ctx.beginPath();
  ctx.moveTo(-half, 0);
  ctx.lineTo(-half + 2, -6);
  ctx.lineTo(-half + 6, -9);
  ctx.lineTo(half - 3, -8);
  ctx.lineTo(half, -3);
  ctx.lineTo(half - 1, 1);
  fillStrokeClosed(ctx, b.curb[0], CEL_INK, 2.4);
  ctx.beginPath();
  ctx.moveTo(half * 0.4, -6);
  ctx.lineTo(half - 3, -8);
  ctx.lineTo(half - 1, -3);
  ctx.lineTo(half - 2, 0);
  ctx.lineTo(half * 0.25, 0);
  fillStrokeClosed(ctx, b.curb[1]);
  fixtureLine(ctx, b.wall[2], 1.4, -half + 4, -5, -half * 0.4, -6);
}

/** The near lip sits in front of the coal bed; its inner edge is the live flame's baseline. */
export function coalBowl(
  ctx: CanvasRenderingContext2D,
  mouthY: number,
  half: number,
  depth: number,
  metal: string,
  rim: string,
): void {
  ctx.beginPath();
  ctx.moveTo(-half, mouthY);
  ctx.quadraticCurveTo(-half + 1, mouthY + depth * 0.62, -4, mouthY + depth);
  ctx.quadraticCurveTo(half * 0.7, mouthY + depth + 1, half, mouthY);
  fillStrokeClosed(ctx, metal, CEL_INK, 2.5);
  ctx.beginPath();
  ctx.moveTo(-half + 2, mouthY + 2);
  ctx.quadraticCurveTo(-half * 0.5, mouthY + depth - 0.7, -3, mouthY + depth - 1);
  ctx.lineTo(1, mouthY + depth - 1);
  ctx.quadraticCurveTo(-half * 0.38, mouthY + depth * 0.65, -half * 0.66, mouthY + 2);
  fillStrokeClosed(ctx, rim);
  ctx.beginPath();
  ctx.ellipse(0, mouthY, half, 3.1, 0, 0, Math.PI * 2);
  fillStrokeClosed(ctx, '#3B2925', CEL_INK, 1.7);
  fixtureLine(ctx, '#81513A', 2.3, -half * 0.68, mouthY - 0.5, -2, mouthY - 2);
  fixtureLine(ctx, '#B86A41', 1.4, 2, mouthY - 0.7, half * 0.66, mouthY - 0.1);
  ctx.beginPath();
  ctx.moveTo(-half + 1, mouthY + 0.6);
  ctx.quadraticCurveTo(-half * 0.45, mouthY + 4.2, half - 1, mouthY + 1);
  ctx.strokeStyle = rim;
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

/** A sealed pane narrows towards the wick cup. The colour stays inside the frame. */
export function lampGlass(
  ctx: CanvasRenderingContext2D,
  x: number,
  wickY: number,
  half: number,
  height: number,
  glass: string,
  shade: string,
  frame: string,
): void {
  const top = wickY - height;
  ctx.beginPath();
  ctx.moveTo(x - half, top);
  ctx.lineTo(x + half, top);
  ctx.lineTo(x + half - 1.5, wickY + 2);
  ctx.lineTo(x + half - 4, wickY + 4);
  ctx.lineTo(x - half + 3, wickY + 4);
  ctx.lineTo(x - half + 1, wickY + 2);
  fillStrokeClosed(ctx, glass, CEL_INK, 2);
  ctx.beginPath();
  ctx.moveTo(x - half + 1, top + 1);
  ctx.lineTo(x - half * 0.4, top + 1);
  ctx.lineTo(x - half * 0.32, wickY + 2.5);
  ctx.lineTo(x - half + 2, wickY + 1);
  fillStrokeClosed(ctx, shade);
  fixtureLine(ctx, frame, 1.4, x - half * 0.43, top, x - half * 0.32, wickY + 2);
  fixtureLine(ctx, frame, 2.1, x - half + 2, wickY + 3, x + half - 2, wickY + 3);
  fixtureLine(ctx, CEL_INK, 2.8, x - 1.4, wickY + 1.2, x + 1.6, wickY + 1.2);
}
