import { getBeltGateCenterX, getBeltGateEdgeX } from '@monkeys-law/shared';
import { BELT_MELEE_Z_TOLERANCE } from '../pve/beltScroll.js';
import type { PlayerInput, PlayerState, PropState, WorldState } from '../world.js';

/** Walk around solid cover in its depth lane, including while escorting or chasing a target. */
export function steerAroundBeltCover(
  world: WorldState,
  bot: PlayerState,
  input: PlayerInput,
): PlayerInput {
  const belt = world.arena.beltPlane;
  if (
    !belt ||
    Math.abs(input.moveX) < 0.2 ||
    !bot.grounded ||
    input.attack ||
    bot.hitstunTicks > 0
  ) {
    return input;
  }
  const dir = Math.sign(input.moveX);
  let obstacle: PropState | undefined;
  let closest = Infinity;
  for (const prop of world.arena.props) {
    if (prop.hp <= 0 || (prop.kind !== 'pillar' && prop.kind !== 'castle_gate')) continue;
    const ahead = (prop.x - bot.x) * dir;
    const halfWidth = prop.w / 2 + bot.radius;
    if (prop.kind === 'castle_gate' && world.pve?.stageStyle === 'belt_scroll') {
      if (bot.team !== 'heroes') continue;
      const center = getBeltGateCenterX(prop, belt.minZ, bot.z);
      const edge = getBeltGateEdgeX(prop, belt.minZ, bot.z, dir < 0 ? 1 : -1);
      if ((center - bot.x) * dir < 0 || (edge - bot.x) * dir > bot.radius + 58) continue;
      const dz = (prop.z ?? 0) - bot.z;
      return {
        ...input,
        moveY: Math.abs(dz) > 14 ? Math.sign(dz) : 0,
        attack: ahead < halfWidth + 25 && Math.abs(dz) < 34 && !bot.prevAttack,
        aimX: dir,
      };
    }
    if (ahead < -halfWidth || ahead > halfWidth + 58 || ahead >= closest) continue;
    if (Math.abs((prop.z ?? 0) - bot.z) > BELT_MELEE_Z_TOLERANCE + 24) continue;
    if (bot.y + bot.radius < prop.y - prop.h / 2) continue;
    closest = ahead;
    obstacle = prop;
  }
  if (!obstacle) return input;
  const z = obstacle.z ?? 0;
  const clearance = BELT_MELEE_Z_TOLERANCE + 16;
  const goBack = z + clearance > belt.maxZ || (z - clearance >= belt.minZ && bot.z < z);
  const dz = z + (goBack ? -clearance : clearance) - bot.z;
  return { ...input, moveY: Math.abs(dz) < 6 ? 0 : Math.sign(dz) };
}
