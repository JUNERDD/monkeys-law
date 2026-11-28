import type { PveArmoryWeaponId } from '@monkeys-law/shared';
import { CEL_INK } from '../mascot/celArtStyle.js';

const HAFT: Partial<Record<PveArmoryWeaponId, string>> = {
  rusty_cleaver: '#885844',
  thief_dagger: '#5C4845',
  oak_cudgel: '#A97943',
  rapids_harpoon: '#6D827F',
  thorn_katana: '#647651',
  goblin_boomhammer: '#946338',
  glacier_lance: '#8FA7AD',
  neon_railblade: '#635D79',
  lich_bone_scythe: '#B5A482',
  abyss_trident: '#577A76',
  vanguard_sunmace: '#725741',
  royal_gilded_saber: '#854D44',
  stormcaller_scepter: '#78647F',
  crown_forged_sovereign: '#845B47',
};

export function armoryHaftColor(id: PveArmoryWeaponId): string {
  return HAFT[id] ?? '#987250';
}

function rivet(ctx: CanvasRenderingContext2D, x: number, y: number): void {
  ctx.fillStyle = '#493B35';
  ctx.beginPath();
  ctx.arc(x, y, 1.9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#E7C897';
  ctx.fillRect(x - 0.9, y - 1.2, 1.4, 1.1);
}

function vein(ctx: CanvasRenderingContext2D, color: string, points: readonly number[]): void {
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(points[0]!, points[1]!);
  for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
  ctx.stroke();
}

const FORGE_VEIN = [11, 3, 20, -2.4, 24, -0.5, 31, -4, 37, -3.5] as const;
const JADE_RIB = [9, 1.5, 18, -1, 23, -0.8, 34, -3] as const;
const BONE_SEAM = [28, -4, 32, -1, 30, 2, 31, 6] as const;
const GUARD_FULLER = [11, -3.4, 22, -3.6, 34, -2, 40, -0.4] as const;
const CRYSTAL_RIDGE = [25, 1.7, 31, -2.7, 34, 0.7, 47, -0.6] as const;

/** Small, solid material marks survive a one-pixel display without animated shine. */
export function drawArmoryFinish(
  ctx: CanvasRenderingContext2D,
  id: PveArmoryWeaponId,
  socket: number,
  accent: string,
): void {
  switch (id) {
    case 'rusty_cleaver':
      ctx.fillStyle = '#98583E';
      ctx.beginPath();
      ctx.moveTo(9, -5);
      ctx.lineTo(22, -5);
      ctx.lineTo(20, -2.5);
      ctx.lineTo(16, -1);
      ctx.lineTo(13.5, -2);
      ctx.lineTo(9, 0);
      ctx.fill();
      rivet(ctx, 11.5, 1.3);
      break;
    case 'oak_cudgel':
      ctx.strokeStyle = '#785031';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(14, -1.5);
      ctx.bezierCurveTo(20, -1.5, 23, -8, 32, -5);
      ctx.moveTo(19, 3.7);
      ctx.bezierCurveTo(24, 3, 27, -2, 33, -0.8);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(27.5, -3, 2.8, 1.15, -0.28, 0, Math.PI * 2);
      ctx.fillStyle = '#E0B475';
      ctx.fill();
      break;
    case 'goblin_boomhammer':
      ctx.fillStyle = '#524D50';
      ctx.fillRect(32.5, -12, 3.8, 24);
      ctx.strokeStyle = '#EDCB89';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(24.5, -6, 5, 12);
      rivet(ctx, 26.8, -4.7);
      rivet(ctx, 26.8, 4.4);
      break;
    case 'glacier_lance':
      vein(ctx, '#F1FCF7', CRYSTAL_RIDGE);
      break;
    case 'lich_bone_scythe':
      vein(ctx, '#81735F', BONE_SEAM);
      ctx.fillStyle = '#E8DAB7';
      ctx.fillRect(29, -5.8, 3.2, 3.2);
      break;
    case 'vanguard_sunmace':
    case 'stormcaller_scepter':
    case 'crown_forged_sovereign':
      ctx.fillStyle = CEL_INK;
      ctx.beginPath();
      ctx.moveTo(socket - 1, 0);
      ctx.lineTo(socket + 5, -5);
      ctx.lineTo(socket + 11, 0);
      ctx.lineTo(socket + 5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = id === 'stormcaller_scepter' ? '#A3DADC' : '#FFE3A1';
      ctx.beginPath();
      ctx.moveTo(socket + 1.8, 0);
      ctx.lineTo(socket + 5, -3.1);
      ctx.lineTo(socket + 8.3, 0);
      ctx.lineTo(socket + 5, 2.7);
      ctx.fill();
      break;
    case 'dragonfire_claymore':
    case 'molten_greatsword':
      vein(ctx, '#672F32', FORGE_VEIN);
      ctx.translate(0, -1);
      vein(ctx, '#FFC87B', FORGE_VEIN);
      break;
    case 'neon_railblade':
      ctx.fillStyle = '#B7DEF3';
      for (let i = 0; i < 3; i++) ctx.fillRect(13 + i * 4, -3.2, 2.2, 4);
      break;
    case 'thorn_katana':
    case 'royal_gilded_saber':
      vein(ctx, id === 'thorn_katana' ? '#477858' : '#A97D46', JADE_RIB);
      break;
    case 'iron_broadsword':
    case 'thief_dagger':
      vein(ctx, '#687074', GUARD_FULLER);
      break;
    default:
      // Dark socket and a contrasting pin separate the fork or barb from its shaft.
      ctx.fillStyle = '#495B5D';
      ctx.fillRect(socket - 0.5, -4, 4, 8);
      ctx.fillStyle = accent;
      ctx.fillRect(socket + 1, -2.5, 1.5, 4);
  }
}
