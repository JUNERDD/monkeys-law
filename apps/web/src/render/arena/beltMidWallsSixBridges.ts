import { CEL_INK } from '../arenaTheme.js';
import { drawInkCrossHatch, fillStrokeClosed, type BeltBiomeSpec } from './beltBiomePalettes.js';
import { fixtureLine, lampGlass } from './beltLandmarkFixtures.js';
import { wickLight } from './beltLandmarkLight.js';
import { BELT_WALL_H, BELT_WALL_STRIP_W } from './beltMidWallsOutdoor.js';

/** Muted Six-Realm heraldic pennant palette (all Saturation <= 28% for matte backdrop cohesion). */
const MUTED_REALM_PENNANTS: readonly [string, string][] = [
  ['#5C7362', '#445749'], // Crownlands Sage
  ['#5E7587', '#465866'], // Highpeaks Slate-Sky
  ['#96845D', '#736446'], // Sunspire Weathered Ochre
  ['#876155', '#66483F'], // Ironcrypt Terracotta
  ['#537376', '#3D5659'], // Brassharbor Verdigris
  ['#6E5F7A', '#52465C'], // Astral Dusty Plum
];

function drawDistantViaductSpan(
  ctx: CanvasRenderingContext2D,
  y: number,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  // Far receding sky-bridge aqueduct silhouette visible through the open balustrade
  const farTop = y - 102;
  ctx.save();
  ctx.globalAlpha = 0.56;
  ctx.fillStyle = b.farHill[1];
  ctx.fillRect(-4, farTop, BELT_WALL_STRIP_W + 8, 12);
  ctx.strokeStyle = b.farInk;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4, farTop);
  ctx.lineTo(BELT_WALL_STRIP_W + 4, farTop);
  ctx.stroke();

  const spanW = 128;
  for (let i = 0; i < 8; i++) {
    const px = i * spanW + (variant === 0 ? 12 : 44);
    ctx.fillStyle = b.farHill[0];
    ctx.fillRect(px, farTop + 12, 16, 62);
    // Distant miniature arch curve between far viaduct piers
    ctx.strokeStyle = b.farHill[1];
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(px + spanW * 0.5 + 8, farTop + 42, 42, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMountedRealmPennant(
  ctx: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  side: -1 | 1,
  realmIdx: number,
): void {
  const [fillMain, fillShade] = MUTED_REALM_PENNANTS[realmIdx % MUTED_REALM_PENNANTS.length]!;
  const poleEnd = anchorX + side * 26;

  // Forged iron wall bracket bar anchored physically into stone pier
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(anchorX, anchorY);
  ctx.lineTo(poleEnd, anchorY - 4);
  ctx.moveTo(anchorX, anchorY + 12);
  ctx.lineTo(anchorX + side * 14, anchorY - 1);
  ctx.stroke();

  // Cel-folded heraldic pennant cloth hanging from bracket
  const x0 = anchorX + side * 5;
  const x1 = anchorX + side * 24;
  const xMid = (x0 + x1) * 0.5 + side * 2;
  ctx.beginPath();
  ctx.moveTo(x0, anchorY - 1);
  ctx.lineTo(x1, anchorY - 3);
  ctx.quadraticCurveTo(x1 + side * 4, anchorY + 20, x1 - side * 2, anchorY + 42);
  ctx.lineTo(xMid, anchorY + 34);
  ctx.lineTo(x0 + side * 2, anchorY + 44);
  ctx.quadraticCurveTo(x0 + side * 3, anchorY + 20, x0, anchorY - 1);
  fillStrokeClosed(ctx, fillMain, CEL_INK, 2.0);

  // 2-tone cel vertical fold shadow
  ctx.fillStyle = fillShade;
  ctx.beginPath();
  ctx.moveTo(xMid, anchorY - 2);
  ctx.lineTo(x1, anchorY - 3);
  ctx.quadraticCurveTo(x1 + side * 3, anchorY + 18, x1 - side * 2, anchorY + 41);
  ctx.lineTo(xMid, anchorY + 34);
  ctx.closePath();
  ctx.fill();

  // Subtle weathered antique-gold hem stripe
  ctx.strokeStyle = '#B89E68';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x0 + side * 2, anchorY + 6);
  ctx.lineTo(x1 - side * 1, anchorY + 5);
  ctx.stroke();
}

function drawBalustradeBrazierLantern(
  ctx: CanvasRenderingContext2D,
  cx: number,
  railY: number,
  b: BeltBiomeSpec,
): void {
  ctx.save();
  ctx.translate(cx, railY);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-12, 2);
  ctx.lineTo(-11, -10);
  ctx.lineTo(-6, -15);
  ctx.lineTo(7, -15);
  ctx.lineTo(12, -9);
  ctx.lineTo(12, 2);
  fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.3);
  ctx.beginPath();
  ctx.moveTo(5, -13);
  ctx.lineTo(10.5, -8.5);
  ctx.lineTo(10.5, 0.5);
  ctx.lineTo(4, 0.5);
  fillStrokeClosed(ctx, b.wall[1]);
  fixtureLine(ctx, b.wall[2], 1.45, -9.3, -9.4, -3.5, -10.6);
  ctx.beginPath();
  ctx.moveTo(-5, -15);
  ctx.quadraticCurveTo(-1.3, -22, -4.5, -34);
  ctx.lineTo(4.5, -34);
  ctx.quadraticCurveTo(1.9, -22, 5.5, -15);
  fillStrokeClosed(ctx, '#575B57', CEL_INK, 2.2);
  fixtureLine(ctx, '#AA9472', 1.4, -2.6, -31, -1.8, -24);
  lampGlass(ctx, 0, -39, 9, 14, '#AB8555', '#74644F', '#786E60');
  wickLight(ctx, 0, -39, 9, 9, b, Math.sin(cx * 0.12), -0.2);
  ctx.beginPath();
  ctx.moveTo(-11.5, -53);
  ctx.quadraticCurveTo(-7, -56, -4, -57);
  ctx.lineTo(-1, -62);
  ctx.lineTo(1.5, -62);
  ctx.lineTo(4, -57.5);
  ctx.quadraticCurveTo(9, -55.5, 11.5, -53);
  fillStrokeClosed(ctx, '#566260', CEL_INK, 2);
  fixtureLine(ctx, '#B09772', 1.3, -8.7, -53.6, -2.5, -54.5);
  ctx.restore();
}

/**
 * Bespoke Six-Realm Sky-Bridge mid-wall vista:
 * - Layered distant converging stone viaducts breathing through open sky sightlines
 * - Open weathered stone balustrade with carved balusters (not a closed citadel wall)
 * - Sculpted weathered realm arches with bracket-mounted muted pennants (Sat <= 28%)
 * - Warm iron-caged bridge brazier lanterns on stone plinths
 */
export function paintSixBridgesMidWall(
  ctx: CanvasRenderingContext2D,
  b: BeltBiomeSpec,
  variant: 0 | 1,
): void {
  const y = BELT_WALL_H - 6;
  const railY = y - 50;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1) Distant converging stone viaduct spanning behind the bridge parapet
  drawDistantViaductSpan(ctx, y, b, variant);

  // 2) Open sky-bridge stone balustrade (low plinth + open carved balusters + stone handrail)
  ctx.fillStyle = b.wall[1];
  ctx.fillRect(-4, y - 16, BELT_WALL_STRIP_W + 8, 22);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-6, y - 16);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, y - 16);
  ctx.stroke();

  // Open carved stone balusters with sky visible between them
  for (let bx = 20; bx < BELT_WALL_STRIP_W; bx += 28) {
    ctx.fillStyle = b.wall[0];
    ctx.fillRect(bx - 4.5, railY + 8, 9, 26);
    ctx.fillStyle = b.wall[1];
    ctx.fillRect(bx + 0.5, railY + 9, 3.5, 24);
    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = 1.7;
    ctx.strokeRect(bx - 4.5, railY + 8, 9, 26);
  }

  // Bevelled weathered stone top handrail with muted antique-gold trim
  ctx.fillStyle = b.wall[2];
  ctx.fillRect(-4, railY, BELT_WALL_STRIP_W + 8, 10);
  ctx.fillStyle = b.accent[0];
  ctx.globalAlpha = 0.52;
  ctx.fillRect(-4, railY + 7, BELT_WALL_STRIP_W + 8, 3);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-6, railY);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, railY);
  ctx.moveTo(-6, railY + 10);
  ctx.lineTo(BELT_WALL_STRIP_W + 6, railY + 10);
  ctx.stroke();

  // 3) Four bridge bays: 2 monumental weathered realm arches + 2 open lantern overlooks
  for (let i = 0; i < 4; i++) {
    const cx = i * 256 + 128;
    const isArchBay = (i + variant) % 2 === 0;
    const realmBase = i + variant * 3;

    if (isArchBay) {
      // Open-span weathered sky-bridge gateway arch framing the sky behind
      ctx.beginPath();
      ctx.moveTo(cx - 64, y);
      ctx.lineTo(cx - 58, y - 134);
      ctx.lineTo(cx, y - 162);
      ctx.lineTo(cx + 58, y - 134);
      ctx.lineTo(cx + 64, y);
      ctx.lineTo(cx + 36, y);
      ctx.lineTo(cx + 36, y - 96);
      ctx.quadraticCurveTo(cx, y - 134, cx - 36, y - 96);
      ctx.lineTo(cx - 36, y);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.6);

      // 2-tone cel pier shadow & stone cross-hatching
      ctx.fillStyle = b.wall[1];
      ctx.fillRect(cx + 42, y - 128, 16, 126);
      drawInkCrossHatch(ctx, cx + 42, y - 122, 14, 114, 8, 0.24);

      // Weathered stone masonry joints & keystone medallion
      ctx.strokeStyle = CEL_INK;
      ctx.globalAlpha = 0.34;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      for (let ry = y - 28; ry > y - 120; ry -= 26) {
        ctx.moveTo(cx - 58, ry);
        ctx.lineTo(cx - 36, ry);
        ctx.moveTo(cx + 36, ry);
        ctx.lineTo(cx + 58, ry);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Carved keystone crest with muted realm accent inlay
      const [crestCol] = MUTED_REALM_PENNANTS[realmBase % MUTED_REALM_PENNANTS.length]!;
      ctx.beginPath();
      ctx.moveTo(cx - 10, y - 150);
      ctx.lineTo(cx + 10, y - 150);
      ctx.lineTo(cx + 7, y - 134);
      ctx.lineTo(cx - 7, y - 134);
      fillStrokeClosed(ctx, b.wall[2], CEL_INK, 2.0);
      ctx.fillStyle = crestCol;
      ctx.beginPath();
      ctx.arc(cx, y - 142, 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bracket-mounted muted realm pennants flanking arch piers
      drawMountedRealmPennant(ctx, cx - 58, y - 118, -1, realmBase);
      drawMountedRealmPennant(ctx, cx + 58, y - 118, 1, realmBase + 1);
    } else {
      // Open sky-bridge overlook pier with warm brazier lanterns & low carved obelisk milepost
      drawBalustradeBrazierLantern(ctx, cx - 54, railY, b);
      drawBalustradeBrazierLantern(ctx, cx + 54, railY, b);

      // Compact stone milepost pillar anchored to balustrade
      ctx.beginPath();
      ctx.moveTo(cx - 16, y);
      ctx.lineTo(cx - 13, y - 92);
      ctx.lineTo(cx, y - 106);
      ctx.lineTo(cx + 13, y - 92);
      ctx.lineTo(cx + 16, y);
      fillStrokeClosed(ctx, b.wall[0], CEL_INK, 2.4);
      ctx.fillStyle = b.wall[1];
      ctx.fillRect(cx + 3, y - 90, 9, 88);
      ctx.strokeStyle = b.accent[0];
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(cx, y - 84);
      ctx.lineTo(cx - 5, y - 68);
      ctx.lineTo(cx, y - 52);
      ctx.lineTo(cx + 5, y - 68);
      ctx.closePath();
      ctx.stroke();
    }
  }
}
