import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { CEL_INK, CEL_INNER_LINE, isActorMoving } from './celArtStyle.js';
import { drawCelMetalBevel, drawCelRivetRow, strokeCelContour } from './celDetailPrimitives.js';
import {
  drawCelArmoredTorso,
  drawCelBladeSheen,
  drawCelCloakShape,
  drawCelGlowingVisor,
  drawCelGreavePair,
  drawCelPauldron,
} from './celRigPrimitives.js';
import {
  computeWeaponWindupAngle,
  computeWeaponWindupBoost,
  drawEliteTelegraphArc,
  drawScaledRigPart,
  sampleSecondaryLag,
} from './bossRigCache.js';
import { drawAbyssShade, drawFrostSentinel, drawTreasureMimic } from './celEliteRigsArcane.js';
import { drawNecromancerAdept, drawSiegeBrute } from './celEliteRigsExtra.js';
import { drawChancelleryBailiff, drawSkyRelayInterceptor } from './celEliteRigsTribunal.js';
import { drawCinderBoilerGuard, drawDarkClone } from './celEliteRigsVanguard.js';

export type Tier2EliteId =
  | 'bastion_knight'
  | 'frost_sentinel'
  | 'abyss_shade'
  | 'necromancer_adept'
  | 'siege_brute'
  | 'treasure_mimic'
  | 'dark_clone'
  | 'cinder_boiler_guard'
  | 'sky_relay_interceptor'
  | 'chancellery_bailiff';

const TIER2_SET = new Set<string>([
  'bastion_knight',
  'frost_sentinel',
  'abyss_shade',
  'necromancer_adept',
  'siege_brute',
  'treasure_mimic',
  'dark_clone',
  'cinder_boiler_guard',
  'sky_relay_interceptor',
  'chancellery_bailiff',
]);

export function isTier2Elite(kind: EnemyArchetypeId): kind is Tier2EliteId {
  return TIER2_SET.has(kind);
}

function drawBastionKnight(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  r: number,
  time: number,
  deadEyes: boolean,
  maxScale: number,
): void {
  const stride = isActorMoving(p) ? Math.sin(time * 14) * r * 0.16 : 0;
  const lag = sampleSecondaryLag(p.id, -p.vx * 0.002 + Math.sin(time * 5) * 0.2, 18, 0.72);
  drawEliteTelegraphArc(ctx, r, '#EAB308', computeWeaponWindupBoost(p) > 1.1);
  drawCelGreavePair(ctx, r, stride, '#475569', '#1E293B', '#EAB308', 3.0);

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.fillStyle = '#64748B';
  ctx.fillRect(-r * 0.56, -r * 1.48, r * 0.11, r * 1.7);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = 2.8;
  ctx.strokeRect(-r * 0.56, -r * 1.48, r * 0.11, r * 1.7);
  ctx.fillStyle = '#F59E0B';
  ctx.beginPath();
  ctx.arc(-r * 0.5, -r * 1.54, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  strokeCelContour(ctx, 2.2);
  drawCelCloakShape(
    ctx,
    [
      [-r * 0.48, -r * 1.44],
      [-r * 1.18, -r * 1.02 + lag * r * 0.28],
      [-r * 0.94, -r * 0.84 + lag * r * 0.18],
      [-r * 0.48, -r * 0.94],
    ],
    [
      [-r * 0.48, -r * 1.24],
      [-r * 1.14, -r * 1.02 + lag * r * 0.28],
      [-r * 0.94, -r * 0.84 + lag * r * 0.18],
      [-r * 0.48, -r * 0.94],
    ],
    '#DC2626',
    '#991B1B',
    '#FDE047',
    r * 0.85,
  );
  ctx.restore();

  drawScaledRigPart(
    ctx,
    'minion',
    'e:bastion',
    r,
    2.6,
    2.8,
    1.3,
    1.4,
    (c, qr) => {
      drawCelArmoredTorso(
        c,
        -qr * 0.54,
        -qr * 0.72,
        qr * 1.08,
        qr * 1.34,
        qr * 0.18,
        {
          base: '#64748B',
          shadow: '#334155',
          rim: 'rgba(255, 250, 235, 0.48)',
          trim: '#94A3B8',
          belt: '#451A03',
          buckle: '#EAB308',
        },
        3.1,
        true,
      );
      drawCelPauldron(
        c,
        -qr * 0.52,
        -qr * 0.22,
        qr * 0.32,
        qr * 0.26,
        '#78869B',
        '#334155',
        '#EAB308',
        2.7,
      );
      c.fillStyle = '#EAB308';
      c.beginPath();
      c.moveTo(-qr * 0.18, -qr * 0.72);
      c.lineTo(qr * 0.08, -qr * 0.98);
      c.lineTo(qr * 0.34, -qr * 0.72);
      c.closePath();
      c.fill();
      strokeCelContour(c, 2.6);
    },
    maxScale,
  );

  drawCelGlowingVisor(ctx, -r * 0.08, -r * 0.48, r * 0.52, r * 0.13, '#FDE047', deadEyes);

  const swing = computeWeaponWindupAngle(p) * 0.25;
  ctx.save();
  ctx.translate(r * 0.68, 0);
  ctx.rotate(swing);
  ctx.fillStyle = '#78869B';
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.92);
  ctx.lineTo(r * 0.34, -r * 0.92);
  ctx.lineTo(r * 0.38, r * 0.76);
  ctx.lineTo(0, r * 1.0);
  ctx.lineTo(-r * 0.34, r * 0.76);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#475569';
  ctx.fillRect(-r * 0.32, -r * 0.9, r * 0.26, r * 1.66);
  drawCelMetalBevel(ctx, -r * 0.32, -r * 0.9, r * 0.64, r * 1.66);
  ctx.fillStyle = '#EAB308';
  ctx.fillRect(-r * 0.08, -r * 0.78, r * 0.16, r * 1.48);
  ctx.fillRect(-r * 0.28, -r * 0.12, r * 0.56, r * 0.16);
  ctx.strokeStyle = CEL_INK;
  ctx.lineWidth = CEL_INNER_LINE;
  ctx.strokeRect(-r * 0.08, -r * 0.78, r * 0.16, r * 1.48);
  ctx.beginPath();
  ctx.moveTo(-r * 0.34, -r * 0.92);
  ctx.lineTo(r * 0.34, -r * 0.92);
  ctx.lineTo(r * 0.38, r * 0.76);
  ctx.lineTo(0, r * 1.0);
  ctx.lineTo(-r * 0.34, r * 0.76);
  ctx.closePath();
  strokeCelContour(ctx, 3.1);
  drawCelRivetRow(ctx, -r * 0.22, -r * 0.82, r * 0.22, -r * 0.82, 3, 1.7, '#FDE047');
  drawCelBladeSheen(ctx, r * 0.28, -r * 0.84, r * 0.32, r * 0.66, 2.0, 'rgba(255,253,245,0.65)');
  ctx.restore();
}

export function drawEliteRig(
  ctx: CanvasRenderingContext2D,
  p: PackedPlayer,
  kind: Tier2EliteId,
  r: number,
  time: number,
  deadEyes: boolean,
  maxSpriteScale = 2,
): void {
  switch (kind) {
    case 'bastion_knight':
      drawBastionKnight(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'frost_sentinel':
      drawFrostSentinel(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'abyss_shade':
      drawAbyssShade(ctx, p, r, time, deadEyes);
      return;
    case 'necromancer_adept':
      drawNecromancerAdept(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'siege_brute':
      drawSiegeBrute(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'treasure_mimic':
      drawTreasureMimic(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'dark_clone':
      drawDarkClone(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'cinder_boiler_guard':
      drawCinderBoilerGuard(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'sky_relay_interceptor':
      drawSkyRelayInterceptor(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
    case 'chancellery_bailiff':
      drawChancelleryBailiff(ctx, p, r, time, deadEyes, maxSpriteScale);
      return;
  }
}
