import { describe, expect, it } from 'vitest';
import {
  AIR_DODGE_COOLDOWN_SEC,
  AIR_DODGE_IFRAME_TICKS,
  COYOTE_TICKS,
  DROP_THROUGH_TICKS,
  FALL_DURATION_TICKS,
  FIGHTER_IDS,
  KO_ATTRIBUTION_TICKS,
  LEDGE_HANG_MAX_TICKS,
  LEDGE_INVULN_TICKS,
  LOBBY_RESPAWN_DELAY_SEC,
  RESPAWN_DELAY_TICKS,
  RESPAWN_INVULN_TICKS,
  SHIELD_BREAK_DIZZY_TICKS,
  SHIELD_DRAIN_PER_SEC,
  SOLID_OVERLAP_MAX_SEPARATION_PER_TICK,
  ServerSnapshotSchema,
  TICK_RATE,
} from '@monkeys-law/shared';
import {
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  applyCombatHit,
  applyDirectionalInfluence,
  applyModCommands,
  buildServerSnapshot,
  computeArenaKnockback,
  createEmptyTickPhysicsEvents,
  createMockModRuntime,
  createPlayerState,
  createWorld,
  damageDestructiblePlatform,
  getOrCreatePlayerTelemetry,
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
    ...overrides,
  };
}

function makeActiveWorld(
  mapId: 'crownhold_keep' | 'sky_citadel' | 'magma_foundry' | 'neon_arcade' = 'crownhold_keep',
) {
  const world = createWorld({
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 55,
    mapId,
  });
  populateMapLayout(world, mapId);
  const quotaTracker = new ResourceQuotaTracker(0);
  const circuitBreaker = new CircuitBreaker();
  return { world, quotaTracker, circuitBreaker };
}

describe('30Hz Side-View Physics, Combat Kit, Specials, Shields, Ledges & Blast Zones', () => {
  it('sanitizes 4-button inputs (monotonic seq, NaN drop, move vector clamping, rising-edge latches)', () => {
    const { world } = makeActiveWorld();
    const p1 = createPlayerState({ id: 'p1', name: 'Alice', x: 0, y: 120 });
    world.players.push(p1);

    expect(ingestPlayerInput(world, 'p1', makeInput(0, { moveX: 3, moveY: 4, jump: true }))).toBe(
      true,
    );
    expect(Math.hypot(p1.input.moveX, p1.input.moveY)).toBeCloseTo(1, 6);
    expect(p1.input.moveX).toBeCloseTo(0.6, 6);
    expect(p1.input.moveY).toBeCloseTo(0.8, 6);
    expect(p1.pendingJump).toBe(true);

    // Out-of-order seq rejected
    expect(ingestPlayerInput(world, 'p1', makeInput(0, { attack: true }))).toBe(false);
    expect(hasBufferedAction(p1, 'attack')).toBe(false);

    // NaN/Infinity sanitized cleanly
    expect(
      ingestPlayerInput(
        world,
        'p1',
        makeInput(1, { moveX: Number.NaN, moveY: Number.POSITIVE_INFINITY, aimX: Number.NaN }),
      ),
    ).toBe(true);
    expect(p1.input.moveX).toBe(0);
    expect(p1.input.moveY).toBe(0);
    expect(Number.isFinite(p1.aimX)).toBe(true);
  });

  it('supports gravity, ground jump, coyote time, multi-jump, fast-fall, and pass-through drop-through', () => {
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    // Place Volt Bean (airJumps = 2) on left floating balcony (x=-290, w=230, y=55, h=20 -> top=45)
    const p = createPlayerState({
      id: 'p1',
      name: 'Volt',
      fighterId: 'voltbean',
      x: -225,
      y: 45 - 20,
    });
    p.grounded = true;
    p.standingPlatformId = 'keep_balcony_left';
    world.players.push(p);

    // 1. Ground jump
    ingestPlayerInput(world, 'p1', makeInput(1, { jump: true }));
    const j1 = stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.grounded).toBe(false);
    expect(p.vy).toBeLessThan(-400);
    expect(j1.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'jump_whoosh')).toBe(true);

    // Release jump button, then press jump again in midair -> air jump #1 (double_jump SFX)
    ingestPlayerInput(world, 'p1', makeInput(2, { jump: false }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    ingestPlayerInput(world, 'p1', makeInput(3, { jump: true }));
    const j2 = stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.jumpsLeft).toBe(1); // Volt Bean starts with 2 air jumps
    expect(j2.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'double_jump')).toBe(true);

    // 2. Fast-fall when descending & holding down
    p.vy = 120;
    ingestPlayerInput(world, 'p1', makeInput(4, { moveY: 1, jump: false }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.fastFalling).toBe(true);

    // 3. Pass-through drop-through from floating wooden balcony
    p.x = -225;
    p.y = 45 - p.radius;
    p.vx = 0;
    p.vy = 0;
    p.grounded = true;
    p.standingPlatformId = 'keep_balcony_left';
    p.fastFalling = false;
    ingestPlayerInput(world, 'p1', makeInput(5, { moveY: 1 }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.dropThroughTicks).toBeGreaterThanOrEqual(DROP_THROUGH_TICKS - 1);
    expect(p.grounded).toBe(false);
    expect(p.y).toBeGreaterThan(45 - p.radius);

    // 4. Coyote time: walking off edge still permits a ground jump within COYOTE_TICKS
    p.x = 568;
    p.y = 236 - p.radius;
    p.grounded = true;
    p.standingPlatformId = 'keep_court_right';
    p.coyoteTicks = COYOTE_TICKS;
    p.jumpsLeft = 2;
    p.x = 602; // stepped just off courtyard right edge into moat gap
    p.grounded = false;
    p.standingPlatformId = null;
    ingestPlayerInput(world, 'p1', makeInput(6, { jump: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    // Coyote jump used ground jump without burning an air jump!
    expect(p.jumpsLeft).toBe(2);
    expect(p.vy).toBeLessThan(-400);
  });

  it('scales arena knockback super-linearly with Damage % & inverse fighter weight, applies DI, and fires onPlayerHit', () => {
    const kbLow = computeArenaKnockback({
      damagePct: 10,
      baseKb: 360,
      kbScaling: 490,
      victimWeight: 1.0,
      knockbackTakenMult: 1,
      attackerDamageDealtMult: 1,
    });
    const kbHigh = computeArenaKnockback({
      damagePct: 120,
      baseKb: 360,
      kbScaling: 490,
      victimWeight: 1.0,
      knockbackTakenMult: 1,
      attackerDamageDealtMult: 1,
    });
    const kbLight = computeArenaKnockback({
      damagePct: 100,
      baseKb: 360,
      kbScaling: 490,
      victimWeight: 0.82,
      knockbackTakenMult: 1,
      attackerDamageDealtMult: 1,
    });
    const kbHeavy = computeArenaKnockback({
      damagePct: 100,
      baseKb: 360,
      kbScaling: 490,
      victimWeight: 1.28,
      knockbackTakenMult: 1,
      attackerDamageDealtMult: 1,
    });
    expect(kbHigh).toBeGreaterThan(kbLow * 2.5);
    expect(kbLight).toBeGreaterThan(kbHeavy * 1.4);

    // Directional Influence rotates launch angle cleanly
    const base = applyDirectionalInfluence(1, 0, 0, 0, false);
    const diUp = applyDirectionalInfluence(1, 0, 0, -1, false);
    const diDown = applyDirectionalInfluence(1, 0, 0, 1, false);
    expect(diUp.y).toBeLessThan(base.y - 0.15);
    expect(diDown.y).toBeGreaterThan(base.y + 0.15);

    // Live Mod hook onPlayerHit dispatch
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
    const hitEventsSeen: Array<{ attackerId: string; targetId: string; damagePct: number }> = [];
    const runtime = createMockModRuntime({
      mod_hit: {
        onPlayerHit(_w, _ctx, ev) {
          hitEventsSeen.push({
            attackerId: ev.attackerId,
            targetId: ev.targetId,
            damagePct: ev.damagePct,
          });
        },
      },
    });
    runtime.loadMod('mod_hit', 'mod_hit');
    world.activeModSlots = [
      { modId: 'mod_hit', slotIndex: 0, activatedAtRound: 1, activatedOrder: 1, status: 'ACTIVE' },
    ];

    const a = createPlayerState({ id: 'a', name: 'A', fighterId: 'bramble', x: -310, y: 214 });
    const b = createPlayerState({ id: 'b', name: 'B', fighterId: 'bramble', x: -266, y: 214 });
    a.grounded = true;
    a.standingPlatformId = 'keep_court_left';
    b.grounded = true;
    b.standingPlatformId = 'keep_court_left';
    b.damagePct = 80;
    world.players.push(a, b);

    ingestPlayerInput(world, 'a', makeInput(1, { attack: true }));
    for (let t = 0; t < 4; t++) {
      stepSimulation(world, { modRuntime: runtime, quotaTracker, circuitBreaker });
    }
    expect(b.damagePct).toBeGreaterThan(80);
    expect(b.hitstunTicks).toBeGreaterThan(0);
    expect(hitEventsSeen.length).toBeGreaterThanOrEqual(1);
    expect(hitEventsSeen[0]?.attackerId).toBe('a');
    expect(hitEventsSeen[0]?.targetId).toBe('b');
  });

  it('executes 3-hit Jab combo, charged Side-Smash scaling (1.0x..1.55x), and Down-Air Meteor Spike', () => {
    // 1. 3-hit Jab combo (jab_1 -> jab_2 -> jab_3)
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
    const p1 = createPlayerState({
      id: 'p1',
      name: 'Bramble',
      fighterId: 'bramble',
      x: -290,
      y: 214,
    });
    p1.grounded = true;
    p1.standingPlatformId = 'keep_court_left';
    world.players.push(p1);

    ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p1.actionState).toBe('jab_1');

    // Release & advance past jab1 active frames, then tap attack -> jab_2
    ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
    for (let t = 0; t < 5; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    ingestPlayerInput(world, 'p1', makeInput(3, { attack: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p1.actionState).toBe('jab_2');

    // Release & tap again -> jab_3
    ingestPlayerInput(world, 'p1', makeInput(4, { attack: false }));
    for (let t = 0; t < 5; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    ingestPlayerInput(world, 'p1', makeInput(5, { attack: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p1.actionState).toBe('jab_3');

    // 2. Side-Smash charge comparison (0 charge vs full charge)
    const runSmash = (chargeTicks: number) => {
      const ctx = makeActiveWorld();
      const atk = createPlayerState({ id: 'a', name: 'A', fighterId: 'bramble', x: -320, y: 214 });
      const def = createPlayerState({ id: 'b', name: 'B', fighterId: 'bramble', x: -265, y: 214 });
      atk.grounded = true;
      atk.standingPlatformId = 'keep_court_left';
      def.grounded = true;
      def.standingPlatformId = 'keep_court_left';
      def.damagePct = 40;
      ctx.world.players.push(atk, def);

      ingestPlayerInput(ctx.world, 'a', makeInput(1, { moveX: 1, attack: true }));
      stepSimulation(ctx.world, {
        quotaTracker: ctx.quotaTracker,
        circuitBreaker: ctx.circuitBreaker,
      });
      expect(atk.actionState).toBe('smash_charge');

      for (let c = 0; c < chargeTicks; c++) {
        stepSimulation(ctx.world, {
          quotaTracker: ctx.quotaTracker,
          circuitBreaker: ctx.circuitBreaker,
        });
      }
      // Release attack to unleash side_smash
      ingestPlayerInput(ctx.world, 'a', makeInput(2, { moveX: 1, attack: false }));
      let peakSpeed = 0;
      for (let t = 0; t < 10; t++) {
        stepSimulation(ctx.world, {
          quotaTracker: ctx.quotaTracker,
          circuitBreaker: ctx.circuitBreaker,
        });
        peakSpeed = Math.max(peakSpeed, Math.hypot(def.vx, def.vy));
      }
      return { peakSpeed, damage: def.damagePct };
    };

    const uncharged = runSmash(0);
    const fullCharged = runSmash(22);
    expect(fullCharged.peakSpeed).toBeGreaterThan(uncharged.peakSpeed * 1.35);
    expect(fullCharged.damage).toBeGreaterThan(uncharged.damage);

    // 3. Airborne Down-Air Meteor Spike sends off-stage target sharply downward
    const mCtx = makeActiveWorld();
    const spiker = createPlayerState({
      id: 's',
      name: 'Spiker',
      fighterId: 'aubergoliath',
      x: 640,
      y: -40,
    });
    const target = createPlayerState({
      id: 't',
      name: 'Target',
      fighterId: 'bramble',
      x: 646,
      y: 10,
    });
    target.damagePct = 60;
    mCtx.world.players.push(spiker, target);

    ingestPlayerInput(mCtx.world, 's', makeInput(1, { moveY: 1, attack: true }));
    let sawMeteorSfx = false;
    for (let t = 0; t < 8; t++) {
      // Keep them aligned during startup frames
      if (t < 4) {
        spiker.vy = 0;
        target.vy = 0;
      }
      const res = stepSimulation(mCtx.world, {
        quotaTracker: mCtx.quotaTracker,
        circuitBreaker: mCtx.circuitBreaker,
      });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'meteor_spike')) {
        sawMeteorSfx = true;
      }
    }
    expect(sawMeteorSfx).toBe(true);
    expect(target.vy).toBeGreaterThan(500);
  });

  it('executes all 6 fighter signature Specials and Up-Special recoveries (including Gilded projectile reflection)', () => {
    for (const fighterId of FIGHTER_IDS) {
      const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
      const isZoner = fighterId === 'voltbean' || fighterId === 'zestlock';
      const attacker = createPlayerState({
        id: 'a',
        name: fighterId,
        fighterId,
        x: -350,
        y: 214,
      });
      const target = createPlayerState({
        id: 'b',
        name: 'Dummy',
        fighterId: 'bramble',
        x: isZoner ? -190 : -288,
        y: 214,
      });
      attacker.grounded = true;
      attacker.standingPlatformId = 'keep_court_left';
      target.grounded = true;
      target.standingPlatformId = 'keep_court_left';
      world.players.push(attacker, target);

      // Neutral/Side Special -> fires onPlayerAbility
      ingestPlayerInput(world, 'a', makeInput(1, { moveX: 1, special: true }));
      const spRes = stepSimulation(world, { quotaTracker, circuitBreaker });
      expect(spRes.physicsEvents.abilityEvents).toHaveLength(1);
      expect(attacker.actionState).toBe('special');

      if (fighterId === 'voltbean') {
        expect(world.entities.some((e) => e.projectileKind === 'volt_bolt')).toBe(true);
      } else if (fighterId === 'zestlock') {
        expect(world.entities.some((e) => e.projectileKind === 'acid_lob')).toBe(true);
      } else if (fighterId === 'aubergoliath') {
        expect(target.damagePct).toBeGreaterThan(0);
      } else if (fighterId === 'gilded') {
        expect(target.damagePct).toBeGreaterThan(0);
      }

      // Let special finish, then fire Up-Special recovery -> fires onPlayerDash & launches upward!
      for (let t = 0; t < 24; t++) {
        stepSimulation(world, { quotaTracker, circuitBreaker });
      }
      ingestPlayerInput(world, 'a', makeInput(2, { moveX: 0, moveY: -1, special: false }));
      stepSimulation(world, { quotaTracker, circuitBreaker });
      ingestPlayerInput(world, 'a', makeInput(3, { moveX: 0.5, moveY: -1, special: true }));
      const upRes = stepSimulation(world, { quotaTracker, circuitBreaker });
      expect(upRes.physicsEvents.dashEvents).toHaveLength(1);
      expect(attacker.actionState).toBe('up_special');
      expect(attacker.upSpecialUsed).toBe(true);
      expect(attacker.vy).toBeLessThan(-450);
    }

    // Verify Gilded's Vault Reflect reverses an incoming Volt Bean bolt!
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
    const gilded = createPlayerState({
      id: 'g',
      name: 'Gilded',
      fighterId: 'gilded',
      x: -220,
      y: 214,
    });
    const volt = createPlayerState({
      id: 'v',
      name: 'Volt',
      fighterId: 'voltbean',
      x: -340,
      y: 214,
    });
    gilded.grounded = true;
    gilded.standingPlatformId = 'keep_court_left';
    volt.grounded = true;
    volt.standingPlatformId = 'keep_court_left';
    world.players.push(gilded, volt);

    ingestPlayerInput(world, 'v', makeInput(1, { moveX: 1, special: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    const bolt = world.entities.find((e) => e.projectileKind === 'volt_bolt');
    expect(bolt).toBeDefined();
    expect(bolt!.vx).toBeGreaterThan(0);
    // Move bolt into Gilded's reflect field and trigger Gilded Special
    bolt!.x = -260;
    bolt!.y = 214;
    ingestPlayerInput(world, 'g', makeInput(1, { special: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(bolt!.vx).toBeLessThan(0);
    expect(bolt!.ownerPlayerId).toBe('g');
    expect(bolt!.reflected).toBe(true);
  });

  it('handles Shield blocking, Perfect Parry stun/reflect, Shield Break dizzy, and Airborne Air-Dodge', () => {
    // 1. Perfect Parry within PARRY_WINDOW_TICKS stuns attacker with 0 damage & 0 shield loss
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
    const attacker = createPlayerState({
      id: 'a',
      name: 'A',
      fighterId: 'bramble',
      x: -320,
      y: 214,
    });
    const defender = createPlayerState({
      id: 'd',
      name: 'D',
      fighterId: 'bramble',
      x: -270,
      y: 214,
    });
    attacker.grounded = true;
    attacker.standingPlatformId = 'keep_court_left';
    defender.grounded = true;
    defender.standingPlatformId = 'keep_court_left';
    world.players.push(attacker, defender);

    ingestPlayerInput(world, 'd', makeInput(1, { shield: true }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(defender.actionState).toBe('shield');
    const shieldBefore = defender.shieldHp;

    const events = createEmptyTickPhysicsEvents();
    const parryRes = applyCombatHit(world, events, {
      attacker,
      victim: defender,
      damage: 16,
      baseKb: 360,
      kbScaling: 490,
      dirX: 1,
      dirY: -0.4,
      attackKind: 'side_smash',
    });
    expect(parryRes).toBe('parried');
    expect(defender.damagePct).toBe(0);
    expect(defender.shieldHp).toBe(shieldBefore);
    expect(attacker.hitstunTicks).toBeGreaterThan(0);
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'parry_clang')).toBe(true);

    // 2. Late shield block drains shieldHp -> Shield Break triggers dizzy state!
    defender.actionState = 'shield';
    defender.shieldRaiseTicks = 12; // outside PARRY_WINDOW_TICKS
    defender.shieldHp = 10;
    defender.invulnTicks = 0;
    const blockRes = applyCombatHit(world, events, {
      attacker,
      victim: defender,
      damage: 16,
      baseKb: 360,
      kbScaling: 490,
      dirX: 1,
      dirY: -0.4,
      attackKind: 'side_smash',
    });
    expect(blockRes).toBe('blocked');
    expect(defender.shieldHp).toBe(0);
    expect(defender.actionState).toBe('dizzy');
    expect(defender.dizzyTicks).toBe(SHIELD_BREAK_DIZZY_TICKS);
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'shield_break')).toBe(true);

    // 3. Airborne Air-Dodge grants i-frames, cooldown, and fires onPlayerDash
    const flyer = createPlayerState({ id: 'f', name: 'Flyer', fighterId: 'peachy', x: 0, y: 0 });
    world.players.push(flyer);
    ingestPlayerInput(world, 'f', makeInput(1, { moveX: -1, moveY: -0.5, shield: true }));
    const dodgeRes = stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(flyer.actionState).toBe('air_dodge');
    expect(flyer.invulnTicks).toBeGreaterThanOrEqual(AIR_DODGE_IFRAME_TICKS - 1);
    expect(flyer.dashCooldown).toBeCloseTo(AIR_DODGE_COOLDOWN_SEC, 2);
    expect(dodgeRes.physicsEvents.dashEvents.some((e) => e.playerId === 'f')).toBe(true);
  });

  it('supports Ledge Grab (invuln + jump/up-special refresh) and Ledge Jump / Climb / Drop', () => {
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    // Left corner of keep_court_left is x = -570, top y = 236
    const p = createPlayerState({
      id: 'p1',
      name: 'Climber',
      fighterId: 'bramble',
      x: -588,
      y: 242,
    });
    p.vy = 90;
    p.jumpsLeft = 0;
    p.upSpecialUsed = true;
    world.players.push(p);

    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.actionState).toBe('ledge_hang');
    expect(p.ledgePlatformId).toBe('keep_court_left');
    expect(p.ledgeSide).toBe(-1);
    expect(p.invulnTicks).toBe(LEDGE_INVULN_TICKS);
    expect(p.jumpsLeft).toBe(1);
    expect(p.upSpecialUsed).toBe(false);

    // Pressing inward climbs cleanly onto top of courtyard deck
    ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1 }));
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.actionState).not.toBe('ledge_hang');
    expect(p.grounded).toBe(true);
    expect(p.x).toBeGreaterThan(-570);
  });

  it('handles all 7 ZoneEffects, solid entity separation <= 12 u/tick, and disabled bumpBorder ring-out', () => {
    const testZone = (
      effect: 'ice' | 'sticky' | 'bouncy' | 'gravity' | 'repel' | 'speed' | 'custom',
      setup: (p: ReturnType<typeof createPlayerState>) => void,
    ) => {
      const { world, quotaTracker, circuitBreaker } = makeActiveWorld();
      const p = createPlayerState({ id: 'p1', name: 'P1', fighterId: 'bramble', x: -240, y: 214 });
      p.grounded = true;
      p.standingPlatformId = 'keep_court_left';
      setup(p);
      world.players.push(p);
      applyModCommands(
        world,
        'mod_z',
        [
          {
            type: 'spawnZone',
            id: 'mod_z:z:1',
            opts: { x: -280, y: 214, radius: 120, effect, strength: 300, ttl: 5 },
          },
        ],
        quotaTracker,
      );
      stepSimulation(world, { quotaTracker, circuitBreaker });
      return p;
    };

    const baseCtx = makeActiveWorld();
    const baseP = createPlayerState({
      id: 'p1',
      name: 'P1',
      fighterId: 'bramble',
      x: -240,
      y: 214,
    });
    baseP.grounded = true;
    baseP.standingPlatformId = 'keep_court_left';
    baseP.vx = 300;
    baseCtx.world.players.push(baseP);
    stepSimulation(baseCtx.world, {
      quotaTracker: baseCtx.quotaTracker,
      circuitBreaker: baseCtx.circuitBreaker,
    });

    expect(
      testZone('ice', (p) => {
        p.vx = 300;
      }).vx,
    ).toBeGreaterThan(baseP.vx);
    expect(
      testZone('sticky', (p) => {
        p.vx = 300;
      }).vx,
    ).toBeLessThan(baseP.vx);
    expect(
      testZone('speed', (p) => {
        p.input.moveX = 1;
      }).vx,
    ).toBeGreaterThan(
      testZone('custom', (p) => {
        p.input.moveX = 1;
      }).vx,
    );
    expect(testZone('gravity', () => {}).vx).toBeLessThan(0);
    expect(testZone('repel', () => {}).vx).toBeGreaterThan(0);
    expect(
      testZone('bouncy', (p) => {
        p.vx = -220;
      }).vx,
    ).toBeGreaterThan(0);

    // Solid entity overlap clamping & EntityHitEvent
    const eCtx = makeActiveWorld();
    const p1 = createPlayerState({ id: 'p1', name: 'P1', x: -279, y: 214 });
    p1.grounded = true;
    p1.standingPlatformId = 'keep_court_left';
    eCtx.world.players.push(p1);
    applyModCommands(
      eCtx.world,
      'mod_block',
      [
        {
          type: 'spawnEntity',
          id: 'mod_block:e:1',
          opts: { kind: 'anvil', x: -280, y: 214, radius: 60, solid: true },
        },
      ],
      eCtx.quotaTracker,
    );
    const startX = p1.x;
    const eRes = stepSimulation(eCtx.world, {
      quotaTracker: eCtx.quotaTracker,
      circuitBreaker: eCtx.circuitBreaker,
    });
    expect(Math.abs(p1.x - startX)).toBeLessThanOrEqual(SOLID_OVERLAP_MAX_SEPARATION_PER_TICK + 1);
    expect(eRes.physicsEvents.entityHitEvents).toHaveLength(1);

    // Legacy setArenaRule({ bumpBorder: true }) is a benign no-op; fighters ring out cleanly past blast zones
    const bCtx = makeActiveWorld();
    const pinball = createPlayerState({ id: 'pin', name: 'Pin', x: 2085, y: 0 });
    pinball.vx = 600;
    bCtx.world.players.push(pinball);
    const ruleRes = applyModCommands(
      bCtx.world,
      'mod_cage',
      [{ type: 'setArenaRule', patch: { bumpBorder: true } }],
      bCtx.quotaTracker,
    );
    expect(ruleRes.applied).toBe(1);
    expect(ruleRes.invalidViolations).toBe(0);
    expect(bCtx.world.arena.bumpBorder).toBe(false);
    stepSimulation(bCtx.world, {
      quotaTracker: bCtx.quotaTracker,
      circuitBreaker: bCtx.circuitBreaker,
    });
    expect(pinball.lifecycle).toBe('ELIMINATED');
  });

  it('handles Star-KO, Double-KO voice, Stocks & Respawns, 120-tick KO attribution, and Lobby auto-respawn', () => {
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    const killer = createPlayerState({ id: 'k', name: 'Killer', stocks: 2, x: -280, y: 214 });
    const v1 = createPlayerState({ id: 'v1', name: 'StarVic', stocks: 2, x: 0, y: -1350 });
    const v2 = createPlayerState({ id: 'v2', name: 'SideVic', stocks: 1, x: 2200, y: 0 });
    killer.grounded = true;
    killer.standingPlatformId = 'keep_court_left';
    v1.lastHitBy = 'k';
    v1.lastHitTick = 1;
    v2.lastHitBy = 'k';
    v2.lastHitTick = 1;
    world.players.push(killer, v1, v2);

    // Tick 1: v1 enters Star-KO FALLING (star_ko_ding + announce_star_ko), v2 gets instant Side-KO (stocks 1 -> 0)
    const r1 = stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(v1.lifecycle).toBe('FALLING');
    expect(v1.koType).toBe('star');
    expect(r1.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'star_ko_ding')).toBe(true);
    expect(r1.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_star_ko')).toBe(
      true,
    );
    expect(v2.lifecycle).toBe('ELIMINATED');
    expect(v2.stocks).toBe(0);
    expect(killer.score).toBe(1);

    // Advance FALL_DURATION_TICKS -> v1 completes Star-KO within 45 ticks of v2 -> DOUBLE KO!
    let sawDoubleKo = false;
    for (let t = 0; t < FALL_DURATION_TICKS; t++) {
      const res = stepSimulation(world, { quotaTracker, circuitBreaker });
      if (res.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_double_ko')) {
        sawDoubleKo = true;
      }
    }
    expect(sawDoubleKo).toBe(true);
    expect(v1.stocks).toBe(1);
    expect(v1.lifecycle).toBe('ELIMINATED');
    expect(killer.score).toBe(2);

    // After RESPAWN_DELAY_TICKS, v1 respawns above stage with 0% damage & RESPAWN_INVULN_TICKS
    v1.damagePct = 140;
    for (let t = 0; t < RESPAWN_DELAY_TICKS + 1; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    expect(v1.lifecycle).toBe('ALIVE');
    expect(v1.damagePct).toBe(0);
    expect(v1.invulnTicks).toBeGreaterThanOrEqual(RESPAWN_INVULN_TICKS - 2);

    // Verify expired KO attribution window (> 120 ticks) awards 0 killer points
    const ctx2 = makeActiveWorld();
    const k2 = createPlayerState({ id: 'k2', name: 'K2', stocks: 2, x: -280, y: 214 });
    const v3 = createPlayerState({ id: 'v3', name: 'V3', stocks: 1, x: 2200, y: 0 });
    ctx2.world.matchTick = KO_ATTRIBUTION_TICKS + 40;
    v3.lastHitBy = 'k2';
    v3.lastHitTick = 1;
    ctx2.world.players.push(k2, v3);
    stepSimulation(ctx2.world, {
      quotaTracker: ctx2.quotaTracker,
      circuitBreaker: ctx2.circuitBreaker,
    });
    expect(v3.stocks).toBe(0);
    expect(k2.score).toBe(0);

    // Verify ServerSnapshotSchema validates full arena snapshot
    const snap = buildServerSnapshot(world);
    expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);

    // Verify LOBBY_WARMUP auto-respawn after 2s
    const lobbyWorld = createWorld({ phase: 'LOBBY_WARMUP', round: 0, mapId: 'crownhold_keep' });
    const lp = createPlayerState({ id: 'lp', name: 'LobbyP', x: 2200, y: 0 });
    lobbyWorld.players.push(lp);
    const lQt = new ResourceQuotaTracker(0);
    const lCb = new CircuitBreaker();
    stepSimulation(lobbyWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    expect(lp.lifecycle).toBe('ELIMINATED');
    for (let t = 0; t < Math.round(LOBBY_RESPAWN_DELAY_SEC * TICK_RATE) + 2; t++) {
      stepSimulation(lobbyWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    }
    expect(lp.lifecycle).toBe('ALIVE');
  });

  it('prevents high-speed downward meteor tunneling through solid platforms and handles grounded meteor bounce', () => {
    // P0 #2 counterexample: bramble (r=22) at (-280, 213) above keep_court_left (top=236, bottom=284) with vy=1500
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    const p = createPlayerState({
      id: 'p1',
      name: 'Bramble',
      fighterId: 'bramble',
      x: -280,
      y: 213,
    });
    p.vy = 1500;
    p.hitstunTicks = 20;
    p.actionState = 'hitstun';
    world.players.push(p);

    stepSimulation(world, { quotaTracker, circuitBreaker });
    // Must tech-bounce cleanly on TOP of keep_court_left (y = 236 - 22 = 214), NEVER snap to bottom + 22 = 306!
    expect(p.y).toBeLessThanOrEqual(214 + 1e-3);
    expect(p.vy).toBeLessThan(0);

    // Thin solid rail on neon_arcade (arcade_rail_left: x=-230, y=-195, h=20 -> top=-205, bottom=-185)
    const arcCtx = makeActiveWorld('neon_arcade');
    const downP = createPlayerState({
      id: 'd1',
      name: 'FastDown',
      fighterId: 'bramble',
      x: -230,
      y: -228,
    });
    downP.vy = 1600;
    downP.hitstunTicks = 15;
    const upP = createPlayerState({
      id: 'u1',
      name: 'FastUp',
      fighterId: 'bramble',
      x: 230,
      y: -162,
    });
    upP.vy = -1500;
    upP.hitstunTicks = 15;
    arcCtx.world.players.push(downP, upP);
    stepSimulation(arcCtx.world, {
      quotaTracker: arcCtx.quotaTracker,
      circuitBreaker: arcCtx.circuitBreaker,
    });
    expect(downP.y).toBeLessThanOrEqual(-227 + 1e-3);
    expect(downP.vy).toBeLessThan(0);
    expect(upP.y).toBeGreaterThanOrEqual(-163 - 1e-3);
    expect(upP.vy).toBeGreaterThan(0);

    // Grounded meteor bounce: spiking a grounded fighter pops them upward instead of slamming through floor
    const gCtx = makeActiveWorld('crownhold_keep');
    const atk = createPlayerState({
      id: 'a',
      name: 'Spiker',
      fighterId: 'bramble',
      x: -280,
      y: 174,
    });
    const groundedVic = createPlayerState({
      id: 'v',
      name: 'Grounded',
      fighterId: 'bramble',
      x: -280,
      y: 214,
    });
    groundedVic.grounded = true;
    groundedVic.standingPlatformId = 'keep_court_left';
    groundedVic.damagePct = 50;
    gCtx.world.players.push(atk, groundedVic);
    const evs = createEmptyTickPhysicsEvents();
    const res = applyCombatHit(gCtx.world, evs, {
      attacker: atk,
      victim: groundedVic,
      damage: 14,
      baseKb: 340,
      kbScaling: 460,
      dirX: 0.07,
      dirY: 0.997,
      attackKind: 'down_air',
      isMeteor: true,
    });
    expect(res).toBe('hit');
    expect(groundedVic.vy).toBeLessThan(-200);
    expect(groundedVic.grounded).toBe(false);
  });

  it('keeps overlapping spring launches airborne without being clobbered by keep_court_left (P1 #1) and enforces anti-planking ledge regrabs (P1 #4)', () => {
    // P1 #1 counterexample: spring fixture overlapping solid keep_court_left (i=0) must NOT be clobbered back to grounded=true
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    world.arena.platforms.push({
      id: 'overlap_spring',
      x: -280,
      y: 228,
      w: 46,
      h: 16,
      kind: 'spring',
      passThrough: true,
      vx: 0,
      vy: 0,
      state: 'intact',
      originX: -280,
      originY: 228,
      bounceSpeed: 840,
      crumbleTimer: 0,
      respawnTimer: 0,
      rebuildTicks: 0,
      activeFlashTimer: 0,
    });
    const sprinter = createPlayerState({
      id: 's1',
      name: 'Bramble',
      fighterId: 'bramble',
      x: -280,
      y: 214,
    });
    sprinter.grounded = true;
    sprinter.standingPlatformId = 'keep_court_left';
    world.players.push(sprinter);

    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(sprinter.vy).toBeLessThan(-500);
    expect(sprinter.grounded).toBe(false);
    expect(sprinter.standingPlatformId).toBeNull();
    expect(sprinter.actionState).toBe('jump');

    // P1 #4 + P2 #3: Anti-planking ledge regrab + ledge jump + 75-tick timeout drop
    const lCtx = makeActiveWorld('crownhold_keep');
    const p = createPlayerState({
      id: 'l1',
      name: 'Ledge',
      fighterId: 'bramble',
      x: -588,
      y: 242,
    });
    p.vy = 90;
    p.jumpsLeft = 0;
    p.upSpecialUsed = true;
    p.attackDir = 'forward'; // P2 #1: must clear on ledge grab
    lCtx.world.players.push(p);

    // First ledge grab consumes ledgeGrabRefreshed -> grants invuln + refreshes air jumps & up-special
    stepSimulation(lCtx.world, {
      quotaTracker: lCtx.quotaTracker,
      circuitBreaker: lCtx.circuitBreaker,
    });
    expect(p.actionState).toBe('ledge_hang');
    expect(p.attackDir).toBeNull();
    expect(p.invulnTicks).toBe(LEDGE_INVULN_TICKS);
    expect(p.jumpsLeft).toBe(1);
    expect(p.upSpecialUsed).toBe(false);
    expect(p.ledgeGrabRefreshed).toBe(false);

    // Hold for LEDGE_HANG_MAX_TICKS (75) without input -> auto-drops into fall!
    for (let t = 0; t < LEDGE_HANG_MAX_TICKS; t++) {
      stepSimulation(lCtx.world, {
        quotaTracker: lCtx.quotaTracker,
        circuitBreaker: lCtx.circuitBreaker,
      });
    }
    expect(p.actionState).not.toBe('ledge_hang');
    expect(p.ledgePlatformId).toBeNull();

    // Regrab ledge WITHOUT landing or getting hit -> 0 invuln & NO jump/up-special refresh!
    p.ledgeGrabCooldownTicks = 0;
    p.invulnTicks = 0;
    p.jumpsLeft = 0;
    p.upSpecialUsed = true;
    p.x = -588;
    p.y = 242;
    p.vy = 90;
    stepSimulation(lCtx.world, {
      quotaTracker: lCtx.quotaTracker,
      circuitBreaker: lCtx.circuitBreaker,
    });
    expect(p.actionState).toBe('ledge_hang');
    expect(p.invulnTicks).toBe(0);
    expect(p.jumpsLeft).toBe(0);
    expect(p.upSpecialUsed).toBe(true);

    // Ledge Jump launches upward and inward onto stage
    ingestPlayerInput(lCtx.world, 'l1', makeInput(1, { jump: true }));
    stepSimulation(lCtx.world, {
      quotaTracker: lCtx.quotaTracker,
      circuitBreaker: lCtx.circuitBreaker,
    });
    expect(p.actionState).toBe('jump');
    expect(p.vy).toBeLessThan(-400);
    expect(p.vx).toBeGreaterThan(100);
  });

  it('triggers continuous shield-drain break, clears stale attackDir on interrupts, and deduplicates Star-KO & simultaneous Double-KO voices', () => {
    // 1. Continuous shield-drain break + P2 #1 attackDir clear on hitstun/dizzy
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    const holder = createPlayerState({
      id: 'h',
      name: 'Holder',
      fighterId: 'bramble',
      x: -280,
      y: 214,
    });
    holder.grounded = true;
    holder.standingPlatformId = 'keep_court_left';
    holder.shieldHp = 6;
    holder.attackDir = 'up';
    world.players.push(holder);

    ingestPlayerInput(world, 'h', makeInput(1, { shield: true }));
    let sawBreak = false;
    const drainTicks = Math.ceil((6 / SHIELD_DRAIN_PER_SEC) * TICK_RATE) + 3;
    for (let t = 0; t < drainTicks; t++) {
      const res = stepSimulation(world, { quotaTracker, circuitBreaker });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'shield_break')) {
        sawBreak = true;
      }
    }
    expect(sawBreak).toBe(true);
    expect(holder.actionState).toBe('dizzy');
    expect(holder.attackDir).toBeNull();

    // 2. P2 #2: Star-KO does NOT replay announce_star_ko 18 ticks later
    const sCtx = makeActiveWorld('crownhold_keep');
    const starVic = createPlayerState({ id: 'sv', name: 'Star', stocks: 2, x: 0, y: -1350 });
    const aliveOther = createPlayerState({
      id: 'ao',
      name: 'Other',
      stocks: 2,
      x: -280,
      y: 214,
    });
    aliveOther.grounded = true;
    aliveOther.standingPlatformId = 'keep_court_left';
    sCtx.world.players.push(starVic, aliveOther);

    const enterStar = stepSimulation(sCtx.world, {
      quotaTracker: sCtx.quotaTracker,
      circuitBreaker: sCtx.circuitBreaker,
    });
    expect(
      enterStar.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_star_ko'),
    ).toBe(true);

    let delayedStarVoiceCount = 0;
    for (let t = 0; t < FALL_DURATION_TICKS + 1; t++) {
      const res = stepSimulation(sCtx.world, {
        quotaTracker: sCtx.quotaTracker,
        circuitBreaker: sCtx.circuitBreaker,
      });
      for (const ev of res.snapshot.events) {
        if (
          (ev.k === 'voice' && ev.id === 'announce_star_ko') ||
          (ev.k === 'announce' && ev.voiceId === 'announce_star_ko')
        ) {
          delayedStarVoiceCount++;
        }
      }
    }
    expect(delayedStarVoiceCount).toBe(0);

    // 3. P2 #2: Simultaneous 2-player same-tick KO emits ONLY announce_double_ko (zero announce_ko)
    const dCtx = makeActiveWorld('crownhold_keep');
    const pA = createPlayerState({ id: 'a', name: 'A', stocks: 1, x: -2250, y: 0 });
    const pB = createPlayerState({ id: 'b', name: 'B', stocks: 1, x: 2250, y: 0 });
    dCtx.world.players.push(pA, pB);
    const dblRes = stepSimulation(dCtx.world, {
      quotaTracker: dCtx.quotaTracker,
      circuitBreaker: dCtx.circuitBreaker,
    });
    expect(
      dblRes.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_double_ko'),
    ).toBe(true);
    expect(dblRes.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_ko')).toBe(
      false,
    );
    expect(
      dblRes.snapshot.events.some((e) => e.k === 'announce' && e.voiceId === 'announce_ko'),
    ).toBe(false);
  });

  it('rebounds fast horizontal and shallow-diagonal hits cleanly off solid platform side walls (#42 P1)', () => {
    // Counterexample 1A: keep_court_left left wall (left=-570, top=236, bottom=284), bramble (r=22)
    // at (-593, 266) with vx=1500, vy=-60 must rebound left (x=-592, vx<0), NOT snap beneath stage!
    const k1 = makeActiveWorld('crownhold_keep');
    const lowWallHit = createPlayerState({
      id: 'w1',
      name: 'LowWall',
      fighterId: 'bramble',
      x: -593,
      y: 266,
    });
    lowWallHit.vx = 1500;
    lowWallHit.vy = -60;
    lowWallHit.hitstunTicks = 20;
    k1.world.players.push(lowWallHit);

    const k1Res = stepSimulation(k1.world, {
      quotaTracker: k1.quotaTracker,
      circuitBreaker: k1.circuitBreaker,
    });
    expect(lowWallHit.x).toBeCloseTo(-592, 2);
    expect(lowWallHit.vx).toBeLessThan(-500);
    expect(lowWallHit.y).toBeGreaterThan(249);
    expect(lowWallHit.y).toBeLessThan(279);
    expect(lowWallHit.grounded).toBe(false);
    expect(k1Res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'boing')).toBe(true);

    // Counterexample 1B: keep_court_left left wall at (-593, 252) with vx=1500, vy=-60 must rebound left
    // (NOT warp up onto top deck y=214!)
    const k2 = makeActiveWorld('crownhold_keep');
    const highWallHit = createPlayerState({
      id: 'w2',
      name: 'HighWall',
      fighterId: 'bramble',
      x: -593,
      y: 252,
    });
    highWallHit.vx = 1500;
    highWallHit.vy = -60;
    highWallHit.hitstunTicks = 20;
    k2.world.players.push(highWallHit);

    stepSimulation(k2.world, {
      quotaTracker: k2.quotaTracker,
      circuitBreaker: k2.circuitBreaker,
    });
    expect(highWallHit.x).toBeCloseTo(-592, 2);
    expect(highWallHit.vx).toBeLessThan(-500);
    expect(highWallHit.y).toBeGreaterThan(239);
    expect(highWallHit.grounded).toBe(false);

    // Symmetric right-wall check: keep_court_right right wall (right=+570) at (593, 259) with vx=-1500, vy=-60
    const k3 = makeActiveWorld('crownhold_keep');
    const rightWallHit = createPlayerState({
      id: 'w3',
      name: 'RightWall',
      fighterId: 'bramble',
      x: 593,
      y: 259,
    });
    rightWallHit.vx = -1500;
    rightWallHit.vy = -60;
    rightWallHit.hitstunTicks = 20;
    k3.world.players.push(rightWallHit);

    stepSimulation(k3.world, {
      quotaTracker: k3.quotaTracker,
      circuitBreaker: k3.circuitBreaker,
    });
    expect(rightWallHit.x).toBeCloseTo(592, 2);
    expect(rightWallHit.vx).toBeGreaterThan(500);
    expect(rightWallHit.y).toBeGreaterThan(244);
    expect(rightWallHit.y).toBeLessThan(274);
    expect(rightWallHit.grounded).toBe(false);

    // Counterexample 2: magma_foundry thin solid forge_crumble_left (left=-1375, top=220, bottom=244, h=24)
    // at (-1398, 234) with vx=1150, vy=-40 must rebound left (x=-1397, vx<0), NOT snap down into lava!
    const mCtx = makeActiveWorld('magma_foundry');
    const crumbleWallHit = createPlayerState({
      id: 'w4',
      name: 'CrumbleWall',
      fighterId: 'bramble',
      x: -1398,
      y: 234,
    });
    crumbleWallHit.vx = 1150;
    crumbleWallHit.vy = -40;
    crumbleWallHit.hitstunTicks = 18;
    mCtx.world.players.push(crumbleWallHit);

    stepSimulation(mCtx.world, {
      quotaTracker: mCtx.quotaTracker,
      circuitBreaker: mCtx.circuitBreaker,
    });
    expect(crumbleWallHit.x).toBeCloseTo(-1397, 2);
    expect(crumbleWallHit.vx).toBeLessThan(-400);
    expect(crumbleWallHit.y).toBeLessThan(249);
    expect(crumbleWallHit.grounded).toBe(false);
  });

  it('rejects ledge grabs on abutting internal seams and clears ledge_hang cleanly on bridge rebuild (#79 P0 #1)', () => {
    // Counterexample 1A: keep_court_left (right=-160) abuts intact keep_royal_bridge (left=-160..+160)
    // Jumping/falling near (-158, 200) must NEVER ledge-hang inside the intact bridge!
    const { world, quotaTracker, circuitBreaker } = makeActiveWorld('crownhold_keep');
    const bridge = world.arena.platforms.find((pl) => pl.id === 'keep_royal_bridge')!;
    const p = createPlayerState({
      id: 'seam',
      name: 'SeamTester',
      fighterId: 'bramble',
      x: -158,
      y: 200,
    });
    p.vy = -80;
    world.players.push(p);

    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.actionState).not.toBe('ledge_hang');
    expect(p.ledgePlatformId).toBeNull();
    expect(p.y + p.radius).toBeLessThanOrEqual(236 + 1e-3);

    // Once keep_royal_bridge shatters, keep_court_left's right corner (-160, 236) becomes a real open ledge!
    damageDestructiblePlatform(world, bridge, 100);
    expect(bridge.state).toBe('broken');
    p.x = -146;
    p.y = 240;
    p.vy = 80;
    p.grounded = false;
    p.standingPlatformId = null;
    p.ledgeGrabCooldownTicks = 0;
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(p.actionState).toBe('ledge_hang');
    expect(p.ledgePlatformId).toBe('keep_court_left');
    expect(p.ledgeSide).toBe(1);

    // Counterexample 1B: while hanging on keep_court_left right ledge (-144.6, 244.8),
    // keep_royal_bridge finishes rebuilding -> must release ledge_hang and eject cleanly on top of deck!
    bridge.rebuildTicks = 1;
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(bridge.state).toBe('intact');
    expect(p.actionState).not.toBe('ledge_hang');
    expect(p.ledgePlatformId).toBeNull();
    expect(p.ledgeSide).toBeNull();
    expect(p.y + p.radius).toBeLessThanOrEqual(236 + 1e-3);
  });

  it('disciplines bumper and wall-bounce FX counts and removes screen shake from pinball bumpers', () => {
    // 1. Pinball bumper emits single ring (count=1), compact sparks (<= 4), and zero shake
    const bCtx = makeActiveWorld('neon_arcade');
    const bumper = bCtx.world.arena.platforms.find((pl) => pl.kind === 'bumper')!;
    const p = createPlayerState({
      id: 'bp',
      name: 'BumperTest',
      fighterId: 'bramble',
      x: bumper.x + Math.max(bumper.w, bumper.h) * 0.5 + 10,
      y: bumper.y,
    });
    bCtx.world.players.push(p);
    const bRes = stepSimulation(bCtx.world, {
      quotaTracker: bCtx.quotaTracker,
      circuitBreaker: bCtx.circuitBreaker,
    });
    const bumperRing = bRes.snapshot.events.find((e) => e.k === 'fx' && e.preset === 'ring');
    const bumperSparks = bRes.snapshot.events.find((e) => e.k === 'fx' && e.preset === 'sparks');
    expect(bumperRing?.k === 'fx' ? bumperRing.count : 99).toBe(1);
    expect(bumperSparks?.k === 'fx' ? bumperSparks.count : 99).toBeLessThanOrEqual(4);
    expect(bRes.snapshot.events.some((e) => e.k === 'shake')).toBe(false);

    // 2. High-speed hitstun wall bounce emits tight 3-spark burst
    const wCtx = makeActiveWorld('crownhold_keep');
    const wallHit = createPlayerState({
      id: 'wb',
      name: 'WallBounce',
      fighterId: 'bramble',
      x: -593,
      y: 266,
    });
    wallHit.vx = 1500;
    wallHit.vy = -60;
    wallHit.hitstunTicks = 20;
    wCtx.world.players.push(wallHit);
    const wRes = stepSimulation(wCtx.world, {
      quotaTracker: wCtx.quotaTracker,
      circuitBreaker: wCtx.circuitBreaker,
    });
    const wallSparks = wRes.snapshot.events.find((e) => e.k === 'fx' && e.preset === 'sparks');
    expect(wallSparks?.k === 'fx' ? wallSparks.count : 99).toBe(3);
  });

  it('routes Zestlock acid_pool corrosion through shared combat accounting (B6): voids neutral courier mercy and records damageDealt/bossDamageDealt without knockback', () => {
    const machine = new MatchMachine({
      roomId: 'pve_acid_b6',
      roomCode: 'ACD6',
      matchSeed: 6006,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        stocks: 3,
        autoFillBots: false,
      },
    });
    machine.addPlayer({
      id: 'h1',
      name: 'ZestHero',
      fighterId: 'zestlock',
      isBot: false,
    });
    expect(machine.startMatch().ok).toBe(true);
    if (machine.getPhase() === 'STORY_BRIEFING') {
      expect(machine.skipStory('h1').ok).toBe(true);
    }
    for (let t = 0; t < 180 && machine.getPhase() !== 'ROUND_ACTIVE'; t++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    const world = machine.world;
    const hero = world.players.find((p) => p.id === 'h1')!;
    const roadY = world.arena.beltPlane!.groundY;
    hero.y = roadY - hero.radius;
    hero.z = 0;
    hero.vx = 0;
    hero.vy = 0;
    hero.grounded = true;
    hero.standingPlatformId = 'belt_road_floor';
    hero.invulnTicks = 0;

    // Remove spawned wave minions so only our controlled courier & boss interact with the acid_pool
    world.players.splice(1);
    world.pve!.pendingSpawns.length = 0;

    const courier = createPlayerState({
      id: 'courier_b6',
      name: 'Wandering Peach Courier',
      fighterId: 'peachy',
      isBot: true,
      x: hero.x + 35,
      y: hero.y,
      team: 'neutral',
      role: 'courier',
      enemyKind: 'peach_courier',
      hp: 100,
      maxHp: 100,
    });
    courier.grounded = true;
    courier.standingPlatformId = 'belt_road_floor';

    const boss = createPlayerState({
      id: 'boss_b6',
      name: 'Test Boss',
      fighterId: 'aubergoliath',
      isBot: true,
      x: hero.x - 35,
      y: hero.y,
      team: 'enemies',
      role: 'boss',
      enemyKind: 'warden_crag',
      hp: 200,
      maxHp: 200,
    });
    boss.grounded = true;
    boss.standingPlatformId = 'belt_road_floor';
    world.players.push(courier, boss);

    world.pve!.mercyCourierId = courier.id;
    world.pve!.mercyCourierDamaged = false;

    const telemetry = getOrCreatePlayerTelemetry(world.telemetry, hero.id);
    expect(world.pve!.mercyCourierDamaged).toBe(false);
    expect(telemetry.damageDealt).toBe(0);
    expect(telemetry.bossDamageDealt).toBe(0);

    // Cast Zestlock's real Down-Special to spawn the rectangular acid_pool zone
    ingestPlayerInput(world, hero.id, makeInput(1, { downSkill: true }));
    machine.tick();
    const acidZone = world.zones.find((z) => z.visualKind === 'acid_pool');
    expect(acidZone).toBeDefined();

    // Advance past one full 0.8s corrosion pulse while keeping courier & boss inside the pool
    for (let t = 0; t < 26; t++) {
      courier.x = acidZone!.x + 25;
      courier.y = acidZone!.y;
      courier.vx = 0;
      courier.vy = 0;
      boss.x = acidZone!.x - 25;
      boss.y = acidZone!.y;
      boss.vx = 0;
      boss.vy = 0;
      boss.invulnTicks = 0;
      courier.invulnTicks = 0;
      machine.tick();
    }

    // Corrosion dealt 4 damage to both targets without knockback/hitstun
    expect(courier.damagePct).toBeGreaterThanOrEqual(4);
    expect(courier.hp).toBeLessThanOrEqual(96);
    expect(boss.damagePct).toBeGreaterThanOrEqual(4);
    expect(boss.hp).toBeLessThanOrEqual(196);
    expect(boss.hitstunTicks).toBe(0);
    expect(courier.hitstunTicks).toBe(0);

    // B6 invariants: courier mercy is voided and both damageDealt + bossDamageDealt telemetry update
    expect(world.pve!.mercyCourierDamaged).toBe(true);
    expect(courier.lastHitBy).toBe(hero.id);
    expect(boss.lastHitBy).toBe(hero.id);
    expect(telemetry.damageDealt).toBeGreaterThanOrEqual(8);
    expect(telemetry.bossDamageDealt).toBeGreaterThanOrEqual(4);
  });
});
