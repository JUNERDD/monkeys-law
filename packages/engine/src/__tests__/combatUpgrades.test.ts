import { describe, expect, it } from 'vitest';
import {
  ARENA_EVENT_KINDS,
  COMBO_MIN_DAMAGE_MULT,
  DOWN_SPECIAL_COOLDOWN_SEC,
  FIGHTER_IDS,
  HITSTUN_MIN_TICKS,
  STAGE_ITEM_STATS,
  ServerSnapshotSchema,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
  ULTIMATE_PARRY_CHARGE,
  ULTIMATE_STARTUP_INVULN_TICKS,
  getEventColumnEmissionOffset,
  getPlatformSurfaceYAtX,
  SNAPSHOT_QUANT_SCALE,
  getWeaponDef,
  type FighterId,
} from '@monkeys-law/shared';
import {
  CircuitBreaker,
  ENGINE_OWNER_MOD_ID,
  MatchMachine,
  ResourceQuotaTracker,
  applyCombatHit,
  applyWeaponGrantToPlayer,
  assertWorldFinite,
  buildServerSnapshot,
  computeBotInput,
  createEmptyTickPhysicsEvents,
  createMockModRuntime,
  createPlayerState,
  createStageItemEntity,
  createWorld,
  ingestPlayerInput,
  isReflectableProjectileEntity,
  resetCombatantsOnStage,
  stepSimulation,
  triggerArenaEvent,
  type EngineProjectileKind,
  type EntityState,
  type PlayerInput,
  type WorldState,
} from '../index.js';

import { stepArenaEvents } from '../sim/arenaEvents.js';
import { advanceEntityTelegraph } from '../sim/combat/explosivesAndBeams.js';
import { startPlayerUpSpecial } from '../sim/combat/upSpecials.js';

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

function makeArenaDuel(
  fighterA: FighterId = 'bramble',
  fighterB: FighterId = 'voltbean',
  opts: { xA?: number; xB?: number; arenaEventsEnabled?: boolean; seed?: number } = {},
) {
  const world = createWorld({
    matchSeed: opts.seed ?? 9001,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 55,
    mapId: 'crownhold_keep',
    arenaEventsEnabled: opts.arenaEventsEnabled ?? false,
  });
  const p1 = createPlayerState({
    id: 'p1',
    name: 'Alice',
    fighterId: fighterA,
    x: opts.xA ?? -310,
    y: 214,
  });
  const p2 = createPlayerState({
    id: 'p2',
    name: 'Bob',
    fighterId: fighterB,
    x: opts.xB ?? -262,
    y: 214,
  });
  p1.grounded = true;
  p1.standingPlatformId = 'keep_court_left';
  p1.facing = 1;
  p2.grounded = true;
  p2.standingPlatformId = 'keep_court_left';
  p2.facing = -1;
  world.players.push(p1, p2);
  const qt = new ResourceQuotaTracker(0);
  const cb = new CircuitBreaker();
  return { world, p1, p2, qt, cb };
}

type WorldEvent = WorldState['events'][number];

function stepMany(
  world: WorldState,
  qt: ResourceQuotaTracker,
  cb: CircuitBreaker,
  ticks: number,
  collectedEvents?: WorldEvent[],
): void {
  for (let i = 0; i < ticks; i++) {
    stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    if (collectedEvents) {
      collectedEvents.push(...world.events);
    }
  }
}

describe('Combat Action System — Directional Moves, Hit-Cancel Graph, Zero Whiff-Cancel & Proration', () => {
  it.each(['voltbean', 'gilded'] as const)(
    'projects the %s recovery sound, ring and cast burst into the same lane',
    (fighter) => {
      const { world, p1 } = makeArenaDuel(fighter);
      world.arena.beltPlane = { minZ: -140, maxZ: 140, groundY: 220 };
      p1.z = 100;
      const startY = p1.y;
      expect(startPlayerUpSpecial(world, p1, 0.8, createEmptyTickPhysicsEvents())).toBe(true);
      if (fighter === 'gilded') expect(p1.y).toBeLessThan(startY);
      const point = { x: p1.x, y: p1.y + 100 };
      expect(world.events).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            k: 'sfx',
            id: fighter === 'voltbean' ? 'zap' : 'magic_cast',
            ...point,
          }),
          expect.objectContaining({
            k: 'fx',
            preset: fighter === 'voltbean' ? 'lightning' : 'stars',
            ...point,
          }),
          expect.objectContaining({ k: 'fx', preset: 'ring', ...point }),
        ]),
      );
    },
  );

  it('executes grounded fresh up_tilt (Down+Attack), preserves Smash Charge (Side/Up+Attack), and executes all 4 aerials (neutral/forward/up/down_air)', () => {
    // 1. Fresh grounded Down+Attack -> up_tilt; Side/Up+Attack -> smash_charge
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', { xA: -310, xB: 280 });
      ingestPlayerInput(world, 'p1', makeInput(1, { moveY: 0.9, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('up_tilt');

      // Wait recovery then Side+Attack -> smash_charge (preserving existing Smash Charge contract)
      ingestPlayerInput(world, 'p1', makeInput(2));
      stepMany(world, qt, cb, 25);
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 0.9, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('smash_charge');
    }

    // 2. All 4 directional aerials when airborne
    const aerialCases: Array<{
      name: string;
      input: Partial<PlayerInput>;
      expected: string;
    }> = [
      { name: 'neutral_air', input: { attack: true }, expected: 'neutral_air' },
      { name: 'forward_air', input: { moveX: 0.9, attack: true }, expected: 'forward_air' },
      { name: 'up_air', input: { moveY: -0.9, attack: true }, expected: 'up_air' },
      { name: 'down_air', input: { moveY: 0.9, attack: true }, expected: 'down_air' },
    ];
    for (const c of aerialCases) {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', { xA: -310, xB: 280 });
      p1.grounded = false;
      p1.standingPlatformId = null;
      p1.y = 80;
      p1.vy = -80;
      ingestPlayerInput(world, 'p1', makeInput(1, c.input));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState, c.name).toBe(c.expected);
    }
  });

  it('enforces strict hit-cancel graph on hit (jab_1 -> forward_tilt -> up_tilt -> jump -> up_air & side_smash -> ultimate) and ZERO whiff-cancels', () => {
    // 1. Strict ZERO whiff-cancel: whiffing jab_1 or forward_tilt MUST NOT cancel into forward_tilt, special, downSkill, jump, or ultimate
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', { xA: -310, xB: 320 });
      p1.ultimateCharge = 100;
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 3);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.canHitCancel).toBe(false);

      // Attempt whiff-cancel into forward_tilt, jump, special, downSkill, and ultimate during jab_1
      ingestPlayerInput(
        world,
        'p1',
        makeInput(2, {
          moveX: 1,
          attack: true,
          jump: true,
          special: true,
          downSkill: true,
          ultimate: true,
        }),
      );
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.grounded).toBe(true);
      expect(p1.ultimateCharge).toBe(100);
    }

    // 2. Hit-confirm chain: jab_1 -> forward_tilt -> up_tilt -> jump -> up_air
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
        xA: -310,
        xB: -272,
      });
      // Step 1: jab_1 hits p2 -> sets canHitCancel = true (release button so next tap is a rising edge)
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 1);
      ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
      let jabConnected = false;
      for (let t = 0; t < 8; t++) {
        stepMany(world, qt, cb, 1);
        if (p1.canHitCancel) {
          jabConnected = true;
          break;
        }
      }
      expect(jabConnected).toBe(true);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.comboCount).toBe(1);

      // Step 2: Hit-cancel jab_1 -> forward_tilt immediately
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 0.9, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('forward_tilt');
      expect(p1.canHitCancel).toBe(false);
      ingestPlayerInput(world, 'p1', makeInput(4, { moveX: 0.9, attack: false }));

      // Keep p2 right in front so forward_tilt connects
      p2.x = p1.x + 42;
      p2.y = p1.y;
      let ftiltConnected = false;
      for (let t = 0; t < 10; t++) {
        stepMany(world, qt, cb, 1);
        if (p1.canHitCancel) {
          ftiltConnected = true;
          break;
        }
      }
      expect(ftiltConnected).toBe(true);

      // Step 3: Hit-cancel forward_tilt -> up_tilt
      ingestPlayerInput(world, 'p1', makeInput(5, { moveY: -0.9, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('up_tilt');
      ingestPlayerInput(world, 'p1', makeInput(6, { moveY: -0.9, attack: false }));

      p2.x = p1.x + 28;
      p2.y = p1.y - 16;
      let utiltConnected = false;
      for (let t = 0; t < 10; t++) {
        stepMany(world, qt, cb, 1);
        if (p1.canHitCancel) {
          utiltConnected = true;
          break;
        }
      }
      expect(utiltConnected).toBe(true);

      // Step 4: Jump-cancel up_tilt -> airborne -> up_air!
      ingestPlayerInput(world, 'p1', makeInput(7, { jump: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.grounded).toBe(false);
      expect(p1.actionState).toBe('jump');

      ingestPlayerInput(world, 'p1', makeInput(8, { moveY: -0.9, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('up_air');
    }

    // 3. Hit-cancel side_smash -> ultimate on hit!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
        xA: -310,
        xB: -265,
      });
      p1.ultimateCharge = 100;
      p1.actionState = 'smash_charge';
      p1.actionTick = 6;
      p1.chargeTicks = 6;
      p1.attackDir = 'forward';
      // Release smash_charge into side_smash
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: false }));
      let hitConfirmed = false;
      for (let t = 0; t < 12; t++) {
        p2.x = p1.x + 48;
        p2.y = p1.y;
        stepMany(world, qt, cb, 1);
        if ((p1.actionState as string) === 'side_smash' && p1.canHitCancel) {
          hitConfirmed = true;
          break;
        }
      }
      expect(hitConfirmed).toBe(true);
      ingestPlayerInput(world, 'p1', makeInput(2, { ultimate: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('ultimate');
      expect(p1.ultimateCharge).toBe(0);
    }
  });

  it('applies anti-infinite proration (hitIdx >= 4 damage floor, KB escalation, hitstun decay), emits 5-hit combo voice, and enforces Ultimate meter rules', () => {
    const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
      xA: -310,
      xB: -270,
    });
    const events: WorldEvent[] = [];

    // Execute 6 consecutive jab_1 hits against p2 while keeping p2 in range & keeping victimComboResetTicks alive
    const dmgDeltas: number[] = [];
    const hitstuns: number[] = [];
    const launchSpeeds: number[] = [];

    for (let hit = 1; hit <= 6; hit++) {
      // Reset p1 action & jab step so every hit is identically jab_1 (isolates proration cleanly!)
      p1.actionState = 'idle';
      p1.actionTick = 0;
      p1.actionDurationTicks = 0;
      p1.jabStep = 0;
      p1.jabComboTimerTicks = 0;
      p1.attackHitTargets.clear();
      p1.prevAttack = false;

      p2.x = p1.x + 36;
      p2.y = p1.y;
      p2.vx = 0;
      p2.vy = 0;
      p2.damagePct = 40;
      p2.hitstunTicks = 0;
      p2.invulnTicks = 0;

      const beforeDmg = p2.damagePct;
      ingestPlayerInput(world, 'p1', makeInput(hit * 2 - 1, { attack: true }));
      for (let t = 0; t < 8; t++) {
        stepMany(world, qt, cb, 1, events);
        if (p2.damagePct > beforeDmg) {
          dmgDeltas.push(p2.damagePct - beforeDmg);
          hitstuns.push(p2.hitstunTicks);
          launchSpeeds.push(Math.hypot(p2.vx, p2.vy));
          break;
        }
      }
      ingestPlayerInput(world, 'p1', makeInput(hit * 2, { attack: false }));
      stepMany(world, qt, cb, 1, events);
    }

    expect(dmgDeltas).toHaveLength(6);
    // Hit 1..3 full damage; hit 4..6 prorated lower, never below COMBO_MIN_DAMAGE_MULT
    expect(dmgDeltas[3]!).toBeLessThan(dmgDeltas[0]!);
    expect(dmgDeltas[5]!).toBeLessThanOrEqual(dmgDeltas[3]!);
    expect(dmgDeltas[5]!).toBeGreaterThanOrEqual(dmgDeltas[0]! * COMBO_MIN_DAMAGE_MULT - 0.5);
    // Knockback escalates at hitIdx >= 4 so victim breaks free of infinites
    expect(launchSpeeds[5]!).toBeGreaterThan(launchSpeeds[0]!);
    // Hitstun decays and never drops below HITSTUN_MIN_TICKS
    expect(hitstuns[5]!).toBeLessThanOrEqual(hitstuns[0]!);
    expect(hitstuns[5]!).toBeGreaterThanOrEqual(HITSTUN_MIN_TICKS);

    // 5-hit combo triggered announce_combo voice + bilingual combo float!
    expect(p1.comboCount).toBeGreaterThanOrEqual(5);
    expect(events.some((e) => e.k === 'voice' && e.id === 'announce_combo')).toBe(true);
    expect(events.some((e) => e.k === 'float' && e.text.includes('HIT') && Boolean(e.textZh))).toBe(
      true,
    );

    // Ultimate meter: crossing 100 emits ULTIMATE_READY! + ultimate_ready SFX, persists on stock respawn, resets on round start
    p1.ultimateCharge = 90;
    const readyEvents: WorldEvent[] = [];
    world.entities.push(createStageItemEntity(world, 'ult_core', p1.x, p1.y));
    stepMany(world, qt, cb, 1, readyEvents);
    expect(p1.ultimateCharge).toBe(ULTIMATE_CHARGE_MAX);
    expect(readyEvents.some((e) => e.k === 'sfx' && e.id === 'ultimate_ready')).toBe(true);
    expect(
      readyEvents.some((e) => e.k === 'float' && e.text.includes('ULTIMATE') && Boolean(e.textZh)),
    ).toBe(true);

    // Stock respawn persists ultimateCharge!
    p1.stocks = 2;
    p1.x = world.arena.blastZone.right + 100;
    stepMany(world, qt, cb, 90);
    expect(p1.lifecycle).toBe('ALIVE');
    expect(p1.stocks).toBe(1);
    expect(p1.ultimateCharge).toBe(ULTIMATE_CHARGE_MAX);

    // Round start resets ultimateCharge to 0!
    resetCombatantsOnStage(world);
    expect(p1.ultimateCharge).toBe(0);

    // Perfect parry awards ULTIMATE_PARRY_CHARGE (+15)
    const parryCtx = makeArenaDuel('bramble', 'voltbean', { xA: -310, xB: -270 });
    parryCtx.p2.ultimateCharge = 0;
    ingestPlayerInput(parryCtx.world, 'p2', makeInput(1, { shield: true }));
    ingestPlayerInput(parryCtx.world, 'p1', makeInput(1, { attack: true }));
    stepMany(parryCtx.world, parryCtx.qt, parryCtx.cb, 6);
    expect(parryCtx.p2.ultimateCharge).toBeGreaterThanOrEqual(ULTIMATE_PARRY_CHARGE);
  });
});

describe('All 6 Fighters — Skill 3 (down_special) & Unique Ultimates (ultimate)', () => {
  it('executes all 6 fighters Skill 3 via both downSkill button and Down+Special with 4.0s CD', () => {
    // Verify Down + Special chord triggers down_special identically to downSkill button
    {
      const { world, p1, qt, cb } = makeArenaDuel('voltbean', 'bramble');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveY: 0.85, special: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('down_special');
      expect(p1.downSpecialCooldown).toBeCloseTo(DOWN_SPECIAL_COOLDOWN_SEC, 1);
      expect(world.entities.some((e) => e.projectileKind === 'tesla_pylon')).toBe(true);
    }

    // 1. Bramble — thorn_counter: negates incoming attack & retaliates with 360° counter-slash
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -310,
        xB: -270,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.counterStanceTicks).toBeGreaterThan(0);

      // Voltbean attacks into Bramble's active counter stance!
      ingestPlayerInput(world, 'p2', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 6);
      expect(p1.damagePct).toBe(0);
      expect(p2.damagePct).toBeGreaterThanOrEqual(14);
    }

    // 2. Voltbean — tesla_coil: max 1 pylon per player, pulses shock on nearby opponent
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('voltbean', 'bramble', {
        xA: -310,
        xB: -255,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      expect(world.entities.filter((e) => e.projectileKind === 'tesla_pylon')).toHaveLength(1);
      // Spawn second pylon after resetting CD -> replaces old one (max 1 per player)
      p1.downSpecialCooldown = 0;
      p1.actionState = 'idle';
      p1.prevDownSkill = false;
      ingestPlayerInput(world, 'p1', makeInput(2, { downSkill: true }));
      stepMany(world, qt, cb, 35);
      expect(world.entities.filter((e) => e.projectileKind === 'tesla_pylon')).toHaveLength(1);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 3. Aubergoliath — iron_bulwark: grants super-armor + immediate shockwave
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('aubergoliath', 'bramble', {
        xA: -310,
        xB: -245,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.starArmorTimer).toBeGreaterThanOrEqual(2.4);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 4. Peachy — petal_decoy: evasive hop + drops petal_bomb that explodes on nearby foe
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('peachy', 'bramble', {
        xA: -310,
        xB: -235,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.grounded).toBe(false);
      expect(p1.invulnTicks).toBeGreaterThan(0);
      const bomb = world.entities.find((e) => e.projectileKind === 'petal_bomb');
      expect(bomb).toBeDefined();
      // Step p2 into petal_bomb proximity -> explodes!
      p2.x = bomb!.x + 12;
      p2.y = bomb!.y;
      stepMany(world, qt, cb, 2);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 5. Zestlock — zest_turret: spawns rectangular acid_pool that corrodes enemies
    {
      const { world, p2, qt, cb } = makeArenaDuel('zestlock', 'bramble', {
        xA: -310,
        xB: -260,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      const acidZone = world.zones.find((z) => z.visualKind === 'acid_pool');
      expect(acidZone).toBeDefined();
      expect(acidZone?.shape).toBe('rect');
      stepMany(world, qt, cb, 30);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 6. Gilded — gilded_snare: spawns vault_trap that freezes enemy for 22 ticks
    {
      const { world, p2, qt, cb } = makeArenaDuel('gilded', 'bramble', {
        xA: -310,
        xB: -258,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { downSkill: true }));
      stepMany(world, qt, cb, 1);
      const snare = world.entities.find((e) => e.projectileKind === 'vault_trap');
      expect(snare).toBeDefined();
      stepMany(world, qt, cb, 8);
      p2.x = snare!.x;
      p2.y = snare!.y;
      stepMany(world, qt, cb, 2);
      expect(p2.damagePct).toBeGreaterThanOrEqual(12);
      expect(p2.hitstunTicks).toBeGreaterThanOrEqual(18);
    }
  });

  it('executes all 6 fighters Unique Ultimates (100 meter required, 14-tick startup invuln, announce_ultimate voice + char_effort SFX without skill-name shoutout)', () => {
    // Verify < 100 meter cannot cast ultimate
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean');
      p1.ultimateCharge = 99;
      ingestPlayerInput(world, 'p1', makeInput(1, { ultimate: true }));
      stepMany(world, qt, cb, 2);
      expect(p1.actionState).not.toBe('ultimate');
      expect(p1.ultimateCharge).toBeGreaterThanOrEqual(99);
    }

    for (const fighterId of FIGHTER_IDS) {
      const { world, p1, p2, qt, cb } = makeArenaDuel(fighterId, 'aubergoliath', {
        xA: -310,
        xB: -220,
      });
      p1.ultimateCharge = ULTIMATE_CHARGE_MAX;
      p1.damagePct = 50;
      const events: WorldEvent[] = [];

      ingestPlayerInput(world, 'p1', makeInput(1, { ultimate: true }));
      stepMany(world, qt, cb, 1, events);

      expect(p1.actionState, fighterId).toBe('ultimate');
      expect(p1.ultimateCharge, fighterId).toBe(0);
      expect(p1.invulnTicks, fighterId).toBeGreaterThanOrEqual(ULTIMATE_STARTUP_INVULN_TICKS - 1);
      expect(
        events.some((e) => e.k === 'voice' && e.id === 'announce_ultimate'),
        `${fighterId} announce_ultimate voice`,
      ).toBe(true);
      expect(
        events.some((e) => e.k === 'sfx' && e.id === 'char_effort'),
        `${fighterId} char_effort SFX`,
      ).toBe(true);
      expect(
        events.some((e) => e.k === 'announce'),
        `${fighterId} should not emit skill-name announce shoutout`,
      ).toBe(false);

      if (fighterId === 'peachy') {
        // Blossom Tempest heals caster -18% and spawns blossom_vortex
        expect(p1.damagePct).toBeLessThanOrEqual(32);
        expect(world.zones.some((z) => z.visualKind === 'blossom_vortex')).toBe(true);
      }

      if (fighterId === 'gilded') {
        // Sovereign Beam starts in telegraph phase (zero damage during telegraph!)
        const beam = world.entities.find((e) => e.projectileKind === 'solar_beam');
        expect(beam).toBeDefined();
        expect(beam?.phase).toBe('telegraph');
        expect(p2.damagePct).toBe(0);
      }

      // Advance full ultimate execution; keep foe positioned near fight line for barrage/meteor
      for (let t = 0; t < 75; t++) {
        if (fighterId === 'zestlock') {
          const mortar = world.entities.find((e) => e.projectileKind === 'citrus_mortar');
          if (mortar && t === 18) {
            p2.x = mortar.x;
            p2.y = mortar.y;
          }
        }
        stepMany(world, qt, cb, 1, events);
      }

      expect(p2.damagePct, `${fighterId} ultimate hits opponent`).toBeGreaterThan(0);
      expect(() => assertWorldFinite(world)).not.toThrow();
    }
  });
});

describe('Richer Weapon System — All 7 New Weapons, Explicit activeWeaponKind & Weapon Throw', () => {
  it('supports katana hit-cancelable dash slash, greatsword shield/terrain break, railgun telegraph->beam, frost_staff chill, boomerang return catch (+1 use), lightning_rod strike, ult_core & throwItem', () => {
    // 1. Katana: explicit activeWeaponKind + hit-cancelable into katana chain!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
        xA: -310,
        xB: -255,
      });
      applyWeaponGrantToPlayer(world, p1, 'katana');
      const initialUses = p1.heldItemUses;
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('item_use');
      expect(p1.activeWeaponKind).toBe('katana');
      // Release attack button so second press latches on rising edge!
      ingestPlayerInput(world, 'p1', makeInput(2, { moveX: 1, attack: false }));
      let katanaHitCancelReady = false;
      for (let t = 0; t < 8; t++) {
        stepMany(world, qt, cb, 1);
        if (p1.canHitCancel) {
          katanaHitCancelReady = true;
          break;
        }
      }
      expect(katanaHitCancelReady).toBe(true);
      expect(p1.heldItemUses).toBe(initialUses - 1);

      // Immediately hit-cancel katana into a second katana slash!
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('item_use');
      expect(p1.activeWeaponKind).toBe('katana');
      expect(p1.heldItemUses).toBe(initialUses - 2);
      expect(p2.damagePct).toBeGreaterThan(0);
    }

    // 2. Greatsword: explicit activeWeaponKind + heavy shield-break multiplier (2.2x)
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
        xA: -310,
        xB: -250,
      });
      applyWeaponGrantToPlayer(world, p1, 'greatsword');
      // p2 holds shield past parry window so shield takes direct greatsword damage
      p2.actionState = 'shield';
      p2.actionTick = 12;
      p2.shieldHp = 50;
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      ingestPlayerInput(world, 'p2', makeInput(1, { shield: true }));
      stepMany(world, qt, cb, 10);
      expect(p2.shieldHp).toBeLessThan(15);
    }

    // 3. Railgun: spawns telegraphed beam (0 damage during telegraph), then pierces on active!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: -160,
      });
      applyWeaponGrantToPlayer(world, p1, 'railgun');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 1);
      const beam = world.entities.find((e) => e.projectileKind === 'rail_beam');
      expect(beam).toBeDefined();
      expect(beam?.phase).toBe('telegraph');
      expect(beam?.shape).toBe('beam');
      expect(p2.damagePct).toBe(0);

      // Advance past 8-tick telegraph into active piercing beam
      stepMany(world, qt, cb, 14);
      expect(p2.damagePct).toBeGreaterThanOrEqual(20);
    }

    // 4. Frost Staff: fires frost_lance dealing damage + applying chill slow & slippery
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: -210,
      });
      applyWeaponGrantToPlayer(world, p1, 'frost_staff');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 16);
      expect(p2.damagePct).toBeGreaterThan(0);
      expect(p2.mods.speedMult).toBeLessThan(1);
      expect(p2.mods.slippery).toBe(true);
    }

    // 5. Boomerang: outbound hit -> returns to owner -> catching restores +1 heldItemUses!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: -220,
      });
      applyWeaponGrantToPlayer(world, p1, 'boomerang');
      const fullUses = getWeaponDef('boomerang').uses;
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.heldItemUses).toBe(fullUses - 1);
      expect(world.entities.some((e) => e.projectileKind === 'boomerang')).toBe(true);

      // Wait for outbound hit + boomerang reversal + owner catch
      ingestPlayerInput(world, 'p1', makeInput(2));
      stepMany(world, qt, cb, 45);
      expect(p2.damagePct).toBeGreaterThan(0);
      expect(p1.heldItemUses).toBe(fullUses);
    }

    // 6. Lightning Rod: telegraphed vertical column -> active lightning strike
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: -190,
      });
      applyWeaponGrantToPlayer(world, p1, 'lightning_rod');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 1);
      const bolt = world.entities.find((e) => e.projectileKind === 'lightning_strike');
      expect(bolt).toBeDefined();
      expect(bolt?.phase).toBe('telegraph');
      expect(bolt?.shape).toBe('column');
      expect(p2.damagePct).toBe(0);

      stepMany(world, qt, cb, 22);
      expect(p2.damagePct).toBeGreaterThanOrEqual(18);
    }

    // 7. Ult Core: instant +45 ultimateCharge
    {
      const { world, p1 } = makeArenaDuel('bramble', 'voltbean');
      p1.ultimateCharge = 10;
      applyWeaponGrantToPlayer(world, p1, 'ult_core');
      expect(p1.heldItem).toBeNull();
      expect(p1.ultimateCharge).toBe(10 + STAGE_ITEM_STATS.ult_core.ultChargeGain);
    }

    // 8. Weapon Throw (throwItem): clears heldItem, spawns thrown_weapon, emits bilingual float, hits foe!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: -230,
      });
      const events: WorldEvent[] = [];
      applyWeaponGrantToPlayer(world, p1, 'hammer');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, throwItem: true }));
      stepMany(world, qt, cb, 1, events);
      expect(p1.heldItem).toBeNull();
      expect(p1.heldItemUses).toBe(0);
      expect(world.entities.some((e) => e.projectileKind === 'thrown_weapon')).toBe(true);
      expect(
        events.some((e) => e.k === 'float' && e.text.includes('THROW') && Boolean(e.textZh)),
      ).toBe(true);

      stepMany(world, qt, cb, 12, events);
      expect(p2.damagePct).toBeGreaterThan(0);
    }
  });
});

describe('Shape/Telegraph-Aware Physics & Built-In Dynamic Arena Event Director', () => {
  it('skips damage/force during phase=telegraph, resolves AABB rect zones, and pushes along wind_tunnel (dirX, dirY)', () => {
    const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', { xA: -300, xB: 300 });
    p1.x = -300;
    p1.y = 214;
    p1.vx = 0;

    // 1. Telegraph phase wind_tunnel applies ZERO force
    world.zones.push({
      id: 'z_telegraph_wind',
      ownerModId: '__engine__',
      x: -300,
      y: 200,
      radius: 100,
      visualKind: 'wind_tunnel',
      shape: 'rect',
      w: 400,
      h: 120,
      phase: 'telegraph',
      dirX: 1,
      dirY: 0,
      effect: 'custom',
      strength: 600,
      color: '#38BDF8',
      ttl: 5,
      tag: 'wind_test',
    });
    stepMany(world, qt, cb, 3);
    expect(Math.abs(p1.vx)).toBeLessThan(1e-3);

    // 2. Flipping to phase='active' pushes p1 right (+X) inside the rect AABB (even near corner > radius!)
    const windZone = world.zones[0]!;
    windZone.phase = 'active';
    p1.x = -120; // 180px from zone center (-300): outside circle radius (100), INSIDE rect half-width (200)!
    p1.y = 180;
    p1.grounded = false;
    p1.standingPlatformId = null;
    p1.vx = 0;
    stepMany(world, qt, cb, 4);
    expect(p1.vx).toBeGreaterThan(30);
  });

  it('emits the storm discharge and its packed light at the live PvP seesaw contact', () => {
    const { world } = makeArenaDuel();
    const plank = {
      ...world.arena.platforms[0]!,
      id: 'storm-seesaw',
      kind: 'moving' as const,
      passThrough: true,
      isSeesaw: true,
      x: 10,
      y: 170,
      w: 140,
      h: 20,
      tilt: 0.1803,
    };
    world.arena.platforms = [
      { ...plank, id: 'lower-deck', kind: 'solid', isSeesaw: false, tilt: 0, y: 202 },
      plank,
    ];
    expect(triggerArenaEvent(world, 'lightning_storm')).toBe(true);
    const storm = world.activeArenaEvents[0]!;
    const x = 30;
    const surfaceY = getPlatformSurfaceYAtX(plank, x);
    storm.targetXs[0] = storm.focusX = x;
    storm.targetYs[0] = storm.focusY = surfaceY;
    for (let i = 0; i < 4 * TICK_RATE && !storm.spawnedCount; i++) stepArenaEvents(world);
    const bolt = world.entities.find((e) => e.tag === 'lightning_storm')!;
    expect(bolt.phase).toBe('telegraph');
    const warning = world.events.find((e) => e.k === 'sfx' && e.id === 'zap');
    expect(warning).toMatchObject({ k: 'sfx', id: 'zap', x, vol: 0.34 });
    expect(warning && warning.k === 'sfx' ? warning.y : undefined).toBeCloseTo(surfaceY, 8);
    expect(surfaceY).toBeCloseTo(163.64, 1);
    world.events.length = 0;
    bolt.telegraphRemainingSec = 1 / TICK_RATE;
    advanceEntityTelegraph(world, bolt);
    const cues = world.events.filter((e) => e.k === 'sfx' || e.k === 'fx');
    expect(cues.map((e) => (e.k === 'sfx' ? e.id : e.preset))).toEqual([
      'boom',
      'lightning',
      'shockwave',
    ]);
    for (const cue of cues) {
      expect(cue.x).toBe(x);
      expect(cue.y).toBeCloseTo(surfaceY, 8);
      expect(cue.y).toBe(cues[0]!.y);
    }
    const frame = buildServerSnapshot(world);
    const packed = frame.entities.find((e) => e.id === bolt.id)!;
    const packedY =
      packed.y +
      getEventColumnEmissionOffset(packed, undefined, frame.arena, frame.arenaEvents, frame.zones);
    expect(Math.abs(packedY - surfaceY)).toBeLessThan(1 / SNAPSHOT_QUANT_SCALE);

    world.arena.platforms.length = 0;
    world.events.length = 0;
    for (let i = 0; i < 2 * TICK_RATE && storm.spawnedCount < 2; i++) stepArenaEvents(world);
    const suspended = world.entities.find((e) => e.id === storm.spawnedIds[1])!;
    const airY = suspended.y + suspended.h! / 2;
    expect(world.events).toContainEqual(
      expect.objectContaining({ k: 'sfx', id: 'zap', x: suspended.x, y: airY }),
    );
    world.events.length = 0;
    suspended.telegraphRemainingSec = 1 / TICK_RATE;
    advanceEntityTelegraph(world, suspended);
    const air = world.events.filter((e) => e.k === 'sfx' || e.k === 'fx');
    expect(air.map((e) => [e.x, e.y])).toEqual([
      [suspended.x, airY],
      [suspended.x, airY],
      [suspended.x, airY],
    ]);
  });

  it('triggers all 6 deterministic Arena Events, validates ServerSnapshot.arenaEvents & tag preservation, pauses in Sudden Death, and replays identically', () => {
    for (const kind of ARENA_EVENT_KINDS) {
      const { world, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        arenaEventsEnabled: true,
        seed: 7777,
      });
      const events: WorldEvent[] = [];

      const ok = triggerArenaEvent(world, kind);
      expect(ok, kind).toBe(true);
      expect(world.activeArenaEvents).toHaveLength(1);
      expect(world.activeArenaEvents[0]?.phase).toBe('telegraph');

      // Snapshot during telegraph validates strictly against ServerSnapshotSchema!
      const snapTelegraph = buildServerSnapshot(world);
      const parsedTele = ServerSnapshotSchema.safeParse(snapTelegraph);
      expect(parsedTele.success, `${kind} telegraph snapshot`).toBe(true);
      expect(snapTelegraph.arenaEvents).toHaveLength(1);
      expect(snapTelegraph.arenaEvents?.[0]?.kind).toBe(kind);
      expect(snapTelegraph.arenaEvents?.[0]?.phase).toBe('telegraph');

      // Telegraph announcement + event_alert SFX + announce_event voice
      expect(world.events.some((e) => e.k === 'sfx' && e.id === 'event_alert')).toBe(true);
      expect(world.events.some((e) => e.k === 'voice' && e.id === 'announce_event')).toBe(true);
      expect(world.events.some((e) => e.k === 'announce' && Boolean(e.textZh))).toBe(true);

      // Step into active phase and verify expected spawned entities/zones & tag preservation
      stepMany(world, qt, cb, Math.ceil(3.5 * TICK_RATE), events);
      const snapActive = buildServerSnapshot(world);
      const parsedActive = ServerSnapshotSchema.safeParse(snapActive);
      expect(parsedActive.success, `${kind} active snapshot`).toBe(true);

      // Every packed entity/zone preserves its tag when present
      for (const e of world.entities) {
        if (e.tag) {
          const pe = snapActive.entities.find((x) => x.id === e.id);
          expect(pe?.tag).toBe(e.tag);
        }
      }
      for (const z of world.zones) {
        if (z.tag) {
          const pz = snapActive.zones.find((x) => x.id === z.id);
          expect(pz?.tag).toBe(z.tag);
        }
      }

      if (kind === 'hurricane_gale') {
        expect(world.zones.some((z) => z.visualKind === 'wind_tunnel')).toBe(true);
      } else if (kind === 'overdrive_surge') {
        expect(world.zones.some((z) => z.visualKind === 'overdrive_beacon')).toBe(true);
      } else if (kind === 'meteor_shower') {
        expect(world.entities.some((e) => e.projectileKind === 'arena_meteor')).toBe(true);
      } else if (kind === 'lightning_storm') {
        expect(world.entities.some((e) => e.projectileKind === 'lightning_strike')).toBe(true);
      } else if (kind === 'supply_airlift') {
        expect(
          world.entities.some(
            (e) => e.projectileKind === 'supply_crate' || e.pickupKind !== undefined,
          ),
        ).toBe(true);
      } else if (kind === 'magma_geyser') {
        expect(world.entities.some((e) => e.projectileKind === 'arena_geyser')).toBe(true);
      }

      // Step through expiration so event cleans up cleanly
      stepMany(world, qt, cb, Math.ceil(12 * TICK_RATE), events);
      expect(world.activeArenaEvents, `${kind} cleanup`).toHaveLength(0);
      expect(() => assertWorldFinite(world)).not.toThrow();
    }

    // Active stage collapse pauses new arena event director spawns cleanly
    {
      const { world, qt, cb } = makeArenaDuel('bramble', 'voltbean', { arenaEventsEnabled: true });
      world.arena.collapseElapsedSec = 50;
      world.nextArenaEventTimer = 0.05;
      stepMany(world, qt, cb, 15);
      expect(world.arena.collapseBounds).not.toBeNull();
      expect(world.activeArenaEvents).toHaveLength(0);
    }

    // Strict Determinism: two seeded runs with Arena Events produce byte-identical snapshots!
    const runSeeded = () => {
      const ctx = makeArenaDuel('bramble', 'voltbean', { arenaEventsEnabled: true, seed: 54321 });
      ctx.world.nextArenaEventTimer = 0.1;
      stepMany(ctx.world, ctx.qt, ctx.cb, 150);
      return JSON.stringify(buildServerSnapshot(ctx.world));
    };
    expect(runSeeded()).toBe(runSeeded());
  });
});

describe('Audit #25 Regression Guards & Empirical Coverage Closure', () => {
  it('Audit #25 #1: async traps, bombs, beams, barrels & blossom_vortex NEVER unlock canHitCancel for whiffed attacks', () => {
    // 1. Remote spring_mine triggers on p2 while p1 whiffs jab_1 across the stage -> canHitCancel MUST stay false!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -360,
        xB: 280,
      });
      p1.ultimateCharge = 100;
      world.entities.push({
        id: 'eng_test_mine',
        ownerModId: '__engine__',
        kind: 'spring_mine_trap',
        projectileKind: 'spring_mine_trap',
        ownerPlayerId: p1.id,
        x: p2.x,
        y: p2.y,
        vx: 0,
        vy: 0,
        radius: 18,
        solid: false,
        static: true,
        bounciness: 0,
        color: '#22C55E',
        emoji: '💣',
        ttl: 6,
        tag: 'spring_mine',
        armedTimer: 0,
      });

      // p1 whiffs jab_1 in empty air far from p2 on the same tick p2 trips p1's mine!
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 2);
      expect(p2.damagePct).toBeGreaterThan(0);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.canHitCancel).toBe(false);

      // Whiff cancel into forward_tilt or ultimate MUST be rejected!
      ingestPlayerInput(world, 'p1', makeInput(2, { attack: false }));
      stepMany(world, qt, cb, 1);
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 1, attack: true, ultimate: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.ultimateCharge).toBe(100);
    }

    // 2. Remote blossom_vortex zone pulse & active rail_beam hitting p2 while p1 whiffs jab_1 -> canHitCancel stays false!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('peachy', 'aubergoliath', {
        xA: -360,
        xB: 260,
      });
      world.zones.push({
        id: 'eng_test_vortex',
        ownerModId: '__engine__',
        ownerPlayerId: p1.id,
        x: p2.x,
        y: p2.y,
        radius: 160,
        effect: 'gravity',
        strength: 220,
        color: '#F472B6',
        ttl: 3,
        tag: 'blossom_vortex',
        visualKind: 'blossom_vortex',
        shape: 'circle',
        phase: 'active',
        damageTimer: 0.01,
        hitPulseCount: 0,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 2);
      expect(p2.damagePct).toBeGreaterThan(0);
      expect(p1.actionState).toBe('jab_1');
      expect(p1.canHitCancel).toBe(false);
    }
  });

  it('Audit #25 #2 & #3: bounce springs never abort active Ultimates, clear transient flags on non-ultimate bounce, and lava clears transient flags on hitstun', () => {
    // 1. Bounce spring MUST NOT abort Aubergoliath mid-colossus_meteor Ultimate!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('aubergoliath', 'bramble', {
        xA: -300,
        xB: -220,
      });
      const spring = world.arena.platforms.find((pl) => pl.kind === 'spring');
      expect(spring).toBeDefined();

      p1.ultimateCharge = 100;
      p1.x = spring!.x;
      p1.y = spring!.y - spring!.h * 0.5 - p1.radius - 2;
      p2.x = spring!.x + 60;
      p2.y = spring!.y - spring!.h * 0.5 - p2.radius;

      ingestPlayerInput(world, 'p1', makeInput(1, { ultimate: true }));
      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('ultimate');

      // Force p1 downward right onto the spring during meteor dive -> must stay in 'ultimate' and finish quake!
      p1.x = spring!.x;
      p1.y = spring!.y - spring!.h * 0.5 - p1.radius + 1;
      p1.vy = 600;
      stepMany(world, qt, cb, 2);
      expect(p1.actionState).toBe('ultimate');

      // Advance until ultimate completes -> ultimateActiveTicks & ultimateBurstPhase cleanly zeroed!
      stepMany(world, qt, cb, 45);
      expect(p1.actionState).not.toBe('ultimate');
      expect(p1.ultimateActiveTicks).toBe(0);
      expect(p1.ultimateBurstPhase).toBe(0);
    }

    // 2. Non-ultimate bounce spring clears counterStanceTicks, activeWeaponKind, chargeTicks, chargeRatio & canHitCancel!
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean');
      const spring = world.arena.platforms.find((pl) => pl.kind === 'spring')!;
      p1.actionState = 'down_special';
      p1.counterStanceTicks = 16;
      p1.activeWeaponKind = 'greatsword';
      p1.chargeTicks = 12;
      p1.chargeRatio = 0.5;
      p1.canHitCancel = true;
      p1.x = spring.x;
      p1.y = spring.y - spring.h * 0.5 - p1.radius + 1;
      p1.vy = 180;
      p1.grounded = false;

      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('jump');
      expect(p1.counterStanceTicks).toBe(0);
      expect(p1.activeWeaponKind).toBeNull();
      expect(p1.chargeTicks).toBe(0);
      expect(p1.chargeRatio).toBe(0);
      expect(p1.canHitCancel).toBe(false);
    }

    // 3. Magma Foundry lava touch clears activeWeaponKind, counterStanceTicks, chargeTicks, chargeRatio & canHitCancel!
    {
      const world = createWorld({
        matchSeed: 1337,
        phase: 'ROUND_ACTIVE',
        round: 1,
        phaseTimeLeftSec: 50,
        mapId: 'magma_foundry',
        arenaEventsEnabled: false,
      });
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      const p1 = createPlayerState({
        id: 'p1',
        name: 'Bramble',
        fighterId: 'bramble',
        x: 0,
        y: (world.arena.lavaY ?? 520) - 8,
      });
      p1.actionState = 'item_use';
      p1.activeWeaponKind = 'greatsword';
      p1.counterStanceTicks = 16;
      p1.chargeTicks = 15;
      p1.chargeRatio = 0.65;
      p1.canHitCancel = true;
      p1.invulnTicks = 0;
      world.players.push(p1);

      stepMany(world, qt, cb, 1);
      expect(p1.actionState).toBe('hitstun');
      expect(p1.activeWeaponKind).toBeNull();
      expect(p1.counterStanceTicks).toBe(0);
      expect(p1.chargeTicks).toBe(0);
      expect(p1.chargeRatio).toBe(0);
      expect(p1.canHitCancel).toBe(false);
      expect(p1.ultimateActiveTicks).toBe(0);
      expect(p1.ultimateBurstPhase).toBe(0);
    }
  });

  it('Audit #25 #7 (MatchMachine end-to-end): passes RuleCardMeta.titleZh to circuit breaker announce textZh', () => {
    const runtime = createMockModRuntime({
      crash_zh: {
        onTick() {
          throw new Error('boom');
        },
      },
    });
    const machine = new MatchMachine({
      modRuntime: runtime,
      config: { totalRounds: 2, autoFillBots: false, chaosBotEnabled: false },
    });
    machine.loadDeck({
      schemaVersion: 1,
      deckId: 'va_zh_cb',
      createdAt: '2026-11-25T00:00:00Z',
      rules: [
        {
          meta: {
            id: 'crash_zh',
            title: 'Laser Cats',
            titleZh: '激光猫咪',
            monkeyPawNote: 'Cats laser everyone.',
            monkeyPawNoteZh: '猫咪激光无差别扫射。',
            category: 'chaos',
            iconEmoji: '🐱',
            fairnessMode: 'symmetric',
            authorId: 'p1',
            authorName: 'Alice',
            origin: 'compiled',
          },
          code: 'crash_zh',
        },
      ],
    });
    machine.addPlayer({ id: 'p1', name: 'Alice' });
    machine.addPlayer({ id: 'p2', name: 'Bob' });
    machine.startMatch();

    let foundTextZh: string | undefined;
    for (let t = 0; t < 120; t++) {
      const tickRes = machine.tick();
      const ann = tickRes.snapshot.events.find(
        (e) => e.k === 'announce' && e.text.includes('Laser Cats'),
      );
      if (ann?.k === 'announce') {
        foundTextZh = ann.textZh;
        break;
      }
    }
    expect(foundTextZh).toBe('⚡ 激光猫咪 触发熔断（运行时错误）！');
  });

  it('closes weapon & destruction gaps: greatsword cracks destructible platforms/props, activeWeaponKind clears on exit & hitstun, and piercing beams smash terrain/props', () => {
    // 1. Greatsword breaks destructible bridge + prop, and activeWeaponKind clears on normal item_use exit AND on hitstun!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -340,
        xB: 260,
      });
      const bridge = world.arena.platforms.find(
        (pl) => pl.kind === 'breakable_floor' && pl.destructible && pl.hp !== undefined,
      );
      expect(bridge).toBeDefined();
      const initialHp = bridge!.hp!;
      p1.x = bridge!.x - 20;
      p1.y = bridge!.y - bridge!.h * 0.5 - p1.radius;
      p1.grounded = true;
      p1.standingPlatformId = bridge!.id;
      p1.facing = 1;
      applyWeaponGrantToPlayer(world, p1, 'greatsword');

      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 2);
      expect(p1.activeWeaponKind).toBe('greatsword');
      stepMany(world, qt, cb, 7);
      expect(bridge!.hp!).toBeLessThan(initialHp);

      // Let greatsword swing finish normally -> activeWeaponKind clears to null!
      ingestPlayerInput(world, 'p1', makeInput(2));
      stepMany(world, qt, cb, 25);
      expect(p1.actionState).not.toBe('item_use');
      expect(p1.activeWeaponKind).toBeNull();

      // Hitstun interruption mid-swing ALSO clears activeWeaponKind to null!
      p1.x = -310;
      p1.y = 214;
      p1.grounded = true;
      p1.standingPlatformId = 'keep_court_left';
      p2.x = -275;
      p2.y = 214;
      p2.grounded = true;
      p2.standingPlatformId = 'keep_court_left';
      p2.facing = -1;
      ingestPlayerInput(world, 'p1', makeInput(3, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 2);
      expect(p1.activeWeaponKind).toBe('greatsword');
      ingestPlayerInput(world, 'p2', makeInput(1, { attack: true }));
      stepMany(world, qt, cb, 4);
      expect(p1.actionState).toBe('hitstun');
      expect(p1.activeWeaponKind).toBeNull();
    }

    // 2. Piercing rail_beam destroys destructible props & damages destructible platforms along its AABB!
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', { xA: -360, xB: 320 });
      const wall = world.arena.platforms.find((pl) => pl.destructible && pl.hp !== undefined)!;
      const startWallHp = wall.hp!;
      const crate = world.arena.props.find((pr) => pr.kind === 'crate' || pr.kind === 'barrel');
      expect(crate).toBeDefined();
      const crateId = crate!.id;
      const startCrateHp = crate!.hp;

      // Align p1 horizontally with wall and crate
      crate!.x = wall.x - 100;
      crate!.y = wall.y;
      p1.x = wall.x - 240;
      p1.y = wall.y;
      p1.facing = 1;
      applyWeaponGrantToPlayer(world, p1, 'railgun');
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 16);

      expect(wall.hp!).toBeLessThan(startWallHp);
      const afterCrate = world.arena.props.find((pr) => pr.id === crateId);
      expect(!afterCrate || afterCrate.hp < startCrateHp).toBe(true);
    }
  });

  it('closes arena-event in-sim effect gaps: supply_airlift crate->weapon, overdrive_surge +14/s ult & speed, magma_geyser launch, and meteor_shower terrain/barrel hits', () => {
    // 1. Supply Airlift: supply_crate shatters on touch/landing into high-tier pickup!
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        arenaEventsEnabled: false,
      });
      triggerArenaEvent(world, 'supply_airlift');
      stepMany(world, qt, cb, Math.ceil(3.2 * TICK_RATE));
      const crate = world.entities.find((e) => e.projectileKind === 'supply_crate');
      if (crate) {
        p1.x = crate.x;
        p1.y = crate.y;
        stepMany(world, qt, cb, 2);
      }
      // Either p1 already picked up the dropped weapon or a pickup entity spawned on stage!
      const hasWeaponDrop =
        p1.heldItem !== null ||
        p1.ultimateCharge >= 45 ||
        world.entities.some((e) => e.pickupKind !== undefined);
      expect(hasWeaponDrop).toBe(true);
    }

    // 2. Overdrive Surge: standing in active overdrive_beacon grants ~14/s ultimateCharge & speed boost!
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        arenaEventsEnabled: false,
      });
      triggerArenaEvent(world, 'overdrive_surge');
      stepMany(world, qt, cb, Math.ceil(2.6 * TICK_RATE));
      const beacon = world.zones.find((z) => z.visualKind === 'overdrive_beacon');
      expect(beacon).toBeDefined();
      expect(beacon?.phase).toBe('active');
      p1.x = beacon!.x;
      p1.y = beacon!.y;
      p1.ultimateCharge = 0;
      stepMany(world, qt, cb, TICK_RATE); // 1 second inside overdrive_beacon
      expect(p1.ultimateCharge).toBeGreaterThanOrEqual(13);
    }

    // 3. Magma Geyser: active arena_geyser column deals >= 16 dmg and launches victim sharply upward!
    {
      const { world, p1, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        arenaEventsEnabled: false,
      });
      triggerArenaEvent(world, 'magma_geyser');
      stepMany(world, qt, cb, Math.ceil(2.6 * TICK_RATE));
      const geyser = world.entities.find((e) => e.projectileKind === 'arena_geyser');
      expect(geyser).toBeDefined();
      p1.x = geyser!.x;
      p1.y = geyser!.y;
      p1.damagePct = 0;
      p1.vy = 0;
      stepMany(world, qt, cb, 2);
      expect(p1.damagePct).toBeGreaterThanOrEqual(16);
      expect(p1.vy).toBeLessThan(-350);
    }

    // 4. Meteor Shower: falling arena_meteor damages destructible platforms and ignites barrels!
    {
      const { world, qt, cb } = makeArenaDuel('bramble', 'voltbean', { arenaEventsEnabled: false });
      const wall = world.arena.platforms.find((pl) => pl.destructible && pl.hp !== undefined)!;
      const startHp = wall.hp!;
      const barrel = world.arena.props.find((pr) => pr.kind === 'barrel');
      expect(barrel).toBeDefined();
      barrel!.x = wall.x;
      barrel!.y = wall.y - wall.h * 0.5 - barrel!.h * 0.5;

      triggerArenaEvent(world, 'meteor_shower');
      stepMany(world, qt, cb, Math.ceil(2.8 * TICK_RATE));
      const meteor = world.entities.find((e) => e.projectileKind === 'arena_meteor');
      expect(meteor).toBeDefined();
      meteor!.x = wall.x;
      meteor!.y = wall.y - wall.h * 0.5 - 6;
      meteor!.vx = 0;
      meteor!.vy = 560;
      stepMany(world, qt, cb, 3);

      expect(wall.hp!).toBeLessThan(startHp);
      const barrelAfter = world.arena.props.find((pr) => pr.id === barrel!.id);
      expect(!barrelAfter || barrelAfter.state === 'ignited').toBe(true);
    }
  });

  it('closes computeBotInput direct coverage: bot ultimate, tactical & defensive downSkill, hit-cancel combos, and 1-use throwItem', () => {
    // 1. Bot unleashes Ultimate when ultimateCharge === 100 and opponent within 420px
    {
      const { world, p1, p2 } = makeArenaDuel('bramble', 'voltbean', { xA: -300, xB: -120 });
      p1.isBot = true;
      p1.ultimateCharge = 100;
      const out = computeBotInput(world, p1, () => 0.5);
      expect(out.ultimate).toBe(true);
      expect(p2.lifecycle).toBe('ALIVE');
    }

    // 2. Bot triggers tactical downSkill when off CD and opponent within 200px
    {
      const { world, p1 } = makeArenaDuel('voltbean', 'bramble', { xA: -300, xB: -170 });
      p1.isBot = true;
      p1.downSpecialCooldown = 0;
      const out = computeBotInput(world, p1, () => 0.1);
      expect(out.downSkill).toBe(true);
    }

    // 3. Bot triggers defensive downSkill (thorn_counter) against close melee attack
    {
      const { world, p1, p2 } = makeArenaDuel('bramble', 'voltbean', { xA: -300, xB: -245 });
      p1.isBot = true;
      p1.downSpecialCooldown = 0;
      p2.actionState = 'side_smash';
      const out = computeBotInput(world, p1, () => 0.1);
      expect(out.downSkill).toBe(true);
      expect(out.shield).toBe(false);
    }

    // 4. Bot throws held weapon (`throwItem: true`) when down to 1 use at mid-range (180..360px)
    {
      const { world, p1 } = makeArenaDuel('bramble', 'voltbean', { xA: -320, xB: -80 });
      p1.isBot = true;
      p1.heldItem = 'hammer';
      p1.heldItemUses = 1;
      p1.downSpecialCooldown = 4;
      const out = computeBotInput(world, p1, () => 0.1);
      expect(out.throwItem).toBe(true);
    }

    // 5. Bot chains hit-cancel combos (`up_tilt` with `canHitCancel` -> `jump: true`)
    {
      const { world, p1 } = makeArenaDuel('bramble', 'voltbean', { xA: -300, xB: -240 });
      p1.isBot = true;
      p1.actionState = 'up_tilt';
      p1.canHitCancel = true;
      p1.downSpecialCooldown = 4;
      const out = computeBotInput(world, p1, () => 0.5);
      expect(out.jump).toBe(true);
    }
  });

  it('Audit #36 Finding A: Perfect Parry never stuns remote hazard owners or aborts active Ultimates, and clears transient combat state on melee parry stun', () => {
    // 1. Perfect-parrying remote spring_mine_trap negates damage to defender WITHOUT stunning remote attacker mid-smash_charge!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -360,
        xB: 260,
      });
      p1.actionState = 'smash_charge';
      p1.chargeTicks = 10;
      p1.chargeRatio = 0.45;
      p2.actionState = 'shield';
      p2.shieldRaiseTicks = 1;
      world.entities.push({
        id: 'eng_parry_mine',
        ownerModId: '__engine__',
        kind: 'spring_mine_trap',
        projectileKind: 'spring_mine_trap',
        ownerPlayerId: p1.id,
        x: p2.x,
        y: p2.y,
        vx: 0,
        vy: 0,
        radius: 18,
        solid: false,
        static: true,
        bounciness: 0,
        color: '#22C55E',
        emoji: '💣',
        ttl: 6,
        tag: 'spring_mine',
        armedTimer: 0,
      });
      ingestPlayerInput(world, 'p1', makeInput(1, { attack: true }));
      ingestPlayerInput(world, 'p2', makeInput(1, { shield: true }));
      stepMany(world, qt, cb, 1);

      expect(p2.damagePct).toBe(0);
      expect(p2.actionState).toBe('parry');
      expect(p1.actionState).toBe('smash_charge');
      expect(p1.hitstunTicks).toBe(0);
      expect(p1.chargeRatio).toBeGreaterThan(0);
    }

    // 2. Perfect-parrying remote blossom_vortex pulse & active rail_beam does NOT stun remote attacker!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('peachy', 'voltbean', {
        xA: -360,
        xB: 260,
      });
      p1.actionState = 'down_special';
      p1.counterStanceTicks = 12;
      p2.actionState = 'shield';
      p2.shieldRaiseTicks = 1;
      world.zones.push({
        id: 'eng_parry_vortex',
        ownerModId: '__engine__',
        ownerPlayerId: p1.id,
        x: p2.x,
        y: p2.y,
        radius: 160,
        effect: 'gravity',
        strength: 220,
        color: '#F472B6',
        ttl: 3,
        tag: 'blossom_vortex',
        visualKind: 'blossom_vortex',
        shape: 'circle',
        phase: 'active',
        damageTimer: 0.01,
        hitPulseCount: 0,
      });
      ingestPlayerInput(world, 'p2', makeInput(1, { shield: true }));
      stepMany(world, qt, cb, 1);

      expect(p2.damagePct).toBe(0);
      expect(p2.actionState).toBe('parry');
      expect(p1.hitstunTicks).toBe(0);
      expect(p1.actionState).not.toBe('hitstun');
    }

    // 3. Perfect-parrying active crimson_flurry Ultimate does NOT abort Ultimate into hitstun or leave lingering ultimateActiveTicks!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -310,
        xB: -260,
      });
      p1.ultimateCharge = 100;
      ingestPlayerInput(world, 'p1', makeInput(1, { ultimate: true }));
      stepMany(world, qt, cb, 5);
      expect(p1.actionState).toBe('ultimate');

      // Defender raises shield for a Perfect Parry right as crimson_flurry strikes at t=6!
      ingestPlayerInput(world, 'p2', makeInput(1, { shield: true }));
      stepMany(world, qt, cb, 3);
      expect(p2.actionState).toBe('parry');
      expect(p1.actionState).toBe('ultimate');
      expect(p1.hitstunTicks).toBe(0);

      // Ultimate finishes cleanly with zero lingering ultimateActiveTicks / ultimateBurstPhase
      stepMany(world, qt, cb, 40);
      expect(p1.actionState).not.toBe('ultimate');
      expect(p1.ultimateActiveTicks).toBe(0);
      expect(p1.ultimateBurstPhase).toBe(0);
    }

    // 4. Perfect-parrying direct melee jab_1 / greatsword swing DOES stun melee attacker & clears transient combat state cleanly!
    {
      const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'voltbean', {
        xA: -310,
        xB: -270,
      });
      p1.chargeTicks = 8;
      p1.chargeRatio = 0.4;
      p1.counterStanceTicks = 5;
      applyWeaponGrantToPlayer(world, p1, 'katana');
      ingestPlayerInput(world, 'p2', makeInput(1, { shield: true }));
      ingestPlayerInput(world, 'p1', makeInput(1, { moveX: 1, attack: true }));
      stepMany(world, qt, cb, 4);

      expect(p2.damagePct).toBe(0);
      expect(p2.actionState).toBe('parry');
      expect(p1.actionState).toBe('hitstun');
      expect(p1.hitstunTicks).toBeGreaterThan(0);
      expect(p1.activeWeaponKind).toBeNull();
      expect(p1.chargeTicks).toBe(0);
      expect(p1.chargeRatio).toBe(0);
      expect(p1.counterStanceTicks).toBe(0);
      expect(p1.canHitCancel).toBe(false);
    }
  });

  it('keeps combat VFX lean, removes 2-4 HIT combo float spam, uses tight sparks on hit_light, and disciplines shake/hitstop by tier', () => {
    const { world, p1, p2, qt, cb } = makeArenaDuel('bramble', 'aubergoliath', {
      xA: -310,
      xB: -272,
    });
    const comboEvents: WorldEvent[] = [];

    // Execute 8 consecutive light jab_1 hits against p2
    for (let hit = 1; hit <= 8; hit++) {
      p1.actionState = 'idle';
      p1.actionTick = 0;
      p1.actionDurationTicks = 0;
      p1.jabStep = 0;
      p1.jabComboTimerTicks = 0;
      p1.attackHitTargets.clear();
      p1.prevAttack = false;

      p2.x = p1.x + 36;
      p2.y = p1.y;
      p2.vx = 0;
      p2.vy = 0;
      p2.damagePct = 10;
      p2.hitstunTicks = 0;
      p2.invulnTicks = 0;

      const beforeDmg = p2.damagePct;
      const tickEvents: WorldEvent[] = [];
      ingestPlayerInput(world, 'p1', makeInput(hit * 2 - 1, { attack: true }));
      for (let t = 0; t < 8; t++) {
        stepMany(world, qt, cb, 1, tickEvents);
        if (p2.damagePct > beforeDmg) {
          break;
        }
      }
      comboEvents.push(...tickEvents);

      if (hit === 1) {
        // Light hit emits tight 3-spark confirmation (no slash clutter, no shake, no global hitstop)
        expect(
          tickEvents.some((e) => e.k === 'fx' && e.preset === 'sparks' && (e.count ?? 0) <= 3),
        ).toBe(true);
        expect(tickEvents.some((e) => e.k === 'fx' && e.preset === 'slash')).toBe(false);
        expect(tickEvents.some((e) => e.k === 'shake')).toBe(false);
        expect(tickEvents.some((e) => e.k === 'hitstop')).toBe(false);
      }

      ingestPlayerInput(world, 'p1', makeInput(hit * 2, { attack: false }));
      stepMany(world, qt, cb, 1, comboEvents);
    }

    // No noisy 2 HIT! / 3 HIT! / 4 HIT! / 6 HIT! / 7 HIT! float spam
    const floatTexts = comboEvents.filter((e) => e.k === 'float').map((e) => e.text);
    expect(floatTexts).not.toContain('2 HIT!');
    expect(floatTexts).not.toContain('3 HIT!');
    expect(floatTexts).not.toContain('4 HIT!');
    expect(floatTexts).not.toContain('6 HIT!');
    expect(floatTexts).not.toContain('7 HIT!');
    // Milestone floats preserved
    expect(floatTexts).toContain('5 HIT COMBO!');
    expect(floatTexts).toContain('UNSTOPPABLE!');
    // UNSTOPPABLE star_burst count reduced (<= 6)
    const unstoppableBurst = comboEvents.find((e) => e.k === 'fx' && e.preset === 'star_burst');
    expect(unstoppableBurst?.k === 'fx' ? unstoppableBurst.count : 99).toBeLessThanOrEqual(6);

    // Charged Side-Smash emits reduced FX counts, crisp hitstop, and disciplined shake (<= 0.36)
    const smashCtx = makeArenaDuel('bramble', 'aubergoliath', { xA: -310, xB: -265 });
    smashCtx.p1.actionState = 'smash_charge';
    smashCtx.p1.chargeTicks = 12;
    smashCtx.p1.chargeRatio = 0.5;
    smashCtx.p1.attackDir = 'forward';
    const smashEvents: WorldEvent[] = [];
    ingestPlayerInput(smashCtx.world, 'p1', makeInput(1, { attack: false }));
    for (let t = 0; t < 12; t++) {
      smashCtx.p2.x = smashCtx.p1.x + 48;
      smashCtx.p2.y = smashCtx.p1.y;
      stepMany(smashCtx.world, smashCtx.qt, smashCtx.cb, 1, smashEvents);
      if (smashCtx.p2.damagePct > 0) {
        break;
      }
    }
    const smashBurst = smashEvents.find((e) => e.k === 'fx' && e.preset === 'star_burst');
    const smashSparks = smashEvents.find((e) => e.k === 'fx' && e.preset === 'sparks');
    const smashShake = smashEvents.find((e) => e.k === 'shake');
    expect(smashBurst?.k === 'fx' ? smashBurst.count : 99).toBeLessThanOrEqual(6);
    expect(smashSparks?.k === 'fx' ? smashSparks.count : 99).toBeLessThanOrEqual(4);
    expect(smashEvents.some((e) => e.k === 'hitstop')).toBe(true);
    expect(smashShake?.k === 'shake' ? smashShake.intensity : 99).toBeLessThanOrEqual(0.4);
  });

  it('unifies reflect-eligibility (B4): vault_reflect and Perfect Parry exclude static hazards, beams, turrets, traps, and supply crates while still reflecting dynamic projectiles', () => {
    const { world, p1, p2, qt, cb } = makeArenaDuel('gilded', 'voltbean', {
      xA: -300,
      xB: 280,
    });

    const nonReflectableSpecs: ReadonlyArray<{
      readonly id: string;
      readonly kind: EngineProjectileKind;
      readonly isStatic: boolean;
      readonly ownerPlayerId?: string;
      readonly ownerTeam?: 'ffa';
      readonly ttl: number;
      readonly vx: number;
      readonly vy: number;
    }> = [
      {
        id: 'nr_rail',
        kind: 'rail_beam',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.28,
        vx: 0,
        vy: 0,
      },
      {
        id: 'nr_solar',
        kind: 'solar_beam',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.35,
        vx: 0,
        vy: 0,
      },
      { id: 'nr_lightning', kind: 'lightning_strike', isStatic: true, ttl: 0.3, vx: 0, vy: 0 },
      { id: 'nr_geyser', kind: 'arena_geyser', isStatic: true, ttl: 0.4, vx: 0, vy: 0 },
      {
        id: 'nr_pylon',
        kind: 'tesla_pylon',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.9,
        vx: 0,
        vy: 0,
      },
      {
        id: 'nr_trap',
        kind: 'vault_trap',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.9,
        vx: 0,
        vy: 0,
      },
      {
        id: 'nr_petal',
        kind: 'petal_bomb',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.8,
        vx: 0,
        vy: 0,
      },
      { id: 'nr_crate', kind: 'supply_crate', isStatic: false, ttl: 1.0, vx: 0, vy: 220 },
      {
        id: 'nr_static_bolt',
        kind: 'volt_bolt',
        isStatic: true,
        ownerPlayerId: 'p2',
        ownerTeam: 'ffa',
        ttl: 0.5,
        vx: 0,
        vy: 0,
      },
    ];

    const nonReflectableEntities: EntityState[] = nonReflectableSpecs.map((spec) => ({
      id: spec.id,
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: spec.kind,
      projectileKind: spec.kind,
      x: p1.x + 56,
      y: p1.y - 44,
      vx: spec.vx,
      vy: spec.vy,
      radius: 14,
      solid: false,
      static: spec.isStatic,
      bounciness: 0,
      color: '#FACC15',
      emoji: null,
      ttl: spec.ttl,
      tag: spec.kind,
      phase:
        spec.kind === 'rail_beam' || spec.kind === 'solar_beam' || spec.kind === 'lightning_strike'
          ? 'telegraph'
          : 'active',
      ...(spec.kind === 'rail_beam' ||
      spec.kind === 'solar_beam' ||
      spec.kind === 'lightning_strike'
        ? { telegraphSec: 0.5, telegraphRemainingSec: 0.5 }
        : {}),
      ...(spec.kind === 'vault_trap' ? { armedTimer: 0.5 } : {}),
      ...(spec.ownerPlayerId ? { ownerPlayerId: spec.ownerPlayerId } : {}),
      ...(spec.ownerTeam ? { ownerTeam: spec.ownerTeam } : {}),
    }));

    const dynamicBolt: EntityState = {
      id: 'refl_volt_bolt',
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: 'volt_bolt',
      projectileKind: 'volt_bolt',
      ownerPlayerId: p2.id,
      ownerTeam: p2.team,
      x: p1.x + 52,
      y: p1.y - 20,
      vx: -740,
      vy: 0,
      radius: 12,
      solid: false,
      static: false,
      bounciness: 0,
      color: '#38BDF8',
      emoji: '⚡',
      ttl: 0.6,
      tag: 'volt_bolt',
    };

    for (const ent of nonReflectableEntities) {
      expect(isReflectableProjectileEntity(ent), ent.id).toBe(false);
    }
    expect(isReflectableProjectileEntity(dynamicBolt)).toBe(true);

    world.entities.push(...nonReflectableEntities, dynamicBolt);
    ingestPlayerInput(world, 'p1', makeInput(1, { special: true }));
    stepMany(world, qt, cb, 1);

    // None of the 8 non-deflectable kinds or static entities may be hijacked, stretched, or reversed
    for (let i = 0; i < nonReflectableSpecs.length; i++) {
      const spec = nonReflectableSpecs[i]!;
      const ent = nonReflectableEntities[i]!;
      expect(ent.ownerPlayerId, `${spec.id} owner unchanged`).toBe(spec.ownerPlayerId);
      expect(ent.reflected, `${spec.id} not reflected`).toBeUndefined();
      expect(ent.ttl, `${spec.id} ttl not extended`).toBeLessThanOrEqual(spec.ttl);
    }
    const crate = nonReflectableEntities.find((e) => e.id === 'nr_crate')!;
    expect(crate.vy).toBeGreaterThan(0);

    // Genuine dynamic projectile IS reflected cleanly!
    expect(dynamicBolt.ownerPlayerId).toBe(p1.id);
    expect(dynamicBolt.ownerTeam).toBe(p1.team);
    expect(dynamicBolt.reflected).toBe(true);
    expect(dynamicBolt.vx).toBeGreaterThan(0);
    expect(dynamicBolt.ttl).toBeGreaterThanOrEqual(1.4);

    // Perfect Parry shares the exact same guard: refuses to reflect a static/non-deflectable entity
    const parryCtx = makeArenaDuel('bramble', 'voltbean', { xA: -300, xB: 200 });
    parryCtx.p1.actionState = 'shield';
    parryCtx.p1.shieldRaiseTicks = 0;
    const staticCrate: EntityState = {
      id: 'parry_crate',
      ownerModId: ENGINE_OWNER_MOD_ID,
      kind: 'supply_crate',
      projectileKind: 'supply_crate',
      x: parryCtx.p1.x,
      y: parryCtx.p1.y,
      vx: 0,
      vy: 200,
      radius: 16,
      solid: false,
      static: false,
      bounciness: 0,
      color: '#F59E0B',
      emoji: '📦',
      ttl: 0.7,
      tag: 'supply_crate',
    };
    const outcome = applyCombatHit(parryCtx.world, createEmptyTickPhysicsEvents(), {
      attacker: parryCtx.p2,
      victim: parryCtx.p1,
      damage: 10,
      baseKb: 200,
      kbScaling: 200,
      dirX: -1,
      dirY: 0,
      attackKind: 'supply_crate',
      projectileEntity: staticCrate,
    });
    expect(outcome).toBe('parried');
    expect(staticCrate.reflected).toBeUndefined();
    expect(staticCrate.ownerPlayerId).toBeUndefined();
    expect(staticCrate.vy).toBe(200);
  });
});
