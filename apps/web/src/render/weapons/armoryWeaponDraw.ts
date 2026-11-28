import { PVE_ARMORY_WEAPON_BY_ID, PVE_ARMORY_WEAPON_IDS } from '@monkeys-law/shared';
import type { ForgedPveGear, PveArmoryWeaponId } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';
import { drawCelFourPointStar, strokeCelContour } from '../mascot/celDetailPrimitives.js';
import type { HandPose } from '../mascot/mascotTypes.js';
import { armoryHaftColor, drawArmoryFinish } from './armoryWeaponFinish.js';
import { prepareHeldArmorySprite } from './weaponSpriteCache.js';

interface WeaponHead {
  readonly socket: number;
  readonly material: string;
  readonly points: readonly number[];
}

// Side profiles in the same hand space. The socket is measured from the gripping hand.
function head(socket: number, material: string, points: readonly number[]): WeaponHead {
  return { socket, material, points };
}

const FORMS: Readonly<Record<PveArmoryWeaponId, WeaponHead>> = {
  rusty_cleaver: head(7, '#ADA896', [6, -4, 25, -5, 39, -10, 36, 3, 31, 4, 29, 2, 26, 5, 9, 5]),
  iron_broadsword: head(8, '#B9C9CD', [7, -4, 11, -7, 34, -5, 46, 0, 33, 5, 11, 7, 7, 4]),
  thief_dagger: head(7, '#B9AEBD', [6, -3, 15, -5, 27, -8, 20, 1, 17, 1, 17, 4, 6, 4]),
  oak_cudgel: head(15, '#BD874F', [12, -3, 18, -7, 30, -9, 35, -5, 34, 4, 26, 8, 18, 5, 12, 3]),
  rapids_harpoon: head(25, '#9ABAC3', [24, -2, 30, -6, 28, -3, 46, -1, 34, 2, 29, 7, 30, 3, 24, 3]),
  thorn_katana: head(8, '#A6BA9E', [6, -3, 25, -3, 43, -9, 38, -1, 30, 2, 26, 1, 24, 4, 8, 5]),
  goblin_boomhammer: head(
    29,
    '#A7A298',
    [24, -11, 35, -11, 39, -8, 38, -3, 37, -2, 38, 10, 23, 12, 20, 8, 22, 1, 20, -7],
  ),
  gale_halberd: head(
    25,
    '#A5CBD5',
    [23, -3, 25, -13, 28, -10, 29, -6, 38, -8, 35, -3, 49, 0, 34, 3, 28, 10, 19, 12, 22, 7, 22, 4],
  ),
  glacier_lance: head(23, '#B9E4EC', [22, -3, 27, -6, 34, -4, 53, -1, 32, 5, 28, 8, 25, 4, 22, 3]),
  molten_greatsword: head(
    8,
    '#A29A91',
    [6, -3, 11, -8, 18, -6, 22, -9, 26, -7, 38, -9, 47, -2, 33, 6, 17, 6, 10, 9, 7, 5],
  ),
  neon_railblade: head(
    8,
    '#687E98',
    [7, -5, 15, -6, 18, -3, 36, -4, 41, -7, 49, -7, 43, 3, 18, 5, 13, 7, 7, 5],
  ),
  lich_bone_scythe: head(
    30,
    '#D3C9AB',
    [26, -3, 29, -8, 34, -10, 43, -9, 49, -6, 40, -6, 36, -2, 35, 5, 30, 12, 19, 17, 25, 10, 27, 3],
  ),
  vanguard_sunmace: head(
    25,
    '#C4A16C',
    [
      20, -3, 22, -8, 26, -7, 29, -13, 31, -8, 36, -9, 35, -4, 42, 0, 35, 3, 36, 8, 31, 7, 28, 12,
      25, 7, 22, 8, 20, 3,
    ],
  ),
  abyss_trident: head(
    24,
    '#9FBFC4',
    [
      23, -3, 28, -3, 31, -9, 43, -11, 39, -7, 33, -6, 32, -2, 49, 0, 32, 2, 33, 6, 39, 7, 43, 11,
      31, 9, 28, 3, 23, 3,
    ],
  ),
  royal_gilded_saber: head(
    8,
    '#DFCBA5',
    [7, -3, 23, -3, 35, -6, 44, -12, 41, -3, 30, 3, 18, 5, 7, 4],
  ),
  dragonfire_claymore: head(
    8,
    '#CE9580',
    [7, -4, 13, -9, 16, -6, 22, -8, 24, -5, 37, -7, 50, -1, 35, 4, 31, 7, 25, 5, 12, 8, 7, 4],
  ),
  stormcaller_scepter: head(
    25,
    '#A6A2CA',
    [23, -3, 27, -7, 34, -11, 32, -6, 36, -5, 43, 0, 36, 5, 32, 6, 34, 11, 27, 7, 23, 3],
  ),
  crown_forged_sovereign: head(
    8,
    '#DFBE7C',
    [
      7, -5, 12, -9, 15, -6, 20, -10, 22, -6, 34, -7, 47, 0, 34, 7, 22, 6, 20, 10, 15, 6, 12, 9, 7,
      5,
    ],
  ),
};

function traceHead(ctx: CanvasRenderingContext2D, points: readonly number[]): void {
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.closePath();
}

const ART_RADIUS = 24;

function paintArmoryWeapon(ctx: CanvasRenderingContext2D, id: PveArmoryWeaponId): void {
  const form = FORMS[id];
  const socket = form.socket;
  const accent = PVE_ARMORY_WEAPON_BY_ID[id].accentHex;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Wrapped haft continues beneath the socket. Longer poles carry a second binding.
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 6.4;
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.lineTo(socket + 1, 0);
  ctx.stroke();
  ctx.strokeStyle = armoryHaftColor(id);
  ctx.lineWidth = 3.3;
  ctx.stroke();
  ctx.strokeStyle = '#E6CA91';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-9, -1.3);
  ctx.lineTo(-6.5, 1.3);
  ctx.moveTo(-5.7, -1.3);
  ctx.lineTo(-3.2, 1.3);
  if (socket > 13) {
    ctx.moveTo(socket - 6, -2);
    ctx.lineTo(socket - 5, 2);
  }
  ctx.stroke();

  traceHead(ctx, form.points);
  ctx.fillStyle = form.material;
  ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.fillStyle = 'rgba(44, 39, 51, 0.36)';
  ctx.beginPath();
  ctx.moveTo(socket - 8, 0.8);
  ctx.lineTo(55, -1.5);
  ctx.lineTo(55, 20);
  ctx.lineTo(socket - 8, 20);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  ctx.moveTo(socket - 2, -2.4);
  ctx.lineTo(socket > 13 ? socket + 5 : 35, -0.8);
  ctx.lineTo(socket - 1, 1.8);
  ctx.fill();
  ctx.translate(0, 1.3);
  traceHead(ctx, form.points);
  ctx.strokeStyle = '#F5E9CC';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.translate(0, -1.3);
  drawArmoryFinish(ctx, id, socket, accent);
  ctx.restore();
  traceHead(ctx, form.points);
  strokeCelContour(ctx, 2.5);

  ctx.fillStyle = '#C7A366';
  ctx.beginPath();
  if (socket <= 8) {
    ctx.moveTo(4, -8);
    ctx.lineTo(8, -6);
    ctx.lineTo(9, 5);
    ctx.lineTo(5, 8);
    ctx.closePath();
  } else {
    ctx.roundRect(socket - 4, -3.1, 4, 6.2, 0.8);
  }
  ctx.fill();
  strokeCelContour(ctx, 1.8);
  if (socket <= 8) drawCelFourPointStar(ctx, 7, 0, 2.2, accent, 0);
  ctx.restore();
}

const painters = new Map(
  PVE_ARMORY_WEAPON_IDS.map((id) => [
    id,
    prepareHeldArmorySprite(id, ART_RADIUS, (ctx) => paintArmoryWeapon(ctx, id)),
  ]),
);

export function resolveArmoryArt(
  id: string | undefined,
  forged: readonly ForgedPveGear[] | undefined,
): PveArmoryWeaponId | null {
  if (!id) return null;
  if (Object.hasOwn(FORMS, id)) return id as PveArmoryWeaponId;
  if (forged) {
    for (const gear of forged) {
      if (gear.slot === 'weapon' && gear.id === id && Object.hasOwn(FORMS, gear.baseId)) {
        return gear.baseId as PveArmoryWeaponId;
      }
    }
  }
  return null;
}

export function drawEquippedArmoryWeapon(
  ctx: CanvasRenderingContext2D,
  id: PveArmoryWeaponId,
  hand: HandPose,
  radius: number,
  maxScale?: number,
): void {
  const paint = painters.get(id)!;
  ctx.save();
  ctx.translate(hand.x, hand.y);
  ctx.rotate(hand.angle - 0.24);
  ctx.scale(radius / ART_RADIUS, radius / ART_RADIUS);
  paint(ctx, maxScale);
  ctx.restore();
}
