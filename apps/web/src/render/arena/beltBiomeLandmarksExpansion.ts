import { CEL_INK } from '../arenaTheme.js';
import { fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { coalBowl, fixtureLine, lampGlass, stoneFoot } from './beltLandmarkFixtures.js';

function astralAltar(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 15, b);
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.lineTo(-6, -26);
  ctx.lineTo(-10, -34);
  ctx.lineTo(9, -34);
  ctx.lineTo(5, -26);
  ctx.lineTo(10, -7);
  fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.5);
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(2, -24);
  ctx.lineTo(0, -32);
  ctx.lineTo(8, -32);
  ctx.lineTo(4, -26);
  ctx.lineTo(8, -8);
  fillStrokeClosed(ctx, b.wall[1]);
  fixtureLine(ctx, b.accent[0], 3, -7.5, -32, 7, -32);
  ctx.beginPath();
  ctx.moveTo(-14, -40);
  ctx.quadraticCurveTo(-19, -45, -15, -51);
  ctx.quadraticCurveTo(-15, -46, -10, -44);
  ctx.lineTo(10, -44);
  ctx.quadraticCurveTo(15, -46, 16, -50);
  ctx.quadraticCurveTo(20, -42, 12, -38);
  fillStrokeClosed(ctx, b.accent[0], CEL_INK, 1.8);
  coalBowl(ctx, -44, 13.5, 10, b.wall[0], b.accent[0]);
}

function marketCenser(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 16, b);
  ctx.beginPath();
  ctx.moveTo(-10, -7);
  ctx.quadraticCurveTo(-6, -13, -8, -21);
  ctx.lineTo(-11, -26);
  ctx.lineTo(11, -26);
  ctx.quadraticCurveTo(5, -18, 10, -7);
  fillStrokeClosed(ctx, b.accent[0], CEL_INK, 2.4);
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.quadraticCurveTo(-3, -17, -6, -23);
  ctx.lineTo(-3, -23);
  ctx.quadraticCurveTo(0, -16, -3, -8);
  fillStrokeClosed(ctx, '#78A394');
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 11, -28);
    ctx.quadraticCurveTo(side * 24, -28, side * 20, -36);
    ctx.quadraticCurveTo(side * 18, -39, side * 16, -36);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 3.7;
    ctx.stroke();
    ctx.strokeStyle = '#AA7950';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  coalBowl(ctx, -38, 16, 12, '#996D48', '#D2A36B');
  fixtureLine(ctx, '#B58856', 2.2, -7.5, -23.5, 7, -23.5);
}

function shrineLamp(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 15, b);
  ctx.beginPath();
  ctx.moveTo(-7, -8);
  ctx.quadraticCurveTo(-2, -18, -7, -28);
  ctx.lineTo(-13, -32);
  ctx.lineTo(13, -32);
  ctx.lineTo(6, -27);
  ctx.quadraticCurveTo(2, -18, 7, -8);
  fillStrokeClosed(ctx, b.curb[0], CEL_INK, 2.4);
  fixtureLine(ctx, b.curb[1], 2.6, 2.5, -24, 2.1, -15);
  ctx.beginPath();
  ctx.moveTo(-12, -32);
  ctx.lineTo(-12, -50);
  ctx.lineTo(12, -50);
  ctx.lineTo(11, -32);
  fillStrokeClosed(ctx, b.curb[0], CEL_INK, 2.3);
  // The fire sits inside a carved arch. Its deeper jamb and warm lower sill take the light.
  ctx.beginPath();
  ctx.moveTo(-8, -34);
  ctx.lineTo(-8, -41);
  ctx.bezierCurveTo(-8, -49, 5.5, -49, 5.5, -42);
  ctx.lineTo(5.5, -34);
  fillStrokeClosed(ctx, '#695442', '#49453A', 1.7);
  fixtureLine(ctx, '#B18D5E', 1.4, -6, -33.6, 4.6, -33.6);
  fixtureLine(ctx, CEL_INK, 2, -2.5, -35, 0.5, -35);
  ctx.beginPath();
  ctx.moveTo(-20, -48);
  ctx.quadraticCurveTo(-15, -49, -11, -54);
  ctx.quadraticCurveTo(-3, -56, -1, -61);
  ctx.quadraticCurveTo(5, -55, 11, -54);
  ctx.quadraticCurveTo(13, -50, 19, -49);
  ctx.quadraticCurveTo(12, -45, 6, -48);
  ctx.lineTo(-13, -47);
  fillStrokeClosed(ctx, b.curb[1], CEL_INK, 2.3);
  fixtureLine(ctx, b.tuft[0], 2.1, -14, -49.8, -9, -51.8);
}

function harborLamp(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 16, b);
  ctx.beginPath();
  ctx.moveTo(-11, -7);
  ctx.lineTo(-9, -36);
  ctx.lineTo(9, -36);
  ctx.lineTo(12, -7);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.4);
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(3, -34, 4, 24);
  fixtureLine(ctx, '#79838A', 1.2, -6.5, -23, 0.8, -23);
  fixtureLine(ctx, b.accent[0], 3.6, -11, -38, 11, -38);
  lampGlass(ctx, 0, -46, 10, 14.5, '#A3784A', '#695B4D', '#736753');
  ctx.beginPath();
  ctx.moveTo(-13, -60);
  ctx.quadraticCurveTo(-10, -63, -4, -64);
  ctx.lineTo(-2, -68);
  ctx.lineTo(2, -68);
  ctx.lineTo(4, -64);
  ctx.quadraticCurveTo(9, -64, 13, -61);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2);
  fixtureLine(ctx, '#B18E61', 1.4, -8, -61, 2, -62);
  fixtureLine(ctx, '#745F47', 2.8, -6, -41, 6, -41);
  fixtureLine(ctx, CEL_INK, 2.2, -7.4, -40, -7.4, -38);
  fixtureLine(ctx, CEL_INK, 2.2, 7.4, -40, 7.4, -38);
}

function decreeStone(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  stoneFoot(ctx, 15, b);
  ctx.beginPath();
  ctx.moveTo(-11, -8);
  ctx.lineTo(-8, -37);
  ctx.lineTo(-10, -43);
  ctx.lineTo(-2, -42);
  ctx.lineTo(1, -45);
  ctx.lineTo(8, -42);
  ctx.lineTo(11, -8);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);
  ctx.beginPath();
  ctx.moveTo(0, -10);
  ctx.lineTo(-1, -30);
  ctx.lineTo(2, -42);
  ctx.lineTo(7, -40);
  ctx.lineTo(9, -9);
  fillStrokeClosed(ctx, b.wall[1]);
  fixtureLine(ctx, b.accent[0], 2.5, -9.6, -28, 9.2, -29);
  // The upper fragment retains the same fracture above the air gap.
  ctx.beginPath();
  ctx.moveTo(-9, -49);
  ctx.lineTo(-7, -60);
  ctx.lineTo(1, -71);
  ctx.lineTo(7, -63);
  ctx.lineTo(9, -48);
  ctx.lineTo(2, -50);
  ctx.lineTo(-2, -46);
  fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.2);
  ctx.beginPath();
  ctx.moveTo(1, -68);
  ctx.lineTo(6, -62);
  ctx.lineTo(7.5, -50);
  ctx.lineTo(1, -52);
  fillStrokeClosed(ctx, b.wall[0]);
}

export function paintExpansionLandmarkBody(ctx: CanvasRenderingContext2D, b: BeltBiomeSpec): void {
  switch (b.landmarkKind) {
    case 'astral_brazier':
      astralAltar(ctx, b);
      break;
    case 'bazaar_brazier':
      marketCenser(ctx, b);
      break;
    case 'shrine_lantern':
      shrineLamp(ctx, b);
      break;
    case 'harbor_beacon':
      harborLamp(ctx, b);
      break;
    case 'decree_obelisk':
      decreeStone(ctx, b);
      break;
  }
}
