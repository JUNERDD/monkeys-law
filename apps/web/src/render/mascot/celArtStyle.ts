import { ENEMY_ARCHETYPES, clamp } from '@monkeys-law/shared';
import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { FIGHTER_HAND_PALETTES } from './mascotTypes.js';
import type { HandPalette } from './mascotTypes.js';

/** Canonical hand-inked cel deep warm-ink contour color. */
export const CEL_INK = '#181412';
export const CEL_OUTLINE = 2.8;
export const CEL_INNER_LINE = 1.5;
export const CEL_GROUND_SHADOW = 'rgba(15, 12, 10, 0.40)';
export const CEL_DUST_TAN = '#9E8C76';
export const CEL_DUST_LIGHT = '#B8A68E';
export const CEL_DUST_SLATE = '#786E65';
export const CEL_DUST_INK = '#26201C';

const ENEMY_HAND_PALETTES: Readonly<Partial<Record<EnemyArchetypeId, HandPalette>>> = {
  ironpaw_raider: { glove: '#8C6239', cuff: '#5C3A21', stub: '#7C4D2B' },
  abyss_shade: { glove: '#F3F1EA', cuff: '#475569', stub: '#C9C4B8' },
  dark_clone: { glove: '#DDD6FE', cuff: '#4C1D95', stub: '#7C3AED' },
  bastion_knight: { glove: '#94A3B8', cuff: '#EAB308', stub: '#475569' },
  bomb_goblin: { glove: '#84CC16', cuff: '#DC2626', stub: '#4D7C0F' },
  necromancer_adept: { glove: '#D8B4FE', cuff: '#581C87', stub: '#3B0764' },
  vine_stalker: { glove: '#4ADE80', cuff: '#14532D', stub: '#15803D' },
  frost_sentinel: { glove: '#BAE6FD', cuff: '#0369A1', stub: '#0284C7' },
  siege_brute: { glove: '#8B4513', cuff: '#B5A57E', stub: '#5A1E0A' },
  treasure_mimic: { glove: '#FDE047', cuff: '#92400E', stub: '#78350F' },
  peach_courier: { glove: '#FFF1F2', cuff: '#FDE047', stub: '#FB7185' },
  warden_crag: { glove: '#64748B', cuff: '#F59E0B', stub: '#334155' },
  thornveil: { glove: '#A7F3D0', cuff: '#F43F5E', stub: '#047857' },
  zephyr_aeris: { glove: '#E0F2FE', cuff: '#FDE047', stub: '#0284C7' },
  cryovex: { glove: '#E0F2FE', cuff: '#0284C7', stub: '#38BDF8' },
  cinder_ignis: { glove: '#FDBA74', cuff: '#7C2D12', stub: '#EA580C' },
  glitch_nine: { glove: '#E9D5FF', cuff: '#22D3EE', stub: '#7E22CE' },
  maelstrom: { glove: '#99F6E4', cuff: '#164E63', stub: '#0E7490' },
  archon_null: { glove: '#C7D2FE', cuff: '#F59E0B', stub: '#312E81' },
};

export function resolveActorHandPalette(p: PackedPlayer): HandPalette {
  if (p.enemyKind) {
    const mapped = ENEMY_HAND_PALETTES[p.enemyKind];
    if (mapped) return mapped;
    const def = ENEMY_ARCHETYPES[p.enemyKind];
    if (def) {
      return { glove: def.accentColor, cuff: def.primaryColor, stub: def.primaryColor };
    }
  }
  return FIGHTER_HAND_PALETTES[p.fighterId];
}

export function isActorMoving(p: PackedPlayer): boolean {
  const vz = (p as unknown as { readonly vz?: number }).vz ?? 0;
  return p.actionState === 'run' || p.dashing || Math.abs(p.vx) > 20 || Math.abs(vz) > 20;
}

export function computePuppetStrideBob(p: PackedPlayer, r: number, time: number): number {
  if (p.lifecycle !== 'ALIVE') return 0;
  if (isActorMoving(p)) {
    return -Math.abs(Math.sin(time * 20)) * r * 0.11;
  }
  return Math.sin(time * 4.4 + p.x * 0.02) * r * 0.035;
}

export function getContourWidth(r: number, mult = 1): number {
  return clamp(r * 0.125, 2.6, 3.6) * mult;
}

export function drawCelSpecularDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  rx: number,
  ry = rx * 0.62,
  rot = -0.35,
): void {
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(1.4, rx), Math.max(1.1, ry), rot, 0, Math.PI * 2);
  ctx.fill();
}

export function drawCartoonXEyes(
  ctx: CanvasRenderingContext2D,
  leftX: number,
  rightX: number,
  eyeY: number,
  size: number,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  for (const ex of [leftX, rightX]) {
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(3.6, size * 0.95);
    ctx.beginPath();
    ctx.moveTo(ex - size, eyeY - size);
    ctx.lineTo(ex + size, eyeY + size);
    ctx.moveTo(ex + size, eyeY - size);
    ctx.lineTo(ex - size, eyeY + size);
    ctx.stroke();

    ctx.strokeStyle = CEL_INK;
    ctx.lineWidth = Math.max(2.1, size * 0.52);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * Draws a compact hand-inked armored/cloth tunic torso seated between head and stubby boots.
 */
export function drawChunkyTunic(
  ctx: CanvasRenderingContext2D,
  r: number,
  baseColor: string,
  shadowColor: string,
  beltColor: string,
  buckleColor: string,
  widthMult = 1,
): void {
  const tw = r * 0.64 * widthMult;
  const topY = r * 0.24;
  const botY = r * 0.84;

  ctx.save();
  ctx.fillStyle = baseColor;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY);
  ctx.lineTo(tw * 0.86, topY);
  ctx.lineTo(tw, botY);
  ctx.quadraticCurveTo(0, botY + r * 0.08, -tw, botY);
  ctx.closePath();
  ctx.fill();

  // 2-tone cel shadow wedge on trailing side
  ctx.fillStyle = shadowColor;
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY);
  ctx.lineTo(-tw * 0.08, topY);
  ctx.lineTo(-tw * 0.2, botY + r * 0.04);
  ctx.lineTo(-tw, botY);
  ctx.closePath();
  ctx.fill();

  // Outer dark ink contour
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.94);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-tw * 0.86, topY);
  ctx.lineTo(tw * 0.86, topY);
  ctx.lineTo(tw, botY);
  ctx.quadraticCurveTo(0, botY + r * 0.08, -tw, botY);
  ctx.closePath();
  ctx.stroke();

  // Leather/plate waist belt + buckle
  const beltY = r * 0.54;
  const beltH = Math.max(3.6, r * 0.16);
  ctx.fillStyle = beltColor;
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.fillRect(-tw * 0.94, beltY, tw * 1.88, beltH);
  ctx.strokeRect(-tw * 0.94, beltY, tw * 1.88, beltH);

  ctx.fillStyle = buckleColor;
  const bkW = Math.max(4.5, r * 0.24);
  ctx.fillRect(r * 0.04, beltY - 0.8, bkW, beltH + 1.6);
  ctx.strokeRect(r * 0.04, beltY - 0.8, bkW, beltH + 1.6);
  ctx.restore();
}

/**
 * Rapid-cycling chunky hand-inked stubby boots with thick `#181412` ink contours.
 */
export function drawMascotFeet(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  bootColor = '#2B2420',
): void {
  const moving = p.lifecycle === 'ALIVE' && isActorMoving(p);
  const runCycle = moving ? Math.sin(time * 24) : 0;
  const stepLiftA = moving ? Math.max(0, Math.cos(time * 24)) * r * 0.16 : 0;
  const stepLiftB = moving ? Math.max(0, -Math.cos(time * 24)) * r * 0.16 : 0;
  const ledgeSwing = p.actionState === 'ledge_hang' ? Math.sin(time * 9) * 4 : 0;
  const footR = Math.max(4.4, r * 0.25);

  ctx.save();
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = getContourWidth(r, 0.88);

  for (let side = -1; side <= 1; side += 2) {
    const front = side > 0;
    const footX = side * (r * (front ? 0.34 : 0.32) + runCycle * r * 0.28 - ledgeSwing * 0.4);
    const lift = front ? stepLiftB : stepLiftA;
    const footY = r * 0.84 + (p.grounded ? -lift : front ? -1 : 2.5);
    ctx.save();
    ctx.translate(footX, footY);
    ctx.rotate(-side * runCycle * 0.3);
    ctx.scale(footR, footR);
    ctx.fillStyle = bootColor;
    ctx.lineWidth = getContourWidth(r, 0.86) / footR;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(-0.88, -0.82);
    ctx.lineTo(0.32, -0.79);
    ctx.lineTo(0.46, -0.24);
    ctx.quadraticCurveTo(1.29, -0.27, 1.35, 0.39);
    ctx.quadraticCurveTo(1.13, 0.67, -0.95, 0.58);
    ctx.quadraticCurveTo(-1.05, 0.07, -0.88, -0.82);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = front ? '#A58C6D' : '#806D5B';
    ctx.beginPath();
    ctx.moveTo(-0.89, 0.31);
    ctx.quadraticCurveTo(0.22, 0.44, 1.22, 0.28);
    ctx.lineTo(1.15, 0.51);
    ctx.lineTo(-0.88, 0.51);
    ctx.fill();
    ctx.strokeStyle = front ? '#C6AC83' : '#827363';
    ctx.lineWidth = 0.23;
    ctx.beginPath();
    ctx.moveTo(-0.56, -0.55);
    ctx.lineTo(0.12, -0.35);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export type ChapterBossId =
  | 'warden_crag'
  | 'thornveil'
  | 'zephyr_aeris'
  | 'cryovex'
  | 'cinder_ignis'
  | 'glitch_nine'
  | 'maelstrom'
  | 'archon_null';

export interface BossPalette {
  readonly body: string;
  readonly shadow: string;
  readonly armor: string;
  readonly trim: string;
  readonly eye: string;
  readonly cape: string;
}

export const BOSS_PALETTES: Readonly<Record<ChapterBossId, BossPalette>> = {
  warden_crag: {
    body: '#6B4226',
    shadow: '#4A2B17',
    armor: '#475569',
    trim: '#F59E0B',
    eye: '#FEF08A',
    cape: '#7F1D1D',
  },
  thornveil: {
    body: '#059669',
    shadow: '#065F46',
    armor: '#14532D',
    trim: '#F43F5E',
    eye: '#FDE047',
    cape: '#BE123C',
  },
  zephyr_aeris: {
    body: '#0EA5E9',
    shadow: '#0369A1',
    armor: '#E0F2FE',
    trim: '#FDE047',
    eye: '#FFFFFF',
    cape: '#1D4ED8',
  },
  cryovex: {
    body: '#38BDF8',
    shadow: '#0284C7',
    armor: '#BAE6FD',
    trim: '#E0F2FE',
    eye: '#FFFFFF',
    cape: '#0C4A6E',
  },
  cinder_ignis: {
    body: '#7C2D12',
    shadow: '#431407',
    armor: '#3F3A36',
    trim: '#FACC15',
    eye: '#FDE047',
    cape: '#EA580C',
  },
  glitch_nine: {
    body: '#6D28D9',
    shadow: '#4C1D95',
    armor: '#1E1B4B',
    trim: '#22D3EE',
    eye: '#22D3EE',
    cape: '#A855F7',
  },
  maelstrom: {
    body: '#0E7490',
    shadow: '#164E63',
    armor: '#155E75',
    trim: '#2DD4BF',
    eye: '#5EEAD4',
    cape: '#0F172A',
  },
  archon_null: {
    body: '#312E81',
    shadow: '#1E1B4B',
    armor: '#18181B',
    trim: '#F59E0B',
    eye: '#FDE047',
    cape: '#4C1D95',
  },
};

export function isChapterBossId(kind: EnemyArchetypeId): kind is ChapterBossId {
  return kind in BOSS_PALETTES;
}
