import { describe, expect, it } from 'vitest';
import {
  DEFAULT_MAP_ID,
  FIGHTER_IDS,
  MAP_IDS,
  MAP_PICKUP_KINDS,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  PHASE_DURATIONS,
  STAGE_ITEM_MAX_ACTIVE,
  STAGE_ITEM_SPAWN_MAX_SEC,
  STAGE_ITEM_STATS,
  ServerSnapshotSchema,
  TICK_RATE,
  getMapCatalogEntry,
  getWeaponDef,
  normalizeMapId,
  type MapId,
} from '@monkeys-law/shared';
import {
  CRUMBLE_DELAY_SEC,
  CRUMBLE_RESPAWN_SEC,
  CircuitBreaker,
  LAVA_CYCLE_SEC,
  LAVA_LOW_Y,
  MatchMachine,
  ResourceQuotaTracker,
  assertWorldFinite,
  buildServerSnapshot,
  clampToSafePlatform,
  computeBotInput,
  createPlayerState,
  createStageItemEntity,
  createWorld,
  damageDestructiblePlatform,
  ingestPlayerInput,
  populateMapLayout,
  resetCombatantsOnStage,
  stepSimulation,
  type PlayerInput,
  type WorldState,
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

function createActiveStageWorld(mapId: MapId, seed = 4242): WorldState {
  const world = createWorld({
    matchSeed: seed,
    phase: 'ROUND_ACTIVE',
    round: 1,
    phaseTimeLeftSec: 55,
    mapId,
  });
  populateMapLayout(world, mapId);
  return world;
}

describe('4 Multi-Tiered Dynamic Stages, 6 Stage Items & Off-Stage Bot Recovery', () => {
  it('populates all 4 dynamic stages with center-anchored platforms, valid snapshots, legacy alias normalization, and safe spawns', () => {
    expect(normalizeMapId('porcelain_court')).toBe('crownhold_keep');
    expect(normalizeMapId('glacier_rink')).toBe('sky_citadel');
    expect(normalizeMapId('obsidian_foundry')).toBe('magma_foundry');
    expect(normalizeMapId('pinball_parlor')).toBe('neon_arcade');
    expect(normalizeMapId('unknown_map')).toBe(DEFAULT_MAP_ID);

    for (const mapId of MAP_IDS) {
      const world = createActiveStageWorld(mapId);
      expect(world.arena.mapId).toBe(mapId);
      expect(world.arena.platforms.length).toBeGreaterThanOrEqual(20);
      expect(world.arena.platforms.length).toBeLessThanOrEqual(MAX_STAGE_PLATFORMS);
      expect(world.arena.props.length).toBeGreaterThanOrEqual(12);
      expect(world.arena.props.length).toBeLessThanOrEqual(MAX_STAGE_PROPS);
      expect(world.arena.lavaY === null).toBe(mapId !== 'magma_foundry');

      // Spawn 2..6 combatants and confirm EVERY fighter spawns directly over an intact central solid platform within map spawn corridor!
      const maxCorridorX = getMapCatalogEntry(mapId).spawnCorridorHalfWidth + 5;
      for (let count = 2; count <= 6; count++) {
        world.players = [];
        for (let i = 0; i < count; i++) {
          world.players.push(createPlayerState({ id: `p${i + 1}`, name: `P${i + 1}` }));
        }
        resetCombatantsOnStage(world);
        for (const p of world.players) {
          expect(p.grounded).toBe(true);
          expect(p.standingPlatformId).not.toBeNull();
          expect(Math.abs(p.x)).toBeLessThanOrEqual(maxCorridorX);
        }
      }

      assertWorldFinite(world);
      const snap = buildServerSnapshot(world);
      expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);
      expect(snap.arena.mapId).toBe(mapId);
      expect(snap.arena.platforms.length).toBe(world.arena.platforms.length);
      expect(snap.arena.props.length).toBe(world.arena.props.length);
    }
  });

  it('launches fighters off Crownhold Keep springs and moves Sky Citadel cloud elevator carrying riders', () => {
    // 1. Crownhold Keep outer wing bounce spring launches fighter skyward & refreshes jumps
    const keepWorld = createActiveStageWorld('crownhold_keep');
    const keepSpring = keepWorld.arena.platforms.find((pl) => pl.id === 'keep_spring_left')!;
    const qt = new ResourceQuotaTracker(0);
    const cb = new CircuitBreaker();
    const p = createPlayerState({
      id: 'p1',
      name: 'Bouncer',
      x: keepSpring.x,
      y: keepSpring.y - 42,
    });
    p.vy = 160;
    p.jumpsLeft = 0;
    p.upSpecialUsed = true;
    keepWorld.players.push(p);

    let sawSpringBoing = false;
    for (let t = 0; t < 6; t++) {
      const res = stepSimulation(keepWorld, { quotaTracker: qt, circuitBreaker: cb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'boing')) {
        sawSpringBoing = true;
      }
    }
    expect(sawSpringBoing).toBe(true);
    expect(p.vy).toBeLessThan(-500);
    expect(p.jumpsLeft).toBeGreaterThan(0);
    expect(p.upSpecialUsed).toBe(false);

    // 2. Sky Citadel sinusoidal cloud elevator translates smoothly & carries standing rider
    const skyWorld = createActiveStageWorld('sky_citadel');
    const elevator = skyWorld.arena.platforms.find((pl) => pl.id === 'sky_elevator_left')!;
    const startElevY = elevator.y;
    const rider = createPlayerState({
      id: 'r1',
      name: 'Rider',
      x: elevator.x,
      y: elevator.y - elevator.h * 0.5 - 22,
    });
    rider.grounded = true;
    rider.standingPlatformId = elevator.id;
    skyWorld.players.push(rider);

    for (let t = 0; t < 20; t++) {
      stepSimulation(skyWorld, {
        quotaTracker: new ResourceQuotaTracker(0),
        circuitBreaker: new CircuitBreaker(),
      });
    }
    expect(Math.abs(elevator.y - startElevY)).toBeGreaterThan(20);
    expect(rider.grounded).toBe(true);
    expect(rider.standingPlatformId).toBe(elevator.id);
  });

  it('runs Magma Foundry crumbling grates, upper conveyors, and rising/falling lava tide', () => {
    const world = createActiveStageWorld('magma_foundry');
    const qt = new ResourceQuotaTracker(0);
    const cb = new CircuitBreaker();

    // 1. Conveyor gantry pushes standing fighter horizontally
    const convPlat = world.arena.platforms.find((pl) => pl.id === 'forge_conveyor_left')!;
    const convFighter = createPlayerState({
      id: 'c1',
      name: 'Runner',
      x: convPlat.x,
      y: convPlat.y - convPlat.h * 0.5 - 22,
    });
    convFighter.grounded = true;
    convFighter.standingPlatformId = convPlat.id;

    // 2. Crumbling outer ledge cracks when stood on, breaks after delay, and respawns later
    const crumblePlat = world.arena.platforms.find((pl) => pl.id === 'forge_crumble_right')!;
    const crumbleFighter = createPlayerState({
      id: 'c2',
      name: 'EdgeStanding',
      x: crumblePlat.x,
      y: crumblePlat.y - crumblePlat.h * 0.5 - 22,
    });
    crumbleFighter.grounded = true;
    crumbleFighter.standingPlatformId = crumblePlat.id;
    world.players.push(convFighter, crumbleFighter);

    const startConvX = convFighter.x;
    stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    expect(convFighter.x).toBeGreaterThan(startConvX + 2);
    expect(crumblePlat.state).toBe('cracked');

    // Step past crumble delay -> broken!
    for (let t = 0; t < Math.ceil(CRUMBLE_DELAY_SEC * TICK_RATE) + 2; t++) {
      stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    }
    expect(crumblePlat.state).toBe('broken');
    expect(crumbleFighter.standingPlatformId).not.toBe(crumblePlat.id);

    // Step past respawn delay -> intact again!
    for (let t = 0; t < Math.ceil(CRUMBLE_RESPAWN_SEC * TICK_RATE) + 2; t++) {
      stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    }
    expect(crumblePlat.state).toBe('intact');

    // 3. Lava tide rises dramatically toward +440 and launches touching fighters with damage + flame FX
    const lavaWorld = createActiveStageWorld('magma_foundry');
    const lQt = new ResourceQuotaTracker(0);
    const lCb = new CircuitBreaker();
    let minLavaY = LAVA_LOW_Y;
    for (let t = 0; t < Math.ceil(LAVA_CYCLE_SEC * 0.55 * TICK_RATE); t++) {
      stepSimulation(lavaWorld, { quotaTracker: lQt, circuitBreaker: lCb });
      if (lavaWorld.arena.lavaY !== null) {
        minLavaY = Math.min(minLavaY, lavaWorld.arena.lavaY);
      }
    }
    expect(minLavaY).toBeLessThan(460);

    // Open the left steel grate above the smelting pit and drop a fighter into open lava -> heavy % damage + straight upward launch
    const leftGrate = lavaWorld.arena.platforms.find((pl) => pl.id === 'forge_grate_left')!;
    damageDestructiblePlatform(lavaWorld, leftGrate, 100);
    const toasted = createPlayerState({
      id: 'toast',
      name: 'Toasted',
      x: -495,
      y: lavaWorld.arena.lavaY! - 10,
    });
    toasted.attackDir = 'forward';
    lavaWorld.players.push(toasted);
    const hitRes = stepSimulation(lavaWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    expect(toasted.damagePct).toBeGreaterThanOrEqual(20);
    expect(toasted.vy).toBeLessThan(-600);
    expect(toasted.attackDir).toBeNull();
    expect(hitRes.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')).toBe(true);
    expect(hitRes.snapshot.events.some((e) => e.k === 'fx' && e.preset === 'flame')).toBe(true);

    // P1 #3 regression (a): Off-stage downward Meteor Spike (x=-1300 > 1160 cauldron span, vy=1600, 300% dmg) KOs cleanly past blastZone.bottom!
    const spiked = createPlayerState({
      id: 'spiked',
      name: 'Spiked',
      stocks: 1,
      x: -1300,
      y: 700,
    });
    spiked.damagePct = 300;
    spiked.vy = 1600;
    spiked.hitstunTicks = 30;
    lavaWorld.players.push(spiked);
    for (let t = 0; t < 15; t++) {
      stepSimulation(lavaWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    }
    expect(spiked.stocks).toBe(0);
    expect(spiked.lifecycle).toBe('ELIMINATED');
    expect(spiked.koType).toBe('lava');

    // P1 #3 regression (b): Fighter beneath forge_main_center at high tide ejects horizontally out from under deck without ceiling-pinball trap!
    const trapped = createPlayerState({
      id: 'under',
      name: 'UnderForge',
      x: -180,
      y: lavaWorld.arena.lavaY! - 4,
    });
    lavaWorld.players.push(trapped);
    stepSimulation(lavaWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    expect(trapped.vx).toBeLessThan(-350);
    for (let t = 0; t < 15; t++) {
      stepSimulation(lavaWorld, { quotaTracker: lQt, circuitBreaker: lCb });
    }
    // Escaped clear of forge_main_center's underside (x < -280) within 15 ticks!
    expect(Math.abs(trapped.x)).toBeGreaterThan(280);

    // #79 P0 #2 Counterexample 2A: low tide (lavaY = 730) beneath forge_deck_left (x = -900)
    // must eject horizontally into the open [-800..-660] vent shaft instead of vertical ceiling pinball!
    const lowTideWorld = createActiveStageWorld('magma_foundry');
    const ltQt = new ResourceQuotaTracker(0);
    const ltCb = new CircuitBreaker();
    lowTideWorld.arena.lavaPhaseSec = 0;
    lowTideWorld.arena.lavaY = 730;
    const lowTrapped = createPlayerState({
      id: 'low_trapped',
      name: 'LowTrapped',
      fighterId: 'bramble',
      x: -900,
      y: 715,
    });
    lowTrapped.damagePct = 80;
    lowTideWorld.players.push(lowTrapped);

    let lowLavaHits = 0;
    let firstHorizontalVx = 0;
    for (let t = 0; t < 45; t++) {
      const res = stepSimulation(lowTideWorld, { quotaTracker: ltQt, circuitBreaker: ltCb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
        lowLavaHits += 1;
        if (lowLavaHits === 1) {
          firstHorizontalVx = lowTrapped.vx;
        }
      }
    }
    expect(firstHorizontalVx).toBeGreaterThan(250); // Ejected rightward toward [-800..-660] shaft, not straight up!
    expect(lowTrapped.x).toBeGreaterThan(-800); // Escaped out from under forge_deck_left!
    expect(lowTrapped.x).toBeLessThan(-640); // Did not overshoot into central span!
    expect(lowLavaHits).toBeLessThanOrEqual(2);

    // #79 P0 #2 Counterexample 2B: high tide (lavaY ~ 440) at x = 0 with all 5 decks intact
    // must steer monotonically across the merged central span [-660..+660] into the [+660..+800] shaft!
    const highTideWorld = createActiveStageWorld('magma_foundry');
    const htQt = new ResourceQuotaTracker(0);
    const htCb = new CircuitBreaker();
    // Advance magma_foundry to peak high tide (lavaY ~ 440)
    for (let t = 0; t < Math.round(LAVA_CYCLE_SEC * 0.5 * TICK_RATE); t++) {
      stepSimulation(highTideWorld, { quotaTracker: htQt, circuitBreaker: htCb });
    }
    expect(highTideWorld.arena.lavaY!).toBeLessThan(455);
    const highTrapped = createPlayerState({
      id: 'high_trapped',
      name: 'HighTrapped',
      fighterId: 'bramble',
      x: 0,
      y: highTideWorld.arena.lavaY! - 18,
    });
    highTideWorld.players.push(highTrapped);

    let highLavaHits = 0;
    let prevX = highTrapped.x;
    let reversedUnderSpan = false;
    let launchedOutOfShaft = false;
    for (let t = 0; t < 90; t++) {
      const res = stepSimulation(highTideWorld, { quotaTracker: htQt, circuitBreaker: htCb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
        highLavaHits += 1;
      }
      if (highTrapped.x < 660 && highTrapped.x < prevX - 1) {
        reversedUnderSpan = true;
      }
      prevX = highTrapped.x;
      if (highTrapped.y < 200) {
        launchedOutOfShaft = true;
        break;
      }
    }
    expect(reversedUnderSpan).toBe(false); // Zero seam ping-pong reversal at x ~ 280..470!
    expect(highTrapped.x).toBeGreaterThan(660); // Reached the [+660..+800] open vent shaft!
    expect(launchedOutOfShaft).toBe(true); // Escaped completely above the deck!
    expect(highLavaHits).toBeLessThanOrEqual(3);

    // #87 Counterexample 2A: forge_grate_left broken + forge_pit_bridge_left intact at low tide (lavaY = 730, x = 0)
    // must merge the 70px sub-catwalk gap [-340..-270] and route monotonically into a real >= 140px shaft without ping-pong!
    const brokenGrateWorld = createActiveStageWorld('magma_foundry');
    const bgQt = new ResourceQuotaTracker(0);
    const bgCb = new CircuitBreaker();
    damageDestructiblePlatform(
      brokenGrateWorld,
      brokenGrateWorld.arena.platforms.find((pl) => pl.id === 'forge_grate_left')!,
      100,
    );
    brokenGrateWorld.arena.lavaPhaseSec = 1.5;
    brokenGrateWorld.arena.lavaY = 730;
    const catwalkVictim = createPlayerState({
      id: 'catwalk_vic',
      name: 'CatwalkVic',
      fighterId: 'bramble',
      x: 0,
      y: 712,
    });
    brokenGrateWorld.players.push(catwalkVictim);

    let bgHits = 0;
    let bgEscaped = false;
    for (let t = 0; t < 110; t++) {
      const res = stepSimulation(brokenGrateWorld, { quotaTracker: bgQt, circuitBreaker: bgCb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
        bgHits += 1;
      }
      if (catwalkVictim.y <= 210) {
        bgEscaped = true;
        break;
      }
    }
    expect(bgEscaped).toBe(true);
    expect(bgHits).toBeLessThanOrEqual(3);

    // #87 Counterexample 2B: outer half of forge_deck_left (x = -1150) at BOTH low tide (730) and high tide (440)
    // must steer INWARD toward the [-800..-660] vent shaft instead of hurling fighters off-stage past -1210 for a 1-touch KO!
    for (const tideY of [730, 440]) {
      const outerWorld = createActiveStageWorld('magma_foundry');
      const oQt = new ResourceQuotaTracker(0);
      const oCb = new CircuitBreaker();
      if (tideY === 440) {
        for (let t = 0; t < Math.round(LAVA_CYCLE_SEC * 0.5 * TICK_RATE); t++) {
          stepSimulation(outerWorld, { quotaTracker: oQt, circuitBreaker: oCb });
        }
      } else {
        outerWorld.arena.lavaPhaseSec = 0;
        outerWorld.arena.lavaY = 730;
      }
      const outerVictim = createPlayerState({
        id: `outer_${tideY}`,
        name: 'OuterVic',
        fighterId: 'bramble',
        stocks: 1,
        x: -1150,
        y: outerWorld.arena.lavaY! - 18,
      });
      outerWorld.players.push(outerVictim);

      let outerEscaped = false;
      for (let t = 0; t < 75; t++) {
        stepSimulation(outerWorld, { quotaTracker: oQt, circuitBreaker: oCb });
        if (outerVictim.y <= 210) {
          outerEscaped = true;
          break;
        }
      }
      expect(outerVictim.lifecycle).toBe('ALIVE');
      expect(outerVictim.stocks).toBe(1);
      expect(outerVictim.x).toBeGreaterThan(-800);
      expect(outerEscaped).toBe(true);
    }

    // #87 Counterexample 2C: open shaft at low tide (lavaY ~ 760, x = -470 with grate + pit bridge broken)
    // must clear main deck height (y <= 210) on a SINGLE lava bounce!
    const openShaftWorld = createActiveStageWorld('magma_foundry');
    const osQt = new ResourceQuotaTracker(0);
    const osCb = new CircuitBreaker();
    openShaftWorld.arena.props = [];
    damageDestructiblePlatform(
      openShaftWorld,
      openShaftWorld.arena.platforms.find((pl) => pl.id === 'forge_grate_left')!,
      100,
    );
    damageDestructiblePlatform(
      openShaftWorld,
      openShaftWorld.arena.platforms.find((pl) => pl.id === 'forge_pit_bridge_left')!,
      100,
    );
    const shaftDiver = createPlayerState({
      id: 'shaft_diver',
      name: 'ShaftDiver',
      fighterId: 'bramble',
      x: -470,
      y: 738,
    });
    openShaftWorld.players.push(shaftDiver);

    let shaftBounces = 0;
    let minShaftY = shaftDiver.y;
    for (let t = 0; t < 35; t++) {
      const res = stepSimulation(openShaftWorld, { quotaTracker: osQt, circuitBreaker: osCb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
        shaftBounces += 1;
      }
      minShaftY = Math.min(minShaftY, shaftDiver.y);
    }
    expect(shaftBounces).toBe(1);
    expect(minShaftY).toBeLessThanOrEqual(210);

    // #95 Counterexamples 2B-1 & 2B-2: x = -1150 at low tide with BOTH held moveX = -1 (outward)
    // and held moveX = +1 (inward) must escape cleanly above the deck (y <= 210) in <= 3 hits (zero lip stall, zero grate bonk)!
    for (const heldMoveX of [-1, 1]) {
      const stickWorld = createActiveStageWorld('magma_foundry');
      const stQt = new ResourceQuotaTracker(0);
      const stCb = new CircuitBreaker();
      stickWorld.arena.props = [];
      const stickVictim = createPlayerState({
        id: `stick_${heldMoveX}`,
        name: 'StickVic',
        fighterId: 'bramble',
        stocks: 1,
        x: -1150,
        y: 738,
      });
      stickWorld.players.push(stickVictim);
      ingestPlayerInput(stickWorld, stickVictim.id, makeInput(1, { moveX: heldMoveX }));

      let stickHits = 0;
      let stickEscaped = false;
      for (let t = 0; t < 85; t++) {
        const res = stepSimulation(stickWorld, { quotaTracker: stQt, circuitBreaker: stCb });
        if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
          stickHits += 1;
        }
        if (stickVictim.y <= 210) {
          stickEscaped = true;
          break;
        }
      }
      expect(stickVictim.lifecycle).toBe('ALIVE');
      expect(stickEscaped, `held moveX=${heldMoveX} should escape cleanly`).toBe(true);
      expect(stickHits, `held moveX=${heldMoveX} should not stall on lip`).toBeLessThanOrEqual(3);
    }

    // #95 Counterexample 2C-1: x = +-678 inside the +-660..+-800 shaft at low tide clears y <= 210
    // on 1 SINGLE bounce under both neutral (moveX = 0) and held inward stick!
    for (const [shaftX, inwardStick] of [
      [-678, 0],
      [-678, 1],
      [678, 0],
      [678, -1],
    ] as const) {
      const edgeShaftWorld = createActiveStageWorld('magma_foundry');
      const esQt = new ResourceQuotaTracker(0);
      const esCb = new CircuitBreaker();
      edgeShaftWorld.arena.props = [];
      const edgeDiver = createPlayerState({
        id: `edge_${shaftX}_${inwardStick}`,
        name: 'EdgeDiver',
        fighterId: 'bramble',
        x: shaftX,
        y: 738,
      });
      edgeShaftWorld.players.push(edgeDiver);
      ingestPlayerInput(edgeShaftWorld, edgeDiver.id, makeInput(1, { moveX: inwardStick }));

      let bounces = 0;
      let minEdgeY = edgeDiver.y;
      for (let t = 0; t < 35; t++) {
        const res = stepSimulation(edgeShaftWorld, { quotaTracker: esQt, circuitBreaker: esCb });
        if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'lava_splash')) {
          bounces += 1;
        }
        minEdgeY = Math.min(minEdgeY, edgeDiver.y);
      }
      expect(bounces, `x=${shaftX} moveX=${inwardStick} should take 1 bounce`).toBe(1);
      expect(
        minEdgeY,
        `x=${shaftX} moveX=${inwardStick} should clear main deck`,
      ).toBeLessThanOrEqual(210);
    }

    // #95 Item 4: Sky Citadel 1p..6p spawns across ALL 6 fighters (including aubergoliath r=27)
    // AND MatchMachine.addPlayer have ZERO overlap with any prop/pillar across Ticks 0..3!
    const assertZeroPropOverlap = (w: WorldState, label: string) => {
      for (const p of w.players) {
        for (const pr of w.arena.props) {
          const overlapX = p.radius + pr.w * 0.5 - Math.abs(p.x - pr.x);
          const overlapY = p.radius + pr.h * 0.5 - Math.abs(p.y - pr.y);
          expect(
            overlapX > 0 && overlapY > 0,
            `${label}: ${p.id} (${p.fighterId}) overlapped ${pr.id} at (${p.x.toFixed(1)}, ${p.y.toFixed(1)})`,
          ).toBe(false);
        }
      }
    };

    for (const fighterId of FIGHTER_IDS) {
      for (let count = 1; count <= 6; count++) {
        const skySpawnWorld = createActiveStageWorld('sky_citadel');
        const ssQt = new ResourceQuotaTracker(0);
        const ssCb = new CircuitBreaker();
        for (let i = 0; i < count; i++) {
          skySpawnWorld.players.push(
            createPlayerState({ id: `sp_${i}`, name: `P${i}`, fighterId }),
          );
        }
        resetCombatantsOnStage(skySpawnWorld);
        assertZeroPropOverlap(skySpawnWorld, `reset ${count}p ${fighterId} tick0`);
        for (let tick = 1; tick <= 3; tick++) {
          stepSimulation(skySpawnWorld, { quotaTracker: ssQt, circuitBreaker: ssCb });
          assertZeroPropOverlap(skySpawnWorld, `reset ${count}p ${fighterId} tick${tick}`);
        }
      }

      // Also check MatchMachine.addPlayer in LOBBY_WARMUP (1..6 sequential joins)
      const mm = new MatchMachine({
        roomId: `sky_join_${fighterId}`,
        matchSeed: 5150,
        config: { mapId: 'sky_citadel', autoFillBots: false },
      });
      for (let i = 0; i < 6; i++) {
        mm.addPlayer({ id: `join_${i}`, name: `J${i}`, fighterId });
        assertZeroPropOverlap(mm.world, `addPlayer ${i + 1} ${fighterId} tick0`);
        for (let tick = 1; tick <= 3; tick++) {
          mm.tick();
          assertZeroPropOverlap(mm.world, `addPlayer ${i + 1} ${fighterId} tick${tick}`);
        }
      }
    }
  });

  it('runs Neon Arcade pinball bumpers, overhead rebound rails, and dynamic tilting seesaw', () => {
    const world = createActiveStageWorld('neon_arcade');
    const qt = new ResourceQuotaTracker(0);
    const cb = new CircuitBreaker();

    const bumper = world.arena.platforms.find((pl) => pl.id === 'arcade_bumper_left')!;
    const seesaw = world.arena.platforms.find((pl) => pl.id === 'arcade_seesaw')!;

    // 1. Pinball bumper pings fighter radially with boing SFX & sparks
    const pinball = createPlayerState({
      id: 'p1',
      name: 'Pinball',
      x: bumper.x + bumper.w * 0.5 + 10,
      y: bumper.y,
    });
    pinball.vx = -200;

    // 2. Fighter standing on right side of seesaw tilts it positively
    const balancer = createPlayerState({
      id: 'p2',
      name: 'Balancer',
      x: seesaw.x + 70,
      y: seesaw.y - seesaw.h * 0.5 - 22,
    });
    balancer.grounded = true;
    balancer.standingPlatformId = seesaw.id;
    world.players.push(pinball, balancer);

    const r1 = stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    expect(pinball.vx).toBeGreaterThan(500);
    expect(r1.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'boing')).toBe(true);
    expect(r1.snapshot.events.some((e) => e.k === 'fx' && e.preset === 'sparks')).toBe(true);

    for (let t = 0; t < 10; t++) {
      stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
    }
    expect(seesaw.tilt ?? 0).toBeGreaterThan(0.05);
  });

  it('spawns periodic dynamic stage items (<= 4 active) and executes all 6 item behaviors cleanly', () => {
    // 1. Periodic item spawner caps at STAGE_ITEM_MAX_ACTIVE = 4
    const spawnWorld = createActiveStageWorld('crownhold_keep', 8888);
    const sQt = new ResourceQuotaTracker(0);
    const sCb = new CircuitBreaker();
    for (let t = 0; t < Math.ceil(STAGE_ITEM_SPAWN_MAX_SEC * 5 * TICK_RATE); t++) {
      stepSimulation(spawnWorld, { quotaTracker: sQt, circuitBreaker: sCb });
      const activeItems = spawnWorld.entities.filter((e) => e.pickupKind !== undefined);
      expect(activeItems.length).toBeLessThanOrEqual(STAGE_ITEM_MAX_ACTIVE);
    }
    expect(spawnWorld.entities.filter((e) => e.pickupKind !== undefined).length).toBeGreaterThan(0);

    // 2. Test all 13 individual stage items & weapons
    for (const kind of MAP_PICKUP_KINDS) {
      const world = createActiveStageWorld('crownhold_keep');
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      const user = createPlayerState({ id: 'u', name: 'User', x: -310, y: 214 });
      const foe = createPlayerState({ id: 'f', name: 'Foe', x: -245, y: 214 });
      user.grounded = true;
      user.standingPlatformId = 'keep_court_left';
      foe.grounded = true;
      foe.standingPlatformId = 'keep_court_left';
      user.damagePct = 60;
      world.players.push(user, foe);

      // Place item right on user for pickup
      world.entities.push(createStageItemEntity(world, kind, user.x, user.y));
      stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });

      if (kind === 'peach_heal') {
        expect(user.damagePct).toBeCloseTo(60 - STAGE_ITEM_STATS.peach_heal.healPct, 3);
      } else if (kind === 'star_orb') {
        expect(user.starArmorTimer).toBeGreaterThan(4.5);
      } else if (kind === 'ult_core') {
        expect(user.heldItem).toBeNull();
        expect(user.ultimateCharge).toBeGreaterThanOrEqual(STAGE_ITEM_STATS.ult_core.ultChargeGain);
      } else {
        const wDef = getWeaponDef(kind);
        expect(user.heldItem).toBe(kind);
        expect(user.heldItemUses).toBe(wDef.uses);
        expect(user.heldItemMaxUses).toBe(wDef.uses);

        // Fire item using Attack button
        ingestPlayerInput(world, 'u', makeInput(1, { moveX: 1, attack: true }));
        for (let t = 0; t < 16; t++) {
          stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
        }
        if (kind === 'hammer' || kind === 'katana' || kind === 'greatsword') {
          expect(user.heldItemUses).toBe(wDef.uses - 1);
          expect(foe.damagePct).toBeGreaterThan(0);
        } else if (kind === 'bomb') {
          // Bomb either detonated on foe already or is ticking to detonate
          for (let t = 0; t < 70; t++) {
            stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
          }
          expect(foe.damagePct).toBeGreaterThan(0);
        } else if (
          kind === 'slime_blaster' ||
          kind === 'railgun' ||
          kind === 'frost_staff' ||
          kind === 'boomerang' ||
          kind === 'lightning_rod'
        ) {
          // Wait extra ticks for telegraphed beams / lightning strikes to fire and connect
          for (let t = 0; t < 18; t++) {
            stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
          }
          expect(foe.damagePct).toBeGreaterThan(0);
        } else if (kind === 'spring_mine') {
          const mine = world.entities.find((e) => e.projectileKind === 'spring_mine_trap');
          expect(mine).toBeDefined();
          // Wait for arming delay and step foe onto mine -> huge upward launch!
          for (let t = 0; t < 15; t++) {
            stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
          }
          foe.x = mine!.x;
          foe.y = mine!.y;
          stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
          expect(foe.vy).toBeLessThan(-400);
        }
      }
    }
  });

  it('recovers off-stage AI bots using inward steering, air jumps, and Up-Special, and keeps clampToSafePlatform out of terrain/void', () => {
    const world = createActiveStageWorld('sky_citadel');
    // Bot falling off outer left edge of far-left island (left = -1230, top = 196)
    const bot = createPlayerState({
      id: 'bot_rec',
      name: 'RecoverBot',
      fighterId: 'bramble',
      isBot: true,
      x: -1580,
      y: 340,
    });
    bot.vy = 220;
    bot.jumpsLeft = 1;
    world.players.push(bot);

    // Step 1: should steer right (+X) and burn air jump
    const in1 = computeBotInput(world, bot, world.botRng);
    expect(in1.moveX).toBeGreaterThan(0.5);
    expect(in1.jump).toBe(true);

    // Step 2: with 0 air jumps remaining, should fire Up-Special (moveY = -1, special = true)
    bot.jumpsLeft = 0;
    bot.prevJump = false;
    const in2 = computeBotInput(world, bot, world.botRng);
    expect(in2.moveX).toBeGreaterThan(0.5);
    expect(in2.moveY).toBeLessThan(-0.5);
    expect(in2.special).toBe(true);

    // Step 3 (P2 #3): with 0 air jumps & upSpecialUsed near outer blast zone -> emergency Air-Dodge recovery!
    bot.upSpecialUsed = true;
    bot.prevSpecial = false;
    bot.x = world.arena.blastZone.left + 120;
    bot.y = 340;
    const in3 = computeBotInput(world, bot, world.botRng);
    expect(in3.shield).toBe(true);

    // Step 4 (P2 #3): grounded bot raises defensive shield against approaching hostile projectile
    const shieldWorld = createActiveStageWorld('crownhold_keep');
    const guardBot = createPlayerState({
      id: 'guard_bot',
      name: 'GuardBot',
      isBot: true,
      x: -240,
      y: 214,
    });
    guardBot.grounded = true;
    guardBot.standingPlatformId = 'keep_court_left';
    shieldWorld.players.push(guardBot);
    shieldWorld.entities.push({
      id: 'eng_bolt_test',
      ownerModId: '__engine__',
      kind: 'volt_bolt',
      projectileKind: 'volt_bolt',
      ownerPlayerId: 'enemy_1',
      x: -310,
      y: 214,
      vx: 740,
      vy: 0,
      radius: 12,
      solid: false,
      bounciness: 0,
      color: '#FFE66D',
      emoji: '⚡',
      ttl: 1,
      tag: 'volt_bolt',
    });
    const shieldInput = computeBotInput(shieldWorld, guardBot, () => 0.1);
    expect(shieldInput.shield).toBe(true);

    // clampToSafePlatform never leaves a teleported player over an open chasm or far void
    const clampedVoid = clampToSafePlatform(world, -670, 950, 22);
    expect(clampedVoid.y).toBeLessThan(550);
    const clampedFar = clampToSafePlatform(world, 9999, 9999, 22);
    expect(clampedFar.x).toBeLessThan(world.arena.blastZone.right);
    expect(clampedFar.y).toBeLessThan(world.arena.blastZone.bottom);
    expect(
      world.arena.platforms.some(
        (pl) =>
          pl.state !== 'broken' &&
          pl.kind !== 'bumper' &&
          pl.kind !== 'spring' &&
          pl.kind !== 'breakable_wall' &&
          clampedFar.x >= pl.x - pl.w * 0.5 &&
          clampedFar.x <= pl.x + pl.w * 0.5 &&
          clampedFar.y + 22 <= pl.y - pl.h * 0.5 + 1,
      ),
    ).toBe(true);
  });

  it('supports live LOBBY_WARMUP stage switching and produces byte-identical seeded runs on all 4 stages', () => {
    const machine = new MatchMachine({
      roomId: 'r_stages',
      matchSeed: 12345,
      config: {
        totalRounds: 2,
        stocks: 2,
        autoFillBots: true,
        botFillCount: 2,
        pureDeckReplay: true,
      },
    });
    machine.addPlayer({ id: 'p1', name: 'Alice' });
    expect(machine.world.arena.mapId).toBe('crownhold_keep');

    machine.updateConfig({ mapId: 'magma_foundry' });
    expect(machine.world.arena.mapId).toBe('magma_foundry');
    expect(machine.world.arena.lavaY).toBe(LAVA_LOW_Y);

    machine.startMatch();
    for (let t = 0; t < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 5; t++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    for (const mapId of MAP_IDS) {
      const runOnce = (): string => {
        const m = new MatchMachine({
          roomId: `det_${mapId}`,
          matchSeed: 90909,
          config: {
            mapId,
            stocks: 2,
            totalRounds: 1,
            autoFillBots: true,
            botFillCount: 4,
            pureDeckReplay: true,
          },
        });
        m.addPlayer({ id: 'b1', name: 'Bot1', isBot: true });
        m.startMatch();
        const frames: string[] = [];
        for (let t = 0; t < 240; t++) {
          const res = m.tick();
          assertWorldFinite(m.world);
          if (t % 20 === 0) {
            frames.push(JSON.stringify(res.snapshot));
          }
        }
        return frames.join('\n');
      };
      expect(runOnce()).toBe(runOnce());
    }
  }, 15_000);

  it('populates playableBounds/worldBounds and keeps all 4 new Large/Grand/Colossal stages finite with safe non-overlapping spawns', () => {
    const newMaps: readonly MapId[] = [
      'emerald_canopy',
      'frostpeak_glacier',
      'sunken_abyss',
      'astral_colosseum',
    ];
    for (const mapId of newMaps) {
      const world = createActiveStageWorld(mapId);
      const catalog = getMapCatalogEntry(mapId);
      expect(world.arena.playableBounds).toEqual(catalog.playableBounds);
      expect(world.arena.worldBounds).toEqual(catalog.worldBounds);
      expect(world.arena.spawnCorridorHalfWidth).toBe(catalog.spawnCorridorHalfWidth);

      for (let i = 0; i < 6; i++) {
        world.players.push(createPlayerState({ id: `p${i + 1}`, name: `P${i + 1}`, isBot: true }));
      }
      resetCombatantsOnStage(world);

      // Zero initial overlap with solid pillars/crates/barrels
      for (const p of world.players) {
        expect(p.grounded).toBe(true);
        for (const prop of world.arena.props) {
          const dist = Math.hypot(p.x - prop.x, p.y - prop.y);
          expect(dist).toBeGreaterThanOrEqual(p.radius * 0.8);
        }
      }

      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      for (let t = 0; t < 120; t++) {
        const res = stepSimulation(world, { quotaTracker: qt, circuitBreaker: cb });
        assertWorldFinite(world);
        if (t === 0 || t === 119) {
          expect(ServerSnapshotSchema.safeParse(res.snapshot).success).toBe(true);
          expect(res.snapshot.arena.playableBounds).toEqual(catalog.playableBounds);
          expect(res.snapshot.arena.worldBounds).toEqual(catalog.worldBounds);
        }
      }
    }
  });

  it('executes runtime stage gimmicks across all 4 new Grand/Colossal maps (Emerald Canopy, Frostpeak Glacier, Sunken Abyss, Astral Colosseum)', () => {
    const qt = new ResourceQuotaTracker(0);
    const cb = new CircuitBreaker();

    // 1. Emerald Canopy: break canopy_heart_bridge destructible floor & launch off mushroom spring
    const canopy = createActiveStageWorld('emerald_canopy');
    const heartBridge = canopy.arena.platforms.find((pl) => pl.id === 'canopy_heart_bridge')!;
    expect(heartBridge).toBeDefined();
    expect(heartBridge.destructible).toBe(true);
    const dmgRes = damageDestructiblePlatform(
      canopy,
      heartBridge,
      500,
      heartBridge.x,
      heartBridge.y,
    );
    expect(dmgRes.broken).toBe(true);
    expect(heartBridge.state).toBe('broken');

    const canopySpring = canopy.arena.platforms.find((pl) => pl.kind === 'spring')!;
    const jumper = createPlayerState({
      id: 'canopy_p1',
      name: 'Jumper',
      x: canopySpring.x,
      y: canopySpring.y - 42,
    });
    jumper.vy = 180;
    jumper.jumpsLeft = 0;
    jumper.upSpecialUsed = true;
    canopy.players.push(jumper);
    let canopyBoing = false;
    for (let t = 0; t < 8; t++) {
      const res = stepSimulation(canopy, { quotaTracker: qt, circuitBreaker: cb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'boing')) {
        canopyBoing = true;
      }
    }
    expect(canopyBoing).toBe(true);
    expect(jumper.vy).toBeLessThan(-350);
    expect(jumper.upSpecialUsed).toBe(false);

    // 2. Frostpeak Glacier: break glass skylight floor, opposing conveyors carry fighter, moving elevator moves rider
    const glacier = createActiveStageWorld('frostpeak_glacier');
    const glassFloor = glacier.arena.platforms.find((pl) => pl.kind === 'breakable_floor')!;
    expect(glassFloor).toBeDefined();
    expect(
      damageDestructiblePlatform(glacier, glassFloor, 500, glassFloor.x, glassFloor.y).broken,
    ).toBe(true);

    const conveyor = glacier.arena.platforms.find(
      (pl) => pl.kind === 'conveyor' && pl.conveyorSpeed,
    )!;
    expect(conveyor).toBeDefined();
    const slider = createPlayerState({
      id: 'glacier_slider',
      name: 'Slider',
      x: conveyor.x,
      y: conveyor.y - conveyor.h * 0.5 - 24,
    });
    slider.grounded = true;
    slider.standingPlatformId = conveyor.id;
    const startSliderX = slider.x;

    const lift = glacier.arena.platforms.find((pl) => pl.kind === 'moving')!;
    expect(lift).toBeDefined();
    const rider = createPlayerState({
      id: 'glacier_rider',
      name: 'Rider',
      x: lift.x,
      y: lift.y - lift.h * 0.5 - 24,
    });
    rider.grounded = true;
    rider.standingPlatformId = lift.id;
    const startLiftPos = { x: lift.x, y: lift.y };
    glacier.players.push(slider, rider);

    for (let t = 0; t < 20; t++) {
      stepSimulation(glacier, { quotaTracker: qt, circuitBreaker: cb });
    }
    expect(Math.sign(slider.x - startSliderX)).toBe(Math.sign(conveyor.conveyorSpeed!));
    expect(Math.hypot(lift.x - startLiftPos.x, lift.y - startLiftPos.y)).toBeGreaterThan(2);

    // 3. Sunken Abyss: heavy 1180 underwater gravity & breakable crystal walls
    const abyss = createActiveStageWorld('sunken_abyss');
    expect(abyss.arena.gravityY).toBe(1180);
    const crystalWall = abyss.arena.platforms.find((pl) => pl.kind === 'breakable_wall')!;
    expect(crystalWall).toBeDefined();
    expect(
      damageDestructiblePlatform(abyss, crystalWall, 500, crystalWall.x, crystalWall.y).broken,
    ).toBe(true);

    // 4. Astral Colosseum: moving celestial platforms & rebounding bumpers
    const astral = createActiveStageWorld('astral_colosseum');
    const astralWing = astral.arena.platforms.find((pl) => pl.kind === 'moving')!;
    const astralBumper = astral.arena.platforms.find((pl) => pl.kind === 'bumper')!;
    expect(astralWing).toBeDefined();
    expect(astralBumper).toBeDefined();
    const wingStartX = astralWing.x;
    const wingStartY = astralWing.y;
    const bumped = createPlayerState({
      id: 'astral_bump',
      name: 'Bumped',
      x: astralBumper.x - astralBumper.w * 0.5 - 12,
      y: astralBumper.y,
    });
    bumped.vx = 480;
    astral.players.push(bumped);
    let sawBumperBoing = false;
    for (let t = 0; t < 15; t++) {
      const res = stepSimulation(astral, { quotaTracker: qt, circuitBreaker: cb });
      if (res.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'boing')) {
        sawBumperBoing = true;
      }
    }
    expect(Math.hypot(astralWing.x - wingStartX, astralWing.y - wingStartY)).toBeGreaterThan(2);
    expect(sawBumperBoing).toBe(true);
    expect(bumped.vx).toBeLessThan(0);
  });
});
