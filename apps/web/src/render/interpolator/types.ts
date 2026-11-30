import {
  COYOTE_TICKS,
  DT,
  clamp,
  computeBumperContact,
  createMutablePlatformAabb,
  fillPlatformAabb,
  getFighterDef,
  getPlatformSurfaceYAtX,
  isSpringContact,
  normalize2D,
  resolveWorldClampBounds,
  stepPlayerLocomotionTick,
} from '@monkeys-law/shared';
import type {
  LocomotionPlayerState,
  LocomotionStepEnv,
  LocomotionTickInput,
  PackedPlatform,
  PackedPlayer,
  PackedZone,
  PlayerActionState,
  ServerSnapshot,
} from '@monkeys-law/shared';
import type { LocalFeedbackState } from '../arena/localInputFeedbackTracker.js';

export const TELEPORT_SNAP_THRESHOLD = 140;

export interface SampleLocalFeedbackState extends LocalFeedbackState {
  readonly predictedLocalPlayer?: PackedPlayer | null;
  readonly predictionDtSec?: number;
}
export interface TimestampedSnapshot {
  readonly receivedAtMs: number;
  readonly snapshot: ServerSnapshot;
}
export interface InterpolatedFrame {
  readonly snapshot: ServerSnapshot;
  readonly renderTimeMs: number;
  readonly alpha: number;
  readonly bufferedCount: number;
}
export interface PlayerDiscontinuitySnapshot {
  readonly id?: string | null;
  readonly lifecycle: PackedPlayer['lifecycle'] | null;
  readonly stocks: number;
  readonly x: number;
  readonly y: number;
}
export interface ZoneLocomotionInfluence {
  readonly speedMult: number;
  readonly frictionMult: number;
  readonly forceX: number;
  readonly forceY: number;
  readonly touchesBouncy: boolean;
}
export interface LocalJumpFeedbackContext {
  readonly player: PackedPlayer;
  readonly sfxId: 'jump_whoosh' | 'double_jump';
}
export interface SlotPostSnapshot {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly vx: number;
  readonly vy: number;
  readonly vz: number;
  readonly coyoteTicks: number;
  readonly dropThroughTicks: number;
  readonly jumpBufferTicks: number;
  readonly fastFalling: boolean;
}
export interface PredictedInputSlot extends LocomotionTickInput {
  readonly minSeq: number;
  readonly maxSeq: number;
  latchedMoveX: number;
  latchedMoveY: number;
  latchedMoveXSeq: number;
  latchedMoveYSeq: number;
  jumpPressed: boolean;
  jumpPressSeq: number;
  post: SlotPostSnapshot;
}

const YIELD_ACTIONS: ReadonlySet<PlayerActionState> = new Set([
  'hitstun',
  'dizzy',
  'ledge_hang',
  'respawn',
  'shield',
  'parry',
  'smash_charge',
  'special',
  'up_special',
  'down_special',
  'ultimate',
  'air_dodge',
]);
const PROBE_AABB = createMutablePlatformAabb();

export function shouldSnapPosition(ax: number, ay: number, bx: number, by: number): boolean {
  return Math.hypot(bx - ax, by - ay) > TELEPORT_SNAP_THRESHOLD;
}

export function hasPlayerDiscontinuity(
  prev: PlayerDiscontinuitySnapshot,
  next: PackedPlayer,
): boolean {
  if (prev.id !== undefined && prev.id !== next.id) return true;
  if (prev.lifecycle !== 'ALIVE' && next.lifecycle === 'ALIVE') return true;
  if (prev.stocks !== next.stocks) return true;
  return shouldSnapPosition(prev.x, prev.y, next.x, next.y);
}

export function findStandingPlatform(
  x: number,
  y: number,
  radius: number,
  platforms: readonly PackedPlatform[],
): PackedPlatform | null {
  let best: PackedPlatform | null = null;
  let bestDist = 15;
  const footY = y + radius;
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!plat || plat.state === 'broken' || plat.kind === 'bumper' || plat.kind === 'spring')
      continue;
    const box = fillPlatformAabb(plat, PROBE_AABB);
    if (x + radius * 0.45 < box.left || x - radius * 0.45 > box.right) continue;
    const dist = Math.abs(footY - getPlatformSurfaceYAtX(plat, x));
    if (dist < bestDist) {
      bestDist = dist;
      best = plat;
    }
  }
  return best;
}

export function overlapsFixturePlatform(
  x: number,
  y: number,
  radius: number,
  platforms: readonly PackedPlatform[],
): boolean {
  const probeR = radius + 8;
  for (let i = 0; i < platforms.length; i++) {
    const plat = platforms[i];
    if (!plat || plat.state === 'broken') continue;
    if (
      plat.kind === 'bumper' &&
      computeBumperContact(x, y, probeR, plat, fillPlatformAabb(plat, PROBE_AABB))
    ) {
      return true;
    }
    if (
      plat.kind === 'spring' &&
      isSpringContact(x, y, probeR, probeR, 0.75, 0, -50, fillPlatformAabb(plat, PROBE_AABB))
    ) {
      return true;
    }
  }
  return false;
}

export function computeZoneLocomotionInfluence(
  x: number,
  y: number,
  radius: number,
  zones: readonly PackedZone[],
): ZoneLocomotionInfluence {
  let speedMult = 1;
  let frictionMult = 1;
  let forceX = 0;
  let forceY = 0;
  let touchesBouncy = false;
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z || z.phase === 'telegraph') continue;
    const overlaps =
      (z.shape === 'rect' || z.shape === 'beam' || z.shape === 'column') &&
      z.w !== undefined &&
      z.h !== undefined
        ? Math.abs(x - z.x) <= z.w * 0.5 + radius && Math.abs(y - z.y) <= z.h * 0.5 + radius
        : Math.hypot(x - z.x, y - z.y) <= z.radius + radius * 0.25;
    if (!overlaps) continue;
    if (z.effect === 'bouncy') {
      touchesBouncy = true;
      continue;
    }
    if (z.visualKind === 'acid_pool' || z.visualKind === 'blossom_vortex') continue;
    const dx = x - z.x;
    const dy = y - z.y;
    const d = Math.hypot(dx, dy);
    if (z.effect === 'ice') frictionMult *= 0.12;
    else if (z.effect === 'sticky') {
      speedMult *= 0.45;
      frictionMult *= 2.4;
    } else if (z.effect === 'speed') {
      speedMult *=
        z.visualKind === 'overdrive_beacon'
          ? 1.25
          : clamp(1 + Math.abs(z.strength) / 350, 1.3, 2.2);
    } else if (z.effect === 'gravity' && d > 4) {
      forceX += (-dx / d) * z.strength * 2.5;
      forceY += (-dy / d) * z.strength * 2.5;
    } else if (
      z.effect === 'repel' ||
      (z.effect === 'custom' &&
        (z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined))
    ) {
      const hasDir = z.visualKind === 'wind_tunnel' || z.dirX !== undefined || z.dirY !== undefined;
      const dir = hasDir ? normalize2D(z.dirX ?? 1, z.dirY ?? 0) : null;
      const ux = dir ? (dir.length > 1e-4 ? dir.x : 1) : d > 1e-4 ? dx / d : 1;
      const uy = dir ? (dir.length > 1e-4 ? dir.y : 0) : d > 1e-4 ? dy / d : 0;
      forceX += ux * z.strength * 2.5;
      forceY += uy * z.strength * 2.5;
    }
  }
  return { speedMult, frictionMult, forceX, forceY, touchesBouncy };
}

export function buildPredictionStepEnv(
  snap: ServerSnapshot,
  zoneInf: ZoneLocomotionInfluence,
): LocomotionStepEnv {
  return {
    platforms: snap.arena.platforms,
    arena: {
      frictionMult: snap.arena.frictionMult,
      gravityX: snap.arena.gravityX,
      gravityY: snap.arena.gravityY,
      beltPlane: snap.arena.beltPlane,
      worldBounds: resolveWorldClampBounds(snap.arena),
      ...(snap.pveState?.stageStyle === 'belt_scroll' && snap.arena.playableBounds
        ? { beltRoadBounds: snap.arena.playableBounds, beltRoadProps: snap.arena.props }
        : {}),
    },
    zone: zoneInf,
  };
}

export function captureLocomotionPost(s: LocomotionPlayerState): SlotPostSnapshot {
  return {
    x: s.x,
    y: s.y,
    z: s.z,
    vx: s.vx,
    vy: s.vy,
    vz: s.vz,
    coyoteTicks: s.coyoteTicks,
    dropThroughTicks: s.dropThroughTicks,
    jumpBufferTicks: s.jumpBufferTicks,
    fastFalling: s.fastFalling,
  };
}

export function shouldYieldLocalPrediction(
  snap: ServerSnapshot,
  p: PackedPlayer,
  standingPlat: PackedPlatform | null,
  zoneInf: ZoneLocomotionInfluence,
  nowMs: number,
  divergenceYieldUntilMs: number,
): boolean {
  const standingMoving =
    standingPlat !== null &&
    (Math.abs(standingPlat.vx) > 1 ||
      Math.abs(standingPlat.vy) > 1 ||
      Math.abs(standingPlat.tilt ?? 0) > 1e-4);
  return (
    (snap.phase !== 'ROUND_ACTIVE' && snap.phase !== 'LOBBY_WARMUP') ||
    p.lastAckSeq === undefined ||
    p.lifecycle !== 'ALIVE' ||
    p.hitstunTicks > 0 ||
    YIELD_ACTIONS.has(p.actionState) ||
    p.mountKind !== undefined ||
    zoneInf.touchesBouncy ||
    standingMoving ||
    overlapsFixturePlatform(p.x, p.y, p.radius, snap.arena.platforms) ||
    nowMs < divergenceYieldUntilMs
  );
}

export function createAnchoredLocomotionState(
  p: PackedPlayer,
  standingPlat: PackedPlatform | null,
  m: SlotPostSnapshot | null,
  authTimers?: { readonly coyoteTicks: number; readonly dropThroughTicks: number },
): LocomotionPlayerState {
  const def = getFighterDef(p.fighterId);
  return {
    fighterId: p.fighterId,
    x: p.x,
    y: p.y,
    vx: p.vx,
    vy: p.vy,
    z: p.z ?? 0,
    vz: m && Math.abs((p.z ?? 0) - m.z) <= 4 ? m.vz : 0,
    aimX: p.aimX,
    radius: p.radius,
    facing: p.facing,
    grounded: p.grounded,
    standingPlatformId: standingPlat?.id ?? null,
    coyoteTicks: p.grounded ? COYOTE_TICKS : (m?.coyoteTicks ?? authTimers?.coyoteTicks ?? 0),
    jumpBufferTicks: m?.jumpBufferTicks ?? 0,
    jumpsLeft: p.jumpsLeft,
    dropThroughTicks: p.grounded ? 0 : (m?.dropThroughTicks ?? authTimers?.dropThroughTicks ?? 0),
    fastFalling: !p.grounded && (m?.fastFalling || p.vy >= def.fallSpeed + 20),
    hitstunTicks: 0,
    actionState: p.actionState,
    dashing: p.dashing,
    invertControls: p.invertControls,
    slippery: p.slippery,
    speedMult: p.speedMult ?? 1,
    jumpMult: p.jumpMult ?? 1,
    gravityMult: p.gravityMult ?? 1,
  };
}

export function projectPredictedVisualState(
  state: LocomotionPlayerState,
  snap: ServerSnapshot,
  input: LocomotionTickInput,
  accumulatorSec: number,
) {
  const alpha = clamp(accumulatorSec / DT, 0, 1);
  const scratch: LocomotionPlayerState = { ...state };
  const zInf = computeZoneLocomotionInfluence(scratch.x, scratch.y, scratch.radius, snap.zones);
  const res = stepPlayerLocomotionTick(scratch, input, buildPredictionStepEnv(snap, zInf));
  const immediateJump = res.jumpTriggered !== null;
  const useProj = immediateJump || alpha >= 0.5;
  return {
    x: state.x + (scratch.x - state.x) * alpha,
    y: state.y + (scratch.y - state.y) * alpha,
    z: state.z + (scratch.z - state.z) * alpha,
    vx: state.vx + (scratch.vx - state.vx) * alpha,
    vy: state.vy + (scratch.vy - state.vy) * alpha,
    grounded: useProj ? scratch.grounded : state.grounded,
    jumpsLeft: useProj ? scratch.jumpsLeft : state.jumpsLeft,
    facing: scratch.facing,
    actionState: immediateJump
      ? ('jump' as const)
      : alpha > 0 && scratch.actionState === 'run' && state.actionState === 'idle'
        ? ('run' as const)
        : useProj
          ? scratch.actionState
          : state.actionState,
  };
}
