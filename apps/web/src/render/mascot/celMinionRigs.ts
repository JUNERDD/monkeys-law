import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, isActorMoving } from './celArtStyle.js';
import {
  drawCelGripWrap,
  drawCelHighlightRim,
  drawCelRivetRow,
  strokeCelContour,
} from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelGlowingVisor,
  drawCelGauntlet,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawScaledRigPart,
} from './bossRigCache.js';
import { drawPeachCourier, drawPixelDrone } from './celMinionRigsArcane.js';
import { drawCryptThrall, drawFoundryRiveter, drawMinionShortFeet } from './celMinionRigsExtra.js';
import { drawBombGoblin, drawVineStalker } from './celMinionRigsWilds.js';

export type Tier1MinionId =
  | 'ironpaw_raider'
  | 'vine_stalker'
  | 'bomb_goblin'
  | 'crypt_thrall'
  | 'foundry_riveter'
  | 'pixel_drone'
  | 'peach_courier';

const TIER1_SET = new Set<string>([
  'ironpaw_raider',
  'vine_stalker',
  'bomb_goblin',
  'crypt_thrall',
  'foundry_riveter',
  'pixel_drone',
  'peach_courier',
]);

export function isTier1Minion(kind: EnemyArchetypeId): kind is Tier1MinionId {
  return TIER1_SET.has(kind);
}

function drawIronpawRaider(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale: number,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 16) * r * 0.22 : 0;
  drawMinionShortFeet(ctx, r, stride, '#4B3C32');

  drawScaledRigPart(
    ctx,
    'minion',
    'm:ironpaw',
    r,
    2.6,
    2.4,
    1.3,
    1.2,
    (c, qr) => {
      // Ochre shoulder pennant with a split hem identifies the raiding party in silhouette.
      c.fillStyle = '#B77642';
      c.beginPath();
      c.moveTo(-qr * 0.39, -qr * 0.22);
      c.quadraticCurveTo(-qr * 0.75, -qr * 0.18, -qr * 1.06, qr * 0.36);
      c.lineTo(-qr * 0.83, qr * 0.34);
      c.lineTo(-qr * 1.06, qr * 0.67);
      c.quadraticCurveTo(-qr * 0.64, qr * 0.72, -qr * 0.4, qr * 0.49);
      c.closePath();
      c.fill();
      strokeCelContour(c, 2.6);
      c.strokeStyle = '#E9AD6A';
      c.lineWidth = 2.1;
      c.beginPath();
      c.moveTo(-qr * 0.53, -qr * 0.03);
      c.lineTo(-qr * 0.79, qr * 0.25);
      c.stroke();
      drawCelArmoredTorso(
        c,
        -qr * 0.56,
        -qr * 0.1,
        qr * 1.12,
        qr * 0.88,
        qr * 0.22,
        {
          base: '#64748B',
          shadow: '#3B4657',
          rim: 'rgba(255, 250, 235, 0.42)',
          belt: '#6B4423',
          buckle: '#F59E0B',
        },
        2.7,
        true,
      );
      c.strokeStyle = '#5C3A21';
      c.lineWidth = Math.max(3.2, qr * 0.15);
      c.beginPath();
      c.moveTo(-qr * 0.44, -qr * 0.04);
      c.lineTo(qr * 0.44, qr * 0.48);
      c.stroke();
      c.strokeStyle = CEL_INK;
      c.lineWidth = CEL_INNER_LINE;
      c.stroke();
      drawCelPauldron(
        c,
        -qr * 0.54,
        qr * 0.06,
        qr * 0.3,
        qr * 0.24,
        '#7B8798',
        '#475569',
        '#D97706',
        2.5,
      );
    },
    maxScale,
  );

  // Spiked riveted iron helmet + glowing ember visor
  ctx.save();
  ctx.translate(r * 0.06, -r * 0.3);
  if (deadEyes) ctx.rotate(-0.36);
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#788496';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.5, Math.PI, 0);
  ctx.lineTo(r * 0.58, r * 0.14);
  ctx.lineTo(-r * 0.56, r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.48, Math.PI, Math.PI * 1.54);
  ctx.lineTo(-r * 0.08, r * 0.12);
  ctx.lineTo(-r * 0.54, r * 0.12);
  ctx.closePath();
  ctx.fill();
  drawCelHighlightRim(ctx, r * 0.04, -r * 0.4, r * 0.32, r * 0.12, 2);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.5, Math.PI, 0);
  ctx.lineTo(r * 0.58, r * 0.14);
  ctx.lineTo(-r * 0.56, r * 0.14);
  ctx.closePath();
  strokeCelContour(ctx, 2.7);
  ctx.fillStyle = '#CBD5E1';
  ctx.beginPath();
  ctx.moveTo(-r * 0.1, -r * 0.48);
  ctx.lineTo(0, -r * 0.78);
  ctx.lineTo(r * 0.12, -r * 0.48);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.3);
  // The overlapping cheek plate leaves the ember eye-slit open toward the blade.
  ctx.fillStyle = '#52606D';
  ctx.beginPath();
  ctx.moveTo(-r * 0.56, r * 0.05);
  ctx.lineTo(-r * 0.16, r * 0.07);
  ctx.lineTo(-r * 0.11, r * 0.3);
  ctx.lineTo(-r * 0.27, r * 0.43);
  ctx.lineTo(-r * 0.56, r * 0.29);
  ctx.closePath();
  ctx.fill();
  strokeCelContour(ctx, 2.2);
  ctx.strokeStyle = '#BBBCB0';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-r * 0.47, r * 0.14);
  ctx.lineTo(-r * 0.25, r * 0.18);
  ctx.stroke();
  drawCelRivetRow(ctx, -r * 0.38, -r * 0.14, r * 0.38, -r * 0.14, 3, 1.5, '#D97706');
  drawCelGlowingVisor(ctx, -r * 0.02, -r * 0.04, r * 0.48, r * 0.13, '#F97316', deadEyes);
  ctx.restore();

  // Notched cel-shaded cleaver with wrapped grip & bright specular edge
  const boost = computeWeaponWindupBoost(p);
  const swing = computeWeaponWindupAngle(p);
  ctx.save();
  ctx.translate(r * 0.4, r * 0.16);
  ctx.rotate(swing - 0.32);
  ctx.scale(boost, boost);
  ctx.lineJoin = 'round';
  drawCelGripWrap(ctx, -r * 0.18, 0, r * 0.34, r * 0.18, 3, '#5C3A21', '#92400E');
  ctx.fillStyle = '#94A3B8';
  ctx.beginPath();
  ctx.moveTo(r * 0.08, -r * 0.1);
  ctx.lineTo(r * 1.24, -r * 0.38);
  ctx.lineTo(r * 1.28, r * 0.24);
  ctx.lineTo(r * 0.94, r * 0.16);
  ctx.lineTo(r * 0.72, r * 0.28);
  ctx.lineTo(r * 0.46, r * 0.15);
  ctx.lineTo(r * 0.08, r * 0.14);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#64748B';
  ctx.fillRect(r * 0.14, -r * 0.04, r * 1.06, r * 0.16);
  ctx.fillStyle = '#F97316';
  ctx.fillRect(r * 0.24, -r * 0.26, r * 0.88, r * 0.1);
  ctx.beginPath();
  ctx.moveTo(r * 0.08, -r * 0.1);
  ctx.lineTo(r * 1.24, -r * 0.38);
  ctx.lineTo(r * 1.28, r * 0.24);
  ctx.lineTo(r * 0.94, r * 0.16);
  ctx.lineTo(r * 0.72, r * 0.28);
  ctx.lineTo(r * 0.46, r * 0.15);
  ctx.lineTo(r * 0.08, r * 0.14);
  ctx.closePath();
  strokeCelContour(ctx, 2.7);
  drawCelBladeSheen(ctx, r * 0.2, -r * 0.14, r * 1.2, -r * 0.35, boost > 1.1 ? 2.6 : 1.9);
  drawCelGauntlet(
    ctx,
    -r * 0.14,
    r * 0.02,
    r * 0.42,
    r * 0.31,
    '#938974',
    '#544C45',
    '#D8A960',
    2.3,
  );
  ctx.restore();
}

export function drawMinionRig(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  kind: Tier1MinionId,
  r: number,
  time: number,
  deadEyes: boolean,
  maxSpriteScale = 2,
): void {
  switch (kind) {
    case 'ironpaw_raider':
      drawIronpawRaider(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'vine_stalker':
      drawVineStalker(ctx, p, r, time, deadEyes);
      return;
    case 'bomb_goblin':
      drawBombGoblin(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'crypt_thrall':
      drawCryptThrall(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'foundry_riveter':
      drawFoundryRiveter(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'pixel_drone':
      drawPixelDrone(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'peach_courier':
      drawPeachCourier(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
  }
}
