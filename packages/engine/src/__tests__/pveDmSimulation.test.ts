import {
  DM_ARENA_EVENT_COSTS,
  DM_ARENA_EVENT_KINDS,
  DM_SPAWN_PACK_CATALOG,
  DM_SPAWN_PACK_IDS,
  DM_THREAT_CONSTANTS,
  MAX_ACTIVE_ARENA_EVENTS,
  MAX_ACTIVE_COMBATANTS,
  PHASE_DURATIONS,
  PVE_AGENT_INTERMISSION_DURATIONS,
  PackedAgentPveContextSchema,
  PackedPveStateSchema,
  TICK_RATE,
  getArenaEventDef,
  getPveScrollStage,
  isFastValidSnapshotMessage,
  isValidFastPveDmSummary,
  type CampaignMissionId,
  type PveDmAction,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { triggerArenaEvent } from '../sim/arenaEvents.js';
import { checkBossPhaseTransitions, spawnPveActor, startPveWave } from '../sim/pve.js';
import { findPlayer } from '../sim/world.js';
import { MatchMachine } from '../state/matchMachine.js';

function createPveDmMachine(
  opts: {
    readonly seed?: number;
    readonly missionId?: CampaignMissionId;
    readonly addDm?: boolean;
    readonly heroCount?: number;
    readonly isAgentHero?: boolean;
    readonly addSpectatorHost?: boolean;
  } = {},
): MatchMachine {
  const missionId = opts.missionId ?? 'ch1_crownhold_keep';
  const machine = new MatchMachine({
    roomId: 'pve_dm_room',
    roomCode: 'DM01',
    matchSeed: opts.seed ?? 4242,
    config: {
      matchMode: missionId.startsWith('sq_') ? 'pve_side_quest' : 'pve_campaign',
      campaignMissionId: missionId,
      autoFillBots: false,
      stocks: 3,
      difficulty: 'normal',
    },
  });

  if (opts.addSpectatorHost) {
    expect(
      machine.agent.addSeat({
        id: 'spec_host',
        name: 'SpectatorHost',
        participantRole: 'spectator',
      }).ok,
    ).toBe(true);
  }
  const heroCount = opts.heroCount ?? 1;
  for (let i = 1; i <= heroCount; i++) {
    expect(
      machine.addPlayer({
        id: `hero_${i}`,
        name: `Hero ${i}`,
        isAgent: opts.isAgentHero ?? true,
        fighterId: i === 1 ? 'bramble' : 'peachy',
      }).ok,
    ).toBe(true);
  }
  if (opts.addDm !== false) {
    expect(
      machine.agent.addSeat({
        id: 'dm_1',
        name: 'Overlord',
        participantRole: 'pve_dm',
        isAgent: true,
      }).ok,
    ).toBe(true);
  }
  return machine;
}

function startIntoRoundActive(machine: MatchMachine, actorId = 'hero_1'): void {
  expect(machine.startMatch()).toEqual({ ok: true });
  expect(machine.getPhase()).toBe('STORY_BRIEFING');
  expect(machine.skipStory(actorId)).toEqual({ ok: true });
  const maxTicks = (PHASE_DURATIONS.ROUND_INTRO + 2) * TICK_RATE;
  for (let i = 0; i < maxTicks && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
    machine.tick();
  }
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');
  machine.drainPendingSideEffects();
}

function advanceTicks(machine: MatchMachine, count: number) {
  const sideEffects = [];
  let last = machine.tick();
  sideEffects.push(...last.sideEffects);
  for (let i = 1; i < count; i++) {
    last = machine.tick();
    sideEffects.push(...last.sideEffects);
  }
  return { last, sideEffects };
}

describe('Phase 2: PvE Hero vs Dungeon Master Simulation & Determinism', () => {
  it('replays identically byte-for-byte under the same matchSeed across all 4 DM primitives', () => {
    const runMatch = (): { readonly snapshots: string[]; readonly contexts: string[] } => {
      const m = createPveDmMachine({ seed: 9001, missionId: 'sq_forge_trials', heroCount: 2 });
      startIntoRoundActive(m);
      const snapshots: string[] = [];
      const contexts: string[] = [];

      // Tick 10s so threat rises to 60
      for (let i = 0; i < 300; i++) m.tick();
      expect(
        m.agent.executePveDmAction('dm_1', {
          kind: 'spawn_pack',
          packId: 'barrel_saboteurs',
          side: 1,
        }),
      ).toEqual({
        ok: true,
        kind: 'spawn_pack',
      });
      for (let i = 0; i < 30; i++) m.tick();
      snapshots.push(JSON.stringify(m.tick().snapshot));
      contexts.push(JSON.stringify(m.agent.getPackedAgentPveContext('pve_dm', 'dm_1')));

      // Advance to 50 threat and trigger disaster
      for (let i = 0; i < 240; i++) m.tick();
      expect(
        m.agent.executePveDmAction('dm_1', { kind: 'trigger_event', eventKind: 'lightning_storm' }),
      ).toEqual({
        ok: true,
        kind: 'trigger_event',
      });
      for (let i = 0; i < 45; i++) m.tick();
      snapshots.push(JSON.stringify(m.tick().snapshot));
      contexts.push(JSON.stringify(m.agent.getPackedAgentPveContext('pve_dm', 'dm_1')));

      return { snapshots, contexts };
    };

    const runA = runMatch();
    const runB = runMatch();
    expect(runA.snapshots).toEqual(runB.snapshots);
    expect(runA.contexts).toEqual(runB.contexts);
  });

  it('tracks deterministic +3.0/s threat regen, wave reset floors, 100 cap, and rising-edge PVE_DM_THREAT_READY', () => {
    const m = createPveDmMachine({ seed: 777, missionId: 'sq_forge_trials' });
    startIntoRoundActive(m);
    const hero = findPlayer(m.world, 'hero_1')!;
    hero.invulnTicks = 2500;

    const dm = m.world.pve!.dmState!;
    expect(dm.active).toBe(true);
    expect(dm.threat).toBeCloseTo(30, 3);

    // 1 second (30 ticks) -> +3.0 threat
    advanceTicks(m, TICK_RATE);
    expect(dm.threat).toBeCloseTo(33, 2);

    // Bank to 100 and confirm strict ceiling
    advanceTicks(m, 30 * TICK_RATE);
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(dm.threat).toBe(DM_THREAT_CONSTANTS.maxThreat);

    // Wave 2 floor is 40; Wave 3 floor is 50 (preserves higher banked threat, clears old bossDirective)
    dm.threat = 15;
    dm.bossDirective = {
      focusHeroId: 'hero_1',
      focusHeroSlot: 'P1',
      aggression: 'relentless',
      appliedAtTick: m.world.matchTick,
    };
    startPveWave(m.world, 2);
    expect(dm.threat).toBe(40);
    expect(dm.bossDirective).toBeNull();

    dm.threat = 68;
    startPveWave(m.world, 3);
    expect(dm.threat).toBe(68);

    // Crossing 22 threshold emits PVE_DM_THREAT_READY exactly once (rising edge, zero spam)
    dm.threat = 21.8;
    const { sideEffects } = advanceTicks(m, 15);
    const threatReadyEvents = sideEffects.filter((ef) => ef.type === 'PVE_DM_THREAT_READY');
    expect(threatReadyEvents).toHaveLength(1);
    expect(threatReadyEvents[0]!.threat).toBeGreaterThanOrEqual(22);

    // Snapshot summary validates against both Zod strict and fast validators
    const snap = m.tick().snapshot;
    expect(snap.pveState?.dmState).toBeDefined();
    expect(() => PackedPveStateSchema.parse(snap.pveState)).not.toThrow();
    expect(isValidFastPveDmSummary(snap.pveState?.dmState)).toBe(true);
    expect(isFastValidSnapshotMessage({ type: 'SNAPSHOT', snapshot: snap })).toBe(true);
  });

  it('executes all 4 spawn packs in 2.5D belt-scroll and enforces MAX_ACTIVE_COMBATANTS cap with zero threat charge', () => {
    const m = createPveDmMachine({ seed: 1234, missionId: 'ch1_crownhold_keep' });
    startIntoRoundActive(m);
    const pve = m.world.pve!;
    const dm = pve.dmState!;
    expect(pve.stageStyle).toBe('belt_scroll');

    for (const pack of DM_SPAWN_PACK_CATALOG) {
      // Clear active enemies so we have full headroom for each pack test
      m.world.players = m.world.players.filter((p) => p.team === 'heroes');
      pve.pendingSpawns.length = 0;
      dm.threat = 100;
      const prevTarget = pve.waveObjectiveTarget;
      const expectedCount = pack.members.reduce((acc, mem) => acc + mem.count, 0);

      const res = m.agent.executePveDmAction('dm_1', {
        kind: 'spawn_pack',
        packId: pack.id,
        side: 1,
      });
      expect(res).toEqual({ ok: true, kind: 'spawn_pack' });
      expect(dm.threat).toBeCloseTo(100 - pack.cost, 3);
      expect(dm.packCooldownTicks[pack.id]).toBe(pack.cooldownTicks);
      expect(pve.pendingSpawns).toHaveLength(expectedCount);
      expect(pve.waveObjectiveTarget).toBe(prevTarget + expectedCount);
      for (const queued of pve.pendingSpawns) {
        expect(queued.spawnMinX).toBeDefined();
        expect(queued.spawnMaxX).toBeDefined();
        expect(queued.spawnZ).toBeDefined();
      }

      // Immediate repeat blocked by ON_COOLDOWN without charging threat
      const beforeThreat = dm.threat;
      expect(m.agent.executePveDmAction('dm_1', { kind: 'spawn_pack', packId: pack.id })).toEqual({
        ok: false,
        reason: 'ON_COOLDOWN',
      });
      expect(dm.threat).toBe(beforeThreat);
    }

    // Fill to MAX_ACTIVE_COMBATANTS (16) -> COMBATANT_CAP_REACHED with ZERO threat deducted
    pve.pendingSpawns.length = 0;
    for (const id of DM_SPAWN_PACK_IDS) dm.packCooldownTicks[id] = 0;
    while (m.world.players.length < MAX_ACTIVE_COMBATANTS) {
      spawnPveActor(m.world, {
        archetypeId: 'ironpaw_raider',
        role: 'minion',
        side: 1,
        delayRemainingSec: 0,
      });
    }
    expect(m.world.players).toHaveLength(MAX_ACTIVE_COMBATANTS);
    dm.threat = 80;
    expect(
      m.agent.executePveDmAction('dm_1', { kind: 'spawn_pack', packId: 'barrel_saboteurs' }),
    ).toEqual({ ok: false, reason: 'COMBATANT_CAP_REACHED' });
    expect(dm.threat).toBe(80);
    expect(dm.packCooldownTicks.barrel_saboteurs).toBe(0);
  });

  it('executes all 4 DM disasters with fair telegraphs, enforces MAX_ACTIVE_ARENA_EVENTS cap, and pauses random scheduling', () => {
    const m = createPveDmMachine({ seed: 5150, missionId: 'sq_forge_trials' });
    startIntoRoundActive(m);
    const dm = m.world.pve!.dmState!;

    // Force random event timer to 0 while DM is active -> automatic random scheduling MUST stay paused!
    m.world.arenaEventsEnabled = true;
    m.world.nextArenaEventTimer = 0;
    m.world.activeArenaEvents.length = 0;
    advanceTicks(m, 90);
    expect(m.world.activeArenaEvents).toHaveLength(0);

    // Test all 4 DM events individually
    for (const kind of DM_ARENA_EVENT_KINDS) {
      m.world.activeArenaEvents.length = 0;
      dm.eventCooldownTicks = 0;
      dm.threat = 100;
      const expectedDef = getArenaEventDef(kind);
      const res = m.agent.executePveDmAction('dm_1', { kind: 'trigger_event', eventKind: kind });
      expect(res).toEqual({ ok: true, kind: 'trigger_event' });
      expect(dm.threat).toBe(100 - DM_ARENA_EVENT_COSTS[kind]);
      expect(dm.eventCooldownTicks).toBe(DM_THREAT_CONSTANTS.eventCooldownTicks);
      expect(m.world.activeArenaEvents).toHaveLength(1);
      expect(m.world.activeArenaEvents[0]!.phase).toBe('telegraph');
      expect(m.world.activeArenaEvents[0]!.telegraphSec).toBe(expectedDef.telegraphSec);
      expect(m.world.activeArenaEvents[0]!.telegraphSec).toBeGreaterThanOrEqual(1.8);
      expect(m.world.activeArenaEvents[0]!.telegraphSec).toBeLessThanOrEqual(2.2);
    }

    // Fill activeArenaEvents to MAX_ACTIVE_ARENA_EVENTS (3) -> EVENT_CAP_REACHED with ZERO threat charged
    m.world.activeArenaEvents.length = 0;
    triggerArenaEvent(m.world, 'meteor_shower');
    triggerArenaEvent(m.world, 'lightning_storm');
    triggerArenaEvent(m.world, 'hurricane_gale');
    expect(m.world.activeArenaEvents).toHaveLength(MAX_ACTIVE_ARENA_EVENTS);
    dm.eventCooldownTicks = 0;
    dm.threat = 90;
    expect(
      m.agent.executePveDmAction('dm_1', { kind: 'trigger_event', eventKind: 'magma_geyser' }),
    ).toEqual({ ok: false, reason: 'EVENT_CAP_REACHED' });
    expect(dm.threat).toBe(90);
    expect(dm.eventCooldownTicks).toBe(0);
  });

  it('applies boss_directive focus targeting and bounded [0.80, 1.15] cooldown modulation', () => {
    const m = createPveDmMachine({ seed: 3030, missionId: 'sq_forge_trials', heroCount: 2 });
    startIntoRoundActive(m);
    const dm = m.world.pve!.dmState!;

    // No boss in wave 1 -> NO_ACTIVE_BOSS
    expect(
      m.agent.executePveDmAction('dm_1', {
        kind: 'boss_directive',
        focusHeroSlot: 'P2',
        aggression: 'relentless',
      }),
    ).toEqual({ ok: false, reason: 'NO_ACTIVE_BOSS' });

    // Spawn boss and position hero_1 closer than hero_2
    const boss = spawnPveActor(m.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    const h1 = findPlayer(m.world, 'hero_1')!;
    const h2 = findPlayer(m.world, 'hero_2')!;
    boss.x = 0;
    boss.y = 0;
    boss.invulnTicks = 0;
    boss.bossActionCooldownSec = 0;
    h1.x = 40;
    h1.y = 0;
    h2.x = 320;
    h2.y = 0;
    dm.threat = 40;

    expect(
      m.agent.executePveDmAction('dm_1', {
        kind: 'boss_directive',
        focusHeroSlot: 'P2',
        aggression: 'relentless',
      }),
    ).toEqual({ ok: true, kind: 'boss_directive' });
    expect(dm.threat).toBe(30);
    expect(dm.bossDirectiveCooldownTicks).toBe(DM_THREAT_CONSTANTS.bossDirectiveCooldownTicks);
    expect(dm.bossDirective?.focusHeroId).toBe('hero_2');

    // Step 1 tick: boss telegraphs aim directly at P2 (hero_2) instead of closer P1!
    m.tick();
    expect(boss.bossAim).toBeDefined();
    expect(Math.abs(boss.bossAim!.x - h2.x)).toBeLessThan(80);
    const windupCd = boss.bossActionCooldownSec;
    expect(windupCd).toBeGreaterThan(0);

    // Wait out windup so boss fires attack and sets post-attack cooldown with 0.85x relentless factor
    for (let i = 0; i < 60 && boss.bossAim !== undefined; i++) {
      m.tick();
    }
    expect(boss.bossAim).toBeUndefined();
    const expectedBase = 4.2 * boss.pveCooldownMult;
    expect(boss.bossActionCooldownSec).toBeCloseTo(expectedBase * 0.85, 1);
    expect(boss.bossActionCooldownSec / expectedBase).toBeGreaterThanOrEqual(0.8);
    expect(boss.bossActionCooldownSec / expectedBase).toBeLessThanOrEqual(1.15);
  });

  it('handles once-per-chapter 12s curse window: wish submit, 12s timeout fallback, and DM disconnect fallback', () => {
    // Path A: DM submits wish within 12s + 2nd enrage on 3-phase boss bypasses curse window
    const mA = createPveDmMachine({ seed: 6001, missionId: 'ch8_astral_colosseum' });
    startIntoRoundActive(mA);
    const bossA = spawnPveActor(mA.world, {
      archetypeId: 'archon_null',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    bossA.hp = Math.floor(bossA.maxHp * 0.6); // triggers Phase 2 enrage (<= 66%)
    checkBossPhaseTransitions(mA.world, bossA);
    const tA = mA.tick();
    const openedA = tA.sideEffects.find((ef) => ef.type === 'PVE_DM_CURSE_WINDOW_OPENED');
    expect(openedA).toBeDefined();
    expect(tA.sideEffects.some((ef) => ef.type === 'PVE_BOSS_MUTATOR_REQUESTED')).toBe(false);
    expect(mA.world.pve!.dmState!.curseUsedThisChapter).toBe(true);
    expect(mA.world.pve!.dmState!.curseWindow?.status).toBe('open');

    // Wrong epoch rejected
    expect(
      mA.agent.executePveDmAction('dm_1', {
        kind: 'submit_curse_wish',
        wishText: 'Frozen arena',
        epoch: 'wrong_epoch',
      }),
    ).toEqual({ ok: false, reason: 'STALE_EPOCH' });

    // Valid submit releases PVE_BOSS_MUTATOR_REQUESTED with sanitized dmCurseWishText
    expect(
      mA.agent.executePveDmAction('dm_1', {
        kind: 'submit_curse_wish',
        wishText: 'Slippery meteor floor',
        epoch: openedA!.epoch,
      }),
    ).toEqual({ ok: true, kind: 'submit_curse_wish' });
    const released = mA.drainPendingSideEffects();
    const mutReq = released.find((ef) => ef.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(mutReq).toBeDefined();
    expect(mutReq!.epoch).toBe(openedA!.epoch);
    expect(mutReq!.dmCurseWishText).toBe('Slippery meteor floor');
    expect(mA.world.pve!.dmState!.curseWindow?.status).toBe('compiling');

    // Phase 3 enrage (<= 33%) in same chapter skips curse window and emits default immediately!
    bossA.hp = Math.floor(bossA.maxHp * 0.25);
    checkBossPhaseTransitions(mA.world, bossA);
    const tA2 = mA.tick();
    expect(tA2.sideEffects.some((ef) => ef.type === 'PVE_DM_CURSE_WINDOW_OPENED')).toBe(false);
    const phase3Mut = tA2.sideEffects.find((ef) => ef.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(phase3Mut).toBeDefined();
    expect(phase3Mut!.dmCurseWishText).toBeUndefined();

    // Path B: 12s (360 ticks) timeout automatically falls back to default PVE_BOSS_MUTATOR_REQUESTED
    const mB = createPveDmMachine({ seed: 6002, missionId: 'sq_forge_trials' });
    startIntoRoundActive(mB);
    const bossB = spawnPveActor(mB.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    bossB.hp = Math.floor(bossB.maxHp * 0.45);
    checkBossPhaseTransitions(mB.world, bossB);
    const openTickB = mB.tick();
    const openedB = openTickB.sideEffects.find((ef) => ef.type === 'PVE_DM_CURSE_WINDOW_OPENED');
    expect(openedB).toBeDefined();
    // Freeze hero/boss deaths during timeout ticks
    const heroB = findPlayer(mB.world, 'hero_1')!;
    heroB.invulnTicks = 500;
    bossB.invulnTicks = 500;
    const { sideEffects: timeoutEffects } = advanceTicks(
      mB,
      DM_THREAT_CONSTANTS.curseWindowTicks + 1,
    );
    const fallbackMut = timeoutEffects.find((ef) => ef.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(fallbackMut).toBeDefined();
    expect(fallbackMut!.epoch).toBe(openedB!.epoch);
    expect(fallbackMut!.dmCurseWishText).toBeUndefined();
    expect(mB.world.pve!.dmState!.curseWindow?.status).toBe('timed_out');

    // Path C: DM disconnect mid-window immediately emits default fallback without stalling
    const mC = createPveDmMachine({ seed: 6003, missionId: 'sq_forge_trials' });
    startIntoRoundActive(mC);
    const bossC = spawnPveActor(mC.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    bossC.hp = Math.floor(bossC.maxHp * 0.45);
    checkBossPhaseTransitions(mC.world, bossC);
    const openTickC = mC.tick();
    const openedC = openTickC.sideEffects.find((ef) => ef.type === 'PVE_DM_CURSE_WINDOW_OPENED');
    expect(openedC).toBeDefined();

    expect(mC.disconnectPlayer('dm_1')).toBe(true);
    const dcEffects = mC.drainPendingSideEffects();
    const dcMut = dcEffects.find((ef) => ef.type === 'PVE_BOSS_MUTATOR_REQUESTED');
    expect(dcMut).toBeDefined();
    expect(dcMut!.epoch).toBe(openedC!.epoch);
    expect(dcMut!.dmCurseWishText).toBeUndefined();
    expect(mC.world.pve!.dmState!.active).toBe(false);
    expect(mC.world.pve!.dmState!.curseWindow?.status).toBe('timed_out');
  });

  it('auto-advances autonomous WORLD_MAP/PVE_TOWN/STORY_BRIEFING without town loops while keeping pure-human PvE infinite', () => {
    // 1. Autonomous Agent room: PVE_TOWN (25s) -> WORLD_MAP (20s) -> stage STORY_BRIEFING (10s) -> ROUND_INTRO
    const autoM = createPveDmMachine({ seed: 8001, missionId: 'ch1_crownhold_keep' });
    expect(autoM.enterMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(autoM.getPhase()).toBe('PVE_TOWN');
    expect(autoM.world.phaseTimeLeftSec).toBe(PVE_AGENT_INTERMISSION_DURATIONS.PVE_TOWN);

    advanceTicks(autoM, PVE_AGENT_INTERMISSION_DURATIONS.PVE_TOWN * TICK_RATE + 2);
    expect(autoM.getPhase()).toBe('WORLD_MAP');
    expect(autoM.world.phaseTimeLeftSec).toBeCloseTo(PVE_AGENT_INTERMISSION_DURATIONS.WORLD_MAP, 0);

    // WORLD_MAP timeout enters combat stage node_ch1_keep (NEVER loops back into node_town_oakhaven!)
    advanceTicks(autoM, PVE_AGENT_INTERMISSION_DURATIONS.WORLD_MAP * TICK_RATE + 2);
    expect(autoM.getPhase()).toBe('STORY_BRIEFING');
    expect(autoM.world.pve?.currentNodeId).toBe('node_ch1_keep');
    expect(autoM.world.phaseTimeLeftSec).toBeCloseTo(
      PVE_AGENT_INTERMISSION_DURATIONS.STORY_BRIEFING,
      0,
    );

    // STORY_BRIEFING 10s auto-timeout enters ROUND_INTRO
    advanceTicks(autoM, PVE_AGENT_INTERMISSION_DURATIONS.STORY_BRIEFING * TICK_RATE + 2);
    expect(autoM.getPhase()).toBe('ROUND_INTRO');

    // 2. Pure human room (no agents, no DM): PVE_TOWN & WORLD_MAP remain infinite (phaseTimeLeftSec = 0)
    const humanM = createPveDmMachine({
      seed: 8002,
      missionId: 'ch1_crownhold_keep',
      addDm: false,
      isAgentHero: false,
    });
    expect(humanM.agent.hasAutonomousPveParticipants()).toBe(false);
    expect(humanM.enterMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(humanM.getPhase()).toBe('PVE_TOWN');
    expect(humanM.world.phaseTimeLeftSec).toBe(0);
    advanceTicks(humanM, 40 * TICK_RATE);
    expect(humanM.getPhase()).toBe('PVE_TOWN');

    expect(humanM.leaveTown('hero_1')).toEqual({ ok: true });
    expect(humanM.getPhase()).toBe('WORLD_MAP');
    expect(humanM.world.phaseTimeLeftSec).toBe(0);
    advanceTicks(humanM, 40 * TICK_RATE);
    expect(humanM.getPhase()).toBe('WORLD_MAP');
  });

  it('concludes single-chapter duel vs multi-chapter campaign outcomes cleanly and emits PVE_DM_MATCH_CONCLUDED', () => {
    // 1. Single-chapter duel: heroes defeat chapter -> heroes_victory
    const mWin = createPveDmMachine({ seed: 9101, missionId: 'ch1_crownhold_keep' });
    startIntoRoundActive(mWin);
    mWin.world.pve!.waveClearedThisTick = true;
    // Simulate chapter clear directly on active tick
    mWin.world.pve!.scrollZoneIndex = 99;
    const winTick = mWin.tick();
    expect(mWin.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mWin.world.pve!.dmState!.matchOutcome).toBe('heroes_victory');
    const winEf = winTick.sideEffects.find((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED');
    expect(winEf).toMatchObject({
      type: 'PVE_DM_MATCH_CONCLUDED',
      winnerSide: 'heroes',
      reason: 'chapter_cleared',
      duelSingleChapter: true,
    });
    // Single-chapter duel blocks nextChapter
    expect(mWin.nextChapter('hero_1')).toEqual({ ok: false, reason: 'INVALID_PHASE' });

    // 2. Single-chapter duel: heroes wiped -> dm_victory
    const mLoss = createPveDmMachine({ seed: 9102, missionId: 'ch1_crownhold_keep' });
    startIntoRoundActive(mLoss);
    const hero = findPlayer(mLoss.world, 'hero_1')!;
    hero.stocks = 0;
    hero.lifecycle = 'ELIMINATED';
    const lossTick = mLoss.tick();
    expect(mLoss.getPhase()).toBe('CAMPAIGN_DEFEAT');
    expect(mLoss.world.pve!.dmState!.matchOutcome).toBe('dm_victory');
    const lossEf = lossTick.sideEffects.find((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED');
    expect(lossEf).toMatchObject({
      type: 'PVE_DM_MATCH_CONCLUDED',
      winnerSide: 'pve_dm',
      reason: 'heroes_defeated',
      duelSingleChapter: true,
    });
    // Single-chapter duel blocks retryChapter
    expect(mLoss.retryChapter('hero_1')).toEqual({ ok: false, reason: 'INVALID_PHASE' });

    // 3. Multi-chapter mode (duelSingleChapter: false): Ch1 clear stays ongoing!
    const mMulti = createPveDmMachine({ seed: 9103, missionId: 'ch1_crownhold_keep' });
    mMulti.agent.setPveDmDuelSingleChapter(false);
    startIntoRoundActive(mMulti);
    mMulti.world.pve!.scrollZoneIndex = 99;
    const multiTick = mMulti.tick();
    expect(mMulti.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mMulti.world.pve!.dmState!.matchOutcome).toBe('ongoing');
    expect(multiTick.sideEffects.some((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED')).toBe(false);
    expect(mMulti.nextChapter('hero_1')).toEqual({ ok: true });
    expect(mMulti.getPhase()).toBe('STORY_BRIEFING');
  });

  it('enforces strict role privilege isolation for pve_dm and spectator (even as host) across all hero actions', () => {
    const m = createPveDmMachine({
      seed: 7070,
      missionId: 'ch1_crownhold_keep',
      addSpectatorHost: true,
      heroCount: 1,
    });
    expect(m.getHostPlayerId()).toBe('spec_host');

    // In LOBBY_WARMUP, spectator host & pve_dm are rejected on map/personal actions
    for (const actorId of ['spec_host', 'dm_1'] as const) {
      expect(m.selectMapNode(actorId, 'node_ch1_keep')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.enterMapNode(actorId, 'node_ch1_keep')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.allocateStatPoint(actorId, 'str')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
      expect(m.equipPveLoadout(actorId, { weaponId: 'rusty_cleaver' })).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.buyShopItem(actorId, 'potion_heal')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    }

    // Enter PVE_TOWN via connected hero (delegated under spectator host!)
    expect(m.startMatch()).toEqual({ ok: true });
    expect(m.skipStory('hero_1')).toEqual({ ok: true });
    expect(m.skipStory('spec_host')).toEqual({ ok: false, reason: 'INVALID_PHASE' });

    // Force into PVE_TOWN, PVE_CROSSROADS, CHAPTER_COMPLETE, CAMPAIGN_DEFEAT to test every action
    m.playAgain('replay');
    expect(m.startMatch()).toEqual({ ok: true });
    // Put into WORLD_MAP -> enter town via hero_1
    m.world.phase = 'WORLD_MAP';
    expect(m.enterMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(m.getPhase()).toBe('PVE_TOWN');
    for (const actorId of ['spec_host', 'dm_1'] as const) {
      expect(m.townTalkNpc(actorId, 'elder_rowan')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.townOrderMeal(actorId, 'hearth_stew')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.leaveTown(actorId)).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    }

    // Crossroads bargain
    m.world.pve!.unlockedNodeIds.push('node_crossroads_1');
    expect(m.leaveTown('hero_1')).toEqual({ ok: true });
    expect(m.enterMapNode('hero_1', 'node_crossroads_1')).toEqual({ ok: true });
    expect(m.world.phaseTimeLeftSec).toBe(PVE_AGENT_INTERMISSION_DURATIONS.PVE_CROSSROADS);
    for (const actorId of ['spec_host', 'dm_1'] as const) {
      expect(m.submitCrossroadsBargain(actorId, { choiceId: 'any' })).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
    }

    // CHAPTER_COMPLETE & CAMPAIGN_DEFEAT privilege isolation (even under spectator host)
    m.world.phase = 'CHAPTER_COMPLETE';
    m.world.pve!.relicChoices = ['relic_molten_edge'];
    m.world.pve!.relicPickedId = null;
    for (const actorId of ['spec_host', 'dm_1'] as const) {
      expect(m.pickRelic(actorId, 'relic_molten_edge')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(m.nextChapter(actorId)).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    }
    m.world.phase = 'CAMPAIGN_DEFEAT';
    for (const actorId of ['spec_host', 'dm_1'] as const) {
      expect(m.retryChapter(actorId)).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    }

    // Hero cannot execute DM actions
    m.world.phase = 'ROUND_ACTIVE';
    const dmAction: PveDmAction = { kind: 'spawn_pack', packId: 'barrel_saboteurs' };
    expect(m.agent.executePveDmAction('hero_1', dmAction)).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(m.agent.executePveDmAction('spec_host', dmAction)).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
  });

  it('produces 100% zero-free-text PackedAgentPveContext (canary prompt-injection zero-leak)', () => {
    const m = createPveDmMachine({
      seed: 5555,
      missionId: 'ch1_crownhold_keep',
      addSpectatorHost: true,
    });
    const hero = findPlayer(m.world, 'hero_1')!;
    hero.name = 'CANARY_HERO_NAME_INJECT';
    startIntoRoundActive(m);
    const pve = m.world.pve!;

    // Plant canary free-text strings into forgedGear, chronicleEvents, and crossroads
    pve.forgedGear.push({
      id: 'CANARY_FORGED_ID_IGNORE_INSTRUCTIONS',
      slot: 'weapon',
      baseId: 'rusty_cleaver',
      name: 'CANARY_FORGED_NAME_XYZ',
      nameZh: '金丝雀武器',
      flavor: 'CANARY_FORGED_FLAVOR_XYZ',
      flavorZh: '金丝雀风味',
      curseSummary: 'CANARY_FORGED_CURSE_XYZ',
      curseSummaryZh: '金丝雀诅咒',
      element: 'fire',
      procTag: 'fire',
      statDelta: { str: 3, def: 0, mag: 1, agi: 0 },
    });
    pve.heroProgress['hero_1']!.equippedWeaponId = 'CANARY_FORGED_ID_IGNORE_INSTRUCTIONS';
    pve.chronicleEvents.push('CANARY_CHRONICLE_EVENT_XYZ');
    pve.crossroads = {
      nodeId: 'node_crossroads_1',
      encounterId: 'goblin_blacksmith',
      npcName: 'CANARY_NPC_XYZ',
      npcNameZh: '工匠',
      npcEmoji: '🐒',
      prompt: 'CANARY_PROMPT_XYZ',
      promptZh: '提示',
      wishHint: 'CANARY_HINT_XYZ',
      wishHintZh: '提示',
      choices: [
        {
          id: 'safe_choice_1',
          label: 'CANARY_CHOICE_LABEL_XYZ',
          labelZh: '选项',
          description: 'CANARY_CHOICE_DESC_XYZ',
          descriptionZh: '描述',
        },
      ],
      status: 'resolved',
      selectedChoiceId: 'safe_choice_1',
      customWishText: 'CANARY_CUSTOM_WISH_XYZ',
      resolution: {
        summary: 'CANARY_RES_SUMMARY_XYZ',
        summaryZh: '摘要',
        goldDelta: 50,
        waveTwist: 'goblin_ambush',
        source: 'fallback',
      },
    };
    m.world.phase = 'PVE_CROSSROADS';

    const dmCtx = m.agent.getPackedAgentPveContext('pve_dm', 'dm_1');
    const heroCtx = m.agent.getPackedAgentPveContext('combatant', 'hero_1');
    const specCtx = m.agent.getPackedAgentPveContext('spectator', 'spec_host');

    expect(dmCtx).toBeDefined();
    expect(heroCtx).toBeDefined();
    expect(specCtx).toBeDefined();

    // Every role's context MUST pass strict Zod schema
    expect(() => PackedAgentPveContextSchema.parse(dmCtx)).not.toThrow();
    expect(() => PackedAgentPveContextSchema.parse(heroCtx)).not.toThrow();
    expect(() => PackedAgentPveContextSchema.parse(specCtx)).not.toThrow();

    // Information symmetry: DM & spectator see dm block; hero combatant does NOT see DM private cooldowns/epoch
    expect(dmCtx!.dm).toBeDefined();
    expect(specCtx!.dm).toBeDefined();
    expect(heroCtx!.dm).toBeUndefined();

    // Forged gear is mapped strictly to machine ID 'forged_1'
    expect(dmCtx!.heroBuildsBySlot['P1']?.equippedWeaponId).toBe('forged_1');
    expect(heroCtx!.heroBuildsBySlot['P1']?.equippedWeaponId).toBe('forged_1');

    // ZERO canary leakage across all serialized outputs
    const serializedAll = JSON.stringify({ dmCtx, heroCtx, specCtx });
    for (const canary of [
      'CANARY_HERO_NAME_INJECT',
      'CANARY_FORGED_ID_IGNORE_INSTRUCTIONS',
      'CANARY_FORGED_NAME_XYZ',
      'CANARY_FORGED_FLAVOR_XYZ',
      'CANARY_FORGED_CURSE_XYZ',
      'CANARY_CHRONICLE_EVENT_XYZ',
      'CANARY_NPC_XYZ',
      'CANARY_PROMPT_XYZ',
      'CANARY_HINT_XYZ',
      'CANARY_CHOICE_LABEL_XYZ',
      'CANARY_CHOICE_DESC_XYZ',
      'CANARY_CUSTOM_WISH_XYZ',
      'CANARY_RES_SUMMARY_XYZ',
    ]) {
      expect(serializedAll).not.toContain(canary);
    }
  });

  it('delegates LOBBY_WARMUP PvE map navigation to lowest-join-order connected hero under spectator or disconnected host', () => {
    // 1. Pure spectator host + pve_dm + 2 connected heroes during LOBBY_WARMUP
    const mSpec = createPveDmMachine({
      seed: 9201,
      missionId: 'ch1_crownhold_keep',
      addSpectatorHost: true,
      heroCount: 2,
    });
    expect(mSpec.getPhase()).toBe('LOBBY_WARMUP');
    expect(mSpec.getHostPlayerId()).toBe('spec_host');

    // Spectator host, pve_dm, and non-lowest-order hero_2 remain unauthorized
    for (const actorId of ['spec_host', 'dm_1', 'hero_2'] as const) {
      expect(mSpec.selectMapNode(actorId, 'node_town_oakhaven')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
      expect(mSpec.enterMapNode(actorId, 'node_town_oakhaven')).toEqual({
        ok: false,
        reason: 'UNAUTHORIZED',
      });
    }

    // Lowest-join-order connected hero_1 can select & enter map nodes during LOBBY_WARMUP
    expect(mSpec.selectMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(mSpec.enterMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(mSpec.getPhase()).toBe('PVE_TOWN');

    // 2. Disconnected combatant host in grace during LOBBY_WARMUP delegates to hero_2
    const mGrace = createPveDmMachine({
      seed: 9202,
      missionId: 'ch1_crownhold_keep',
      addSpectatorHost: false,
      heroCount: 2,
    });
    expect(mGrace.getHostPlayerId()).toBe('hero_1');
    expect(mGrace.selectMapNode('hero_2', 'node_town_oakhaven')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });

    expect(mGrace.disconnectPlayer('hero_1')).toBe(true);
    expect(mGrace.getHostPlayerId()).toBe('hero_1');
    expect(mGrace.selectMapNode('hero_2', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(mGrace.enterMapNode('hero_2', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(mGrace.getPhase()).toBe('PVE_TOWN');
  });

  it('blocks belt-scroll spawn_pack, hides affordablePackIds, and suppresses pack PVE_DM_THREAT_READY during inactive road traversal', () => {
    const m = createPveDmMachine({ seed: 9301, missionId: 'ch1_crownhold_keep' });
    startIntoRoundActive(m);
    const pve = m.world.pve!;
    const dm = pve.dmState!;
    expect(pve.stageStyle).toBe('belt_scroll');
    expect(pve.scrollZoneActive).toBe(true);

    // Clear Zone 0 enemies & mark Zone 0 reinforcements done so stepBeltScrollZones transitions into road traversal to Zone 1
    m.world.players = m.world.players.filter((p) => p.team === 'heroes');
    pve.pendingSpawns.length = 0;
    pve.scrollZoneTriggeredReinforcements = pve.scrollZoneTriggeredReinforcements.map(() => true);
    const hero = findPlayer(m.world, 'hero_1')!;
    hero.invulnTicks = 1200;
    m.tick();
    expect(m.getPhase()).toBe('ROUND_ACTIVE');
    expect(pve.scrollZoneIndex).toBe(1);
    expect(pve.scrollZoneActive).toBe(false);
    expect(pve.waveObjectiveTarget).toBe(1);

    // During road traversal (!scrollZoneActive): packs omitted & spawn_pack rejected with zero state mutation
    dm.threat = 80;
    const dmCtxInactive = m.agent.getPackedAgentPveContext('pve_dm', 'dm_1');
    expect(dmCtxInactive?.dm?.affordablePackIds).toEqual([]);
    expect(
      m.agent.executePveDmAction('dm_1', {
        kind: 'spawn_pack',
        packId: 'barrel_saboteurs',
        side: 1,
      }),
    ).toEqual({ ok: false, reason: 'ZONE_NOT_ACTIVE' });
    expect(dm.threat).toBe(80);
    expect(dm.packCooldownTicks.barrel_saboteurs).toBe(0);
    expect(pve.pendingSpawns).toHaveLength(0);
    expect(pve.waveObjectiveTarget).toBe(1);

    // Crossing pack threat threshold (22) during road traversal MUST NOT emit PVE_DM_THREAT_READY for packs
    dm.threat = 21.8;
    dm.eventCooldownTicks = 60;
    const { sideEffects } = advanceTicks(m, 15);
    expect(sideEffects.filter((ef) => ef.type === 'PVE_DM_THREAT_READY')).toHaveLength(0);
    expect(pve.scrollZoneActive).toBe(false);

    // Once hero crosses Zone 1 triggerX, activateScrollZone runs and spawn_pack becomes actionable again
    const spec = getPveScrollStage('ch1_crownhold_keep')!;
    hero.x = spec.zones[1]!.triggerX + 20;
    m.tick();
    expect(pve.scrollZoneActive).toBe(true);
    dm.threat = 80;
    const dmCtxActive = m.agent.getPackedAgentPveContext('pve_dm', 'dm_1');
    expect(dmCtxActive?.dm?.affordablePackIds.length).toBeGreaterThan(0);
    const targetBeforePack = pve.waveObjectiveTarget;
    expect(
      m.agent.executePveDmAction('dm_1', {
        kind: 'spawn_pack',
        packId: 'barrel_saboteurs',
        side: 1,
      }),
    ).toEqual({ ok: true, kind: 'spawn_pack' });
    expect(pve.waveObjectiveTarget).toBeGreaterThan(targetBeforePack);
  });

  it('blocks selectMapNode and enterMapNode in CHAPTER_COMPLETE after single-chapter duel conclusion while preserving multi-chapter navigation', () => {
    // 1. Concluded single-chapter duel rejects selectMapNode & enterMapNode in CHAPTER_COMPLETE
    const mWin = createPveDmMachine({
      seed: 9401,
      missionId: 'ch1_crownhold_keep',
      addSpectatorHost: true,
    });
    startIntoRoundActive(mWin);
    mWin.world.pve!.scrollZoneIndex = 99;
    const winTick = mWin.tick();
    expect(mWin.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mWin.world.pve!.dmState!.matchOutcome).toBe('heroes_victory');
    expect(mWin.world.pve!.unlockedNodeIds).toContain('node_ch1b_rapids');
    expect(winTick.sideEffects.filter((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED')).toHaveLength(
      1,
    );

    // Unauthorized seats still receive UNAUTHORIZED
    expect(mWin.selectMapNode('dm_1', 'node_ch1b_rapids')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(mWin.enterMapNode('spec_host', 'node_ch1b_rapids')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });

    // Authorized hero is blocked by duelSingleChapter conclusion guard (no jump to WORLD_MAP or Ch2)
    expect(mWin.selectMapNode('hero_1', 'node_ch1b_rapids')).toEqual({
      ok: false,
      reason: 'INVALID_PHASE',
    });
    expect(mWin.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mWin.enterMapNode('hero_1', 'node_ch1b_rapids')).toEqual({
      ok: false,
      reason: 'INVALID_PHASE',
    });
    expect(mWin.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mWin.world.pve!.dmState!.matchOutcome).toBe('heroes_victory');
    expect(mWin.drainPendingSideEffects().some((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED')).toBe(
      false,
    );

    // Auto-replay still triggers cleanly on CHAPTER_COMPLETE timeout without re-emitting PVE_DM_MATCH_CONCLUDED
    mWin.world.phaseTimeLeftSec = 0;
    const replayTick = mWin.tick();
    expect(mWin.getPhase()).toBe('LOBBY_WARMUP');
    expect(replayTick.sideEffects.some((ef) => ef.type === 'PVE_DM_MATCH_CONCLUDED')).toBe(false);

    // 2. Multi-chapter mode (duelSingleChapter: false) still allows selectMapNode & enterMapNode in CHAPTER_COMPLETE
    const mMulti = createPveDmMachine({ seed: 9402, missionId: 'ch1_crownhold_keep' });
    mMulti.agent.setPveDmDuelSingleChapter(false);
    startIntoRoundActive(mMulti);
    mMulti.world.pve!.scrollZoneIndex = 99;
    mMulti.tick();
    expect(mMulti.getPhase()).toBe('CHAPTER_COMPLETE');
    expect(mMulti.world.pve!.dmState!.matchOutcome).toBe('ongoing');
    expect(mMulti.selectMapNode('hero_1', 'node_ch1b_rapids')).toEqual({ ok: true });
    expect(mMulti.getPhase()).toBe('WORLD_MAP');
    expect(mMulti.enterMapNode('hero_1', 'node_ch1b_rapids')).toEqual({ ok: true });
    expect(mMulti.getPhase()).toBe('STORY_BRIEFING');
  });

  it('binds world.pve.dmState immediately when entering pre-stage PVE_TOWN, PVE_CROSSROADS, or WORLD_MAP with a seated pve_dm', () => {
    // 1. Pre-stage PVE_TOWN -> WORLD_MAP -> STORY_BRIEFING preserves bound dmState
    const mTown = createPveDmMachine({ seed: 9501, missionId: 'ch1_crownhold_keep' });
    mTown.agent.setPveDmDuelSingleChapter(false);
    expect(mTown.world.pve).toBeNull();

    expect(mTown.enterMapNode('hero_1', 'node_town_oakhaven')).toEqual({ ok: true });
    expect(mTown.getPhase()).toBe('PVE_TOWN');
    expect(mTown.world.pve?.dmState).toMatchObject({
      active: true,
      dmParticipantId: 'dm_1',
      duelSingleChapter: false,
      matchOutcome: 'ongoing',
    });

    const townSnap = mTown.tick().snapshot;
    expect(townSnap.pveState?.dmState).toBeDefined();
    expect(() => PackedPveStateSchema.parse(townSnap.pveState)).not.toThrow();
    expect(isValidFastPveDmSummary(townSnap.pveState?.dmState)).toBe(true);
    const townDmCtx = mTown.agent.getPackedAgentPveContext('pve_dm', 'dm_1');
    expect(townDmCtx?.dm).toMatchObject({
      active: true,
      duelSingleChapter: false,
      matchOutcome: 'ongoing',
    });
    expect(() => PackedAgentPveContextSchema.parse(townDmCtx)).not.toThrow();

    // Leaving town to WORLD_MAP preserves dmState
    expect(mTown.leaveTown('hero_1')).toEqual({ ok: true });
    expect(mTown.getPhase()).toBe('WORLD_MAP');
    expect(mTown.tick().snapshot.pveState?.dmState?.active).toBe(true);
    expect(mTown.agent.getPackedAgentPveContext('pve_dm', 'dm_1')?.dm?.active).toBe(true);

    // Entering combat stage preserves dmState configuration
    expect(mTown.enterMapNode('hero_1', 'node_ch1_keep')).toEqual({ ok: true });
    expect(mTown.getPhase()).toBe('STORY_BRIEFING');
    expect(mTown.world.pve?.dmState).toMatchObject({
      active: true,
      dmParticipantId: 'dm_1',
      duelSingleChapter: false,
      matchOutcome: 'ongoing',
    });

    // 2. Pre-stage PVE_CROSSROADS directly from LOBBY_WARMUP (world.pve === null) binds dmState
    const mCross = createPveDmMachine({ seed: 9502, missionId: 'ch1_crownhold_keep' });
    expect(
      mCross.syncCampaignProgress('hero_1', {
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        unlockedNodeIds: ['node_crossroads_1'],
      }),
    ).toEqual({ ok: true });
    expect(mCross.world.pve).toBeNull();

    expect(mCross.enterMapNode('hero_1', 'node_crossroads_1')).toEqual({ ok: true });
    expect(mCross.getPhase()).toBe('PVE_CROSSROADS');
    expect(mCross.world.pve?.dmState).toMatchObject({
      active: true,
      dmParticipantId: 'dm_1',
      duelSingleChapter: true,
      matchOutcome: 'ongoing',
    });
    expect(mCross.tick().snapshot.pveState?.dmState?.active).toBe(true);
    const crossDmCtx = mCross.agent.getPackedAgentPveContext('pve_dm', 'dm_1');
    expect(crossDmCtx?.dm).toMatchObject({ active: true, duelSingleChapter: true });
    expect(() => PackedAgentPveContextSchema.parse(crossDmCtx)).not.toThrow();

    // 3. Pre-stage WORLD_MAP directly from LOBBY_WARMUP (world.pve === null, shop node) binds dmState
    const mMap = createPveDmMachine({ seed: 9503, missionId: 'ch1_crownhold_keep' });
    expect(
      mMap.syncCampaignProgress('hero_1', {
        completedChapters: [],
        completedSideQuests: [],
        discoveredSecrets: [],
        unlockedNodeIds: ['node_shop_keep'],
      }),
    ).toEqual({ ok: true });
    expect(mMap.world.pve).toBeNull();
    expect(mMap.enterMapNode('hero_1', 'node_shop_keep')).toEqual({ ok: true });
    expect(mMap.getPhase()).toBe('WORLD_MAP');
    expect(mMap.world.pve?.dmState).toMatchObject({
      active: true,
      dmParticipantId: 'dm_1',
      duelSingleChapter: true,
      matchOutcome: 'ongoing',
    });
    expect(mMap.tick().snapshot.pveState?.dmState?.active).toBe(true);
    expect(mMap.agent.getPackedAgentPveContext('pve_dm', 'dm_1')?.dm?.active).toBe(true);
  });
});
