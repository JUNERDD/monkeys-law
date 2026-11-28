import { describe, expect, it } from 'vitest';
import {
  BLAST_ZONE_DEFAULT,
  COYOTE_TICKS,
  DOUBLE_JUMP_SPEED,
  DROP_THROUGH_TICKS,
  GRAVITY_Y,
  JUMP_SPEED,
  PackedPlayerSchema,
  createMutablePlatformAabb,
  fillPlatformAabb,
  getFighterDef,
  getPlatformSurfaceYAtX,
  isFastValidSnapshotMessage,
  isLocomotionActionBusy,
  normalizeMoveStick,
  resolveEffectiveMoveAxes,
  resolvePassThroughSurfaceY,
  resolveSolidPlatformLocomotion,
  stepPlayerLocomotionTick,
  type KinematicPlatform,
  type LocomotionPlayerState,
  type LocomotionStepEnv,
  type PackedPlayer,
  type ServerSnapshot,
} from '../index.js';

function makePlatform(overrides: Partial<KinematicPlatform> = {}): KinematicPlatform {
  return {
    id: 'deck_main',
    x: 0,
    y: 220,
    w: 800,
    h: 40,
    kind: 'solid',
    passThrough: false,
    vx: 0,
    vy: 0,
    state: 'intact',
    ...overrides,
  };
}

function makeLocomotionState(
  overrides: Partial<LocomotionPlayerState> = {},
): LocomotionPlayerState {
  return {
    fighterId: 'bramble',
    x: 0,
    y: 178,
    vx: 0,
    vy: 0,
    z: 0,
    vz: 0,
    aimX: 1,
    radius: 22,
    facing: 1,
    grounded: true,
    standingPlatformId: 'deck_main',
    coyoteTicks: COYOTE_TICKS,
    jumpBufferTicks: 0,
    jumpsLeft: 1,
    dropThroughTicks: 0,
    fastFalling: false,
    hitstunTicks: 0,
    actionState: 'idle',
    dashing: false,
    invertControls: false,
    slippery: false,
    speedMult: 1,
    jumpMult: 1,
    gravityMult: 1,
    ...overrides,
  };
}

function makeEnv(
  overrides: {
    readonly platforms?: LocomotionStepEnv['platforms'];
    readonly beltPlane?: LocomotionStepEnv['arena']['beltPlane'];
  } = {},
): LocomotionStepEnv {
  return {
    platforms: overrides.platforms ?? [makePlatform()],
    arena: {
      frictionMult: 1,
      gravityX: 0,
      gravityY: GRAVITY_Y,
      beltPlane: overrides.beltPlane,
      worldBounds: { left: -3000, right: 3000, top: -2000, bottom: 2000 },
    },
    zone: {
      speedMult: 1,
      frictionMult: 1,
      forceX: 0,
      forceY: 0,
    },
  };
}

function makeBasePackedPlayer(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base: PackedPlayer = {
    id: 'p1',
    name: 'Alice',
    color: '#FF595E',
    isBot: false,
    isHost: true,
    connected: true,
    lifecycle: 'ALIVE',
    x: 0,
    y: 178,
    vx: 0,
    vy: 0,
    aimX: 1,
    aimY: 0,
    radius: 22,
    scale: 1,
    dashing: false,
    dashCooldownRatio: 0,
    abilityCooldownRatio: 0,
    fallProgress: 0,
    score: 0,
    badgeEmoji: null,
    invertControls: false,
    slippery: false,
    impulseImmune: false,
    fighterId: 'bramble',
    damagePct: 0,
    stocks: 3,
    facing: 1,
    grounded: true,
    jumpsLeft: 1,
    actionState: 'idle',
    actionTick: 0,
    attackDir: null,
    shieldHp: 100,
    hitstunTicks: 0,
    invulnTicks: 0,
    chargeRatio: 0,
    heldItem: null,
    heldItemUses: 0,
    koType: null,
  };
  return { ...base, ...overrides };
}

function wrapInSnapshotMsg(player: Record<string, unknown>): Record<string, unknown> {
  const snap: ServerSnapshot = {
    tick: 10,
    roundTick: 10,
    phase: 'ROUND_ACTIVE',
    phaseTimeLeftSec: 60,
    round: 1,
    totalRounds: 3,
    arena: {
      mapId: 'crownhold_keep',
      blastZone: { ...BLAST_ZONE_DEFAULT },
      platforms: [],
      props: [],
      lavaY: null,
      suddenDeath: false,
      radius: 1300,
      baseRadius: 1300,
      minRadius: 480,
      shrinkWarning: false,
      bumpBorder: false,
      gravityX: 0,
      gravityY: GRAVITY_Y,
      frictionMult: 1,
      themeTint: null,
    },
    players: [player as unknown as PackedPlayer],
    entities: [],
    zones: [],
    events: [],
  };
  return { type: 'SNAPSHOT', snapshot: snap };
}

describe('Shared Kinematics Kernel & PackedPlayer Telemetry Contract', () => {
  it('validates optional lastAckSeq/speedMult/jumpMult/gravityMult in parity between Zod and fast validator', () => {
    const validCases: Record<string, unknown>[] = [
      makeBasePackedPlayer(),
      makeBasePackedPlayer({ lastAckSeq: 0 }),
      makeBasePackedPlayer({ lastAckSeq: 42, speedMult: 1.35, jumpMult: 1.2, gravityMult: 0.75 }),
      makeBasePackedPlayer({ lastAckSeq: 9999, speedMult: 10, jumpMult: 10, gravityMult: 0 }),
      makeBasePackedPlayer({ gravityMult: 10 }),
    ];
    for (const candidate of validCases) {
      expect(PackedPlayerSchema.safeParse(candidate).success).toBe(true);
      expect(isFastValidSnapshotMessage(wrapInSnapshotMsg(candidate))).toBe(true);
    }

    const invalidCases: Record<string, unknown>[] = [
      makeBasePackedPlayer({ lastAckSeq: -1 }),
      makeBasePackedPlayer({ lastAckSeq: 1.5 }),
      makeBasePackedPlayer({ speedMult: 0 }),
      makeBasePackedPlayer({ speedMult: -1 }),
      makeBasePackedPlayer({ speedMult: 10.01 }),
      makeBasePackedPlayer({ jumpMult: 0 }),
      makeBasePackedPlayer({ jumpMult: 10.5 }),
      makeBasePackedPlayer({ gravityMult: -0.01 }),
      makeBasePackedPlayer({ gravityMult: 10.1 }),
    ];
    for (const candidate of invalidCases) {
      expect(PackedPlayerSchema.safeParse(candidate).success).toBe(false);
      expect(isFastValidSnapshotMessage(wrapInSnapshotMsg(candidate))).toBe(false);
    }
  });

  it('normalizes movement vectors, applies deadzone latches, and mirrors invertControls', () => {
    const diag = normalizeMoveStick(1, 1);
    expect(Math.hypot(diag.moveX, diag.moveY)).toBeCloseTo(1, 6);
    expect(normalizeMoveStick(Number.NaN, 0)).toEqual({ moveX: 0, moveY: 0 });

    expect(resolveEffectiveMoveAxes(0.02, 0, 0.9, -0.5, false)).toEqual({ mx: 0.9, my: -0.5 });
    expect(resolveEffectiveMoveAxes(0.8, -0.4, 0, 0, true)).toEqual({ mx: -0.8, my: 0.4 });
  });

  it('computes platform geometry, seesaw surfaces, pass-through landing, and solid swept collisions', () => {
    const seesaw = makePlatform({
      id: 'ss',
      x: 0,
      y: 100,
      w: 200,
      h: 20,
      tilt: 0.2,
      isSeesaw: true,
    });
    expect(getPlatformSurfaceYAtX(seesaw, 50)).toBeCloseTo(90 + Math.tan(0.2) * 50, 6);
    const nonSeesawTilted = makePlatform({ id: 'dec', x: 0, y: 100, w: 200, h: 20, tilt: 0.3 });
    expect(getPlatformSurfaceYAtX(nonSeesawTilted, 50)).toBe(90);

    // Wire-packed seesaw (kind: 'moving', passThrough: true, tilt != 0, no internal isSeesaw flag)
    // must match engine seesaw tilt math while tilted bumpers stay flat (#32.4)
    const packedSeesaw = makePlatform({
      id: 'arcade_seesaw',
      x: 0,
      y: 70,
      w: 260,
      h: 20,
      kind: 'moving',
      passThrough: true,
      tilt: -0.24,
    });
    expect(getPlatformSurfaceYAtX(packedSeesaw, -100)).toBeCloseTo(60 + Math.tan(-0.24) * -100, 6);
    const packedBumper = makePlatform({
      id: 'arcade_bumper_left',
      x: -420,
      y: 55,
      w: 58,
      h: 58,
      kind: 'bumper',
      passThrough: false,
      tilt: -0.35,
    });
    expect(getPlatformSurfaceYAtX(packedBumper, -400)).toBe(55 - 29);

    const passPlat = makePlatform({
      id: 'pt',
      y: 120,
      h: 20,
      kind: 'passthrough',
      passThrough: true,
    });
    const box = fillPlatformAabb(passPlat, createMutablePlatformAabb());
    expect(resolvePassThroughSurfaceY(0, 92, 80, 120, 22, 22, 0.45, null, passPlat, box)).toBe(110);
    expect(
      resolvePassThroughSurfaceY(0, 92, 80, -200, 22, 22, 0.45, null, passPlat, box),
    ).toBeNull();

    const solidBox = fillPlatformAabb(
      makePlatform({ x: 0, y: 200, w: 200, h: 40 }),
      createMutablePlatformAabb(),
    );
    const fallingBody = { x: 0, y: 210, vx: 0, vy: 500, radius: 22 };
    expect(resolveSolidPlatformLocomotion(fallingBody, solidBox, 0, 150, false)).toBe(true);
    expect(fallingBody.y).toBe(158);
    expect(fallingBody.vy).toBe(0);

    const ceilingBody = { x: 0, y: 230, vx: 0, vy: -400, radius: 22 };
    expect(resolveSolidPlatformLocomotion(ceilingBody, solidBox, 0, 250, false)).toBe(false);
    expect(ceilingBody.y).toBe(242);
    expect(ceilingBody.vy).toBe(0);
  });

  it('steps ground walk, turnaround, jump, double-jump, coyote jump, and pass-through drop-through identically to engine rules', () => {
    const def = getFighterDef('bramble');
    const s = makeLocomotionState();
    const env = makeEnv();

    const walkRes = stepPlayerLocomotionTick(
      s,
      { moveX: 1, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
      env,
    );
    expect(walkRes.jumpTriggered).toBeNull();
    expect(s.vx).toBeGreaterThan(50);
    expect(s.x).toBeGreaterThan(0);
    expect(s.actionState).toBe('run');

    // Ground jump -> liftoff with exact -def.jumpSpeed * jumpMult (plus 1 tick gravity)
    s.jumpMult = 1.2;
    const j1 = stepPlayerLocomotionTick(
      s,
      { moveX: 1, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: true },
      env,
    );
    expect(j1.jumpTriggered).toBe('ground');
    expect(s.grounded).toBe(false);
    expect(s.vy).toBeCloseTo(-def.jumpSpeed * 1.2 + GRAVITY_Y * (1 / 30), 4);
    expect(s.actionState).toBe('jump');

    // Air double jump
    const j2 = stepPlayerLocomotionTick(
      s,
      { moveX: 0, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: true },
      env,
    );
    expect(j2.jumpTriggered).toBe('air');
    expect(s.jumpsLeft).toBe(0);
    expect(s.vy).toBeCloseTo(
      -DOUBLE_JUMP_SPEED * (def.jumpSpeed / JUMP_SPEED) * 1.2 + GRAVITY_Y * (1 / 30),
      4,
    );

    // Coyote jump right after stepping off ledge
    const coyoteState = makeLocomotionState({
      x: 500,
      y: 178,
      grounded: false,
      standingPlatformId: null,
      coyoteTicks: 2,
      jumpsLeft: 1,
    });
    const jc = stepPlayerLocomotionTick(
      coyoteState,
      { moveX: 0, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: true },
      env,
    );
    expect(jc.jumpTriggered).toBe('ground');
    expect(coyoteState.jumpsLeft).toBe(1);

    // Pass-through drop-through
    const ptPlat = makePlatform({
      id: 'pt1',
      y: 120,
      h: 20,
      kind: 'passthrough',
      passThrough: true,
    });
    const dropState = makeLocomotionState({ y: 88, grounded: true, standingPlatformId: 'pt1' });
    const dropRes = stepPlayerLocomotionTick(
      dropState,
      { moveX: 0, moveY: 1, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
      makeEnv({ platforms: [ptPlat] }),
    );
    expect(dropRes.droppedThrough).toBe(true);
    expect(dropState.grounded).toBe(false);
    expect(dropState.dropThroughTicks).toBe(DROP_THROUGH_TICKS);
  });

  it('supports conveyor carry, free horizontal belt travel, depth limits, and busy melee steering', () => {
    const conv = makePlatform({ id: 'conv', kind: 'conveyor', conveyorSpeed: 180 });
    const cs = makeLocomotionState({ standingPlatformId: 'conv' });
    stepPlayerLocomotionTick(
      cs,
      { moveX: 0, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
      makeEnv({ platforms: [conv] }),
    );
    expect(cs.x).toBeCloseTo(180 * (1 / 30), 4);

    // Walking reaches the lane edge while horizontal travel continues along the stage.
    const beltState = makeLocomotionState({ x: 390, z: 135, speedMult: 1.5 });
    const beltEnv = makeEnv({
      beltPlane: { minZ: -140, maxZ: 140, groundY: 200 },
    });
    stepPlayerLocomotionTick(
      beltState,
      { moveX: 1, moveY: 1, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
      beltEnv,
    );
    expect(beltState.z).toBe(140);
    for (let i = 0; i < 10; i++) {
      stepPlayerLocomotionTick(
        beltState,
        { moveX: 1, moveY: 1, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
        beltEnv,
      );
    }
    expect(beltState.x).toBeGreaterThan(420);
    expect(beltState.z).toBe(140);

    // Busy melee attack still allows steering without flipping facing or overwriting actionState
    expect(isLocomotionActionBusy('jab_1')).toBe(true);
    expect(isLocomotionActionBusy('run')).toBe(false);
    const meleeState = makeLocomotionState({ actionState: 'jab_1', facing: 1 });
    stepPlayerLocomotionTick(
      meleeState,
      { moveX: -1, moveY: 0, latchedMoveX: 0, latchedMoveY: 0, jumpPressed: false },
      makeEnv(),
    );
    expect(meleeState.vx).toBeLessThan(0);
    expect(meleeState.facing).toBe(1);
    expect(meleeState.actionState).toBe('jab_1');
  });
});
