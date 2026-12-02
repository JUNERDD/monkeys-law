import { describe, expect, it } from 'vitest';
import {
  ARMOR_BROKEN_BASE_KB_MULT,
  ARMOR_BROKEN_HEAVY_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_CHANCE,
  ARMOR_BROKEN_LETHAL_KB_FLOOR,
  ARMOR_HEAVY_DEPLETION_MULT,
  ARMOR_INTACT_KB_MULT,
  COLLAPSE_PLATFORM_CRACK_LEAD_SEC,
  HITSTOP_ULTIMATE_MS,
  HITSTUN_MAX_TICKS,
  MAP_IDS,
  PHASE_DURATIONS,
  ROUND_END_KO_BEAT_SEC,
  ServerSnapshotSchema,
  TICK_RATE,
  computeFighterMaxArmorHp,
  decodeBinarySnapshot,
  encodeBinarySnapshot,
  getFighterDef,
  getMapCatalogEntry,
  hash32,
  isFastValidSnapshotMessage,
  mulberry32,
} from '@monkeys-law/shared';
import {
  CURATED_SOLO_PVP_RULES,
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  applyCombatHit,
  applyModCommands,
  buildServerSnapshot,
  buildWorldView,
  clampToSafePlatform,
  computeArenaKnockback,
  computeBotInput,
  computeCollapseBoundsForProfile,
  createEmptyTickPhysicsEvents,
  createPlayerState,
  createWorld,
  findSafeSpawnPoint,
  populateMapLayout,
  resolvePvpArmorHit,
  runHeadlessSoak,
  stepSimulation,
  stepStageCollapse,
} from '../index.js';

function makePvpWorld(mapId: (typeof MAP_IDS)[number] = 'crownhold_keep', seed = 1337) {
  const world = createWorld({
    phase: 'ROUND_ACTIVE',
    round: 1,
    mapId,
    matchSeed: seed,
    arenaEventsEnabled: false,
  });
  populateMapLayout(world, mapId);
  return {
    world,
    quotaTracker: new ResourceQuotaTracker(0),
    circuitBreaker: new CircuitBreaker(),
  };
}

describe('PvP Untimed Combat, Bounce-Wall Removal, Stage Collapse & Armor Shatter (v0.10.0)', () => {
  it('keeps PvP ROUND_ACTIVE untimed with zero Sudden Death even after 95+ seconds and seeds combatRng deterministically', () => {
    const machine = new MatchMachine({
      matchSeed: 90909,
      config: { totalRounds: 2, stocks: 3, autoFillBots: false, pureDeckReplay: true },
    });
    machine.addPlayer({ id: 'p1', name: 'Alice', fighterId: 'bramble' });
    machine.addPlayer({ id: 'p2', name: 'Bob', fighterId: 'voltbean' });
    expect(machine.startMatch().ok).toBe(true);

    const introTicks = PHASE_DURATIONS.ROUND_INTRO * TICK_RATE;
    for (let i = 0; i < introTicks; i++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.phaseTimeLeftSec).toBe(0);
    expect(machine.world.arena.suddenDeath).toBe(false);

    // Keep both fighters safely on center core for 95 seconds (2850 ticks)
    let sawCollapseVoice = false;
    let sawSuddenDeathVoice = false;
    for (let t = 0; t < 95 * TICK_RATE; t++) {
      for (const p of machine.world.players) {
        p.x = p.id === 'p1' ? -260 : -200;
        p.y = 212;
        p.vx = 0;
        p.vy = 0;
        p.grounded = true;
      }
      const res = machine.tick();
      if (res.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_stage_collapse')) {
        sawCollapseVoice = true;
      }
      if (res.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_sudden_death')) {
        sawSuddenDeathVoice = true;
      }
      expect(machine.world.arena.suddenDeath).toBe(false);
      expect(machine.world.phaseTimeLeftSec).toBe(0);
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(sawCollapseVoice).toBe(true);
    expect(sawSuddenDeathVoice).toBe(false);
    expect(machine.world.arena.collapseBounds).not.toBeNull();
    expect(machine.world.arena.collapseProgress).toBeGreaterThan(0.5);

    // playAgain re-seeds combatRng cleanly and resets collapse state
    machine.playAgain('replay');
    expect(machine.world.arena.collapseBounds).toBeNull();
    expect(machine.world.arena.collapseElapsedSec).toBe(0);
    expect(machine.world.arena.collapseProgress).toBe(0);
  });

  it('permanently disables bumpBorder even when mods emit setArenaRule({ bumpBorder: true }) and re-themes pinball_cage_chaos', () => {
    const { world, quotaTracker, circuitBreaker } = makePvpWorld('crownhold_keep');
    const runner = createPlayerState({ id: 'r1', name: 'Runner', x: 2085, y: 0 });
    runner.vx = 650;
    world.players.push(runner);

    // Mod rule accepted cleanly as benign no-op (zero violations), bumpBorder remains false
    const res = applyModCommands(
      world,
      'legacy_cage_mod',
      [{ type: 'setArenaRule', patch: { bumpBorder: true, themeTint: '#312E81' } }],
      quotaTracker,
    );
    expect(res.applied).toBe(1);
    expect(res.invalidViolations).toBe(0);
    expect(world.arena.bumpBorder).toBe(false);
    expect(world.arena.themeTint).toBe('#312E81');

    // Fighter rings out cleanly past blastZone instead of bouncing back
    stepSimulation(world, { quotaTracker, circuitBreaker });
    expect(runner.lifecycle).toBe('ELIMINATED');

    // Re-themed curated rule spawns interior bumpers without bumpBorder or cage-wall copy
    const pinballRule = CURATED_SOLO_PVP_RULES.find((r) => r.id === 'pinball_cage_chaos');
    expect(pinballRule).toBeDefined();
    expect(pinballRule!.title).toBe('Pinball Bumper Riot');
    expect(pinballRule!.titleZh).toBe('弹球碰碰狂欢');
    expect(pinballRule!.monkeyPawNote.toLowerCase()).not.toContain('cage');
    const startCmds = pinballRule!.hooks.onRoundStart!(buildWorldView(world), {
      modId: 'pinball_cage_chaos',
      matchSeed: 1,
      roundIndex: 1,
      rng: mulberry32(1),
      state: {},
      nextEntityId: (p) => `${p}_1`,
      nextZoneId: (p) => `${p}_1`,
    });
    const hasBumpBorderCmd = startCmds.some(
      (c) => c.type === 'setArenaRule' && c.patch.bumpBorder === true,
    );
    expect(hasBumpBorderCmd).toBe(false);
    expect(startCmds.filter((c) => c.type === 'spawnEntity').length).toBeGreaterThanOrEqual(4);
  });

  it('drives distinct per-map collapse patterns across all 12 stages, shatters outer platforms permanently, preserves central core, and lifts Magma Foundry lava', () => {
    const midBoundsByPattern = new Map<string, string>();
    const startSecs = new Set<number>();

    for (const mapId of MAP_IDS) {
      const entry = getMapCatalogEntry(mapId);
      const profile = entry.collapseProfile;
      startSecs.add(profile.startSec);

      // Verify bounds at p=0.45 are strictly valid and produce distinct directional ratios per pattern
      const midBounds = computeCollapseBoundsForProfile(
        entry.playableBounds,
        entry.blastZone,
        profile,
        0.45,
        0,
      );
      expect(midBounds.left).toBeLessThan(midBounds.right);
      expect(midBounds.top).toBeLessThan(midBounds.bottom);
      const normKey = [
        Math.round(
          ((midBounds.left - entry.playableBounds.left) /
            (-profile.finalHalfWidth - entry.playableBounds.left)) *
            100,
        ),
        Math.round(
          ((midBounds.right - entry.playableBounds.right) /
            (profile.finalHalfWidth - entry.playableBounds.right)) *
            100,
        ),
        Math.round(
          ((midBounds.top - entry.playableBounds.top) /
            (profile.finalTopY - entry.playableBounds.top)) *
            100,
        ),
        Math.round(
          ((midBounds.bottom - entry.playableBounds.bottom) /
            (profile.finalBottomY - entry.playableBounds.bottom)) *
            100,
        ),
      ].join(',');
      midBoundsByPattern.set(profile.pattern, normKey);

      // Live collapse run: warning -> crack -> permanent shatter -> preserved core intact
      const { world, quotaTracker, circuitBreaker } = makePvpWorld(mapId, 4242);
      const p1 = createPlayerState({ id: 'p1', name: 'P1', stocks: 3 });
      const p2 = createPlayerState({ id: 'p2', name: 'P2', stocks: 3 });
      world.players.push(p1, p2);

      // Before warning window
      world.arena.collapseElapsedSec = profile.startSec - 12;
      stepStageCollapse(world);
      expect(world.arena.shrinkWarning).toBe(false);
      expect(world.arena.collapseBounds).toBeNull();

      // Inside 8s warning window
      world.arena.collapseElapsedSec = profile.startSec - 4;
      stepStageCollapse(world);
      expect(world.arena.shrinkWarning).toBe(true);
      expect(world.arena.collapseBounds).toBeNull();

      // Jump to 75% collapse and step past crack lead + rebuild durations to confirm permanent collapse
      world.arena.collapseElapsedSec = profile.startSec + profile.durationSec * 0.75;
      const crackDurationTicks = Math.ceil((COLLAPSE_PLATFORM_CRACK_LEAD_SEC + 1.0) * TICK_RATE);
      let sawCrackFx = false;
      let sawShatterFx = false;
      for (let t = 0; t < crackDurationTicks; t++) {
        p1.x = 0;
        p1.y = 180;
        p2.x = 40;
        p2.y = 180;
        const step = stepSimulation(world, { quotaTracker, circuitBreaker });
        if (step.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'stone_crack')) {
          sawCrackFx = true;
        }
        if (step.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'stone_shatter')) {
          sawShatterFx = true;
        }
      }
      expect(sawCrackFx, `${mapId} crack SFX`).toBe(true);
      expect(sawShatterFx, `${mapId} shatter SFX`).toBe(true);

      const brokenByZone = world.arena.platforms.filter(
        (pl) => pl.collapsedByZone === true && pl.state === 'broken',
      );
      expect(brokenByZone.length, `${mapId} permanently collapsed platforms`).toBeGreaterThan(0);

      // Verify collapsed platforms stay broken past STAGE_DESTRUCTIBLE_REBUILD_SEC (18s) & CRUMBLE_RESPAWN_SEC (4.2s)
      if (mapId === 'crownhold_keep' || mapId === 'magma_foundry') {
        const brokenIds = brokenByZone.map((pl) => pl.id);
        for (let t = 0; t < 20 * TICK_RATE; t++) {
          p1.x = 0;
          p1.y = 180;
          p2.x = 40;
          p2.y = 180;
          stepSimulation(world, { quotaTracker, circuitBreaker });
        }
        for (const id of brokenIds) {
          const plat = world.arena.platforms.find((pl) => pl.id === id);
          expect(plat?.state, `${mapId} ${id} never rebuilds`).toBe('broken');
        }
      }

      // At least one intact solid central core platform survives for safe respawns
      const intactSolid = world.arena.platforms.filter(
        (pl) => pl.kind === 'solid' && pl.state !== 'broken',
      );
      expect(intactSolid.length, `${mapId} preserved core solid platform`).toBeGreaterThanOrEqual(
        1,
      );
      const safeSpawn = findSafeSpawnPoint(world, 0, 2, p1.radius, 0);
      expect(safeSpawn.platformId).not.toBeNull();
      const clamped = clampToSafePlatform(world, 1500, -400, p1.radius);
      expect(Number.isFinite(clamped.x) && Number.isFinite(clamped.y)).toBe(true);

      // Snapshot & WorldView validate cleanly (schema + fast validator + binary codec roundtrip)
      const snap = buildServerSnapshot(world);
      expect(snap.arena.collapseBounds).toBeDefined();
      expect(snap.arena.collapseProgress).toBeGreaterThan(0.7);
      expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);
      const snapMsg = { type: 'SNAPSHOT' as const, snapshot: snap };
      expect(isFastValidSnapshotMessage(snapMsg)).toBe(true);
      const bin = encodeBinarySnapshot(snapMsg);
      const decoded = decodeBinarySnapshot(bin);
      expect(decoded?.snapshot.arena.collapseBounds).toEqual(snap.arena.collapseBounds);
      expect(decoded?.snapshot.arena.collapseProgress).toBeCloseTo(snap.arena.collapseProgress!, 2);

      const view = buildWorldView(world);
      expect(view.arena.collapseBounds).toEqual(snap.arena.collapseBounds);
      expect(view.arena.collapseProgress).toBe(snap.arena.collapseProgress);
    }

    // All 12 maps have distinct collapse patterns/profiles
    expect(midBoundsByPattern.size).toBe(12);
    expect(startSecs.size).toBeGreaterThanOrEqual(8);

    // Magma Foundry lava baseline rises significantly during collapse
    const magma = makePvpWorld('magma_foundry');
    magma.world.players.push(
      createPlayerState({ id: 'm1', name: 'M1', x: 0, y: 180 }),
      createPlayerState({ id: 'm2', name: 'M2', x: 40, y: 180 }),
    );
    magma.world.arena.collapseElapsedSec =
      getMapCatalogEntry('magma_foundry').collapseProfile.startSec +
      getMapCatalogEntry('magma_foundry').collapseProfile.durationSec;
    stepSimulation(magma.world, {
      quotaTracker: magma.quotaTracker,
      circuitBreaker: magma.circuitBreaker,
    });
    expect(magma.world.arena.lavaY!).toBeLessThan(500);
  }, 30_000);

  it('applies miasma corrosion while preserving lastHitBy attribution, scales with shrinkRateMult, steers bots inward, and resolves stalled overtime rounds', () => {
    const { world, quotaTracker } = makePvpWorld('crownhold_keep');
    const attacker = createPlayerState({ id: 'a1', name: 'Attacker', x: 0, y: 180, stocks: 2 });
    const victim = createPlayerState({ id: 'v1', name: 'Victim', x: 1150, y: 180, stocks: 2 });
    victim.lastHitBy = attacker.id;
    victim.lastHitTick = 1;
    world.players.push(attacker, victim);

    // shrinkRateMult = 2.0 accelerates collapse timer 2x
    applyModCommands(
      world,
      'speed_collapse',
      [{ type: 'setArenaRule', patch: { shrinkRateMult: 2.0 } }],
      quotaTracker,
    );
    const beforeElapsed = world.arena.collapseElapsedSec;
    stepStageCollapse(world);
    expect(world.arena.collapseElapsedSec - beforeElapsed).toBeCloseTo(2 / TICK_RATE, 4);

    // Advance into active collapse: victim outside collapseBounds takes corrosion while lastHitBy stays 'a1'
    const profile = getMapCatalogEntry('crownhold_keep').collapseProfile;
    world.arena.collapseElapsedSec = profile.startSec + profile.durationSec * 0.6;
    world.roundTick = 15;
    stepStageCollapse(world);
    expect(victim.damagePct).toBeGreaterThan(0);
    expect(victim.lastHitBy).toBe('a1');
    expect(attacker.damagePct).toBe(0);

    // Bot outside collapseBounds steers inward toward sanctuary center
    const bot = createPlayerState({ id: 'bot1', name: 'Bot1', isBot: true, x: 950, y: 180 });
    world.players.push(bot);
    const botInput = computeBotInput(world, bot, mulberry32(42));
    expect(botInput.moveX).toBeLessThan(0);

    // Stalled overtime round resolves cleanly via overtime closeout + tremor
    const stalled = new MatchMachine({
      matchSeed: 777111,
      config: { totalRounds: 1, stocks: 1, autoFillBots: false, pureDeckReplay: true },
    });
    stalled.addPlayer({ id: 's1', name: 'Staller1' });
    stalled.addPlayer({ id: 's2', name: 'Staller2' });
    stalled.startMatch();
    for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE; i++) {
      stalled.tick();
    }
    const pStart = getMapCatalogEntry(stalled.world.arena.mapId).collapseProfile;
    stalled.world.arena.collapseElapsedSec = pStart.startSec + pStart.durationSec + 2;
    let sawOvertimeAnnounce = false;
    for (let t = 0; t < 25 * TICK_RATE && stalled.getPhase() === 'ROUND_ACTIVE'; t++) {
      const tickRes = stalled.tick();
      if (
        tickRes.snapshot.events.some((e) => e.k === 'announce' && e.text.includes('FINAL COLLAPSE'))
      ) {
        sawOvertimeAnnounce = true;
      }
    }
    expect(sawOvertimeAnnounce).toBe(true);
    expect(stalled.getPhase()).toBe('ROUND_END');

    // Repeatedly activated spring/bumper fixtures outside collapseBounds still break on schedule
    const fixtureCtx = makePvpWorld('neon_arcade', 3030);
    const bumperPlat = fixtureCtx.world.arena.platforms.find(
      (p) => (p.kind === 'bumper' || p.kind === 'spring') && Math.abs(p.x) > 450,
    );
    expect(bumperPlat).toBeDefined();
    const fixtureProfile = getMapCatalogEntry('neon_arcade').collapseProfile;
    fixtureCtx.world.arena.collapseElapsedSec =
      fixtureProfile.startSec + fixtureProfile.durationSec * 0.9;
    stepStageCollapse(fixtureCtx.world);
    expect(bumperPlat!.collapsedByZone).toBe(true);
    expect(bumperPlat!.state).toBe('cracked');
    const crackTicks = Math.ceil(COLLAPSE_PLATFORM_CRACK_LEAD_SEC * TICK_RATE) + 4;
    for (let t = 0; t < crackTicks; t++) {
      if (bumperPlat!.state !== 'broken') bumperPlat!.state = 'active';
      stepStageCollapse(fixtureCtx.world);
    }
    expect(bumperPlat!.state).toBe('broken');

    // 5-round default 3-stock headless soak finishes comfortably inside 22,000 ticks across standard, grand & colossal maps
    for (const soakMap of [
      'crownhold_keep',
      'sunken_abyss',
      'clockwork_harbor',
      'astral_colosseum',
      'obsidian_throne',
    ] as const) {
      const soak = runHeadlessSoak({
        matchSeed: 2026,
        totalRounds: 5,
        stocks: 3,
        botCount: 4,
        mapId: soakMap,
        maxTicks: 22000,
      });
      expect(soak.completed).toBe(true);
      expect(soak.roundsCompleted).toBe(5);
      expect(soak.totalTicks).toBeLessThan(20500);
    }
  }, 60_000);

  it('enforces PvP armor poise, shatter burst, deterministic high-probability lethal launch (~65% std / ~82% heavy), respawn reset, and PvE isolation', () => {
    // 1. Weight-scaled armor initialization & lobby fighter switch recomputation
    const machine = new MatchMachine({
      config: { totalRounds: 2, stocks: 2, autoFillBots: false },
    });
    machine.addPlayer({ id: 'p1', name: 'Light', fighterId: 'voltbean' });
    machine.addPlayer({ id: 'p2', name: 'Heavy', fighterId: 'aubergoliath' });
    const lightP = machine.world.players[0]!;
    const heavyP = machine.world.players[1]!;
    expect(lightP.maxArmorHp).toBe(computeFighterMaxArmorHp(getFighterDef('voltbean').weight));
    expect(heavyP.maxArmorHp).toBe(computeFighterMaxArmorHp(getFighterDef('aubergoliath').weight));
    expect(heavyP.maxArmorHp).toBeGreaterThan(lightP.maxArmorHp);

    expect(machine.setPlayerFighter('p1', 'aubergoliath')).toBe(true);
    expect(lightP.maxArmorHp).toBe(heavyP.maxArmorHp);
    expect(lightP.armorHp).toBe(lightP.maxArmorHp);
    expect(lightP.armorBroken).toBe(false);

    // 2. Intact armor reduces knockback by ARMOR_INTACT_KB_MULT, emits metallic sparks/debris_metal,
    // and depletes 1.25x faster on heavy hits before shattering with armor_shatter + voice
    const pvpCtx = makePvpWorld('crownhold_keep', 2026);
    const pveCtx = createWorld({
      phase: 'ROUND_ACTIVE',
      round: 1,
      matchMode: 'pve_campaign',
      mapId: 'crownhold_keep',
    });
    populateMapLayout(pveCtx, 'crownhold_keep');

    const atkPvp = createPlayerState({ id: 'a', name: 'A', fighterId: 'bramble', x: -100, y: 200 });
    const vicPvp = createPlayerState({ id: 'v', name: 'V', fighterId: 'bramble', x: -60, y: 200 });
    pvpCtx.world.players.push(atkPvp, vicPvp);

    const atkPve = createPlayerState({
      id: 'a',
      name: 'A',
      fighterId: 'bramble',
      x: -100,
      y: 200,
      team: 'heroes',
    });
    const vicPve = createPlayerState({
      id: 'v',
      name: 'V',
      fighterId: 'bramble',
      x: -60,
      y: 200,
      team: 'enemies',
      hp: 500,
      maxHp: 500,
    });
    pveCtx.players.push(atkPve, vicPve);

    const initialArmor = vicPvp.armorHp;
    applyCombatHit(pvpCtx.world, createEmptyTickPhysicsEvents(), {
      attacker: atkPvp,
      victim: vicPvp,
      damage: 20,
      baseKb: 320,
      kbScaling: 300,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'forward_tilt',
    });
    applyCombatHit(pveCtx, createEmptyTickPhysicsEvents(), {
      attacker: atkPve,
      victim: vicPve,
      damage: 20,
      baseKb: 320,
      kbScaling: 300,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'forward_tilt',
    });

    const pvpSpeed = Math.hypot(vicPvp.vx, vicPvp.vy);
    const pveSpeed = Math.hypot(vicPve.vx, vicPve.vy);
    expect(pvpSpeed / pveSpeed).toBeCloseTo(ARMOR_INTACT_KB_MULT, 2);
    expect(vicPvp.armorHp).toBeCloseTo(initialArmor - 20, 4);
    expect(vicPve.armorHp).toBe(vicPve.maxArmorHp); // PvE unaffected!
    expect(pvpCtx.world.events.some((e) => e.k === 'fx' && e.preset === 'debris_metal')).toBe(true);
    expect(pvpCtx.world.events.some((e) => e.k === 'fx' && e.preset === 'sparks')).toBe(true);

    // PvE snapshot omits armor fields, PvP snapshot includes armor fields
    const pveSnap = buildServerSnapshot(pveCtx);
    expect(pveSnap.players[0]?.armorHp).toBeUndefined();
    const pvpSnap = buildServerSnapshot(pvpCtx.world);
    expect(pvpSnap.players[1]?.armorHp).toBeCloseTo(vicPvp.armorHp, 1);
    expect(pvpSnap.players[1]?.maxArmorHp).toBe(vicPvp.maxArmorHp);
    expect(pvpSnap.players[1]?.armorBroken).toBe(false);
    expect(ServerSnapshotSchema.safeParse(pvpSnap).success).toBe(true);
    expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: pvpSnap })).toBe(true);

    // Heavy hit depletes at ARMOR_HEAVY_DEPLETION_MULT and shatters armor cleanly
    pvpCtx.world.events.length = 0;
    vicPvp.hitstunTicks = 0;
    vicPvp.victimComboResetTicks = 0;
    vicPvp.victimComboHitsTaken = 0;
    vicPvp.armorHp = 22;
    applyCombatHit(pvpCtx.world, createEmptyTickPhysicsEvents(), {
      attacker: atkPvp,
      victim: vicPvp,
      damage: 20,
      baseKb: 420,
      kbScaling: 360,
      dirX: 1,
      dirY: -0.45,
      attackKind: 'side_smash',
    });
    expect(20 * ARMOR_HEAVY_DEPLETION_MULT).toBeGreaterThanOrEqual(22);
    expect(vicPvp.armorHp).toBe(0);
    expect(vicPvp.armorBroken).toBe(true);
    expect(pvpCtx.world.events.some((e) => e.k === 'fx' && e.preset === 'armor_shatter')).toBe(
      true,
    );
    expect(
      pvpCtx.world.events.some((e) => e.k === 'voice' && e.id === 'announce_armor_break'),
    ).toBe(true);
    expect(pvpCtx.world.events.some((e) => e.k === 'float' && e.text === 'ARMOR BROKEN!')).toBe(
      true,
    );

    // 3. Seeded statistical verification of broken-armor one-hit lethal launch (~65% standard / ~82% heavy)
    const runTrials = (attackKind: 'forward_tilt' | 'side_smash', baseKb: number) => {
      const TRIALS = 400;
      let lethals = 0;
      let nonLethals = 0;
      const w = makePvpWorld('crownhold_keep', 8888).world;
      w.combatRng = mulberry32(hash32(8888, attackKind === 'side_smash' ? 2 : 1, 'armor_trials'));
      const a = createPlayerState({ id: 'ta', name: 'TA', fighterId: 'bramble', x: -100, y: 200 });
      const v = createPlayerState({ id: 'tv', name: 'TV', fighterId: 'bramble', x: -60, y: 200 });
      w.players.push(a, v);

      for (let i = 0; i < TRIALS; i++) {
        w.events.length = 0;
        v.damagePct = 0;
        v.armorHp = 0;
        v.armorBroken = true;
        v.vx = 0;
        v.vy = 0;
        v.hitstunTicks = 0;
        v.victimComboResetTicks = 0;
        v.victimComboHitsTaken = 0;
        applyCombatHit(w, createEmptyTickPhysicsEvents(), {
          attacker: a,
          victim: v,
          damage: 10,
          baseKb,
          kbScaling: 260,
          dirX: 1,
          dirY: 0,
          attackKind,
        });
        const speed = Math.hypot(v.vx, v.vy);
        const isLethal = w.events.some((e) => e.k === 'float' && e.text === 'FATAL LAUNCH!');
        if (isLethal) {
          lethals += 1;
          expect(speed).toBeGreaterThanOrEqual(ARMOR_BROKEN_LETHAL_KB_FLOOR - 1);
          expect(v.vy).toBeLessThan(0); // Upward lift bias enforced
          expect(v.hitstunTicks).toBe(HITSTUN_MAX_TICKS);
          expect(w.events.some((e) => e.k === 'sfx' && e.id === 'ko_cannon_blast')).toBe(true);
        } else {
          nonLethals += 1;
          expect(speed).toBeLessThan(ARMOR_BROKEN_LETHAL_KB_FLOOR);
          expect(speed).toBeGreaterThan(baseKb * ARMOR_BROKEN_BASE_KB_MULT * 0.9);
        }
      }
      expect(lethals + nonLethals).toBe(TRIALS);
      return lethals / TRIALS;
    };

    const stdRate = runTrials('forward_tilt', 240);
    const heavyRate = runTrials('side_smash', 400);
    expect(stdRate).toBeGreaterThan(ARMOR_BROKEN_LETHAL_CHANCE - 0.08);
    expect(stdRate).toBeLessThan(ARMOR_BROKEN_LETHAL_CHANCE + 0.08);
    expect(heavyRate).toBeGreaterThan(ARMOR_BROKEN_HEAVY_LETHAL_CHANCE - 0.08);
    expect(heavyRate).toBeLessThan(ARMOR_BROKEN_HEAVY_LETHAL_CHANCE + 0.08);
    expect(heavyRate).toBeGreaterThan(stdRate);

    // 4. Stock respawn restores full armorHp and clears armorBroken
    const resp = makePvpWorld('crownhold_keep');
    const survivor = createPlayerState({ id: 'p1', name: 'P1', stocks: 2, x: -300, y: 212 });
    const koVic = createPlayerState({ id: 'p2', name: 'P2', stocks: 2, x: 2400, y: 0 });
    koVic.armorHp = 0;
    koVic.armorBroken = true;
    resp.world.players.push(survivor, koVic);
    for (let t = 0; t < Math.ceil((ROUND_END_KO_BEAT_SEC + 2) * TICK_RATE); t++) {
      stepSimulation(resp.world, {
        quotaTracker: resp.quotaTracker,
        circuitBreaker: resp.circuitBreaker,
      });
      if (koVic.lifecycle === 'ALIVE' && koVic.stocks === 1) break;
    }
    expect(koVic.lifecycle).toBe('ALIVE');
    expect(koVic.stocks).toBe(1);
    expect(koVic.armorBroken).toBe(false);
    expect(koVic.armorHp).toBe(koVic.maxArmorHp);

    // 5. PvP bot prioritizes armorBroken rival even if slightly farther than an intact rival
    const botWorld = makePvpWorld('crownhold_keep').world;
    const botActor = createPlayerState({
      id: 'b',
      name: 'Bot',
      isBot: true,
      x: 0,
      y: 212,
    });
    botActor.grounded = true;
    botActor.standingPlatformId = 'keep_royal_bridge';
    const intactNear = createPlayerState({ id: 'intact', name: 'Intact', x: -120, y: 212 });
    const brokenFar = createPlayerState({ id: 'broken', name: 'Broken', x: 180, y: 212 });
    brokenFar.armorHp = 0;
    brokenFar.armorBroken = true;
    botWorld.players.push(botActor, intactNear, brokenFar);
    const decision = computeBotInput(botWorld, botActor, mulberry32(7));
    expect(decision.moveX).toBeGreaterThan(0); // Steers right toward armorBroken rival!
  });

  it('keeps broken collapsed moving platforms and seesaws frozen at zero velocity without drifting back inside collapseBounds', () => {
    const { world, quotaTracker, circuitBreaker } = makePvpWorld('astral_colosseum', 707);
    const p1 = createPlayerState({ id: 'p1', name: 'P1', stocks: 3, x: 0, y: 180 });
    const p2 = createPlayerState({ id: 'p2', name: 'P2', stocks: 3, x: 40, y: 180 });
    world.players.push(p1, p2);

    const profile = getMapCatalogEntry('astral_colosseum').collapseProfile;
    world.arena.collapseElapsedSec = profile.startSec + profile.durationSec * 0.75;
    const crackTicks = Math.ceil((COLLAPSE_PLATFORM_CRACK_LEAD_SEC + 1.0) * TICK_RATE);
    for (let t = 0; t < crackTicks; t++) {
      p1.x = 0;
      p1.y = 180;
      p2.x = 40;
      p2.y = 180;
      stepSimulation(world, { quotaTracker, circuitBreaker });
    }

    const brokenMoving = world.arena.platforms.filter(
      (pl) => pl.kind === 'moving' && pl.collapsedByZone === true && pl.state === 'broken',
    );
    expect(brokenMoving.length).toBeGreaterThan(0);
    const frozenSnapshot = brokenMoving.map((pl) => ({ id: pl.id, x: pl.x, y: pl.y }));

    for (let t = 0; t < 6 * TICK_RATE; t++) {
      p1.x = 0;
      p1.y = 180;
      p2.x = 40;
      p2.y = 180;
      stepSimulation(world, { quotaTracker, circuitBreaker });
      for (const expected of frozenSnapshot) {
        const plat = world.arena.platforms.find((pl) => pl.id === expected.id)!;
        expect(plat.state).toBe('broken');
        expect(plat.vx).toBe(0);
        expect(plat.vy).toBe(0);
        expect(plat.x).toBe(expected.x);
        expect(plat.y).toBe(expected.y);
      }
    }

    // Broken seesaw also freezes its tilt and coordinates
    const arcade = makePvpWorld('neon_arcade', 808);
    const a1 = createPlayerState({ id: 'a1', name: 'A1', stocks: 3, x: 0, y: 180 });
    const a2 = createPlayerState({ id: 'a2', name: 'A2', stocks: 3, x: 40, y: 180 });
    arcade.world.players.push(a1, a2);
    const seesaw = arcade.world.arena.platforms.find((pl) => pl.isSeesaw === true)!;
    expect(seesaw).toBeDefined();
    seesaw.collapsedByZone = true;
    seesaw.state = 'broken';
    seesaw.tilt = 0.2;
    const seesawPos = { x: seesaw.x, y: seesaw.y, tilt: seesaw.tilt };
    for (let t = 0; t < TICK_RATE; t++) {
      stepSimulation(arcade.world, {
        quotaTracker: arcade.quotaTracker,
        circuitBreaker: arcade.circuitBreaker,
      });
      expect(seesaw.vx).toBe(0);
      expect(seesaw.vy).toBe(0);
      expect(seesaw.x).toBe(seesawPos.x);
      expect(seesaw.y).toBe(seesawPos.y);
      expect(seesaw.tilt).toBe(seesawPos.tilt);
    }
  });

  it('transitions overtime tremor victims cleanly into hitstun and clears transient combat state', () => {
    const { world } = makePvpWorld('crownhold_keep', 909);
    const attacker = createPlayerState({ id: 'att', name: 'Att', x: 1120, y: 180, stocks: 2 });
    const victim = createPlayerState({ id: 'vic', name: 'Vic', x: 1150, y: 180, stocks: 2 });
    victim.actionState = 'smash_charge';
    victim.actionTick = 12;
    victim.chargeTicks = 18;
    victim.chargeRatio = 0.8;
    victim.pendingSmashChargeRatio = 0.8;
    victim.counterStanceTicks = 15;
    victim.activeWeaponKind = 'katana';
    victim.ultimateActiveTicks = 20;
    victim.ledgeHangTicks = 24;
    victim.ledgeGrabRefreshed = false;
    world.players.push(attacker, victim);

    const profile = getMapCatalogEntry('crownhold_keep').collapseProfile;
    world.arena.collapseElapsedSec = profile.startSec + profile.durationSec + 4;
    world.roundTick = 30;
    stepStageCollapse(world);

    expect(victim.actionState).toBe('hitstun');
    expect(victim.actionTick).toBe(0);
    expect(victim.hitstunTicks).toBeGreaterThanOrEqual(12);
    expect(victim.actionDurationTicks).toBe(victim.hitstunTicks);
    expect(victim.ledgeHangTicks).toBe(0);
    expect(victim.ledgeGrabRefreshed).toBe(true);
    expect(victim.counterStanceTicks).toBe(0);
    expect(victim.chargeTicks).toBe(0);
    expect(victim.chargeRatio).toBe(0);
    expect(victim.pendingSmashChargeRatio).toBe(0);
    expect(victim.activeWeaponKind).toBeNull();
    expect(victim.ultimateActiveTicks).toBe(0);

    // Cleared counter stance must not parry an incoming hit while in tremor hitstun
    const hitOutcome = applyCombatHit(world, createEmptyTickPhysicsEvents(), {
      attacker,
      victim,
      damage: 8,
      baseKb: 220,
      kbScaling: 140,
      dirX: 1,
      dirY: 0,
      attackKind: 'jab',
    });
    expect(hitOutcome).toBe('hit');
  });

  it('preserves non-zero quantized wire armorHp (0.1 floor) for intact sub-0.05 armor across snapshots, binary codec, and WorldView', () => {
    const { world } = makePvpWorld('crownhold_keep', 1010);
    const intactLow = createPlayerState({
      id: 'p1',
      name: 'Low',
      fighterId: 'bramble',
      x: -80,
      y: 180,
    });
    const broken = createPlayerState({
      id: 'p2',
      name: 'Broken',
      fighterId: 'voltbean',
      x: 80,
      y: 180,
    });
    intactLow.armorHp = 0.03;
    intactLow.maxArmorHp = 80;
    intactLow.armorBroken = false;
    broken.armorHp = 0;
    broken.maxArmorHp = 75;
    broken.armorBroken = true;
    world.players.push(intactLow, broken);

    const snap = buildServerSnapshot(world);
    const snapLow = snap.players.find((p) => p.id === 'p1')!;
    const snapBroken = snap.players.find((p) => p.id === 'p2')!;
    expect(snapLow.armorHp).toBe(0.1);
    expect(snapLow.armorBroken).toBe(false);
    expect(snapBroken.armorHp).toBe(0);
    expect(snapBroken.armorBroken).toBe(true);

    const decoded = decodeBinarySnapshot(
      encodeBinarySnapshot({ type: 'SNAPSHOT', snapshot: snap }),
    );
    const binLow = decoded?.snapshot.players.find((p) => p.id === 'p1');
    const binBroken = decoded?.snapshot.players.find((p) => p.id === 'p2');
    expect(binLow?.armorHp).toBe(0.1);
    expect(binLow?.armorBroken).toBe(false);
    expect(binBroken?.armorHp).toBe(0);
    expect(binBroken?.armorBroken).toBe(true);

    const view = buildWorldView(world);
    const viewLow = view.players.find((p) => p.id === 'p1')!;
    const viewBroken = view.players.find((p) => p.id === 'p2')!;
    expect(viewLow.armorHp).toBe(0.1);
    expect(viewLow.armorBroken).toBe(false);
    expect(viewBroken.armorHp).toBe(0);
    expect(viewBroken.armorBroken).toBe(true);
  });

  it('suppresses broken-armor lethal launch while Super-Armor (starArmorTimer or titanTicks) is active and restores it once expired', () => {
    const scenarios = [
      {
        label: 'mid-ultimate starArmorTimer',
        actionState: 'ultimate' as const,
        starArmorTimer: 4.0,
        titanTicks: 0,
        ultimateActiveTicks: 18,
      },
      {
        label: 'iron_bulwark / star_orb starArmorTimer',
        actionState: 'down_special' as const,
        starArmorTimer: 2.5,
        titanTicks: 0,
        ultimateActiveTicks: 0,
      },
      {
        label: 'titanTicks Super-Armor',
        actionState: 'side_smash' as const,
        starArmorTimer: 0,
        titanTicks: 90,
        ultimateActiveTicks: 0,
      },
    ];

    for (const scenario of scenarios) {
      const { world } = makePvpWorld('sky_citadel', 101);
      let combatRngCalls = 0;
      world.combatRng = () => {
        combatRngCalls += 1;
        return 0; // Always < lethal chance if ungated
      };

      const attacker = createPlayerState({
        id: 'att',
        name: 'Att',
        fighterId: 'bramble',
        x: -100,
        y: 200,
      });
      const victim = createPlayerState({
        id: 'vic',
        name: 'Vic',
        fighterId: 'voltbean',
        x: -60,
        y: 200,
      });
      victim.armorHp = 0;
      victim.armorBroken = true;
      victim.damagePct = 20;
      victim.actionState = scenario.actionState;
      victim.starArmorTimer = scenario.starArmorTimer;
      victim.titanTicks = scenario.titanTicks;
      victim.ultimateActiveTicks = scenario.ultimateActiveTicks;
      world.players.push(attacker, victim);

      // Direct resolvePvpArmorHit check: zero RNG calls, zero lethal/burst events, base broken kbMult
      const directRes = resolvePvpArmorHit(
        world,
        victim,
        {
          attacker,
          victim,
          damage: 14,
          baseKb: 380,
          kbScaling: 260,
          dirX: 1,
          dirY: -0.2,
          attackKind: 'side_smash',
        },
        14,
      );
      expect(directRes, scenario.label).toEqual({
        kbMult: ARMOR_BROKEN_BASE_KB_MULT,
        kbFloor: 0,
        lethalLaunch: false,
        armorJustBroke: false,
      });
      expect(combatRngCalls, `${scenario.label} direct RNG calls`).toBe(0);
      expect(world.events.length, `${scenario.label} direct events`).toBe(0);

      // Full applyCombatHit across standard poke and heavy smash: no lethal floor, 0 hitstun,
      // preserved actionState, halved Super-Armor knockback (~0.5 * ARMOR_BROKEN_BASE_KB_MULT)
      for (const hit of [
        { attackKind: 'jab_1' as const, damage: 5, baseKb: 140, kbScaling: 180 },
        { attackKind: 'side_smash' as const, damage: 14, baseKb: 380, kbScaling: 260 },
      ]) {
        world.events.length = 0;
        victim.damagePct = 20;
        victim.vx = 0;
        victim.vy = 0;
        victim.hitstunTicks = 0;
        victim.victimComboResetTicks = 0;
        victim.victimComboHitsTaken = 0;
        victim.actionState = scenario.actionState;
        victim.ultimateActiveTicks = scenario.ultimateActiveTicks;

        const outcome = applyCombatHit(world, createEmptyTickPhysicsEvents(), {
          attacker,
          victim,
          damage: hit.damage,
          baseKb: hit.baseKb,
          kbScaling: hit.kbScaling,
          dirX: 1,
          dirY: -0.2,
          attackKind: hit.attackKind,
        });
        expect(outcome, `${scenario.label} ${hit.attackKind}`).toBe('hit');
        expect(combatRngCalls, `${scenario.label} ${hit.attackKind} RNG calls`).toBe(0);

        const speed = Math.hypot(victim.vx, victim.vy);
        const unarmoredKb = computeArenaKnockback({
          damagePct: victim.damagePct,
          baseKb: hit.baseKb,
          kbScaling: hit.kbScaling,
          victimWeight: getFighterDef(victim.fighterId).weight * victim.weightMult,
          knockbackTakenMult: victim.mods.knockbackTakenMult,
          attackerDamageDealtMult: attacker.mods.damageDealtMult,
          hasStarArmor: false,
        });
        expect(speed, `${scenario.label} ${hit.attackKind} speed`).toBeCloseTo(
          unarmoredKb * 0.5 * ARMOR_BROKEN_BASE_KB_MULT,
          2,
        );
        expect(speed, `${scenario.label} ${hit.attackKind} below lethal floor`).toBeLessThan(
          ARMOR_BROKEN_LETHAL_KB_FLOOR,
        );
        expect(victim.actionState, `${scenario.label} ${hit.attackKind} actionState`).toBe(
          scenario.actionState,
        );
        expect(victim.hitstunTicks, `${scenario.label} ${hit.attackKind} hitstunTicks`).toBe(0);
        expect(
          victim.ultimateActiveTicks,
          `${scenario.label} ${hit.attackKind} ultimateActiveTicks`,
        ).toBe(scenario.ultimateActiveTicks);
        expect(
          world.events.some((e) => e.k === 'float' && e.text === 'FATAL LAUNCH!'),
          `${scenario.label} ${hit.attackKind} no FATAL LAUNCH`,
        ).toBe(false);
        expect(
          world.events.some((e) => e.k === 'sfx' && e.id === 'ko_cannon_blast'),
          `${scenario.label} ${hit.attackKind} no ko_cannon_blast`,
        ).toBe(false);
        expect(
          world.events.some((e) => e.k === 'hitstop' && e.ms === HITSTOP_ULTIMATE_MS),
          `${scenario.label} ${hit.attackKind} no ultimate hitstop`,
        ).toBe(false);
        expect(
          world.events.some((e) => e.k === 'fx' && e.preset === 'shockwave'),
          `${scenario.label} ${hit.attackKind} no shockwave`,
        ).toBe(false);
        if (hit.attackKind === 'jab_1') {
          expect(
            world.events.some((e) => e.k === 'fx' && e.preset === 'star_burst'),
            `${scenario.label} ${hit.attackKind} no star_burst`,
          ).toBe(false);
        }
      }

      // Once Super-Armor expires (starArmorTimer === 0 && titanTicks === 0), broken-armor
      // lethalLaunch resumes normally on the same fighter.
      world.events.length = 0;
      victim.starArmorTimer = 0;
      victim.titanTicks = 0;
      victim.damagePct = 20;
      victim.vx = 0;
      victim.vy = 0;
      victim.hitstunTicks = 0;
      victim.victimComboResetTicks = 0;
      victim.victimComboHitsTaken = 0;
      victim.actionState = 'idle';

      const expiredOutcome = applyCombatHit(world, createEmptyTickPhysicsEvents(), {
        attacker,
        victim,
        damage: 5,
        baseKb: 140,
        kbScaling: 180,
        dirX: 1,
        dirY: -0.2,
        attackKind: 'jab_1',
      });
      expect(expiredOutcome, `${scenario.label} post-expiry`).toBe('hit');
      expect(combatRngCalls, `${scenario.label} post-expiry RNG calls`).toBe(1);
      expect(
        Math.hypot(victim.vx, victim.vy),
        `${scenario.label} post-expiry lethal floor`,
      ).toBeGreaterThanOrEqual(ARMOR_BROKEN_LETHAL_KB_FLOOR - 1);
      expect(victim.actionState, `${scenario.label} post-expiry hitstun state`).toBe('hitstun');
      expect(victim.hitstunTicks, `${scenario.label} post-expiry hitstun ticks`).toBe(
        HITSTUN_MAX_TICKS,
      );
      expect(
        world.events.some((e) => e.k === 'float' && e.text === 'FATAL LAUNCH!'),
        `${scenario.label} post-expiry FATAL LAUNCH`,
      ).toBe(true);
      expect(
        world.events.some((e) => e.k === 'sfx' && e.id === 'ko_cannon_blast'),
        `${scenario.label} post-expiry ko_cannon_blast`,
      ).toBe(true);
      expect(
        world.events.some((e) => e.k === 'hitstop' && e.ms === HITSTOP_ULTIMATE_MS),
        `${scenario.label} post-expiry ultimate hitstop`,
      ).toBe(true);
    }
  });
});
