import * as sim from '../constants/simulation.js';
import { getFighterDef, type FighterDef } from '../fighters.js';
import type { BlastZone } from '../maps/types.js';
import { clamp, clampVector2D, isFiniteNumber } from '../prng.js';
import type { PlayerActionState, PlayerFacing } from '../protocol/common.js';
import type { BeltPlane, PackedArena, PackedPlayer } from '../protocol/snapshot.js';
import { findBeltPillarSupport, type BeltPillarProp } from './beltPillarContact.js';
import { isWithinBeltPlatformDepth } from './beltPlatformDepth.js';
import { clampBeltGateX, clampBeltRoadX } from './beltRoadBoundary.js';
import * as geo from './platformGeometry.js';

export const MOVE_INPUT_DEADZONE = 0.08;
const PLAT_AABB = geo.createMutablePlatformAabb();
const NON_BUSY = new Set('idle,run,jump,fall,ledge_hang,shield,hitstun,dizzy,respawn'.split(','));

export interface PlayerKinematicsBody {
  x: number;
  y: number;
  vx: number;
  vy: number;
  z: number;
  vz: number;
  aimX: number;
  radius: number;
  facing: PlayerFacing;
  grounded: boolean;
  fastFalling: boolean;
  dropThroughTicks: number;
  hitstunTicks: number;
}
export interface KinematicsArenaEnv {
  readonly frictionMult: number;
  readonly gravityX: number;
  readonly gravityY: number;
  readonly beltPlane: BeltPlane | undefined;
  readonly worldBounds: BlastZone;
  readonly beltRoadBounds?: Pick<BlastZone, 'left' | 'right'>;
  readonly beltRoadProps?: readonly BeltPillarProp[];
}
export interface KinematicsZoneEnv {
  readonly speedMult: number;
  readonly frictionMult: number;
  readonly forceX: number;
  readonly forceY: number;
}
export interface PlayerKinematicsStepParams {
  readonly mx: number;
  readonly my: number;
  readonly fighterDef: FighterDef;
  readonly actionState: PlayerActionState;
  readonly actionBusy: boolean;
  readonly canSteer: boolean;
  readonly effectiveSpeedMult: number;
  readonly gravityMult: number;
  readonly slippery: boolean;
  readonly dashing: boolean;
  readonly arena: KinematicsArenaEnv;
  readonly zone: Pick<KinematicsZoneEnv, 'frictionMult' | 'forceX' | 'forceY'>;
}
export type LocomotionPlayerState = PlayerKinematicsBody &
  Pick<
    PackedPlayer,
    'fighterId' | 'actionState' | 'jumpsLeft' | 'dashing' | 'invertControls' | 'slippery'
  > & {
    standingPlatformId: string | null;
    coyoteTicks: number;
    jumpBufferTicks: number;
    speedMult: number;
    jumpMult: number;
    gravityMult: number;
  };
export interface LocomotionTickInput {
  readonly moveX: number;
  readonly moveY: number;
  readonly latchedMoveX: number;
  readonly latchedMoveY: number;
  readonly jumpPressed: boolean;
}
export interface LocomotionStepEnv {
  readonly platforms: readonly geo.KinematicPlatform[];
  readonly arena: KinematicsArenaEnv;
  readonly zone: KinematicsZoneEnv;
}
export type LocomotionStepResult = ReturnType<typeof stepPlayerLocomotionTick>;

export function normalizeMoveStick(rawX: number, rawY: number) {
  const moveX = isFiniteNumber(rawX) ? rawX : 0;
  const moveY = isFiniteNumber(rawY) ? rawY : 0;
  const len = Math.hypot(moveX, moveY);
  if (!Number.isFinite(len) || len === 0) return { moveX: 0, moveY: 0 };
  return len > 1 ? { moveX: moveX / len, moveY: moveY / len } : { moveX, moveY };
}

export function resolveEffectiveMoveAxes(
  moveX: number,
  moveY: number,
  latchedX: number,
  latchedY: number,
  invert: boolean,
) {
  const mx = Math.abs(moveX) > MOVE_INPUT_DEADZONE ? moveX : latchedX;
  const my = Math.abs(moveY) > MOVE_INPUT_DEADZONE ? moveY : latchedY;
  return invert ? { mx: -mx, my: -my } : { mx, my };
}

export function resolveWorldClampBounds(
  arena: Pick<PackedArena, 'blastZone' | 'worldBounds'>,
): BlastZone {
  const wb = arena.worldBounds ?? arena.blastZone;
  return {
    left: Math.max(sim.WORLD_COORD_MIN, wb.left),
    right: Math.min(sim.WORLD_COORD_MAX, wb.right),
    top: Math.max(sim.WORLD_COORD_MIN, wb.top),
    bottom: Math.min(sim.WORLD_COORD_MAX, wb.bottom),
  };
}

export function isLocomotionActionBusy(s: PlayerActionState): boolean {
  return !NON_BUSY.has(s);
}

export function applyStandingPlatformCarry(
  body: Pick<PlayerKinematicsBody, 'x' | 'y'>,
  plat: Pick<geo.KinematicPlatform, 'vx' | 'vy' | 'kind' | 'conveyorSpeed'>,
): void {
  body.x +=
    plat.vx * sim.DT +
    (plat.kind === 'conveyor' && plat.conveyorSpeed ? plat.conveyorSpeed * sim.DT : 0);
  body.y += plat.vy * sim.DT;
}

export function tryApplyJumpKinematics(
  b: LocomotionPlayerState,
  def: Pick<FighterDef, 'jumpSpeed'>,
  jumpMult: number,
): 'ground' | 'air' | null {
  const ground = b.grounded || b.coyoteTicks > 0;
  if (!ground && b.jumpsLeft <= 0) return null;
  if (ground) {
    b.vy = -def.jumpSpeed * jumpMult;
    b.grounded = false;
    b.standingPlatformId = null;
    b.coyoteTicks = 0;
  } else {
    b.jumpsLeft -= 1;
    b.vy = -sim.DOUBLE_JUMP_SPEED * (def.jumpSpeed / sim.JUMP_SPEED) * jumpMult;
  }
  b.jumpBufferTicks = 0;
  b.fastFalling = false;
  return ground ? 'ground' : 'air';
}

/** Pure deterministic kinematics integration shared verbatim by engine and web predictor. */
export function stepPlayerKinematicsBody(
  b: PlayerKinematicsBody,
  p: PlayerKinematicsStepParams,
): void {
  const { arena: ar, zone: z, mx, my, fighterDef: def, effectiveSpeedMult: spd, slippery: sl } = p;
  const dt = sim.DT;
  const maxRun = def.runSpeed * spd;
  const hs = b.hitstunTicks > 0;
  if (p.canSteer && Math.abs(mx) > MOVE_INPUT_DEADZONE) {
    if (!p.actionBusy && !hs) b.aimX = b.facing = mx > 0 ? 1 : -1;
    const steer = hs ? 0.25 : p.actionState === 'air_dodge' ? 0.2 : 1;
    const baseA = hs && !b.grounded ? 1550 : b.grounded ? sim.GROUND_ACCEL : sim.AIR_ACCEL;
    const slip = b.grounded && (sl || z.frictionMult < 0.3) ? 0.45 : 1;
    const dir = mx > 0 ? 1 : -1;
    const proj = b.vx * dir;
    const turn = !hs && proj < 0 && slip === 1 ? (b.grounded ? 1.35 : 1.15) : 1;
    const acc = baseA * spd * steer * slip * turn;
    if (proj < maxRun)
      b.vx += dir * Math.min(acc * Math.abs(mx) * dt, maxRun - proj + acc * dt * 0.15);
  }
  if (b.grounded) {
    const f =
      sim.GROUND_FRICTION *
      ar.frictionMult *
      (sl ? sim.PLAYER_SLIPPERY_FRICTION_MULT : 1) *
      z.frictionMult *
      (p.dashing ? 0.25 : 1);
    b.vx *= Math.exp(-Math.max(0, f) * dt);
    if (Math.abs(mx) < MOVE_INPUT_DEADZONE && Math.abs(b.vx) < 8 && !sl && z.frictionMult > 0.3)
      b.vx = 0;
  } else b.vx *= Math.exp(-(hs ? sim.AIR_DRAG * 0.45 : sim.AIR_DRAG) * dt);
  if (ar.beltPlane) {
    const zSpd = maxRun * (b.grounded ? 0.78 : 0.58);
    if (p.canSteer && Math.abs(my) > MOVE_INPUT_DEADZONE && !hs) b.vz = clamp(my, -1, 1) * zSpd;
    else if (Math.abs((b.vz *= Math.exp(-16 * dt))) < 6) b.vz = 0;
    b.z = clamp(b.z + b.vz * dt, ar.beltPlane.minZ, ar.beltPlane.maxZ);
    b.fastFalling = false;
    b.dropThroughTicks = 0;
  }
  let gY = clamp(
    ar.gravityY * p.gravityMult,
    sim.EFFECTIVE_GRAVITY_Y_MIN,
    sim.EFFECTIVE_GRAVITY_Y_MAX,
  );
  if (p.actionState === 'up_special' && def.upSpecialKind === 'peach_float_spin') gY *= 0.55;
  b.vx += (ar.gravityX + z.forceX) * dt;
  if (!b.grounded) {
    if (!ar.beltPlane && !hs && b.vy > 20 && my > 0.65) b.fastFalling = true;
    b.vy += (gY * (b.fastFalling ? 1.55 : 1.0) + z.forceY) * dt;
    if (!hs) {
      const cap = b.fastFalling ? sim.FAST_FALL_SPEED : def.fallSpeed;
      if (b.vy > cap) b.vy = cap;
    }
  } else b.vy += z.forceY * dt;
  const v = clampVector2D(b.vx, b.vy, sim.TERMINAL_SPEED);
  b.vx = v.x;
  b.vy = v.y;
  const wb = ar.worldBounds;
  b.x = clamp(b.x + b.vx * dt, wb.left, wb.right);
  b.y = clamp(b.y + b.vy * dt, wb.top, wb.bottom);
  if (ar.beltRoadBounds) clampBeltRoadX(b, ar.beltRoadBounds);
}

/** Pure non-hitstun 30Hz locomotion step used by client prediction and parity tests. */
export function stepPlayerLocomotionTick(
  s: LocomotionPlayerState,
  inp: LocomotionTickInput,
  env: LocomotionStepEnv,
): { readonly jumpTriggered: 'ground' | 'air' | null; readonly droppedThrough: boolean } {
  const def = getFighterDef(s.fighterId);
  const previousX = s.x;
  const previousZ = s.z;
  if (s.coyoteTicks > 0) s.coyoteTicks -= 1;
  if (s.jumpBufferTicks > 0) s.jumpBufferTicks -= 1;
  if (s.dropThroughTicks > 0) s.dropThroughTicks -= 1;
  const { mx, my } = resolveEffectiveMoveAxes(
    inp.moveX,
    inp.moveY,
    inp.latchedMoveX,
    inp.latchedMoveY,
    s.invertControls,
  );
  if (inp.jumpPressed) s.jumpBufferTicks = sim.JUMP_BUFFER_TICKS;
  const st =
    s.grounded && s.standingPlatformId
      ? (env.platforms.find(
          (pl) =>
            pl.id === s.standingPlatformId &&
            pl.state !== 'broken' &&
            isWithinBeltPlatformDepth(pl, env.arena.beltPlane ? s.z : undefined),
        ) ?? null)
      : null;
  if (st) applyStandingPlatformCarry(s, st);
  else if (
    s.grounded &&
    s.standingPlatformId &&
    (!env.arena.beltRoadProps ||
      findBeltPillarSupport(s, s.y, env.arena.beltRoadProps)?.id !== s.standingPlatformId)
  ) {
    s.grounded = false;
    s.standingPlatformId = null;
  }
  const actionBusy = isLocomotionActionBusy(s.actionState);
  let droppedThrough = false;
  let jumpTriggered: 'ground' | 'air' | null = null;
  if (!actionBusy) {
    if (!env.arena.beltPlane && s.grounded && my > 0.65 && st?.passThrough) {
      s.dropThroughTicks = sim.DROP_THROUGH_TICKS;
      s.grounded = false;
      s.standingPlatformId = null;
      s.y += 4;
      s.vy = Math.max(s.vy, 110);
      droppedThrough = true;
    }
    if (
      s.jumpBufferTicks > 0 &&
      (jumpTriggered = tryApplyJumpKinematics(s, def, s.jumpMult)) !== null
    ) {
      s.actionState = 'jump';
    }
  }
  const prevX = s.x;
  const prevY = s.y;
  stepPlayerKinematicsBody(s, {
    mx,
    my,
    fighterDef: def,
    actionState: s.actionState,
    actionBusy,
    canSteer: true,
    effectiveSpeedMult: s.speedMult * env.zone.speedMult,
    gravityMult: s.gravityMult,
    slippery: s.slippery,
    dashing: s.dashing,
    arena: env.arena,
    zone: env.zone,
  });
  if (env.arena.beltPlane && env.arena.beltRoadProps) {
    clampBeltGateX(s, previousX, previousZ, env.arena.beltPlane.minZ, env.arena.beltRoadProps);
  }
  let landedId: string | null = null;
  const r = s.radius;
  const sid = s.standingPlatformId;
  const depth = env.arena.beltPlane ? s.z : undefined;
  for (let i = 0; i < env.platforms.length; i++) {
    const plat = env.platforms[i];
    if (
      !plat ||
      plat.state === 'broken' ||
      plat.kind === 'bumper' ||
      plat.kind === 'spring' ||
      !isWithinBeltPlatformDepth(plat, depth)
    )
      continue;
    const box = geo.fillPlatformAabb(plat, PLAT_AABB);
    if (plat.passThrough) {
      if (s.dropThroughTicks > 0) continue;
      const sy = geo.resolvePassThroughSurfaceY(s.x, s.y, prevY, s.vy, r, r, 0.45, sid, plat, box);
      if (sy !== null) {
        s.y = sy - r;
        s.vy = 0;
        landedId = plat.id;
      }
    } else if (geo.resolveSolidPlatformLocomotion(s, box, prevX, prevY, false)) landedId = plat.id;
  }
  if (s.vy >= 0 && env.arena.beltRoadProps) {
    const pillar = findBeltPillarSupport(s, prevY, env.arena.beltRoadProps);
    if (pillar) {
      s.y = pillar.y - pillar.h * 0.5 - s.radius;
      s.vy = 0;
      landedId = pillar.id;
    }
  }
  if (env.arena.beltRoadBounds) clampBeltRoadX(s, env.arena.beltRoadBounds);
  if (env.arena.beltPlane && env.arena.beltRoadProps) {
    clampBeltGateX(s, previousX, previousZ, env.arena.beltPlane.minZ, env.arena.beltRoadProps);
  }
  s.grounded = landedId !== null;
  s.standingPlatformId = landedId;
  if (landedId !== null) {
    s.jumpsLeft = def.airJumps;
    s.fastFalling = false;
    s.coyoteTicks = sim.COYOTE_TICKS;
  }
  if (!actionBusy) {
    const moved = Math.abs(s.vx) > 22 || (env.arena.beltPlane !== undefined && Math.abs(s.vz) > 22);
    s.actionState = s.grounded ? (moved ? 'run' : 'idle') : s.vy < 0 ? 'jump' : 'fall';
  }
  return { jumpTriggered, droppedThrough };
}
