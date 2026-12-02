import {
  DEFAULT_GEMINI_MODEL,
  type LlmCompileRequest,
  type LlmProviderAdapter,
} from '@monkeys-law/compiler';
import {
  MatchMachine,
  checkBossPhaseTransitions,
  spawnPveActor,
  type MatchSideEffect,
} from '@monkeys-law/engine';
import {
  PHASE_DURATIONS,
  PackedAgentPveContextSchema,
  TICK_RATE,
  type ServerMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { CompileQueue } from '../api/compileQueue.js';
import { LlmQuotaManager, RoomLlmKeyVault } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { isBlockedByConnectedHost } from '../rooms/instance/pveAuthAndSync.js';
import {
  PveDirectorCoordinator,
  type PveDirectorHost,
} from '../rooms/instance/pveDirectorCoordinator.js';
import { dispatchRoomSideEffects } from '../rooms/instance/sideEffects.js';
import { waitUntil } from './testHelpers.js';

const VALID_CURSE_MOD_JSON = JSON.stringify({
  title: 'Abyssal Low-G Hex',
  titleZh: '深渊低重诅咒',
  monkeyPawNote: 'Everyone leaps higher while healing snacks occasionally drop.',
  monkeyPawNoteZh: '全员跳跃更高，同时偶发补给掉落。',
  category: 'physics',
  iconEmoji: '🌙',
  fairnessMode: 'symmetric',
  code: [
    'exports.onRoundStart = function (world, api) {',
    "  api.setArenaRule({ gravityY: 420, themeTint: '#1E293B' });",
    "  api.spawnLoot('food_drumstick', 0, -40);",
    "  api.announce('DM HEX: Lunar Arena!', 'warning', '城主诅咒：低重战局！');",
    "  api.playSfx('event_alert');",
    '};',
  ].join('\n'),
});

const UNSAFE_CURSE_MOD_JSON = JSON.stringify({
  title: 'Malicious Hex',
  titleZh: '非法规则',
  monkeyPawNote: 'Should be rejected by zero-key worker AST gate.',
  monkeyPawNoteZh: '应被无密钥工作线程拦截。',
  category: 'hazard',
  iconEmoji: '⚠️',
  fairnessMode: 'symmetric',
  code: 'exports.onRoundStart = function () { eval("1+1"); };',
});

function createHarness(opts: { readonly rawLlmText?: string; readonly fallbackOnly?: boolean }) {
  const db = openSharedSqliteDb(':memory:');
  const vault = new RoomLlmKeyVault();
  const compileQueue = new CompileQueue({ workerCount: 1 });
  const requests: LlmCompileRequest[] = [];
  const adapter: LlmProviderAdapter = {
    provider: 'gemini',
    model: DEFAULT_GEMINI_MODEL,
    async generateJson(req) {
      requests.push(req);
      return { httpStatus: 200, rawText: opts.rawLlmText ?? VALID_CURSE_MOD_JSON };
    },
  };
  const quotaManager = new LlmQuotaManager({
    db,
    platformProvider: 'gemini',
    ...(opts.fallbackOnly ? {} : { platformApiKey: 'test-dm-curse-platform-key' }),
    platformDailyPerIp: 100,
    platformDailyGlobalCap: 500,
    platformMatchCap: 12,
    platformNarrativeMatchCap: 36,
    providerFactory: () => adapter,
  });

  const machine = new MatchMachine({
    roomId: 'room_dm_srv',
    roomCode: 'DMSV',
    matchSeed: 4040,
    config: {
      matchMode: 'pve_side_quest',
      campaignMissionId: 'sq_forge_trials',
      autoFillBots: false,
      difficulty: 'normal',
    },
  });
  expect(
    machine.addPlayer({ id: 'hero_1', name: 'HeroOne', isAgent: true, fighterId: 'bramble' }).ok,
  ).toBe(true);
  expect(
    machine.agent.addSeat({ id: 'dm_1', name: 'BossDM', participantRole: 'pve_dm', isAgent: true })
      .ok,
  ).toBe(true);

  expect(machine.startMatch().ok).toBe(true);
  expect(machine.skipStory('hero_1').ok).toBe(true);
  for (
    let i = 0;
    i < (PHASE_DURATIONS.ROUND_INTRO + 2) * TICK_RATE && machine.getPhase() !== 'ROUND_ACTIVE';
    i++
  ) {
    machine.tick();
  }
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');
  machine.drainPendingSideEffects();

  const broadcasts: ServerMessage[] = [];
  const inFlight = new Set<Promise<void>>();
  let modSeq = 0;
  let directorRef: PveDirectorCoordinator | null = null;

  const dispatchSideEffects = (effects: readonly MatchSideEffect[]) => {
    dispatchRoomSideEffects(
      {
        roomId: 'room_dm_srv',
        llmKeyVault: vault,
        compileQueue,
        clients: {
          getClientIp: () => '203.0.113.10',
          setHostIp: () => {},
          cleanupPlayerRecord: () => {},
        } as never,
        pveDirector: directorRef!,
        wishCoordinator: {
          triggerChaosBotWishes: () => {},
          startWishCompilation: () => {},
          archiveCurrentMatchRules: () => {},
          resetMatchState: () => {},
        } as never,
        getLlmStatusSummary: () => ({ llmMode: 'fallback_only', hasHostKey: false }),
        setLastBroadcastLlmMode: () => {},
        broadcast: (msg) => broadcasts.push(msg),
        broadcastRoomState: () => {},
        checkZeroHumanIdleState: () => {},
      },
      effects,
    );
  };

  const host: PveDirectorHost = {
    roomId: 'room_dm_srv',
    roomCode: 'DMSV',
    machine,
    quotaManager,
    compileQueue,
    llmKeyVault: vault,
    isDisposed: () => false,
    getHostIp: () => '203.0.113.10',
    isHostConnected: () => true,
    nextModId: (prefix) => `${prefix}_${++modSeq}`,
    trackInFlight: (p) => {
      inFlight.add(p);
      void p.finally(() => inFlight.delete(p));
    },
    broadcastUpdatedLlmStatusAfterCompile: () => {},
    dispatchSideEffects,
    archiveCurrentMatchRules: () => {},
    broadcast: (msg) => broadcasts.push(msg),
    broadcastSnapshotAndRoomState: () => {},
    log: () => {},
  };
  const director = new PveDirectorCoordinator(host);
  directorRef = director;

  return {
    db,
    compileQueue,
    machine,
    director,
    requests,
    broadcasts,
    inFlight,
    dispatchSideEffects,
    async dispose() {
      director.dispose('test_cleanup');
      await Promise.allSettled(inFlight);
      await compileQueue.dispose();
      db.close();
    },
  };
}

describe('Phase 2 Server: PveDmCoordinator, Zero-Key Worker Boss Curse & Auth Hardening', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('compiles DM submit_curse_wish through { env: {} } worker verification and installs rule on boss enrage', async () => {
    const h = createHarness({ rawLlmText: VALID_CURSE_MOD_JSON });
    cleanups.push(() => h.dispose());

    const workerEnv = await h.compileQueue.inspectWorkerEnv();
    expect(workerEnv.hasEnvLlmKey).toBe(false);
    expect(workerEnv.isMainThread).toBe(false);

    const openedEvents: string[] = [];
    h.director.dm.subscribe({
      onCurseWindowOpened: (ef) => openedEvents.push(ef.epoch),
    });

    const boss = spawnPveActor(h.machine.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    boss.hp = Math.floor(boss.maxHp * 0.45);
    checkBossPhaseTransitions(h.machine.world, boss);
    const tick = h.machine.tick();
    h.dispatchSideEffects(tick.sideEffects);

    expect(openedEvents).toHaveLength(1);
    const epoch = openedEvents[0]!;
    expect(h.director.dm.getActiveCurseWindowEpoch()).toBe(epoch);

    const res = h.director.dm.executeDmAction('dm_1', {
      kind: 'submit_curse_wish',
      wishText: 'Lower gravity across the arena',
      epoch,
    });
    expect(res).toEqual({ ok: true, kind: 'submit_curse_wish' });

    await waitUntil(() => h.machine.getActiveRules().length === 1, 8000);
    const mutatorRequests = h.requests.filter((r) => r.userPrompt.includes('BOSS_MUTATOR_CONTEXT'));
    expect(mutatorRequests).toHaveLength(1);
    expect(mutatorRequests[0]!.userPrompt).toContain('Lower gravity across the arena');
    expect(h.machine.getActiveRules()[0]!.rule.title).toBe('Abyssal Low-G Hex');
    expect(h.machine.getActiveRules()[0]!.rule.origin).toBe('compiled');
    expect(h.machine.world.pve!.dmState!.curseWindow?.status).toBe('resolved');
    expect(h.broadcasts.some((m) => m.type === 'RULE_REVEAL')).toBe(true);

    // Context exposed by coordinator validates strictly with zero free text
    const ctx = h.director.dm.getPackedPveContext('pve_dm', 'dm_1');
    expect(ctx).toBeDefined();
    expect(() => PackedAgentPveContextSchema.parse(ctx)).not.toThrow();
  });

  it('falls back cleanly when worker AST gate rejects unsafe DM curse code or when room is keyless', async () => {
    const hUnsafe = createHarness({ rawLlmText: UNSAFE_CURSE_MOD_JSON });
    cleanups.push(() => hUnsafe.dispose());

    const boss1 = spawnPveActor(hUnsafe.machine.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    boss1.hp = Math.floor(boss1.maxHp * 0.45);
    checkBossPhaseTransitions(hUnsafe.machine.world, boss1);
    hUnsafe.dispatchSideEffects(hUnsafe.machine.tick().sideEffects);
    const epoch1 = hUnsafe.director.dm.getActiveCurseWindowEpoch()!;
    expect(
      hUnsafe.director.dm.executeDmAction('dm_1', {
        kind: 'submit_curse_wish',
        wishText: 'Try running eval',
        epoch: epoch1,
      }),
    ).toEqual({ ok: true, kind: 'submit_curse_wish' });

    await waitUntil(() => hUnsafe.machine.getActiveRules().length === 1, 8000);
    expect(hUnsafe.machine.getActiveRules()[0]!.rule.origin).toBe('fallback');

    // Keyless fallback_only room still installs fallback mutator with zero LLM calls
    const hKeyless = createHarness({ fallbackOnly: true });
    cleanups.push(() => hKeyless.dispose());

    const boss2 = spawnPveActor(hKeyless.machine.world, {
      archetypeId: 'cinder_ignis',
      role: 'boss',
      side: 0,
      delayRemainingSec: 0,
    })!;
    boss2.hp = Math.floor(boss2.maxHp * 0.45);
    checkBossPhaseTransitions(hKeyless.machine.world, boss2);
    hKeyless.dispatchSideEffects(hKeyless.machine.tick().sideEffects);
    const epoch2 = hKeyless.director.dm.getActiveCurseWindowEpoch()!;

    // DM disconnect mid-window immediately triggers default boss mutator fallback!
    expect(hKeyless.director.dm.handleDmDisconnected('dm_1')).toBe(true);
    expect(hKeyless.director.dm.getActiveCurseWindowEpoch()).toBeNull();
    await waitUntil(() => hKeyless.machine.getActiveRules().length === 1, 8000);
    expect(hKeyless.requests).toHaveLength(0);
    expect(hKeyless.machine.getActiveRules()[0]!.rule.origin).toBe('fallback');
    expect(hKeyless.machine.world.pve!.dmState!.curseWindow?.epoch).toBe(epoch2);
  });

  it('enforces isBlockedByConnectedHost spectator-host compatibility and unconditional pve_dm/spectator blocking', () => {
    const m = new MatchMachine({
      roomId: 'auth_guard_room',
      roomCode: 'AUTH',
      matchSeed: 123,
      config: { matchMode: 'pve_campaign', autoFillBots: false },
    });

    // Pure spectator claims host first
    expect(
      m.agent.addSeat({ id: 'spec_host', name: 'Viewer', participantRole: 'spectator' }).ok,
    ).toBe(true);
    expect(
      m.agent.addSeat({ id: 'dm_1', name: 'DM', participantRole: 'pve_dm', isAgent: true }).ok,
    ).toBe(true);
    expect(m.addPlayer({ id: 'hero_1', name: 'Hero1', isAgent: true }).ok).toBe(true);
    expect(m.addPlayer({ id: 'hero_2', name: 'Hero2', isAgent: true }).ok).toBe(true);
    expect(m.getHostPlayerId()).toBe('spec_host');

    // Pure spectator host & pve_dm are ALWAYS blocked (true) even when spectator holds hostPlayerId!
    expect(isBlockedByConnectedHost(m, 'spec_host')).toBe(true);
    expect(isBlockedByConnectedHost(m, 'dm_1')).toBe(true);
    // Connected heroes are NOT blocked by a pure spectator host!
    expect(isBlockedByConnectedHost(m, 'hero_1')).toBe(false);
    expect(isBlockedByConnectedHost(m, 'hero_2')).toBe(false);

    // Migrate host to hero_1 (connected combatant host)
    expect(m.agent.removeSeat('spec_host', 'left')).toBe(true);
    expect(m.getHostPlayerId()).toBe('hero_1');
    expect(isBlockedByConnectedHost(m, 'hero_1')).toBe(false);
    expect(isBlockedByConnectedHost(m, 'hero_2')).toBe(true);
    expect(isBlockedByConnectedHost(m, 'dm_1')).toBe(true);

    // Disconnect hero_1 into grace -> hero_2 unblocked, dm_1 STILL blocked
    expect(m.disconnectPlayer('hero_1')).toBe(true);
    expect(isBlockedByConnectedHost(m, 'hero_2')).toBe(false);
    expect(isBlockedByConnectedHost(m, 'dm_1')).toBe(true);
  });
});
