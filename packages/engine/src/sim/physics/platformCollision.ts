import {
  COYOTE_TICKS,
  TERMINAL_SPEED,
  clamp,
  clampVector2D,
  computeBumperContact,
  createMutablePlatformAabb,
  fillPlatformAabb,
  findBeltPillarSupport,
  getFighterDef,
  isSpringContact,
  isWithinBeltPlatformDepth,
  resolvePassThroughSurfaceY,
} from '@monkeys-law/shared';
import { activateStageFixture } from '../destruction/platformContact.js';
import { triggerCrumblingPlatform } from '../maps.js';
import {
  clearTransientCombatState,
  type PlatformState,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { resolveSolidPlatformContact } from './solidPlatformContact.js';

const PLAYER_PLAT_AABB = createMutablePlatformAabb();

export function resolvePlayerPlatforms(
  world: WorldState,
  p: PlayerState,
  prevX: number,
  prevY: number,
  bounceMult: number,
): void {
  const def = getFighterDef(p.fighterId);
  let landedPlatform: PlatformState | null = null;
  let launchedByFixture = false;
  const depth = world.arena.beltPlane ? p.z : undefined;

  for (let i = 0; i < world.arena.platforms.length; i++) {
    const plat = world.arena.platforms[i];
    if (!plat || plat.state === 'broken' || !isWithinBeltPlatformDepth(plat, depth)) {
      continue;
    }

    const box = fillPlatformAabb(plat, PLAYER_PLAT_AABB);

    // 1. Pinball Bumper (radial ping with boing + sparks!)
    if (plat.kind === 'bumper') {
      const hit = computeBumperContact(p.x, p.y, p.radius, plat, box);
      if (hit) {
        p.x = plat.x + hit.nx * (hit.minDist + 1);
        p.y = plat.y + hit.ny * (hit.minDist + 1);
        const speed = Math.max(
          plat.bounceSpeed ?? 760,
          Math.hypot(p.vx, p.vy) * 1.15 * p.mods.bounciness * bounceMult,
        );
        const nextVel = clampVector2D(hit.nx * speed, hit.ny * speed, TERMINAL_SPEED);
        p.vx = nextVel.x;
        p.vy = nextVel.y;
        p.grounded = false;
        p.standingPlatformId = null;
        p.fastFalling = false;
        landedPlatform = null;
        launchedByFixture = true;
        activateStageFixture(plat, 0.25);
        world.events.push(
          { k: 'sfx', id: 'boing', x: plat.x, y: plat.y, pitch: 1.15 },
          { k: 'fx', preset: 'ring', x: plat.x, y: plat.y, color: '#A855F7', count: 1 },
          {
            k: 'fx',
            preset: 'sparks',
            x: plat.x + hit.nx * hit.bumperR,
            y: plat.y + hit.ny * hit.bumperR,
            color: '#FACC15',
            count: 4,
          },
        );
      }
      continue;
    }

    // 2. Bounce Spring (launches fighters skyward + refreshes jumps & up-special; never aborts active Ultimates!)
    if (plat.kind === 'spring') {
      if (p.actionState === 'ultimate') {
        continue;
      }
      if (isSpringContact(p.x, p.y, p.radius, p.radius, 0.65, p.vy, -50, box)) {
        const launchSpeed = (plat.bounceSpeed ?? 840) * Math.sqrt(p.mods.jumpMult);
        p.y = box.top - p.radius - 2;
        const postSpring = clampVector2D(
          p.vx,
          -clamp(launchSpeed, 450, TERMINAL_SPEED),
          TERMINAL_SPEED,
        );
        p.vx = postSpring.x;
        p.vy = postSpring.y;
        p.grounded = false;
        p.standingPlatformId = null;
        p.jumpsLeft = def.airJumps;
        p.upSpecialUsed = false;
        p.fastFalling = false;
        clearTransientCombatState(p);
        p.actionState = 'jump';
        p.actionTick = 0;
        p.actionDurationTicks = 0;
        landedPlatform = null;
        launchedByFixture = true;
        activateStageFixture(plat, 0.25);
        if (plat.sketchSpringUsesLeft !== undefined) {
          plat.sketchSpringUsesLeft = Math.max(0, plat.sketchSpringUsesLeft - 1);
        }
        world.events.push(
          { k: 'sfx', id: 'boing', x: plat.x, y: plat.y },
          { k: 'fx', preset: 'ring', x: plat.x, y: box.top, color: '#38BDF8', count: 1 },
        );
      }
      continue;
    }

    // 3. Pass-Through One-Way Deck (passthrough, moving, conveyor)
    if (plat.passThrough) {
      if (launchedByFixture || p.dropThroughTicks > 0) {
        continue;
      }
      const surfaceY = resolvePassThroughSurfaceY(
        p.x,
        p.y,
        prevY,
        p.vy,
        p.radius,
        p.radius,
        0.45,
        p.standingPlatformId,
        plat,
        box,
      );
      if (surfaceY !== null) {
        p.y = surfaceY - p.radius;
        p.vy = 0;
        landedPlatform = plat;
      }
      continue;
    }

    // 4. Solid / Crumbling Swept Vertical/Horizontal Crossing + Full Circle-vs-AABB Resolution
    const landedOnSolid = resolveSolidPlatformContact(
      world,
      p,
      plat,
      box,
      prevX,
      prevY,
      bounceMult,
      launchedByFixture,
    );
    if (landedOnSolid) {
      landedPlatform = plat;
    }
  }

  const pillar =
    depth !== undefined && !launchedByFixture && p.vy >= 0
      ? findBeltPillarSupport(p, prevY, world.arena.props)
      : undefined;
  if (pillar) {
    p.y = pillar.y - pillar.h * 0.5 - p.radius;
    p.vy = 0;
  }

  if ((pillar || landedPlatform) && !launchedByFixture) {
    p.grounded = true;
    p.standingPlatformId = pillar?.id ?? landedPlatform?.id ?? null;
    p.jumpsLeft = def.airJumps;
    p.upSpecialUsed = false;
    p.ledgeGrabRefreshed = true;
    p.fastFalling = false;
    p.coyoteTicks = COYOTE_TICKS;
    if (!pillar && landedPlatform?.kind === 'crumbling') {
      triggerCrumblingPlatform(world, landedPlatform);
    }
  } else {
    p.grounded = false;
    p.standingPlatformId = null;
  }
}
