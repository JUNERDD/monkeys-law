import type { EnemyArchetypeId, PackedPlayer } from '@monkeys-law/shared';
import { drawIronpawRaider } from './celMinionIronpaw.js';
import { drawPeachCourier, drawPixelDrone } from './celMinionRigsArcane.js';
import { drawCryptThrall, drawFoundryRiveter } from './celMinionRigsExtra.js';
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
      drawVineStalker(ctx, p, r, time, deadEyes, maxSpriteScale);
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
