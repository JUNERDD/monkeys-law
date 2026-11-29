import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { drawBastionKnight } from './celEliteTribunalArmor.js';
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
      drawAbyssShade(ctx, p, r, time, deadEyes, maxSpriteScale);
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
