import { describe, expect, it } from 'vitest';
import {
  MAP_IDS,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  PROP_RESPAWN_MAX_SEC,
  PROP_STATS,
  STAGE_DESTRUCTIBLE_REBUILD_SEC,
  ServerSnapshotSchema,
  TICK_RATE,
  WALL_SLAM_DESTRUCT_SPEED,
  type MapId,
} from '@monkeys-law/shared';
import {
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  applyModCommands,
  assertWorldFinite,
  buildServerSnapshot,
  buildWorldView,
  createEmptyTickPhysicsEvents,
  createPlayerState,
  createWorld,
  damageDestructiblePlatform,
  damageProp,
  ingestPlayerInput,
  populateMapLayout,
  stepPropsAndCollisions,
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

function makeStage(mapId: MapId = 'crownhold_keep', seed = 9001) {
  const world = createWorld({
    matchSeed: seed,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 75,
    mapId,
  });
  populateMapLayout(world, mapId);
  return {
    world,
    quotaTracker: new ResourceQuotaTracker(0),
    circuitBreaker: new CircuitBreaker(),
  };
}

describe('4x–5x Mega-Stages, Environmental Scenery Destruction & Interactive Props', () => {
  it('builds all 4 mega-stages with >= 4x blast-zone area, multi-zone platform span (w>=2000, h>=700), destructible terrain & props', () => {
    const LEGACY_AREA = 1840 * 1020; // 1,876,800

    for (const mapId of MAP_IDS) {
      const { world } = makeStage(mapId);
      const bz = world.arena.blastZone;
      const bzArea = (bz.right - bz.left) * (bz.bottom - bz.top);
      expect(bzArea).toBeGreaterThanOrEqual(LEGACY_AREA * 4);

      expect(world.arena.platforms.length).toBeGreaterThanOrEqual(20);
      expect(world.arena.platforms.length).toBeLessThanOrEqual(MAX_STAGE_PLATFORMS);
      expect(world.arena.props.length).toBeGreaterThanOrEqual(12);
      expect(world.arena.props.length).toBeLessThanOrEqual(MAX_STAGE_PROPS);

      // Compute full playable architecture bounding box across all platforms
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      let minY = Number.POSITIVE_INFINITY;
      let maxY = Number.NEGATIVE_INFINITY;
      for (const pl of world.arena.platforms) {
        minX = Math.min(minX, pl.x - pl.w * 0.5);
        maxX = Math.max(maxX, pl.x + pl.w * 0.5);
        minY = Math.min(minY, pl.y - pl.h * 0.5);
        maxY = Math.max(maxY, pl.y + pl.h * 0.5);
      }
      expect(maxX - minX).toBeGreaterThanOrEqual(2000);
      expect(maxY - minY).toBeGreaterThanOrEqual(700);

      // Every stage must include both breakable floors and breakable walls + all 4 prop kinds
      expect(
        world.arena.platforms.some((pl) => pl.kind === 'breakable_floor' && pl.destructible),
      ).toBe(true);
      expect(
        world.arena.platforms.some((pl) => pl.kind === 'breakable_wall' && pl.destructible),
      ).toBe(true);
      const propKinds = new Set(world.arena.props.map((pr) => pr.kind));
      expect(propKinds.has('crate')).toBe(true);
      expect(propKinds.has('barrel')).toBe(true);
      expect(propKinds.has('pillar')).toBe(true);
      expect(propKinds.has('crystal')).toBe(true);

      // Validate strict ServerSnapshotSchema & WorldView serialization
      assertWorldFinite(world);
      const snap = buildServerSnapshot(world);
      const parsed = ServerSnapshotSchema.safeParse(snap);
      expect(parsed.success).toBe(true);
      expect(snap.arena.props.length).toBe(world.arena.props.length);
      const view = buildWorldView(world);
      expect(view.arena.props.length).toBe(world.arena.props.length);
    }
  });

  it('shatters breakable bridge dropping a standing fighter AND resting barrel into the vault below, then rebuilds safely', () => {
    const { world, quotaTracker, circuitBreaker } = makeStage('crownhold_keep');
    const bridge = world.arena.platforms.find((pl) => pl.id === 'keep_royal_bridge')!;
    const barrel = world.arena.props.find((pr) => pr.id === 'keep_p_bridge_barrel_c')!;
    const vault = world.arena.platforms.find((pl) => pl.id === 'keep_vault_floor')!;

    const stander = createPlayerState({
      id: 'stander',
      name: 'BridgeWalker',
      fighterId: 'bramble',
      x: 45,
      y: bridge.y - bridge.h * 0.5 - 22,
    });
    stander.grounded = true;
    stander.standingPlatformId = bridge.id;
    barrel.grounded = true;
    barrel.standingPlatformId = bridge.id;
    world.players.push(stander);

    // Non-lethal damage cracks the bridge first (<= 55% HP)
    const crackRes = damageDestructiblePlatform(world, bridge, 22);
    expect(crackRes.damaged).toBe(true);
    expect(crackRes.broken).toBe(false);
    expect(bridge.state).toBe('cracked');
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'stone_crack')).toBe(true);

    // Lethal damage shatters the bridge & immediately detaches standing fighter & barrel
    const shatterRes = damageDestructiblePlatform(world, bridge, 30);
    expect(shatterRes.broken).toBe(true);
    expect(bridge.state).toBe('broken');
    expect(bridge.hp).toBe(0);
    expect(stander.grounded).toBe(false);
    expect(barrel.grounded).toBe(false);
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'stone_shatter')).toBe(true);
    expect(world.events.some((e) => e.k === 'fx' && e.preset === 'debris_stone')).toBe(true);
    expect(world.events.some((e) => e.k === 'hitstop')).toBe(true);

    // Step simulation -> BOTH fighter and barrel plummet through the broken shaft onto keep_vault_floor!
    for (let t = 0; t < 45; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    const vaultTop = vault.y - vault.h * 0.5;
    expect(stander.y).toBeGreaterThan(bridge.y + 120);
    expect(stander.y + stander.radius).toBeCloseTo(vaultTop, 0);
    expect(stander.standingPlatformId).toBe(vault.id);
    expect(barrel.y).toBeGreaterThan(bridge.y + 120);
    expect(barrel.standingPlatformId).toBe(vault.id);

    // Advance past STAGE_DESTRUCTIBLE_REBUILD_SEC -> bridge rebuilds cleanly to intact & full HP!
    const rebuildTicks = Math.round(STAGE_DESTRUCTIBLE_REBUILD_SEC * TICK_RATE);
    for (let t = 0; t < rebuildTicks; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    expect(bridge.state).toBe('intact');
    expect(bridge.hp).toBe(bridge.maxHp);
  });

  it('shatters breakable walls and pillars on high-speed wall-slam (>= WALL_SLAM_DESTRUCT_SPEED) letting fighters burst through', () => {
    // 1. High-speed wall-slam shattering keep_left_wall (breakable_wall, x=-745, hp=44)
    const { world, quotaTracker, circuitBreaker } = makeStage('crownhold_keep');
    const wall = world.arena.platforms.find((pl) => pl.id === 'keep_left_wall')!;
    const slammed = createPlayerState({
      id: 'slammed',
      name: 'Slammed',
      fighterId: 'bramble',
      x: wall.x - wall.w * 0.5 - 24,
      y: wall.y,
    });
    slammed.vx = WALL_SLAM_DESTRUCT_SPEED * 2.5; // 1400 u/s -> ~45 slam dmg >= 44 HP!
    slammed.vy = 0;
    slammed.hitstunTicks = 20;
    world.players.push(slammed);

    const wallRes = stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(wall.state).toBe('broken');
    expect(slammed.vx).toBeGreaterThan(400); // Burst straight THROUGH instead of bouncing back!
    expect(wallRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'stone_shatter')).toBe(
      true,
    );

    // 2. High-speed wall-slam shattering a stone pillar prop (keep_p_pillar_l, hp=48)
    const pCtx = makeStage('crownhold_keep');
    const pillar = pCtx.world.arena.props.find((pr) => pr.id === 'keep_p_pillar_l')!;
    const pillarSlammed = createPlayerState({
      id: 'ps',
      name: 'PillarSlammed',
      fighterId: 'bramble',
      x: pillar.x - pillar.w * 0.5 - 20,
      y: pillar.y,
    });
    pillarSlammed.vx = 1520; // > 48 HP slam damage -> shatters pillar on contact!
    pillarSlammed.vy = 0;
    pillarSlammed.hitstunTicks = 20;
    pCtx.world.players.push(pillarSlammed);

    const pRes = stepSimulation(pCtx.world, {
      quotaTracker: pCtx.quotaTracker,
      circuitBreaker: pCtx.circuitBreaker,
    });
    expect(pCtx.world.arena.props.some((pr) => pr.id === pillar.id)).toBe(false);
    expect(pillarSlammed.vx).toBeGreaterThan(500);
    expect(pRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'stone_shatter')).toBe(true);
    expect(pRes.snapshot.events.some((e) => e.k === 'fx' && e.preset === 'debris_stone')).toBe(
      true,
    );
  });

  it('guarantees a stage item pickup drop when shattering a crate', () => {
    const { world, quotaTracker, circuitBreaker } = makeStage('crownhold_keep');
    const crate = world.arena.props.find((pr) => pr.id === 'keep_p_bridge_crate_r')!;
    const breaker = createPlayerState({
      id: 'b1',
      name: 'CrateSmasher',
      fighterId: 'bramble',
      x: crate.x - 42,
      y: crate.y,
    });
    breaker.grounded = true;
    breaker.standingPlatformId = 'keep_royal_bridge';
    world.players.push(breaker);

    const itemsBefore = world.entities.filter((e) => e.pickupKind !== undefined).length;
    // 1. Charged Side Smash cracks crate (24 HP -> <= 12 HP, emitting wood_crack)
    ingestPlayerInput(world, 'b1', makeInput(1, { moveX: 1, attack: true }));
    for (let t = 0; t < 16; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    ingestPlayerInput(world, 'b1', makeInput(2, { moveX: 1, attack: false }));
    let sawWoodCrack = false;
    for (let t = 0; t < 12; t++) {
      const res = stepSimulation(world, { quotaTracker, circuitBreaker });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'wood_crack')) {
        sawWoodCrack = true;
      }
    }
    expect(sawWoodCrack).toBe(true);
    expect(crate.state).toBe('cracked');

    // 2. Follow-up neutral Jab finishes shattering the crate -> guaranteed item pickup drop!
    ingestPlayerInput(world, 'b1', makeInput(3, { moveX: 0, attack: false }));
    for (let t = 0; t < 10; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    breaker.x = crate.x - 54;
    breaker.y = crate.y;
    breaker.vx = 0;
    breaker.facing = 1;
    ingestPlayerInput(world, 'b1', makeInput(4, { moveX: 0, attack: true }));
    let sawWoodShatter = false;
    for (let t = 0; t < 6; t++) {
      const res = stepSimulation(world, { quotaTracker, circuitBreaker });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'wood_shatter')) {
        sawWoodShatter = true;
      }
    }

    expect(world.arena.props.some((pr) => pr.id === crate.id)).toBe(false);
    expect(sawWoodShatter).toBe(true);
    const itemsAfter = world.entities.filter((e) => e.pickupKind !== undefined);
    expect(itemsAfter.length).toBeGreaterThan(itemsBefore);
  });

  it('handles barrel ignition, knockback flight, platform destruction, and multi-barrel chain reaction without infinite loop', () => {
    // 1. Non-lethal melee hit ignites barrel with fuseTicks=24 and launches it flying across stage
    const { world } = makeStage('crownhold_keep');
    const barrel = world.arena.props.find((pr) => pr.id === 'keep_p_bridge_barrel_c')!;
    const evs = {
      dashEvents: [],
      abilityEvents: [],
      collideEvents: [],
      entityHitEvents: [],
      outEvents: [],
      playerHitEvents: [],
      blastPulses: [],
    };
    const destroyed = damageProp(world, barrel, 8, 420, -180, 'p1', evs);
    expect(destroyed).toBe(false);
    expect(barrel.state).toBe('ignited');
    expect(barrel.fuseTicks).toBe(PROP_STATS.barrel.fuseTicks);
    expect(barrel.vx).toBeGreaterThan(300);
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'barrel_ignite')).toBe(true);

    // Verify snapshot includes fuseTicks while ignited
    const ignitedSnap = buildServerSnapshot(world);
    const packedBarrel = ignitedSnap.arena.props.find((pr) => pr.id === barrel.id)!;
    expect(packedBarrel.state).toBe('ignited');
    expect(packedBarrel.fuseTicks).toBe(PROP_STATS.barrel.fuseTicks);

    // 2. Multi-barrel chain reaction + platform destruction on Magma Foundry!
    const mCtx = makeStage('magma_foundry');
    const grate = mCtx.world.arena.platforms.find((pl) => pl.id === 'forge_grate_left')!;
    const b1 = mCtx.world.arena.props.find((pr) => pr.id === 'forge_p_grate_barrel_l1')!;
    const b2 = mCtx.world.arena.props.find((pr) => pr.id === 'forge_p_grate_barrel_l2')!;
    // Add 3 extra clustered barrels right next to b1/b2 to stress chain-reaction loop safety
    for (let k = 0; k < 3; k++) {
      mCtx.world.arena.props.push({
        id: `chain_barrel_${k}`,
        anchorId: null,
        kind: 'barrel',
        x: b1.x + (k + 1) * 35,
        y: b1.y,
        vx: 0,
        vy: 0,
        w: PROP_STATS.barrel.w,
        h: PROP_STATS.barrel.h,
        hp: PROP_STATS.barrel.hp,
        maxHp: PROP_STATS.barrel.hp,
        state: 'intact',
        fuseTicks: 0,
        grounded: true,
        standingPlatformId: grate.id,
        lastHitBy: null,
      });
    }
    const bystander = createPlayerState({
      id: 'vic',
      name: 'Bystander',
      fighterId: 'bramble',
      x: b1.x + 80,
      y: b1.y,
    });
    mCtx.world.players.push(bystander);

    // Ignite b1 with 1 tick left on fuse and step -> detonates b1, chain-detonates b2 + all 3 cluster barrels, shatters forge_grate_left, blasts bystander!
    b1.state = 'ignited';
    b1.fuseTicks = 1;
    const chainRes = stepSimulation(mCtx.world, {
      quotaTracker: mCtx.quotaTracker,
      circuitBreaker: mCtx.circuitBreaker,
    });

    expect(mCtx.world.arena.props.some((pr) => pr.id === b1.id)).toBe(false);
    expect(mCtx.world.arena.props.some((pr) => pr.id === b2.id)).toBe(false);
    expect(mCtx.world.arena.props.some((pr) => pr.id.startsWith('chain_barrel_'))).toBe(false);
    expect(grate.state).toBe('broken');
    expect(bystander.damagePct).toBeGreaterThanOrEqual(20);
    expect(Math.hypot(bystander.vx, bystander.vy)).toBeGreaterThan(350);
    expect(chainRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'bomb_explode')).toBe(
      true,
    );
    expect(chainRes.snapshot.events.some((e) => e.k === 'fx' && e.preset === 'debris_metal')).toBe(
      true,
    );
  });

  it('blocks fighter projectiles on pillars and heals breaker -16% + radially launches foes on crystal shatter', () => {
    // 1. Pillar blocks Volt Bean's volt_bolt projectile
    const { world, quotaTracker, circuitBreaker } = makeStage('crownhold_keep');
    const pillar = world.arena.props.find((pr) => pr.id === 'keep_p_pillar_l')!;
    const pillarStartHp = pillar.hp;
    const zoner = createPlayerState({
      id: 'v',
      name: 'Volt',
      fighterId: 'voltbean',
      x: pillar.x - 110,
      y: pillar.y + 30,
    });
    zoner.grounded = true;
    zoner.standingPlatformId = 'keep_court_left';
    world.players.push(zoner);

    ingestPlayerInput(world, 'v', makeInput(1, { moveX: 1, special: true }));
    for (let t = 0; t < 8; t++) {
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }
    expect(world.entities.some((e) => e.projectileKind === 'volt_bolt')).toBe(false);
    expect(pillar.hp).toBeLessThan(pillarStartHp);

    // 2. Crystal shatter heals breaker -16% and radially knocks away nearby opponent
    const cCtx = makeStage('crownhold_keep');
    const crystal = cCtx.world.arena.props.find((pr) => pr.id === 'keep_p_high_crystal')!;
    const breaker = createPlayerState({
      id: 'brk',
      name: 'Breaker',
      fighterId: 'bramble',
      x: crystal.x - 36,
      y: crystal.y,
    });
    breaker.damagePct = 50;
    const foe = createPlayerState({
      id: 'foe',
      name: 'Foe',
      fighterId: 'bramble',
      x: crystal.x + 85,
      y: crystal.y,
    });
    cCtx.world.players.push(breaker, foe);

    const cEvs = {
      dashEvents: [],
      abilityEvents: [],
      collideEvents: [],
      entityHitEvents: [],
      outEvents: [],
      playerHitEvents: [],
      blastPulses: [],
    };
    const shattered = damageProp(
      cCtx.world,
      crystal,
      PROP_STATS.crystal.hp,
      0,
      0,
      breaker.id,
      cEvs,
    );
    expect(shattered).toBe(true);
    expect(cCtx.world.arena.props.some((pr) => pr.id === crystal.id)).toBe(false);
    expect(breaker.damagePct).toBeCloseTo(50 - PROP_STATS.crystal.healPct, 3);
    expect(Math.hypot(foe.vx, foe.vy)).toBeGreaterThan(250);
    expect(cCtx.world.events.some((e) => e.k === 'sfx' && e.id === 'crystal_shatter')).toBe(true);
    expect(cCtx.world.events.some((e) => e.k === 'fx' && e.preset === 'debris_glass')).toBe(true);
    expect(cCtx.world.events.some((e) => e.k === 'fx' && e.preset === 'hearts')).toBe(true);
  });

  it('lets Mod applyRadialForce & fast solid entities damage destructible scenery/props and respawns missing props cleanly', () => {
    const { world, quotaTracker, circuitBreaker } = makeStage('neon_arcade');
    const glassBridge = world.arena.platforms.find((pl) => pl.id === 'arcade_glass_left')!;
    const glassBarrel = world.arena.props.find((pr) => pr.id === 'arcade_p_glass_barrel_l')!;

    // 1. Mod applyRadialForce blast damages glass floor & detonates nearby barrel
    applyModCommands(
      world,
      'mod_blast',
      [
        {
          type: 'applyRadialForce',
          x: glassBarrel.x,
          y: glassBarrel.y,
          radius: 180,
          strength: 500,
        },
      ],
      quotaTracker,
    );
    expect(world.arena.props.some((pr) => pr.id === glassBarrel.id)).toBe(false);
    expect(glassBridge.state).toBe('broken');
    expect(world.events.some((e) => e.k === 'sfx' && e.id === 'glass_shatter')).toBe(true);

    // 2. Fast solid Mod entity (e.g. Falling Anvil) damages intact breakable floor
    const rightGlass = world.arena.platforms.find((pl) => pl.id === 'arcade_glass_right')!;
    const startHp = rightGlass.hp!;
    applyModCommands(
      world,
      'mod_anvil',
      [
        {
          type: 'spawnEntity',
          id: 'mod_anvil:e:1',
          opts: {
            kind: 'anvil',
            x: rightGlass.x,
            y: rightGlass.y - rightGlass.h * 0.5 - 24,
            vx: 0,
            vy: 600,
            radius: 26,
            solid: true,
          },
        },
      ],
      quotaTracker,
    );
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(rightGlass.hp!).toBeLessThan(startHp);

    // 3. Destroyed props respawn onto intact anchors after PROP_RESPAWN_MAX_SEC without exceeding cap
    const rCtx = makeStage('crownhold_keep', 777);
    const initialCount = rCtx.world.arena.props.length;
    rCtx.world.arena.props.splice(0, 2);
    expect(rCtx.world.arena.props.length).toBe(initialCount - 2);

    const respawnTicks = Math.ceil(PROP_RESPAWN_MAX_SEC * TICK_RATE) + 5;
    for (let t = 0; t < respawnTicks; t++) {
      stepSimulation(rCtx.world, {
        quotaTracker: rCtx.quotaTracker,
        circuitBreaker: rCtx.circuitBreaker,
      });
    }
    expect(rCtx.world.arena.props.length).toBeGreaterThan(initialCount - 2);
    expect(rCtx.world.arena.props.length).toBeLessThanOrEqual(initialCount);
  });

  it('gives every spring across all 4 stages an unobstructed vertical launch corridor and lets fighters escape every lower vault/pit (#79 P1 #3)', () => {
    for (const mapId of MAP_IDS) {
      const { world } = makeStage(mapId);
      const springs = world.arena.platforms.filter((pl) => pl.kind === 'spring');
      expect(springs.length).toBeGreaterThanOrEqual(2);

      // Programmatic invariant: ZERO intact non-passthrough solid/breakable/crumbling platforms
      // intersect [spring.x - 45, spring.x + 45] anywhere above the spring's top surface!
      for (const spring of springs) {
        const springTop = spring.y - spring.h * 0.5;
        const corridorLeft = spring.x - 45;
        const corridorRight = spring.x + 45;

        const blockers = world.arena.platforms.filter((other) => {
          if (
            other.id === spring.id ||
            other.state === 'broken' ||
            other.passThrough ||
            other.kind === 'spring' ||
            other.kind === 'bumper'
          ) {
            return false;
          }
          const oLeft = other.x - other.w * 0.5;
          const oRight = other.x + other.w * 0.5;
          const oBottom = other.y + other.h * 0.5;
          return oLeft < corridorRight && oRight > corridorLeft && oBottom < springTop;
        });

        expect(
          blockers.map((b) => b.id),
          `${mapId}:${spring.id} launch shaft must be clear`,
        ).toEqual([]);
      }
    }

    // Behavioral check: landing on each lower vault/sunken/pit/subway escape spring with all breakable bridges INTACT
    // launches the fighter cleanly above main deck elevation (y < 200) without head-bonking any ceiling!
    const lowerSprings: ReadonlyArray<{
      mapId: 'crownhold_keep' | 'sky_citadel' | 'magma_foundry' | 'neon_arcade';
      springId: string;
    }> = [
      { mapId: 'crownhold_keep', springId: 'keep_vault_spring_left' },
      { mapId: 'sky_citadel', springId: 'sky_spring_sunken_left' },
      { mapId: 'magma_foundry', springId: 'forge_pit_spring_left' },
      { mapId: 'neon_arcade', springId: 'arcade_subway_spring_left' },
    ];

    for (const { mapId, springId } of lowerSprings) {
      const { world, quotaTracker, circuitBreaker } = makeStage(mapId);
      const spring = world.arena.platforms.find((pl) => pl.id === springId)!;
      const escaper = createPlayerState({
        id: 'esc',
        name: 'Escaper',
        fighterId: 'bramble',
        x: spring.x,
        y: spring.y - spring.h * 0.5 - 26,
      });
      escaper.vy = 180;
      world.players.push(escaper);

      let minReachedY = escaper.y;
      for (let t = 0; t < 24; t++) {
        stepSimulation(world, { quotaTracker, circuitBreaker });
        minReachedY = Math.min(minReachedY, escaper.y);
      }
      expect(
        minReachedY,
        `${mapId}:${springId} should launch cleanly above main deck`,
      ).toBeLessThan(180);
    }
  });

  it('disciplines destruction VFX counts and omits screen shake on minor platform cracks and crates while keeping barrel explosions punchy', () => {
    const { world } = makeStage('crownhold_keep');
    const bridge = world.arena.platforms.find((pl) => pl.id === 'keep_royal_bridge')!;
    const crate = world.arena.props.find((pr) => pr.id === 'keep_p_bridge_crate_r')!;
    const barrel = world.arena.props.find((pr) => pr.id === 'keep_p_bridge_barrel_c')!;
    const evs = {
      dashEvents: [],
      abilityEvents: [],
      collideEvents: [],
      entityHitEvents: [],
      outEvents: [],
      playerHitEvents: [],
      blastPulses: [],
    };

    // 1. Platform crack: compact debris (<= 4), zero shake, zero hitstop
    world.events.length = 0;
    damageDestructiblePlatform(world, bridge, 22);
    expect(bridge.state).toBe('cracked');
    const crackDebris = world.events.find((e) => e.k === 'fx' && e.preset === 'debris_stone');
    expect(crackDebris?.k === 'fx' ? crackDebris.count : 99).toBeLessThanOrEqual(4);
    expect(world.events.some((e) => e.k === 'shake')).toBe(false);
    expect(world.events.some((e) => e.k === 'hitstop')).toBe(false);

    // 2. Crate shatter: reduced wood debris (<= 6) & stars (<= 4), zero shake
    world.events.length = 0;
    damageProp(world, crate, PROP_STATS.crate.hp, 0, 0, null, evs);
    const crateDebris = world.events.find((e) => e.k === 'fx' && e.preset === 'debris_wood');
    const crateStars = world.events.find((e) => e.k === 'fx' && e.preset === 'stars');
    expect(crateDebris?.k === 'fx' ? crateDebris.count : 99).toBeLessThanOrEqual(6);
    expect(crateStars?.k === 'fx' ? crateStars.count : 99).toBeLessThanOrEqual(4);
    expect(world.events.some((e) => e.k === 'shake')).toBe(false);

    // 3. Barrel detonation: single ring (count=1), reduced flame/debris, crisp hitstop & disciplined shake
    world.events.length = 0;
    damageProp(world, barrel, PROP_STATS.barrel.hp, 0, 0, null, evs);
    const barrelRing = world.events.find((e) => e.k === 'fx' && e.preset === 'ring');
    const barrelFlame = world.events.find((e) => e.k === 'fx' && e.preset === 'flame');
    const barrelDebris = world.events.find((e) => e.k === 'fx' && e.preset === 'debris_metal');
    const barrelShake = world.events.find((e) => e.k === 'shake');
    expect(barrelRing?.k === 'fx' ? barrelRing.count : 99).toBe(1);
    expect(barrelFlame?.k === 'fx' ? barrelFlame.count : 99).toBeLessThanOrEqual(7);
    expect(barrelDebris?.k === 'fx' ? barrelDebris.count : 99).toBeLessThanOrEqual(6);
    expect(world.events.some((e) => e.k === 'hitstop')).toBe(true);
    expect(barrelShake?.k === 'shake' ? barrelShake.intensity : 99).toBeLessThanOrEqual(0.55);
  });

  it('protects stepPropsAndCollisions against synchronous PvE crystal-shatter player splices (B21): never skips subsequent actors and halts dead spliced actors immediately', () => {
    const machine = new MatchMachine({
      roomId: 'pve_b21_splice',
      roomCode: 'B21S',
      matchSeed: 2121,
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
      name: 'Hero1',
      fighterId: 'bramble',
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
    hero.x = -500;
    hero.y = 214;
    hero.vx = 0;
    hero.vy = 0;

    // Replace spawned wave enemies & props with an exact B21 scenario:
    // - slammer (index 1) wall-slams a low-HP crystal prop (index 2 in props -> visited FIRST in descending j loop),
    //   triggering shatterCrystal -> applyCombatHit -> finalizePveEnemyDefeat -> synchronous world.players.splice(1, 1)!
    // - flying ignitedBarrel (index 1 in props -> visited AFTER crystal) overlaps slammer; dead spliced slammer must NOT detonate it!
    // - follower (index 2 -> shifted left to index 1 upon splice!) overlaps solid pillar (index 0 in props); MUST NOT be skipped!
    world.players.splice(1);
    world.arena.props.length = 0;

    const slammer = createPlayerState({
      id: 'enemy_slammer',
      name: 'Slammer',
      fighterId: 'bramble',
      isBot: true,
      x: -260,
      y: 214,
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      hp: 2,
      maxHp: 30,
    });
    slammer.hitstunTicks = 20;
    slammer.vx = WALL_SLAM_DESTRUCT_SPEED * 2.2;
    slammer.vy = 0;
    slammer.lastHitBy = hero.id;
    slammer.lastHitTeam = 'heroes';

    const follower = createPlayerState({
      id: 'enemy_follower',
      name: 'Follower',
      fighterId: 'bramble',
      isBot: true,
      x: 224,
      y: 214,
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      hp: 60,
      maxHp: 60,
    });
    follower.vx = 180;
    follower.vy = 0;

    world.players.push(slammer, follower);

    const pillar = {
      id: 'b21_pillar',
      anchorId: null,
      kind: 'pillar' as const,
      x: 256,
      y: 214,
      vx: 0,
      vy: 0,
      w: PROP_STATS.pillar.w,
      h: PROP_STATS.pillar.h,
      hp: PROP_STATS.pillar.hp,
      maxHp: PROP_STATS.pillar.hp,
      state: 'intact' as const,
      fuseTicks: 0,
      grounded: true,
      standingPlatformId: 'keep_court_right',
      lastHitBy: null,
    };

    const ignitedBarrel = {
      id: 'b21_flying_barrel',
      anchorId: null,
      kind: 'barrel' as const,
      x: -260,
      y: 214,
      vx: 260,
      vy: 0,
      w: PROP_STATS.barrel.w,
      h: PROP_STATS.barrel.h,
      hp: PROP_STATS.barrel.hp,
      maxHp: PROP_STATS.barrel.hp,
      state: 'ignited' as const,
      fuseTicks: 20,
      grounded: false,
      standingPlatformId: null,
      lastHitBy: hero.id,
      lastHitTeam: 'heroes' as const,
    };

    const crystal = {
      id: 'b21_crystal',
      anchorId: null,
      kind: 'crystal' as const,
      x: -260,
      y: 214,
      vx: 0,
      vy: 0,
      w: PROP_STATS.crystal.w,
      h: PROP_STATS.crystal.h,
      hp: 8,
      maxHp: PROP_STATS.crystal.hp,
      state: 'cracked' as const,
      fuseTicks: 0,
      grounded: true,
      standingPlatformId: 'keep_court_left',
      lastHitBy: null,
    };

    // Descending j loop visits crystal first, then ignitedBarrel, then pillar
    world.arena.props.push(pillar, ignitedBarrel, crystal);

    // Pre-action sanity check: follower is genuinely overlapping pillar before stepping
    const followerStartX = follower.x;
    expect(followerStartX + follower.radius).toBeGreaterThan(pillar.x - pillar.w * 0.5);

    stepPropsAndCollisions(world, createEmptyTickPhysicsEvents(), new Set<string>());

    // 1. Crystal shattered & killed/spliced slammer out of world.players
    expect(world.arena.props.some((pr) => pr.id === crystal.id)).toBe(false);
    expect(slammer.lifecycle).toBe('ELIMINATED');
    expect(world.players.includes(slammer)).toBe(false);

    // 2. Dead spliced slammer immediately halted prop interaction -> did NOT detonate ignitedBarrel!
    expect(world.arena.props.some((pr) => pr.id === ignitedBarrel.id)).toBe(true);

    // 3. Subsequent living actor (follower) was NOT skipped after splice -> collided with & separated from solid pillar!
    expect(world.players.includes(follower)).toBe(true);
    expect(follower.x).toBeLessThan(followerStartX);
    expect(follower.vx).toBeLessThanOrEqual(0);
    expect(() => assertWorldFinite(world)).not.toThrow();
  });
});
