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
    if (prop.kind !== 'pillar' && prop.kind !== 'castle_gate') continue;
    const ahead = (prop.x - bot.x) * dir;
    const halfWidth = prop.w / 2 + bot.radius;
    if (ahead < -halfWidth || ahead > halfWidth + 58 || ahead >= closest) continue;
    if (Math.abs((prop.z ?? 0) - bot.z) > BELT_MELEE_Z_TOLERANCE + 24) continue;
    if (bot.y + bot.radius < prop.y - prop.h / 2) continue;
    // A solid gate in the current encounter can be breached from either approach.
    if (
      prop.kind === 'castle_gate' &&
      bot.team === 'heroes' &&
      world.pve?.scrollZoneActive &&
      prop.pveZoneIndex === world.pve.scrollZoneIndex
    ) {
      if (
        ahead >= 0 &&
        ahead < halfWidth + 25 &&
        Math.abs((prop.z ?? 0) - bot.z) <= BELT_MELEE_Z_TOLERANCE
      ) {
        return { ...input, moveY: 0, attack: !bot.prevAttack, aimX: dir };
      }
      continue;
    }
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
