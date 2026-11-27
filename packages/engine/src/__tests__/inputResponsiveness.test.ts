import { describe, expect, it } from 'vitest';
import {
  ACTION_BUFFER_TICKS,
  ATTACK_KIT,
  SMASH_CHARGE_COMMIT_TICKS,
  TICK_RATE,
} from '@monkeys-law/shared';
import {
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  applyWeaponGrantToPlayer,
  createPlayerState,
  createWorld,
  hasBufferedAction,
  ingestPlayerInput,
  populateMapLayout,
  stepSimulation,
  type PlayerInput,
} from '../index.js';

function makeInput(seq: number, overrides: Partial<PlayerInput> = {}): PlayerInput {
  return {
    seq,
    moveX: 0,
    moveY: 0,
    jump: false,
    attack: false,
    special: false,
    shield: false,
    downSkill: false,
    ultimate: false,
    throwItem: false,
    ...overrides,
  };
}

function makeDuelWorld() {
  const world = createWorld({
    matchSeed: 4242,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 60,
    mapId: 'crownhold_keep',
    arenaEventsEnabled: false,
  });
  populateMapLayout(world, 'crownhold_keep');
  const p1 = createPlayerState({
    id: 'p1',
    name: 'Tester',
    fighterId: 'bramble',
    x: -310,
    y: 214,
  });
  p1.grounded = true;
  p1.standingPlatformId = 'keep_court_left';
  p1.facing = 1;
  world.players.push(p1);
  const qt = new ResourceQuotaTracker(0);
  const cb = new CircuitBreaker();
  const step = (n = 1) => {
    for (let i = 0; i < n; i++) {
      stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    }
  };
  return { world, p1, qt, cb, step };
}

describe('Zero Dropped Inputs, Multi-Tick Action Buffering, Coalescing & Attack Cadence', () => {
  it('buffers actions pressed early during endlag, hitstun, and dizzy and fires them on the exact recovery tick preserving press direction', () => {
    // 1. Early special pressed 3 ticks before jab_3 recovery completes, then stick released to neutral
    const { world, p1, step } = makeDuelWorld();
    p1.actionState = 'jab_3';
    p1.actionTick = 9;
    p1.actionDurationTicks = 12; // 3 ticks remaining until exact completion (actionTick === 12)

    // Press Up+Special 3 ticks early, then release direction + button next tick
    ingestPlayerInput(world, 'p1', makeInput(1, { moveY: -1, special: true }));
    step(1); // actionTick = 10 (still jab_3)
    expect(p1.actionState).toBe('jab_3');

    ingestPlayerInput(world, 'p1', makeInput(2, { moveY: 0, special: false }));
    step(1); // actionTick = 11 (still jab_3)
    expect(p1.actionState).toBe('jab_3');

    // Exact final tick (actionTick = 12 >= 12): NO +1 dead tick! Buffered Up-Special executes immediately!
    step(1);
    expect(p1.actionState).toBe('up_special');
    expect(p1.vy).toBeLessThan(-450);

    // 2. Buffered downSkill during hitstun executes on exact tick hitstunTicks reaches 0
    const ctx2 = makeDuelWorld();
    ctx2.p1.hitstunTicks = 3;
    ctx2.p1.actionState = 'hitstun';
    ingestPlayerInput(ctx2.world, 'p1', makeInput(1, { downSkill: true }));
    ctx2.step(1); // hitstunTicks: 3 -> 2
    expect(ctx2.p1.actionState).toBe('hitstun');
    ingestPlayerInput(ctx2.world, 'p1', makeInput(2, { downSkill: false }));
    ctx2.step(1); // hitstunTicks: 2 -> 1
    expect(ctx2.p1.actionState).toBe('hitstun');
    ctx2.step(1); // hitstunTicks: 1 -> 0 -> executes buffered down_special on THIS exact tick!
    expect(ctx2.p1.actionState).toBe('down_special');

    // 3. Buffered attack during dizzy executes on exact tick dizzyTicks reaches 0 (within ACTION_BUFFER_TICKS)
    const ctx3 = makeDuelWorld();
    ctx3.p1.dizzyTicks = ACTION_BUFFER_TICKS - 1;
    ctx3.p1.actionState = 'dizzy';
    ingestPlayerInput(ctx3.world, 'p1', makeInput(1, { moveY: 1, attack: true }));
    ctx3.step(1);
    ingestPlayerInput(ctx3.world, 'p1', makeInput(2, { moveY: 0, attack: false }));
    ctx3.step(ACTION_BUFFER_TICKS - 2);
    expect(ctx3.p1.actionState).toBe('up_tilt');
  });

  it('preserves newly pressed actions on ledge-exit ticks instead of wiping latches before stepPlayerActionState', () => {
    const { world, p1, step } = makeDuelWorld();
    // Hang on left ledge of keep_court_left (x=-570, topY=236)
    p1.grounded = false;
    p1.standingPlatformId = null;
    p1.actionState = 'ledge_hang';
    p1.ledgePlatformId = 'keep_court_left';
    p1.ledgeSide = -1;
    p1.x = -585;
    p1.y = 244;

    // Climb inward AND press special on the exact same tick -> climb completes AND special fires!
    ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, special: true }));
    step(1);
    expect(p1.actionState).toBe('special');
    expect(p1.ledgePlatformId).toBeNull();
  });

  it('coalesces multiple packets arriving in 1 server tick without losing transient press direction, drop-through, or 1-tick ground shield', () => {
    // 1. Grounded packet 1 (Down + Attack) + packet 2 (release) in 1 tick -> up_tilt, NOT neutral jab!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { moveY: 1, attack: true }));
      ingestPlayerInput(world, 'p1', makeInput(2, { moveY: 0, attack: false }));
      step(1);
      expect(p1.actionState).toBe('up_tilt');
    }

    // 2. Pass-through balcony: packet 1 (moveY: 1) + packet 2 (moveY: 0) in 1 tick -> still drops through!
    {
      const { world, p1, step } = makeDuelWorld();
      p1.x = -225;
      p1.y = 45 - p1.radius;
      p1.grounded = true;
      p1.standingPlatformId = 'keep_balcony_left';
      ingestPlayerInput(world, 'p1', makeInput(1, { moveY: 1 }));
      ingestPlayerInput(world, 'p1', makeInput(2, { moveY: 0 }));
      step(1);
      expect(p1.dropThroughTicks).toBeGreaterThan(0);
      expect(p1.grounded).toBe(false);
    }

    // 3. 1-tick ground shield/parry tap: packet 1 (shield: true) + packet 2 (shield: false) -> enters shield for parry, exits cleanly next tick!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { shield: true }));
      ingestPlayerInput(world, 'p1', makeInput(2, { shield: false }));
      step(1);
      expect(p1.actionState).toBe('shield');
      step(1);
      expect(p1.actionState).not.toBe('shield');
    }
  });

  it('resets lastAckSeq and edge latches in reconnectPlayer so seq=1 inputs work immediately after reconnect', () => {
    const machine = new MatchMachine({
      roomId: 'recon_seq_test',
      matchSeed: 1234,
      config: { autoFillBots: false, totalRounds: 1 },
    });
    const added = machine.addPlayer({
      id: 'human_1',
      name: 'Hero',
      fighterId: 'bramble',
      reconnectToken: 'tok_hero_1',
    });
    expect(added.ok).toBe(true);
    const player = machine.world.players.find((p) => p.id === 'human_1')!;

    // Play up to seq = 1800 with attack currently held true
    expect(
      ingestPlayerInput(machine.world, 'human_1', makeInput(1800, { moveX: 1, attack: true })),
    ).toBe(true);
    expect(player.lastAckSeq).toBe(1800);
    expect(player.prevAttack).toBe(true);

    // Disconnect and reconnect via token
    expect(machine.disconnectPlayer('human_1')).toBe(true);
    expect(machine.reconnectPlayer('human_1', 'tok_hero_1')).toBe(true);
    expect(player.lastAckSeq).toBe(-1);
    expect(player.prevAttack).toBe(false);

    // Fresh client InputController starts at seq = 1 -> accepted immediately!
    expect(
      ingestPlayerInput(machine.world, 'human_1', makeInput(1, { jump: true, attack: true })),
    ).toBe(true);
    expect(player.lastAckSeq).toBe(1);
    expect(player.pendingJump).toBe(true);
    expect(hasBufferedAction(player, 'attack')).toBe(true);
  });

  it('solves the moving-attack smash trap (quick tap -> forward_tilt/up_tilt, hold -> side_smash) and allows moving jab chaining', () => {
    // 1. Sub-tick moving tap (press + release in same tick) -> instant forward_tilt with zero smash_charge lock!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      step(1);
      expect(p1.actionState).toBe('forward_tilt');
    }

    // 2. Quick 2-tick moving tap (<= SMASH_CHARGE_COMMIT_TICKS) -> enters smash_charge briefly then fires fast forward_tilt!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      step(1);
      expect(p1.actionState).toBe('smash_charge');
      step(1); // chargeTicks = 1
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      step(1); // chargeTicks = 2 <= 3 -> unleashes forward_tilt!
      expect(p1.actionState).toBe('forward_tilt');
    }

    // 3. Intentional hold (> SMASH_CHARGE_COMMIT_TICKS) -> commits to heavy side_smash!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      step(1);
      step(SMASH_CHARGE_COMMIT_TICKS + 1);
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      step(1);
      expect(p1.actionState).toBe('side_smash');
    }

    // 4. Jab 1 -> Jab 2 -> Jab 3 chains smoothly even while holding horizontal movement (A/D) + buffered press!
    {
      const { world, p1, step } = makeDuelWorld();
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      step(1);
      expect(p1.actionState).toBe('jab_1');
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      step(2);
      // Buffer second attack while holding moveX = 1 BEFORE active frames finish!
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 1, attack: true }));
      step(1);
      ingestPlayerInput(world, 'p1', makeInput(4, { moveX: 1, attack: false }));
      step(2);
      expect(p1.actionState).toBe('jab_2');

      // Buffer third jab while holding moveX = -1 (turnaround jab_3!)
      ingestPlayerInput(world, 'p1', makeInput(5, { moveX: -1, attack: true }));
      step(1);
      ingestPlayerInput(world, 'p1', makeInput(6, { moveX: -1, attack: false }));
      step(5);
      expect(p1.actionState).toBe('jab_3');
      expect(p1.facing).toBe(-1);
    }
  });

  it('buffers ranged weapon fire during itemFireCooldown and achieves higher sustained attack frequency', () => {
    const { world, p1, step } = makeDuelWorld();
    world.arena.props = [];
    applyWeaponGrantToPlayer(world, p1, 'slime_blaster');
    const startUses = p1.heldItemUses;

    // Shot 1 fires immediately
    ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
    step(1);
    expect(p1.heldItemUses).toBe(startUses - 1);
    expect(world.entities.filter((e) => e.projectileKind === 'slime_shot')).toHaveLength(1);
    expect(p1.itemFireCooldown).toBeGreaterThan(0);

    // Release and press Shot 2 while itemFireCooldown is still > 0 (must buffer instead of silently dropping!)
    ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
    step(2);
    ingestPlayerInput(world, 'p1', makeInput(3, { attack: true }));
    step(1);
    ingestPlayerInput(world, 'p1', makeInput(4, { attack: false }));

    // Advance remaining cooldown ticks without any further input -> buffered Shot 2 fires automatically!
    step(4);
    expect(p1.heldItemUses).toBe(startUses - 2);
    expect(world.entities.filter((e) => e.projectileKind === 'slime_shot')).toHaveLength(2);

    // Sustained unarmed jab cadence: over 1 second (30 ticks), rapid tapping lands >= 4 attacks cleanly
    const cadence = makeDuelWorld();
    let seq = 1;
    let attackStarts = 0;
    let prevAction = cadence.p1.actionState;
    let prevTick = cadence.p1.actionTick;
    for (let t = 0; t < TICK_RATE; t++) {
      // Tap every 2 ticks (press on even ticks, release on odd ticks)
      ingestPlayerInput(cadence.world, 'p1', makeInput(seq++, { attack: t % 2 === 0 }));
      cadence.step(1);
      const isJab =
        cadence.p1.actionState === 'jab_1' ||
        cadence.p1.actionState === 'jab_2' ||
        cadence.p1.actionState === 'jab_3';
      if (isJab && (cadence.p1.actionState !== prevAction || cadence.p1.actionTick < prevTick)) {
        attackStarts += 1;
      }
      prevAction = cadence.p1.actionState;
      prevTick = cadence.p1.actionTick;
    }
    const jab1Total =
      ATTACK_KIT.jab1.startupTicks + ATTACK_KIT.jab1.activeTicks + ATTACK_KIT.jab1.endlagTicks;
    expect(jab1Total).toBeLessThanOrEqual(8);
    expect(attackStarts).toBeGreaterThanOrEqual(4);
  });

  it('recovers cleanly from jab_1 at actionDurationTicks without mutating facing when a held ranged weapon is on itemFireCooldown', () => {
    const { world, p1, step } = makeDuelWorld();
    world.arena.props = [];

    // 1. Fire final use of lightning_rod (durationTicks = 8, itemFireCooldown = 0.32s ~ 10 ticks)
    applyWeaponGrantToPlayer(world, p1, 'lightning_rod');
    p1.heldItemUses = 1;
    p1.facing = 1;
    ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
    step(1); // actionTick = 0 (item_use)
    ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
    step(7); // actionTick = 7 (final busy tick before completion)

    // 2. On tick 8 lightning_rod completes (unarmed now) while itemFireCooldown > 0; immediately start jab_1!
    ingestPlayerInput(world, 'p1', makeInput(3, { attack: true }));
    step(1);
    expect(p1.actionState).toBe('jab_1');
    expect(p1.facing).toBe(1);
    expect(p1.itemFireCooldown).toBeGreaterThan(0);

    // 3. Acquire a ranged weapon mid-jab with itemFireCooldown still > 0 and buffer an opposite-facing attack
    ingestPlayerInput(world, 'p1', makeInput(4, { attack: false }));
    step(4); // jab_1 actionTick = 4
    p1.heldItem = 'slime_blaster';
    p1.heldItemUses = 5;
    p1.heldItemMaxUses = 5;
    p1.itemFireCooldown = 0.14; // ~4.2 ticks remaining -> still > 0 at jab_1 completion (actionTick = 8)

    ingestPlayerInput(world, 'p1', makeInput(5, { moveX: -1, attack: true }));
    step(1); // actionTick = 5 (canChainJab = true, triggerHeldItem rejects -> must NOT flip facing!)
    expect(p1.actionState).toBe('jab_1');
    expect(p1.facing).toBe(1);

    ingestPlayerInput(world, 'p1', makeInput(6, { moveX: 0, attack: false }));
    step(2); // actionTick = 7 (still jab_1, facing untouched)
    expect(p1.actionState).toBe('jab_1');
    expect(p1.facing).toBe(1);

    // 4. Exact completion tick (actionTick = 8 >= actionDurationTicks = 8):
    //    must exit jab_1 cleanly (never stuck past durationTicks!) and preserve facing while cooldown > 0
    step(1);
    expect(p1.actionState).not.toBe('jab_1');
    expect(p1.actionState).toBe('idle');
    expect(p1.facing).toBe(1);

    // 5. Next tick itemFireCooldown hits 0 within the 5-tick action buffer -> buffered slime_blaster fires facing -1!
    step(1);
    expect(p1.actionState).toBe('item_use');
    expect(p1.facing).toBe(-1);
    expect(p1.heldItemUses).toBe(4);
    expect(world.entities.some((e) => e.projectileKind === 'slime_shot')).toBe(true);
  });

  it('does not flip facing when a buffered opposite-direction special is rejected on cooldown or upSpecialUsed', () => {
    const scenarios: Array<{
      readonly label: string;
      readonly setup: (p: ReturnType<typeof createPlayerState>) => void;
      readonly specialInput: Partial<PlayerInput>;
    }> = [
      {
        label: 'abilityCooldown',
        setup: (p) => {
          p.abilityCooldown = 1.0;
        },
        specialInput: { moveX: -1, special: true },
      },
      {
        label: 'upSpecialUsed',
        setup: (p) => {
          p.upSpecialUsed = true;
          p.upSpecialCooldown = 1.0;
        },
        specialInput: { moveX: -1, moveY: -1, special: true },
      },
      {
        label: 'downSpecialCooldown',
        setup: (p) => {
          p.downSpecialCooldown = 1.0;
        },
        specialInput: { moveX: -1, moveY: 1, special: true },
      },
    ];

    for (const scenario of scenarios) {
      const { world, p1, step } = makeDuelWorld();
      p1.facing = 1;
      p1.hitstunTicks = 2;
      p1.actionState = 'hitstun';
      scenario.setup(p1);

      // Buffer opposite-direction special during hitstun, then return stick to neutral before recovery
      ingestPlayerInput(world, 'p1', makeInput(1, scenario.specialInput));
      step(1); // hitstunTicks: 2 -> 1
      expect(p1.facing, `${scenario.label}: hitstun tick 1`).toBe(1);

      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 0, moveY: 0, special: false }));
      step(1); // hitstunTicks: 1 -> 0; buffered opposite-direction special replays and rejects
      expect(p1.facing, `${scenario.label}: recovery rejection tick`).toBe(1);

      // Neutral attack within 4 ticks while rejected special buffer is still alive must keep facing = +1!
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 0, moveY: 0, attack: true }));
      step(1);
      expect(p1.actionState, `${scenario.label}: neutral attack starts`).toBe('jab_1');
      expect(p1.facing, `${scenario.label}: neutral attack keeps original facing`).toBe(1);
    }

    // Positive control: when up_special IS available, directional up_special commits and updates facing
    {
      const { world, p1, step } = makeDuelWorld();
      p1.facing = 1;
      p1.upSpecialUsed = false;
      p1.upSpecialCooldown = 0;
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: -1, moveY: -1, special: true }));
      step(1);
      expect(p1.actionState).toBe('up_special');
      expect(p1.facing).toBe(-1);
    }
  });

  it('does not flip active jab_1 hitbox facing when a hit-cancel opposite-direction special is rejected by cooldown', () => {
    const { world, p1, step } = makeDuelWorld();
    const targetFront = createPlayerState({
      id: 'front',
      name: 'FrontDummy',
      fighterId: 'bramble',
      x: -265,
      y: 214,
    });
    const targetBack = createPlayerState({
      id: 'back',
      name: 'BackDummy',
      fighterId: 'bramble',
      x: -355,
      y: 214,
    });
    targetFront.grounded = true;
    targetFront.standingPlatformId = 'keep_court_left';
    targetBack.grounded = true;
    targetBack.standingPlatformId = 'keep_court_left';
    world.players.push(targetFront, targetBack);

    p1.facing = 1;
    p1.abilityCooldown = 1.0;

    // Tick 1: start jab_1 -> advance startupTicks so active frame 1 hits targetFront and opens hit-cancel window
    ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
    step(1); // actionTick = 0
    ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
    step(ATTACK_KIT.jab1.startupTicks); // actionTick = startupTicks (active frame 1) -> hits targetFront
    expect(p1.actionState).toBe('jab_1');
    expect(targetFront.damagePct).toBeGreaterThan(0);
    expect(targetBack.damagePct).toBe(0);
    expect(p1.canHitCancel).toBe(true);

    // Next active frame of jab_1: press opposite-direction special while on cooldown
    ingestPlayerInput(world, 'p1', makeInput(3, { moveX: -1, special: true }));
    step(1); // tryHitCancel replays startPlayerSpecial -> rejects -> MUST NOT flip p1.facing or hit targetBack!
    expect(p1.actionState).toBe('jab_1');
    expect(p1.facing).toBe(1);
    expect(targetBack.damagePct).toBe(0);

    // Final active frame of jab_1: release stick; buffered special still rejects without flipping hitbox
    ingestPlayerInput(world, 'p1', makeInput(4, { moveX: 0, special: false }));
    step(1);
    expect(p1.actionState).toBe('jab_1');
    expect(p1.facing).toBe(1);
    expect(targetBack.damagePct).toBe(0);
  });

  it('ignores transient buffers during ROUND_INTRO and non-ALIVE states so countdown taps never fire on ticks 1..5 of ROUND_ACTIVE', () => {
    const machine = new MatchMachine({
      roomId: 'intro_buffer_guard',
      matchSeed: 7777,
      config: { autoFillBots: false, totalRounds: 1, mapId: 'crownhold_keep' },
    });
    expect(machine.addPlayer({ id: 'p1', name: 'Hero1', fighterId: 'bramble' }).ok).toBe(true);
    expect(machine.addPlayer({ id: 'p2', name: 'Hero2', fighterId: 'voltbean' }).ok).toBe(true);
    expect(machine.startMatch().ok).toBe(true);
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    const p1 = machine.world.players.find((p) => p.id === 'p1')!;
    // Place p1 on a pass-through balcony so a leaked tickLatchedMoveY would visibly trigger drop-through
    p1.x = -225;
    p1.y = 45 - p1.radius;
    p1.vx = 0;
    p1.vy = 0;
    p1.grounded = true;
    p1.standingPlatformId = 'keep_balcony_left';

    // Tap and release drop-through, shield, attack, special, and jump during ROUND_INTRO countdown
    expect(
      ingestPlayerInput(
        machine.world,
        'p1',
        makeInput(1, { moveY: 1, shield: true, attack: true, special: true, jump: true }),
      ),
    ).toBe(true);
    expect(
      ingestPlayerInput(
        machine.world,
        'p1',
        makeInput(2, { moveY: 0, shield: false, attack: false, special: false, jump: false }),
      ),
    ).toBe(true);

    expect(p1.lastAckSeq).toBe(2);
    expect(p1.tickLatchedMoveX).toBe(0);
    expect(p1.tickLatchedMoveY).toBe(0);
    expect(p1.pendingJump).toBe(false);
    expect(hasBufferedAction(p1, 'attack')).toBe(false);
    expect(hasBufferedAction(p1, 'shield')).toBe(false);
    expect(hasBufferedAction(p1, 'special')).toBe(false);

    // Advance countdown until ROUND_ACTIVE begins
    for (let i = 0; i < 150 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Step ticks 1..5 of ROUND_ACTIVE with no new inputs -> zero stale actions, shields, jumps, or drop-throughs!
    for (let t = 1; t <= 5; t++) {
      machine.tick();
      expect(p1.dropThroughTicks, `ROUND_ACTIVE tick ${t}: dropThroughTicks`).toBe(0);
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('shield');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('jab_1');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('up_tilt');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('special');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('up_special');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('down_special');
      expect(p1.actionState, `ROUND_ACTIVE tick ${t}: actionState`).not.toBe('jump');
    }

    // Fresh press on tick 6 of ROUND_ACTIVE works immediately (seq & prevAttack edge stayed synced)
    expect(ingestPlayerInput(machine.world, 'p1', makeInput(3, { attack: true }))).toBe(true);
    machine.tick();
    expect(p1.actionState).toBe('jab_1');

    // Non-ALIVE lifecycle during ROUND_ACTIVE also must not freeze buffers
    p1.lifecycle = 'FALLING';
    expect(
      ingestPlayerInput(machine.world, 'p1', makeInput(4, { moveY: 1, special: true, jump: true })),
    ).toBe(true);
    expect(p1.tickLatchedMoveY).toBe(0);
    expect(p1.pendingJump).toBe(false);
    expect(hasBufferedAction(p1, 'special')).toBe(false);
  });
});
