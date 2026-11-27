import {
  ServerSnapshotSchema,
  type GamePhase,
  type ModHookName,
  type ModRuntimePort,
  type RuleDeckSnapshot,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CircuitBreaker,
  MatchMachine,
  ResourceQuotaTracker,
  buildServerSnapshot,
  createWorld,
  stepSimulation,
} from '../index.js';
import { applyCombatHit } from '../sim/combat/hitResolution.js';
import { stepBlastZonesAndStocks } from '../sim/combat/koAndSuddenDeath.js';
import { applyPassiveCorrosionDamage } from '../sim/combat/knockbackAndShield.js';
import { createEmptyTickPhysicsEvents } from '../sim/physics.js';
import {
  finalizePveEnemyDefeat,
  handlePveBossRingOutBreak,
  setupPveHeroesForMission,
  startPveWave,
  unlockEasterEgg,
} from '../sim/pve.js';
import { spawnPveActor } from '../sim/pve/spawner.js';
import * as packersModule from '../sim/snapshot/packers.js';
import { dispatchSingleModHook } from '../sim/step/modHookDispatch.js';
import { getOrCreatePlayerTelemetry } from '../sim/world.js';
import { stripNonRoomActors } from '../state/rosterQueries.js';

function createDeckSnapshot(deckId = 'deck_abort_test'): RuleDeckSnapshot {
  return {
    schemaVersion: 1,
    deckId,
    title: 'Abort Deck',
    createdAt: '2026-01-01T00:00:00.000Z',
    rules: [
      {
        meta: {
          id: 'rule_moon_boots',
          title: 'Moon Boots',
          monkeyPawNote: 'Low gravity bounce for all fighters.',
          category: 'physics',
          iconEmoji: '🌙',
          fairnessMode: 'symmetric',
        },
        code: 'exports.onRoundStart = function (world, api) { api.setArenaRule({ gravityY: 600 }); };',
      },
    ],
  };
}

function makeFakeRuntime(exportedHooks: readonly ModHookName[]): {
  readonly runtime: ModRuntimePort;
  readonly dispatchSpy: ReturnType<typeof vi.fn>;
} {
  const hookSet = new Set<ModHookName>(exportedHooks);
  const dispatchSpy = vi.fn(() => ({
    ok: true,
    commands: [],
    cpuMs: 0.1,
    timedOut: false,
    oom: false,
    batchTooLarge: false,
    storeTooLarge: false,
  }));
  const runtime: ModRuntimePort = {
    loadMod: (modId) => ({
      ok: true,
      info: { modId, hooks: [...exportedHooks], initCpuMs: 0.1 },
    }),
    resetRound: () => {},
    unloadMod: () => {},
    hasHook: (_modId, hook) => hookSet.has(hook),
    dispatchHook: dispatchSpy as ModRuntimePort['dispatchHook'],
    disposeAll: () => {},
  };
  return { runtime, dispatchSpy };
}

describe('MatchMachine.abortMatch & engine 30Hz optimizations', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('abortMatch authorization, phase coverage, deck & spectator resets', () => {
    it('rejects LOBBY_WARMUP with INVALID_PHASE and non-host/unknown with UNAUTHORIZED', () => {
      const machine = new MatchMachine({ roomId: 'r_auth', roomCode: 'AUTH1', matchSeed: 101 });
      machine.addPlayer({ id: 'p1', name: 'Host' });
      machine.addPlayer({ id: 'p2', name: 'Guest' });

      expect(machine.abortMatch('p1')).toEqual({ ok: false, reason: 'INVALID_PHASE' });
      expect(machine.abortMatch('p2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
      expect(machine.abortMatch('ghost')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });

      expect(machine.startMatch().ok).toBe(true);
      expect(machine.getPhase()).toBe('ROUND_INTRO');
      expect(machine.abortMatch('p2')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
      expect(machine.abortMatch('ghost')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
      expect(machine.getPhase()).toBe('ROUND_INTRO');
    });

    it('cleanly aborts PvP matches from every active/intermission phase and promotes queued spectators', () => {
      const pvpPhases: readonly GamePhase[] = [
        'ROUND_INTRO',
        'ROUND_ACTIVE',
        'ROUND_END',
        'WISH_PHASE',
        'COMPILING',
        'CARD_REVEAL',
        'MATCH_AWARDS',
      ];

      for (const phase of pvpPhases) {
        const machine = new MatchMachine({
          roomId: `r_pvp_${phase}`,
          roomCode: 'PVP01',
          matchSeed: 202,
        });
        machine.addPlayer({ id: 'h1', name: 'Host' });
        machine.addPlayer({ id: 'g1', name: 'Guest' });
        expect(machine.startMatch().ok).toBe(true);

        // Late joiner arrives mid-match as SPECTATOR_QUEUED
        const late = machine.addPlayer({ id: 'spec1', name: 'Watcher' });
        expect(late.ok).toBe(true);
        expect(late.player?.lifecycle).toBe('SPECTATOR_QUEUED');

        // Mutate match phase & player damage/stocks to simulate mid-match state
        machine.world.phase = phase;
        machine.world.phaseTimeLeftSec = 12;
        const hostPlayer = machine.world.players.find((p) => p.id === 'h1')!;
        hostPlayer.damagePct = 145;
        hostPlayer.stocks = 1;
        machine.drainPendingSideEffects();

        const prevMatchId = machine.getMatchId();
        const res = machine.abortMatch('h1');
        expect(res).toEqual({ ok: true });
        expect(machine.getPhase()).toBe('LOBBY_WARMUP');
        expect(machine.getMatchId()).not.toBe(prevMatchId);
        expect(machine.world.round).toBe(0);
        expect(machine.world.phaseTimeLeftSec).toBe(0);
        expect(machine.getActiveRules()).toHaveLength(0);

        const effects = machine.drainPendingSideEffects();
        expect(
          effects.some(
            (e) => e.type === 'PHASE_CHANGED' && e.from === phase && e.to === 'LOBBY_WARMUP',
          ),
        ).toBe(true);

        for (const p of machine.world.players) {
          expect(p.lifecycle).toBe('ALIVE');
          expect(p.damagePct).toBe(0);
          expect(p.stocks).toBe(machine.getConfig().stocks);
        }
      }
    });

    it('reloads originalDeck on abortMatch for pure_deck_replay rooms', () => {
      const { runtime } = makeFakeRuntime(['onRoundStart']);
      const machine = new MatchMachine({
        roomId: 'r_deck',
        roomCode: 'DCK01',
        matchSeed: 303,
        modRuntime: runtime,
      });
      machine.addPlayer({ id: 'h1', name: 'Host' });
      machine.addPlayer({ id: 'g1', name: 'Guest' });
      machine.loadDeck(createDeckSnapshot(), { pureDeckReplay: true });
      expect(machine.getActiveRules()).toHaveLength(1);

      expect(machine.startMatch().ok).toBe(true);
      expect(machine.abortMatch('h1')).toEqual({ ok: true });
      expect(machine.getPhase()).toBe('LOBBY_WARMUP');
      expect(machine.getConfig().matchMode).toBe('pure_deck_replay');
      expect(machine.getActiveRules()).toHaveLength(1);
    });

    it('cleanly aborts PvE campaign matches from every PvE phase and strips enemies/pve state', () => {
      const pvePhases: readonly GamePhase[] = [
        'STORY_BRIEFING',
        'ROUND_INTRO',
        'ROUND_ACTIVE',
        'WAVE_CLEAR',
        'CHAPTER_COMPLETE',
        'CAMPAIGN_VICTORY',
        'CAMPAIGN_DEFEAT',
      ];

      for (const phase of pvePhases) {
        const machine = new MatchMachine({
          roomId: `r_pve_${phase}`,
          roomCode: 'PVE01',
          matchSeed: 404,
          config: {
            matchMode: 'pve_campaign',
            campaignMissionId: 'ch1_crownhold_keep',
            difficulty: 'normal',
          },
        });
        machine.addPlayer({ id: 'h1', name: 'HeroHost', fighterId: 'bramble' });
        expect(machine.startMatch().ok).toBe(true);
        expect(machine.getPhase()).toBe('STORY_BRIEFING');
        if (phase !== 'STORY_BRIEFING') {
          expect(machine.skipStory('h1').ok).toBe(true);
          for (let i = 0; i < 120 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
            machine.tick();
          }
          expect(machine.world.pve).not.toBeNull();
          machine.world.phase = phase;
        }
        machine.drainPendingSideEffects();

        const res = machine.abortMatch('h1');
        expect(res).toEqual({ ok: true });
        expect(machine.getPhase()).toBe('LOBBY_WARMUP');
        expect(machine.world.pve).toBeNull();
        expect(
          machine.world.players.every((p) => p.team !== 'enemies' && p.team !== 'neutral'),
        ).toBe(true);
        const effects = machine.drainPendingSideEffects();
        expect(
          effects.some(
            (e) => e.type === 'PHASE_CHANGED' && e.from === phase && e.to === 'LOBBY_WARMUP',
          ),
        ).toBe(true);
      }
    });
  });

  describe('Single buildServerSnapshot per tick & cached platform/prop packing', () => {
    it('packs platforms strictly once per MatchMachine.tick() even on phase change and PvE dirty ticks', () => {
      const packPlatformsSpy = vi.spyOn(packersModule, 'packSnapshotPlatforms');
      const machine = new MatchMachine({
        roomId: 'r_snap_once',
        roomCode: 'SNP01',
        matchSeed: 505,
        config: {
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        },
      });
      machine.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'voltbean' });
      expect(machine.startMatch().ok).toBe(true);
      expect(machine.skipStory('h1').ok).toBe(true);

      // Step through ROUND_INTRO into ROUND_ACTIVE (covers both steady ticks & phaseChanged tick!)
      let sawPhaseChange = false;
      for (let i = 0; i < 120; i++) {
        packPlatformsSpy.mockClear();
        const res = machine.tick();
        expect(packPlatformsSpy).toHaveBeenCalledTimes(1);
        expect(ServerSnapshotSchema.safeParse(res.snapshot).success).toBe(true);
        if (res.phaseChanged) {
          sawPhaseChange = true;
          break;
        }
      }
      expect(sawPhaseChange).toBe(true);

      // Step active PvE ticks (including wave spawn dirtyRoomState ticks) -> still 1 pack per tick!
      for (let i = 0; i < 10; i++) {
        packPlatformsSpy.mockClear();
        const res = machine.tick();
        expect(packPlatformsSpy).toHaveBeenCalledTimes(1);
        expect(ServerSnapshotSchema.safeParse(res.snapshot).success).toBe(true);
      }
    });

    it('reuses cached PackedPlatform and PackedProp objects across ticks when unchanged and invalidates on mutation', () => {
      const world = createWorld({ mapId: 'classic_ring', phase: 'ROUND_ACTIVE' });
      const snap1 = buildServerSnapshot(world);
      const snap2 = buildServerSnapshot(world);

      expect(snap1.arena.platforms.length).toBeGreaterThan(0);
      expect(snap2.arena.platforms[0]).toBe(snap1.arena.platforms[0]);
      if (snap1.arena.props.length > 0) {
        expect(snap2.arena.props[0]).toBe(snap1.arena.props[0]);
      }

      // Mutate a platform -> cache invalidates cleanly for that platform only
      const plat0 = world.arena.platforms[0]!;
      plat0.x += 12;
      const snap3 = buildServerSnapshot(world);
      expect(snap3.arena.platforms[0]).not.toBe(snap1.arena.platforms[0]);
      expect(snap3.arena.platforms[0]?.x).toBeCloseTo(snap1.arena.platforms[0]!.x + 12, 1);
      if (snap1.arena.platforms.length > 1) {
        expect(snap3.arena.platforms[1]).toBe(snap1.arena.platforms[1]);
      }
    });
  });

  describe('Lazy buildWorldView + JSON.stringify for QuickJS mod hooks', () => {
    it('skips JSON.stringify(buildWorldView) when active mods export no hooks firing on that tick', () => {
      const world = createWorld({ phase: 'ROUND_ACTIVE', round: 1, phaseTimeLeftSec: 60 });
      world.roundTick = 5;
      world.activeModSlots.push({
        modId: 'mod_out_only',
        slotIndex: 0,
        activatedAtRound: 1,
        activatedOrder: 1,
        status: 'ACTIVE',
        roundStartFired: true,
      });

      const { runtime, dispatchSpy } = makeFakeRuntime(['onPlayerOut']);
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();
      const stringifySpy = vi.spyOn(JSON, 'stringify');

      // Quiet tick: no outEvents, no onTick exported -> zero JSON.stringify calls!
      stepSimulation(world, { modRuntime: runtime, quotaTracker: qt, circuitBreaker: cb });
      expect(dispatchSpy).not.toHaveBeenCalled();
      expect(stringifySpy).not.toHaveBeenCalled();

      // Tick with an injected outEvent -> serializes WorldView lazily exactly once!
      stepSimulation(world, {
        modRuntime: runtime,
        quotaTracker: qt,
        circuitBreaker: cb,
        injectedHookEvents: {
          outEvents: [{ playerId: 'p1', killerId: null, x: 0, y: 900, aliveCount: 1 }],
        },
      });
      expect(dispatchSpy).toHaveBeenCalledTimes(1);
      expect(stringifySpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('PvE telemetry cleanup', () => {
    it('does not retain pve_* enemy keys in world.telemetry.byPlayer after combat hits and enemy defeat', () => {
      const machine = new MatchMachine({
        roomId: 'r_pve_tel',
        roomCode: 'TEL01',
        matchSeed: 606,
        config: {
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        },
      });
      machine.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
      expect(machine.startMatch().ok).toBe(true);
      expect(machine.skipStory('h1').ok).toBe(true);
      for (let i = 0; i < 150 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
        machine.tick();
      }
      // Advance hero past Zone 0 triggerX so belt-scroll ambush zone locks & spawns enemies
      const h1 = machine.world.players.find((p) => p.id === 'h1')!;
      h1.x = 950;
      for (let i = 0; i < 40; i++) {
        machine.tick();
      }

      const hero = machine.world.players.find((p) => p.id === 'h1')!;
      const enemy = machine.world.players.find((p) => p.team === 'enemies');
      expect(enemy).toBeDefined();
      if (!enemy) return;

      // Enemy hits hero -> must NOT create a telemetry entry for disposable enemy
      const events = createEmptyTickPhysicsEvents();
      hero.invulnTicks = 0;
      applyCombatHit(machine.world, events, {
        attacker: enemy,
        victim: hero,
        damage: 8,
        baseKb: 180,
        kbScaling: 120,
        dirX: 1,
        dirY: -0.3,
        attackKind: 'jab_1',
      });
      expect(machine.world.telemetry.byPlayer.has(enemy.id)).toBe(false);

      // Even if a transient enemy key is manually present, finalizePveEnemyDefeat prunes it
      getOrCreatePlayerTelemetry(machine.world.telemetry, enemy.id).slapHits = 3;
      expect(machine.world.telemetry.byPlayer.has(enemy.id)).toBe(true);

      finalizePveEnemyDefeat(machine.world, enemy, hero, 'hp');
      expect(machine.world.telemetry.byPlayer.has(enemy.id)).toBe(false);
      expect(machine.world.telemetry.byPlayer.get('h1')?.kos).toBeGreaterThanOrEqual(1);
    });

    it('guards lingering pve_* acid_pool corrosion, startPveWave surviving-enemy splices, and boss_* mutator hooks from inserting ephemeral telemetry keys', () => {
      const machine = new MatchMachine({
        roomId: 'r_pve_ephemeral',
        roomCode: 'EPH01',
        matchSeed: 707,
        config: {
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        },
      });
      machine.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
      expect(machine.startMatch().ok).toBe(true);
      expect(machine.skipStory('h1').ok).toBe(true);
      for (let i = 0; i < 150 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
        machine.tick();
      }
      const h1Eph = machine.world.players.find((p) => p.id === 'h1')!;
      h1Eph.x = 950;
      for (let i = 0; i < 40; i++) {
        machine.tick();
      }

      const hero = machine.world.players.find((p) => p.id === 'h1')!;
      const enemies = machine.world.players.filter((p) => p.team === 'enemies');
      expect(enemies.length).toBeGreaterThanOrEqual(1);
      const deadEnemy = enemies[0]!;
      const deadEnemyId = deadEnemy.id;

      // 1. Defeat enemy, then apply lingering acid_pool passive corrosion owned by dead pve_* enemy
      finalizePveEnemyDefeat(machine.world, deadEnemy, hero, 'hp');
      expect(machine.world.telemetry.byPlayer.has(deadEnemyId)).toBe(false);
      hero.invulnTicks = 0;
      const dmgBefore = hero.damagePct;
      const applied = applyPassiveCorrosionDamage(machine.world, {
        attacker: null,
        attackerId: deadEnemyId,
        attackerTeam: 'enemies',
        victim: hero,
        damage: 6,
      });
      expect(applied).toBe(true);
      expect(hero.damagePct).toBeCloseTo(dmgBefore + 6, 4);
      expect(machine.world.telemetry.byPlayer.has(deadEnemyId)).toBe(false);

      // 2. startPveWave splices surviving enemies & deletes any stale telemetry entries
      const survivor = machine.world.players.find((p) => p.team === 'enemies');
      expect(survivor).toBeDefined();
      if (survivor) {
        getOrCreatePlayerTelemetry(machine.world.telemetry, survivor.id).damageDealt = 12;
        expect(machine.world.telemetry.byPlayer.has(survivor.id)).toBe(true);
        startPveWave(machine.world, 2);
        expect(machine.world.telemetry.byPlayer.has(survivor.id)).toBe(false);
      }

      // 3. Boss mutator hook (authorId: 'boss_*') must NOT create telemetry entry; tracked hero author DOES
      const emittingRuntime: ModRuntimePort = {
        loadMod: (modId) => ({
          ok: true,
          info: { modId, hooks: ['onRoundStart'], initCpuMs: 0.1 },
        }),
        resetRound: () => {},
        unloadMod: () => {},
        hasHook: () => true,
        dispatchHook: () => ({
          ok: true,
          commands: [{ type: 'setArenaRule', patch: { gravityY: 760 } }],
          cpuMs: 0.1,
          timedOut: false,
          oom: false,
          batchTooLarge: false,
          storeTooLarge: false,
        }),
        disposeAll: () => {},
      };
      const qt = new ResourceQuotaTracker(0);
      const cb = new CircuitBreaker();

      const bossRes = dispatchSingleModHook('onRoundStart', undefined, {
        world: machine.world,
        slot: {
          modId: 'mod_boss_mut',
          authorId: 'boss_iron_ape',
          slotIndex: 0,
          activatedAtRound: 1,
          activatedOrder: 1,
          status: 'ACTIVE',
        },
        modRuntime: emittingRuntime,
        quotaTracker: qt,
        circuitBreaker: cb,
        worldJson: '{}',
        finalizeModTick: true,
      });
      expect(bossRes.executed).toBe(true);
      expect(bossRes.record?.commands.observedEffects).toBeGreaterThan(0);
      expect(machine.world.telemetry.byPlayer.has('boss_iron_ape')).toBe(false);

      const heroRes = dispatchSingleModHook('onRoundStart', undefined, {
        world: machine.world,
        slot: {
          modId: 'mod_hero_wish',
          authorId: 'h1',
          slotIndex: 1,
          activatedAtRound: 1,
          activatedOrder: 2,
          status: 'ACTIVE',
        },
        modRuntime: emittingRuntime,
        quotaTracker: qt,
        circuitBreaker: cb,
        worldJson: '{}',
        finalizeModTick: true,
      });
      expect(heroRes.executed).toBe(true);
      expect(machine.world.telemetry.byPlayer.get('h1')?.modEffectsTriggered).toBeGreaterThan(0);
    });

    it('excludes befriended peach_courier and untracked easter-egg discoverers from telemetry and prunes courier keys on wave/ringout/mission cleanup', () => {
      const machine = new MatchMachine({
        roomId: 'r_pve_courier_tel',
        roomCode: 'CR01',
        matchSeed: 808,
        config: {
          matchMode: 'pve_campaign',
          campaignMissionId: 'ch1_crownhold_keep',
          difficulty: 'normal',
        },
      });
      machine.addPlayer({ id: 'h1', name: 'Hero', fighterId: 'bramble' });
      expect(machine.startMatch().ok).toBe(true);
      expect(machine.skipStory('h1').ok).toBe(true);
      for (let i = 0; i < 150 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
        machine.tick();
      }
      for (let i = 0; i < 40; i++) {
        machine.tick();
      }

      // 1. Neutral peach_courier telemetry key is pruned on startPveWave
      const neutralCourier = spawnPveActor(machine.world, {
        archetypeId: 'peach_courier',
        role: 'courier',
        side: 1,
        delayRemainingSec: 0,
      });
      expect(neutralCourier).not.toBeNull();
      if (!neutralCourier) return;
      getOrCreatePlayerTelemetry(machine.world.telemetry, neutralCourier.id).edgeTicks = 4;
      expect(machine.world.telemetry.byPlayer.has(neutralCourier.id)).toBe(true);
      startPveWave(machine.world, 2);
      expect(machine.world.telemetry.byPlayer.has(neutralCourier.id)).toBe(false);

      // 2. Befriended peach_courier (team='heroes', role='ally', enemyKind='peach_courier')
      //    never creates telemetry entries on enemy defeat, boss ring-out break, or easter egg unlock
      const alliedCourier = spawnPveActor(machine.world, {
        archetypeId: 'peach_courier',
        role: 'courier',
        side: -1,
        delayRemainingSec: 0,
      });
      expect(alliedCourier).not.toBeNull();
      if (!alliedCourier) return;
      alliedCourier.team = 'heroes';
      alliedCourier.role = 'ally';
      if (machine.world.pve) {
        machine.world.pve.mercyCourierId = alliedCourier.id;
        machine.world.pve.mercyCourierAllied = true;
      }

      const waveEnemy = machine.world.players.find((p) => p.team === 'enemies');
      expect(waveEnemy).toBeDefined();
      if (waveEnemy) {
        finalizePveEnemyDefeat(machine.world, waveEnemy, alliedCourier, 'hp');
        expect(machine.world.telemetry.byPlayer.has(alliedCourier.id)).toBe(false);
      }

      const boss = spawnPveActor(machine.world, {
        archetypeId: 'warden_crag',
        role: 'boss',
        side: 0,
        delayRemainingSec: 0,
      });
      expect(boss).not.toBeNull();
      if (boss) {
        boss.lastHitBy = alliedCourier.id;
        handlePveBossRingOutBreak(machine.world, boss, 'side');
        expect(machine.world.telemetry.byPlayer.has(alliedCourier.id)).toBe(false);
      }

      unlockEasterEgg(machine.world, 'easter_golden_paw', alliedCourier.id);
      unlockEasterEgg(machine.world, 'easter_oracle_prophecy', 'disconnected_hero_ghost');
      expect(machine.world.telemetry.byPlayer.has(alliedCourier.id)).toBe(false);
      expect(machine.world.telemetry.byPlayer.has('disconnected_hero_ghost')).toBe(false);

      // 3. Ring-out of befriended peach_courier prunes any manually-seeded telemetry key
      getOrCreatePlayerTelemetry(machine.world.telemetry, alliedCourier.id).kos = 1;
      alliedCourier.x = machine.world.arena.blastZone.right + 50;
      alliedCourier.lifecycle = 'ALIVE';
      stepBlastZonesAndStocks(machine.world, createEmptyTickPhysicsEvents());
      expect(machine.world.telemetry.byPlayer.has(alliedCourier.id)).toBe(false);

      // 4. setupPveHeroesForMission & stripNonRoomActors prune non-room actor telemetry keys
      const courierForMission = spawnPveActor(machine.world, {
        archetypeId: 'peach_courier',
        role: 'courier',
        side: 1,
        delayRemainingSec: 0,
      });
      if (courierForMission) {
        courierForMission.team = 'heroes';
        courierForMission.role = 'ally';
        getOrCreatePlayerTelemetry(machine.world.telemetry, courierForMission.id).kos = 2;
        setupPveHeroesForMission(machine.world);
        expect(machine.world.telemetry.byPlayer.has(courierForMission.id)).toBe(false);
      }

      const courierForStrip = spawnPveActor(machine.world, {
        archetypeId: 'peach_courier',
        role: 'courier',
        side: 1,
        delayRemainingSec: 0,
      });
      if (courierForStrip) {
        courierForStrip.team = 'heroes';
        courierForStrip.role = 'ally';
        getOrCreatePlayerTelemetry(machine.world.telemetry, courierForStrip.id).kos = 3;
        stripNonRoomActors(machine.world);
        expect(machine.world.telemetry.byPlayer.has(courierForStrip.id)).toBe(false);
      }
    });
  });
});
