import {
  CHALLENGER_FIGHTER_IDS,
  PHASE_DURATIONS,
  PVE_CROSSROADS_ENCOUNTERS,
  SOVEREIGN_SEAL_IDS,
  ServerSnapshotSchema,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
  createInitialEpochState,
  decodeBinarySnapshot,
  encodeBinarySnapshot,
  getEnemyArchetype,
  getPveScrollStage,
  isFastValidSnapshotMessage,
  type EnemyArchetypeId,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  applyCombatHit,
  createEmptyTickPhysicsEvents,
  startPlayerDownSpecial,
  startPlayerSpecial,
  startPlayerUltimate,
} from '../sim/combat.js';
import { startPlayerUpSpecial } from '../sim/combat/upSpecials.js';
import { activateScrollZone, computeEnemyRigPartMask } from '../sim/pve.js';
import { spawnPveActor } from '../sim/pve/spawner.js';
import { buildServerSnapshot } from '../sim/snapshot.js';
import { findPlayer, recomputeAllModifiers } from '../sim/world.js';
import { filterCrossroadsChoicesForEpoch } from '../state/epochTransition.js';
import { MatchMachine } from '../state/matchMachine.js';

function startPveChapter(
  missionId: Parameters<typeof getPveScrollStage>[0],
  setup?: (m: MatchMachine) => void,
): MatchMachine {
  const m = new MatchMachine({
    roomId: `ep_${missionId}`,
    matchSeed: 2026,
    config: { matchMode: 'pve_campaign', campaignMissionId: missionId, autoFillBots: false },
  });
  m.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
  setup?.(m);
  expect(m.startMatch().ok).toBe(true);
  expect(m.skipStory('h1').ok).toBe(true);
  for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) {
    m.tick();
  }
  expect(m.getPhase()).toBe('ROUND_ACTIVE');
  return m;
}

function defeatBossInFinalZone(m: MatchMachine): EnemyArchetypeId | undefined {
  const spec = getPveScrollStage(m.world.pve!.missionId)!;
  activateScrollZone(m.world, spec.zones.length - 1);
  const boss = m.world.players.find((p) => p.role === 'boss')!;
  const bossKind = boss.enemyKind;
  const h1 = findPlayer(m.world, 'h1')!;
  boss.invulnTicks = 0;
  boss.hp = 1;
  applyCombatHit(m.world, createEmptyTickPhysicsEvents(), {
    attacker: h1,
    victim: boss,
    damage: 100,
    baseKb: 60,
    kbScaling: 60,
    dirX: 1,
    dirY: -0.5,
    attackKind: 'side_smash',
    ignoreShield: true,
    ignoreCounter: true,
  });
  for (let i = 0; i < 3; i++) m.tick();
  return bossKind;
}

describe('M0–M6 Fighters, PvP 0-Extra-Byte Check, 31 Enemies/Allies & Two-Cycle Epoch Loop', () => {
  it('executes full deterministic combat kits for all 4 unlockable challengers and keeps PvP binary snapshots at 0 extra bytes', () => {
    // 1. All 4 Challenger kits (special, upSpecial, downSpecial, ultimate, PvE magic)
    for (const challengerId of CHALLENGER_FIGHTER_IDS) {
      const m = new MatchMachine({
        roomId: `kit_${challengerId}`,
        matchSeed: 9001,
        config: {
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          autoFillBots: false,
        },
      });
      m.addPlayer({ id: 'h1', name: challengerId, fighterId: challengerId });
      expect(m.startMatch().ok).toBe(true);
      expect(m.skipStory('h1').ok).toBe(true);
      for (let i = 0; i < PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3; i++) m.tick();

      const h1 = findPlayer(m.world, 'h1')!;
      h1.mana = h1.maxMana;
      const ev = createEmptyTickPhysicsEvents();
      expect(startPlayerSpecial(m.world, h1, 1, 0, ev)).toBe(true);
      for (let i = 0; i < 6; i++) m.tick();
      h1.abilityCooldown = 0;
      h1.downSpecialCooldown = 0;
      expect(startPlayerDownSpecial(m.world, h1, 1, ev)).toBe(true);
      for (let i = 0; i < 6; i++) m.tick();
      h1.upSpecialUsed = false;
      h1.upSpecialCooldown = 0;
      expect(startPlayerUpSpecial(m.world, h1, 1, ev)).toBe(true);
      for (let i = 0; i < 6; i++) m.tick();
      h1.ultimateCharge = ULTIMATE_CHARGE_MAX;
      expect(startPlayerUltimate(m.world, h1, 1, ev)).toBe(true);
      for (let i = 0; i < 32; i++) {
        const t = m.tick();
        expect(ServerSnapshotSchema.safeParse(t.snapshot).success).toBe(true);
      }
    }

    // 2. PvP 0-extra-byte binary snapshot check + PvP awakening neutrality
    const pvp = new MatchMachine({
      roomId: 'pvp_zero_ext',
      matchSeed: 555,
      config: { matchMode: 'standard', autoFillBots: true },
    });
    pvp.addPlayer({ id: 'p1', name: 'Aeris', fighterId: 'aeris_playable' });
    pvp.addPlayer({ id: 'p2', name: 'Solenne', fighterId: 'solenne_playable' });
    const epoch = createInitialEpochState();
    epoch.cycle = 'convergence_act5';
    epoch.awakenedFighterIds = ['aeris_playable', 'solenne_playable'];
    epoch.plantedSeals = [...SOVEREIGN_SEAL_IDS];
    pvp.setEpochState(epoch);
    recomputeAllModifiers(pvp.world);

    const pvpSnap = buildServerSnapshot(pvp.world);
    expect(ServerSnapshotSchema.safeParse(pvpSnap).success).toBe(true);
    expect(pvpSnap.pveState).toBeUndefined();
    for (const pl of pvpSnap.players) {
      expect(pl.awakenedTier).toBeUndefined();
      expect(pl.visualTier).toBeUndefined();
      expect(pl.rigPartMask).toBeUndefined();
      expect(pl.cutscenePose).toBeUndefined();
      expect(pl.veilGlitchPct).toBeUndefined();
      expect(pl.sealAuraMask).toBeUndefined();
    }
    // Binary encode/decode roundtrip preserves 0 extra bytes on PvP snapshots
    const encoded = encodeBinarySnapshot({ type: 'SNAPSHOT', snapshot: pvpSnap });
    const baselineBytes = encodeBinarySnapshot({
      type: 'SNAPSHOT',
      snapshot: {
        ...pvpSnap,
        players: pvpSnap.players.map((pl) => {
          const copy = { ...pl };
          delete copy.awakenedTier;
          delete copy.visualTier;
          delete copy.rigPartMask;
          delete copy.cutscenePose;
          delete copy.veilGlitchPct;
          delete copy.sealAuraMask;
          return copy;
        }),
      },
    });
    expect(encoded.byteLength).toBe(baselineBytes.byteLength);
    const decoded = decodeBinarySnapshot(encoded);
    expect(decoded).not.toBeNull();
    for (const pl of decoded!.snapshot.players) {
      expect(pl.awakenedTier).toBeUndefined();
      expect(pl.visualTier).toBeUndefined();
      expect(pl.rigPartMask).toBeUndefined();
      expect(pl.cutscenePose).toBeUndefined();
      expect(pl.veilGlitchPct).toBeUndefined();
      expect(pl.sealAuraMask).toBeUndefined();
    }
  });

  it('spawns all 12 new enemies/bosses with visualTier & dynamic rigPartMask, supports six_bridges 15200px, and spawns allied justiciar_vow', () => {
    const m18 = startPveChapter('ch18_six_realm_bridge', (m) => {
      const ep = createInitialEpochState();
      ep.cycle = 'convergence_act5';
      m.setEpochState(ep);
    });
    expect(m18.world.arena.beltPlane?.biomeTheme).toBe('six_bridges');
    expect(m18.world.pve?.scrollStageWidth).toBe(15200);
    expect(m18.world.arena.worldBounds.right).toBeGreaterThanOrEqual(15200);

    // Allied justiciar_vow spawned on 'heroes' team in Ch 18 (and Ch 17)!
    const ally18 = m18.world.players.find(
      (p) => p.team === 'heroes' && p.role === 'ally' && p.enemyKind === 'justiciar_vow',
    );
    expect(ally18).toBeDefined();
    expect(ally18?.visualTier).toBe('boss_bespoke_rig');
    expect((ally18?.rigPartMask ?? 0) > 0).toBe(true);

    const m17 = startPveChapter('ch17_shattered_chancellery', (m) => {
      const ep = createInitialEpochState();
      ep.cycle = 'convergence_act5';
      m.setEpochState(ep);
    });
    expect(
      m17.world.players.some(
        (p) => p.team === 'heroes' && p.role === 'ally' && p.enemyKind === 'justiciar_vow',
      ),
    ).toBe(true);

    // Verify all 6 new minions/elites + 6 new bosses spawn with valid visualTier & dynamic rigPartMask
    const newArchetypes: readonly EnemyArchetypeId[] = [
      'crypt_thrall',
      'foundry_riveter',
      'pixel_drone',
      'cinder_boiler_guard',
      'sky_relay_interceptor',
      'chancellery_bailiff',
      'brigand_weld',
      'mirage_siren',
      'dune_sultan',
      'arch_auditor',
      'justiciar_vow',
      'censor_vellum',
    ];
    for (const id of newArchetypes) {
      const m = startPveChapter('ch1_crownhold_keep');
      // Clear room so MAX_ACTIVE_COMBATANTS never blocks spawning
      m.world.players = m.world.players.filter((p) => p.team === 'heroes');
      const arch = getEnemyArchetype(id);
      const spawned = spawnPveActor(m.world, {
        archetypeId: id,
        role: arch.defaultRole,
        side: 1,
        delayRemainingSec: 0,
      })!;
      expect(spawned).not.toBeNull();
      expect(spawned.visualTier).toBe(arch.visualRig.tier);
      expect(spawned.rigPartMask).toBe(computeEnemyRigPartMask(id, 1, 1));
      if (id === 'censor_vellum') {
        const p1Mask = computeEnemyRigPartMask('censor_vellum', 1, 1);
        const p2Mask = computeEnemyRigPartMask('censor_vellum', 2, 0.5);
        const p3Mask = computeEnemyRigPartMask('censor_vellum', 3, 0.2);
        expect(p2Mask).toBeGreaterThan(p1Mask);
        expect(p3Mask).toBeGreaterThan(p2Mask);
      }
      // Step 20 ticks so AI / boss choreography runs cleanly without NaN
      for (let t = 0; t < 20; t++) m.tick();
      const snap = buildServerSnapshot(m.world);
      expect(ServerSnapshotSchema.safeParse(snap).success).toBe(true);
      expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: snap })).toBe(true);
    }
  });

  it('enforces unconditional NG1 Ch 16 Rewind (INV-2) at 0 side quests/0 secrets, 3-Choice Paradox Crossroads, INV-4 dormant seals, Challenger unlocks, Lawful Fork (INV-6), and non-resetting Ch 20 completion (INV-7)', () => {
    // 1. Unconditional NG1 Ch 16 Rewind at 0 side quests & 0 secrets -> gorim_backup_casing
    const mRewind = startPveChapter('ch8_astral_colosseum');
    expect(mRewind.getEpochState().cycle).toBe('chronicle_1');
    expect(mRewind.world.pve?.completedSideQuests).toHaveLength(0);
    expect(mRewind.world.pve?.discoveredSecrets).toHaveLength(0);
    defeatBossInFinalZone(mRewind);
    expect(mRewind.getPhase()).toBe('CAMPAIGN_VICTORY');

    const afterNg1 = mRewind.getEpochState();
    expect(afterNg1.cycle).toBe('chronicle_2');
    expect(afterNg1.rewindCount).toBe(1);
    expect(afterNg1.chronometerAnchorSource).toBe('gorim_backup_casing');
    expect(afterNg1.oracleRememberedHeroIds).toContain('bramble');
    expect(afterNg1.chronometerMainspringSnapped).toBe(false);

    // 2. With sq_harbor_automaton completed -> chronometerAnchorSource === 'sq_harbor_automaton'
    const mAutomaton = startPveChapter('ch8_astral_colosseum', (m) => {
      expect(
        m.syncCampaignProgress('h1', {
          schemaVersion: 4,
          completedChapters: [],
          completedSideQuests: ['sq_harbor_automaton'],
          discoveredSecrets: [],
        }).ok,
      ).toBe(true);
    });
    defeatBossInFinalZone(mAutomaton);
    expect(mAutomaton.getEpochState().chronometerAnchorSource).toBe('sq_harbor_automaton');

    // 3. 3-Choice Paradox Crossroads gating & INV-4 dormant seals (sealAuraMask === 0 in chronicle_2!)
    const encWithParadox = PVE_CROSSROADS_ENCOUNTERS.find((e) =>
      e.choices.some((c) => c.tone === 'paradox_insight'),
    )!;
    expect(encWithParadox).toBeDefined();
    const paradoxChoice = encWithParadox.choices.find((c) => c.tone === 'paradox_insight')!;
    const c1Epoch = createInitialEpochState();
    expect(
      filterCrossroadsChoicesForEpoch(encWithParadox.choices, c1Epoch).some(
        (c) => c.tone === 'paradox_insight',
      ),
    ).toBe(false);

    const c2MissingFlag = { ...createInitialEpochState(), cycle: 'chronicle_2' as const };
    if (paradoxChoice.requiresCycle2Insight) {
      expect(
        filterCrossroadsChoicesForEpoch(encWithParadox.choices, c2MissingFlag).some(
          (c) => c.id === paradoxChoice.id,
        ),
      ).toBe(false);
    }
    const c2WithFlag = {
      ...c2MissingFlag,
      blindSpotFlags: paradoxChoice.requiresCycle2Insight
        ? [paradoxChoice.requiresCycle2Insight]
        : [],
    };
    expect(
      filterCrossroadsChoicesForEpoch(encWithParadox.choices, c2WithFlag).some(
        (c) => c.id === paradoxChoice.id,
      ),
    ).toBe(true);

    // INV-4 check: in chronicle_2 even with all 6 plantedSeals, hero sealAuraMask MUST stay 0!
    const mDormant = startPveChapter('ch8_astral_colosseum', (m) => {
      const ep = createInitialEpochState();
      ep.cycle = 'chronicle_2';
      ep.rewindCount = 1;
      ep.plantedSeals = [...SOVEREIGN_SEAL_IDS];
      m.setEpochState(ep);
    });
    const hDormant = findPlayer(mDormant.world, 'h1')!;
    expect(hDormant.awakenedTier).toBe(1);
    expect(hDormant.sealAuraMask ?? 0).toBe(0);

    // 4. Lawful Fork at T_apex + epsilon (INV-6): clearing Ch 16 in chronicle_2 with all 6 seals!
    // Also verify Gate 3.3: Cycle 2 Ch 16 honors cycle2Override.bossId ('censor_vellum') at spawn time!
    expect(defeatBossInFinalZone(mDormant)).toBe('censor_vellum');
    expect(mDormant.getPhase()).toBe('CHAPTER_COMPLETE');
    const afterFork = mDormant.getEpochState();
    expect(afterFork.cycle).toBe('convergence_act5');
    expect(afterFork.chronometerMainspringSnapped).toBe(true);
    expect(mDormant.world.pve?.nextMissionId).toBe('ch17_shattered_chancellery');
    expect(mDormant.world.pve?.unlockedNodeIds).toContain('node_ch17_chancellery');
    // Now in convergence_act5, all 6 seals ignite sealAuraMask === 0x3f!
    expect(findPlayer(mDormant.world, 'h1')!.sealAuraMask).toBe(0x3f);

    // Gate 1.2: setEpochState MUST merge monotonically and never roll back convergence_act5 -> chronicle_1!
    mDormant.setEpochState(createInitialEpochState());
    const afterStaleSet = mDormant.getEpochState();
    expect(afterStaleSet.cycle).toBe('convergence_act5');
    expect(afterStaleSet.chronometerMainspringSnapped).toBe(true);
    expect(afterStaleSet.plantedSeals).toHaveLength(6);

    // 5. Challenger unlock: vesper_playable unlocks via 5 sketch_brawl PvP completions & persists sketchBrawlMatches!
    const mSketch = new MatchMachine({
      roomId: 'vesper_unlock',
      config: { matchMode: 'sketch_brawl', autoFillBots: false },
    });
    for (let i = 1; i <= 4; i++) {
      const ep = mSketch.recordSketchBrawlCompletion();
      expect(ep.sketchBrawlMatches).toBe(i);
      expect(ep.unlockedChallengerIds).not.toContain('vesper_playable');
    }
    const fifthEp = mSketch.recordSketchBrawlCompletion();
    expect(fifthEp.sketchBrawlMatches).toBe(5);
    expect(fifthEp.unlockedChallengerIds).toContain('vesper_playable');
    // Stale lower sketchBrawlMatches sync cannot roll back match count or Vespera unlock
    mSketch.setEpochState({ ...createInitialEpochState(), sketchBrawlMatches: 1 });
    expect(mSketch.getEpochState().sketchBrawlMatches).toBe(5);
    expect(mSketch.getEpochState().unlockedChallengerIds).toContain('vesper_playable');

    // 6. Non-Resetting Eternal Crucible Completion (INV-7) on Ch 20 clear
    const mCh20 = startPveChapter('ch20_unwritten_dawn', (m) => {
      const ep = createInitialEpochState();
      ep.cycle = 'convergence_act5';
      ep.rewindCount = 1;
      ep.chronometerMainspringSnapped = true;
      ep.plantedSeals = [...SOVEREIGN_SEAL_IDS];
      m.setEpochState(ep);
    });
    const spec20 = getPveScrollStage('ch20_unwritten_dawn');
    activateScrollZone(mCh20.world, spec20.zones.length - 1);
    const vellum = mCh20.world.players.find((p) => p.role === 'boss')!;
    const h20 = findPlayer(mCh20.world, 'h1')!;
    vellum.invulnTicks = 0;
    vellum.hp = 5;
    applyCombatHit(mCh20.world, createEmptyTickPhysicsEvents(), {
      attacker: h20,
      victim: vellum,
      damage: 100,
      baseKb: 60,
      kbScaling: 60,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    // Skip Socratic clash then deliver finishing strike
    expect(
      mCh20.handlePveStageAction('h1', {
        type: 'SKIP_STAGE_CUTSCENE',
        scriptId: 'beat_ch20_one_percent_socratic_clash',
      }),
    ).toBe(true);
    applyCombatHit(mCh20.world, createEmptyTickPhysicsEvents(), {
      attacker: h20,
      victim: vellum,
      damage: 100,
      baseKb: 60,
      kbScaling: 60,
      dirX: 1,
      dirY: -0.5,
      attackKind: 'side_smash',
      ignoreShield: true,
      ignoreCounter: true,
    });
    for (let i = 0; i < 3; i++) mCh20.tick();
    expect(mCh20.getPhase()).toBe('CAMPAIGN_VICTORY');
    const finalEpoch = mCh20.getEpochState();
    expect(finalEpoch.cycle).toBe('convergence_act5');
    expect(finalEpoch.rewindCount).toBe(1);
    expect(finalEpoch.chronometerMainspringSnapped).toBe(true);
    expect(mCh20.world.pve?.nextMissionId).toBeNull();
  });
});
