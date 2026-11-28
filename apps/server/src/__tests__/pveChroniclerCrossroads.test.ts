import {
  BOSS_BANTER_JSON_SCHEMA,
  CROSSROADS_BARGAIN_JSON_SCHEMA,
  DEFAULT_GEMINI_MODEL,
  type LlmProviderAdapter,
} from '@monkeys-law/compiler';
import type { CompiledRuleInput, MatchSideEffect } from '@monkeys-law/engine';
import {
  PVE_CROSSROADS_ENCOUNTERS,
  getPveScrollStage,
  type PackedCrossroadsResolution,
  type RoomStateMessage,
  type RuleRevealMessage,
  type ServerErrorMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LlmQuotaManager, RoomLlmKeyVault } from '../api/llmQuota.js';
import { openSharedSqliteDb } from '../api/sqliteDb.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import type {
  ExtendedCampaignProgressSyncInput,
  PveBossBanterRequestedEffect,
  PveCrossroadsBargainRequestedEffect,
} from '../rooms/instance/pveMachineBridge.js';
import { dispatchRoomSideEffects } from '../rooms/instance/sideEffects.js';
import {
  TestWsClient,
  createTempDbPath,
  makeValidModCandidate,
  readAllSqliteFilesAsText,
  removeTempDir,
  waitUntil,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// Split Narrative vs Forge Quota, Belt-Scroll PvE Message Auth,
// Crossroads AI Bargain + Worker Verification, & Boss Banter Integration Suite
// ---------------------------------------------------------------------------

describe('Split Narrative/Forge Quota, Belt-Scroll PvE WS Routing, Crossroads & Boss Banter', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('isolates lightweight narrative/banter budget (36/match) from heavy QuickJS forge budget (12/match)', () => {
    const db = openSharedSqliteDb(':memory:');
    try {
      const vault = new RoomLlmKeyVault();
      const stubAdapter: LlmProviderAdapter = {
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        generateJson: vi.fn(async () => ({ httpStatus: 200 as const, rawText: '{}' })),
      };
      const quota = new LlmQuotaManager({
        db,
        platformProvider: 'gemini',
        platformApiKey: 'test-platform-split-quota-key',
        platformDailyPerIp: 100,
        platformDailyGlobalCap: 500,
        platformMatchCap: 12,
        platformNarrativeMatchCap: 36,
        byokMatchCap: 2,
        byokNarrativeMatchCap: 4,
        providerFactory: () => stubAdapter,
      });

      const liveCtx = {
        roomId: 'room_split_1',
        matchId: 'match_split_1',
        getHostIp: () => '203.0.113.88',
        vault,
      };
      const summaryCtx = {
        roomId: 'room_split_1',
        matchId: 'match_split_1',
        hostIp: '203.0.113.88',
        vault,
      };

      // Burn 15 narrative/banter authorizations on platform_free -> forge remains 0/12!
      for (let i = 0; i < 15; i++) {
        const auth = quota.createNarrativeAuthorizer(liveCtx);
        expect(auth.fallbackOnly).toBe(false);
        expect(auth.beforeAttempt!(1).ok).toBe(true);
      }

      expect(quota.getNarrativeBudgetUsage(summaryCtx)).toEqual({ used: 15, cap: 36 });
      const statusAfterNarrative = quota.getSafeStatusSummary(summaryCtx);
      expect(statusAfterNarrative.matchCompilesUsed).toBe(0);
      expect(statusAfterNarrative.matchCompilesCap).toBe(12);

      // Heavy forge compile still succeeds without starvation
      const forgeAuth = quota.createCompileAuthorizer(liveCtx);
      expect(forgeAuth.beforeAttempt!(1).ok).toBe(true);
      expect(quota.getSafeStatusSummary(summaryCtx).matchCompilesUsed).toBe(1);

      // Switch to BYOK: exhausting 2/2 forge cap still leaves 4/4 narrative budget completely available
      vault.set({ provider: 'gemini', apiKey: 'sk-byok-split-quota-test' });
      expect(quota.createCompileAuthorizer(liveCtx).beforeAttempt!(1).ok).toBe(true);
      expect(quota.createCompileAuthorizer(liveCtx).beforeAttempt!(1).ok).toBe(true);
      expect(quota.createCompileAuthorizer(liveCtx).beforeAttempt!(1)).toEqual({
        ok: false,
        reason: 'byok_match_compile_cap_reached',
      });

      for (let i = 0; i < 4; i++) {
        expect(quota.createNarrativeAuthorizer(liveCtx).beforeAttempt!(1).ok).toBe(true);
      }
      expect(quota.createNarrativeAuthorizer(liveCtx).beforeAttempt!(1)).toEqual({
        ok: false,
        reason: 'byok_match_narrative_cap_reached',
      });

      // clearMatchRamCounters resets BOTH forge and narrative counters cleanly
      quota.clearMatchRamCounters('room_split_1', 'match_split_1');
      expect(quota.getSafeStatusSummary(summaryCtx).matchCompilesUsed).toBe(0);
      expect(quota.getNarrativeBudgetUsage(summaryCtx)).toEqual({ used: 0, cap: 4 });
    } finally {
      db.close();
    }
  });

  it('enforces connected-host auth vs per-player auth on all 6 new PvE WS messages and v2 SYNC_CAMPAIGN_PROGRESS', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    // Attach structural Wave-3 MatchMachine methods onto room.machine to verify bridge dispatch
    const calls: Array<{ method: string; args: unknown[] }> = [];
    const machineRecord = room.machine as unknown as Record<string, unknown>;
    for (const method of [
      'selectMapNode',
      'enterMapNode',
      'allocateStatPoint',
      'equipPveLoadout',
      'buyShopItem',
      'submitCrossroadsBargain',
    ] as const) {
      machineRecord[method] = (...args: unknown[]) => {
        calls.push({ method, args });
        return { ok: true };
      };
    }
    const origSync = room.machine.syncCampaignProgress.bind(room.machine);
    machineRecord['syncCampaignProgress'] = (
      playerId: string,
      input: ExtendedCampaignProgressSyncInput,
    ) => {
      calls.push({ method: 'syncCampaignProgress', args: [playerId, input] });
      return origSync(playerId, input);
    };

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);

    hostWs.send({ type: 'JOIN_ROOM', playerName: 'MapHost', roomCode: code });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'MapGuest', roomCode: code });
    const guestW = await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // Non-host blocked on host-gated map & Crossroads commands
    for (const hostOnlyMsg of [
      { type: 'SELECT_MAP_NODE' as const, nodeId: 'node_ch1_keep' as const },
      { type: 'ENTER_MAP_NODE' as const, nodeId: 'node_ch1_keep' as const },
      { type: 'SUBMIT_CROSSROADS_BARGAIN' as const, choiceId: 'buy_spicy_cleaver' },
    ]) {
      const from = guestWs.messages.length;
      guestWs.send(hostOnlyMsg);
      const err = await guestWs.waitFor<ServerErrorMessage>(
        (m) => m.type === 'ERROR' && m.code === 'UNAUTHORIZED',
        { fromIndex: from },
      );
      expect(err.code).toBe('UNAUTHORIZED');
    }

    // Host succeeds on host-gated commands
    hostWs.send({ type: 'SELECT_MAP_NODE', nodeId: 'node_ch1_keep' });
    hostWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    hostWs.send({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      customWishText: 'Forge a fiery chicken sword',
    });

    // Non-host SUCCEEDS on per-player RPG commands + v2 heroProgress sync (world fields stripped!)
    guestWs.send({ type: 'ALLOCATE_STAT_POINT', stat: 'str' });
    guestWs.send({
      type: 'EQUIP_PVE_LOADOUT',
      weaponId: 'iron_broadsword',
      companionId: 'pippin_jay',
    });
    guestWs.send({ type: 'BUY_SHOP_ITEM', itemKind: 'potion_heal' });
    guestWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      schemaVersion: 2,
      completedChapters: ['ch8_astral_colosseum'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 99999,
      heroProgress: {
        level: 4,
        xp: 120,
        xpToNext: 300,
        statPoints: 2,
        stats: { str: 5, mag: 3, def: 4, agi: 3 },
        equippedWeaponId: 'iron_broadsword',
        equippedCompanionId: 'pippin_jay',
        unlockedWeaponIds: ['rusty_cleaver', 'iron_broadsword'],
        unlockedCompanionIds: ['pippin_jay'],
        potions: 2,
        tonics: 1,
      },
    });

    await waitUntil(() => calls.length >= 7);

    expect(calls.find((c) => c.method === 'selectMapNode')?.args).toEqual([
      hostW.playerId,
      'node_ch1_keep',
    ]);
    expect(calls.find((c) => c.method === 'enterMapNode')?.args).toEqual([
      hostW.playerId,
      'node_crossroads_1',
    ]);
    expect(calls.find((c) => c.method === 'submitCrossroadsBargain')?.args).toEqual([
      hostW.playerId,
      { customWishText: 'Forge a fiery chicken sword' },
    ]);
    expect(calls.find((c) => c.method === 'allocateStatPoint')?.args).toEqual([
      guestW.playerId,
      'str',
    ]);
    expect(calls.find((c) => c.method === 'equipPveLoadout')?.args).toEqual([
      guestW.playerId,
      { weaponId: 'iron_broadsword', companionId: 'pippin_jay' },
    ]);
    expect(calls.find((c) => c.method === 'buyShopItem')?.args).toEqual([
      guestW.playerId,
      'potion_heal',
      undefined,
    ]);

    const guestSyncCall = calls.find((c) => c.method === 'syncCampaignProgress');
    expect(guestSyncCall?.args[0]).toBe(guestW.playerId);
    const guestSyncPayload = guestSyncCall?.args[1] as ExtendedCampaignProgressSyncInput;
    expect(guestSyncPayload.completedChapters).toEqual([]);
    expect(guestSyncPayload.partyGold).toBeUndefined();
    expect(guestSyncPayload.heroProgress?.level).toBe(4);
  });

  it('executes Crossroads bargain + worker-verified mutator and Boss banter with BYOK zero-leak and immediate abort', async () => {
    const temp = createTempDbPath('pve-crossroads');
    tempDirs.push(temp.dir);
    const SECRET_KEY = 'sk-crossroads-zero-leak-key-776655';
    const capturedLogs: string[] = [];
    const seenTiers: Array<string | undefined> = [];

    const banterGate: { release: (() => void) | null } = { release: null };
    const banterStartedGate: { resolve: (() => void) | null } = { resolve: null };
    const banterStarted = new Promise<void>((r) => {
      banterStartedGate.resolve = r;
    });
    let blockBanter = false;
    let banterAborted = false;

    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: temp.dbPath, trustProxyHops: 0 },
      logger: (line) => capturedLogs.push(line),
      providerFactory: (cfg): LlmProviderAdapter => ({
        provider: cfg.provider,
        model: cfg.model ?? DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          seenTiers.push(req.taskTier);
          if (req.responseJsonSchema === CROSSROADS_BARGAIN_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                summary: 'The Shady Goblin forges your wish into a blazing pan!',
                summaryZh: '奸商哥布林把你的愿望敲成烈焰平底锅！',
                goldDelta: -30,
                waveTwist: 'barrel_bonanza',
                forgedGear: {
                  name: 'Goblin Pan of Doom',
                  nameZh: '哥布林毁灭平底锅',
                  flavor: 'Rings like a dinner bell on every crit.',
                  flavorZh: '每次暴击都像开饭铃一样响亮。',
                  slot: 'weapon',
                  baseId: 'goblin_boomhammer',
                  element: 'fire',
                  statDelta: { str: 5, mag: 2, def: -1, agi: 2 },
                  procTag: 'fire',
                  curseSummary: 'Sizzles your gloves (-1 DEF).',
                  curseSummaryZh: '把手套烤得滚烫（-1 防御）。',
                },
                mutatorConcept: 'Rain explosive barrels and drumsticks next stage',
              }),
            };
          }
          if (req.responseJsonSchema === BOSS_BANTER_JSON_SCHEMA) {
            if (blockBanter) {
              banterStartedGate.resolve?.();
              await new Promise<void>((resolve) => {
                if (req.signal?.aborted) {
                  banterAborted = true;
                  resolve();
                  return;
                }
                req.signal?.addEventListener(
                  'abort',
                  () => {
                    banterAborted = true;
                    resolve();
                  },
                  { once: true },
                );
                banterGate.release = resolve;
              });
            }
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                text: 'Quit air-juggling me like a cabbage!',
                textZh: '别把我当白菜一样浮空乱颠！',
                tone: 'panic',
              }),
            };
          }
          return {
            httpStatus: 200,
            rawText: JSON.stringify({
              ...makeValidModCandidate('crossroads_mut'),
              title: 'Crossroads Pan Fiesta',
              titleZh: '十字路口平底锅狂欢',
            }),
          };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'hard',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'BargainHost', roomCode: code });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // Inject RAM-only BYOK key
    const byokRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(code)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostW.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'gemini', apiKey: SECRET_KEY }),
      },
    );
    expect(byokRes.status).toBe(200);

    // Capture applied Crossroads resolution & Boss banter via structural bridge
    const appliedCrossroads: Array<{
      epoch: string;
      resolution: PackedCrossroadsResolution;
      compiledMutator?: CompiledRuleInput;
    }> = [];
    const appliedBanters: Array<{
      epoch: string;
      text: string;
      textZh: string;
      source: 'gemini' | 'fallback';
    }> = [];

    const machineRecord = room.machine as unknown as Record<string, unknown>;
    machineRecord['applyCrossroadsResolution'] = (
      epoch: string,
      input: { resolution: PackedCrossroadsResolution; compiledMutator?: CompiledRuleInput },
    ) => {
      appliedCrossroads.push({ epoch, ...input });
      return true;
    };
    machineRecord['applyBossBanter'] = (
      epoch: string,
      banter: { text: string; textZh: string; source: 'gemini' | 'fallback' },
    ) => {
      appliedBanters.push({ epoch, ...banter });
      return true;
    };

    // Start match and simulate PVE_CROSSROADS phase for Crossroads Bargain dispatch
    hostWs.send({ type: 'START_MATCH' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();

    const matchId = room.machine.getMatchId();
    room.machine.world.phase = 'PVE_CROSSROADS';

    const crossroadsEffect: PveCrossroadsBargainRequestedEffect = {
      type: 'PVE_CROSSROADS_BARGAIN_REQUESTED',
      nodeId: 'node_crossroads_1',
      encounterId: 'goblin_blacksmith',
      customWishText: 'Forge a blazing frying pan and rain barrels',
      difficulty: 'hard',
      partyGold: 120,
      squadNames: ['BargainHost'],
      squadFighters: ['bramble'],
      chronicleSummary: 'BargainHost hogged every roast drumstick.',
      epoch: `${matchId}:crossroads:1`,
    };

    // Dispatch through the room's real side-effect coordinator
    const internalSubsystems = (
      room as unknown as {
        subsystems: {
          sideEffectCtx: Parameters<typeof dispatchRoomSideEffects>[0];
        };
      }
    ).subsystems;
    dispatchRoomSideEffects(internalSubsystems.sideEffectCtx, [
      crossroadsEffect as unknown as MatchSideEffect,
    ]);
    await room.waitForInFlightCompiles();

    expect(appliedCrossroads).toHaveLength(1);
    expect(appliedCrossroads[0]!.resolution.source).toBe('gemini');
    expect(appliedCrossroads[0]!.resolution.forgedGear?.name).toBe('Goblin Pan of Doom');
    expect(appliedCrossroads[0]!.compiledMutator?.meta.title).toBe('Crossroads Pan Fiesta');

    // Now test Boss Banter in ROUND_ACTIVE (live + immediate abort on BYOK DELETE)
    room.machine.world.phase = 'ROUND_ACTIVE';
    const banterEffect1: PveBossBanterRequestedEffect = {
      type: 'PVE_BOSS_BANTER_REQUESTED',
      missionId: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      bossActorId: 'boss_1',
      bossName: 'Warden Crag',
      trigger: 'high_combo',
      bossHpPct: 60,
      epoch: `${matchId}:banter:1`,
    };
    dispatchRoomSideEffects(internalSubsystems.sideEffectCtx, [
      banterEffect1 as unknown as MatchSideEffect,
    ]);
    await room.waitForInFlightCompiles();

    expect(appliedBanters).toHaveLength(1);
    expect(appliedBanters[0]!.source).toBe('gemini');
    expect(seenTiers).toContain('banter');

    // In-flight Boss Banter aborted immediately upon DELETE /llm-config
    blockBanter = true;
    const banterEffect2: PveBossBanterRequestedEffect = {
      type: 'PVE_BOSS_BANTER_REQUESTED',
      missionId: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      bossActorId: 'boss_1',
      bossName: 'Warden Crag',
      trigger: 'enrage',
      bossHpPct: 40,
      epoch: `${matchId}:banter:2`,
    };
    dispatchRoomSideEffects(internalSubsystems.sideEffectCtx, [
      banterEffect2 as unknown as MatchSideEffect,
    ]);
    await banterStarted;

    const delRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(code)}/llm-config`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${hostW.reconnectToken}` },
      },
    );
    expect(delRes.status).toBe(200);
    banterGate.release?.();
    await room.waitForInFlightCompiles();

    expect(banterAborted).toBe(true);
    expect(appliedBanters).toHaveLength(1); // Aborted banter never applied!

    // Zero-leak scan across SQLite, WS frames, logs, and vault
    expect(readAllSqliteFilesAsText(temp.dbPath)).not.toContain(SECRET_KEY);
    expect(hostWs.rawFrames.join('\n')).not.toContain(SECRET_KEY);
    expect(capturedLogs.join('\n')).not.toContain(SECRET_KEY);
    expect(JSON.stringify(room.llmKeyVault)).not.toContain(SECRET_KEY);
  }, 15_000);

  it('wires real end-to-end MatchMachine + pveCrossroadsCoordinator (zero stubs) for Crossroads mutators, consumable deltas, v2 non-host sync & Boss Banter', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', llmApiKey: 'test-e2e-crossroads-key' },
      providerFactory: (cfg): LlmProviderAdapter => ({
        provider: cfg.provider,
        model: cfg.model ?? DEFAULT_GEMINI_MODEL,
        async generateJson(req) {
          if (req.responseJsonSchema === CROSSROADS_BARGAIN_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                summary: 'The Cursed Paw hammers your frying pan wish into blazing reality!',
                summaryZh: '诅咒猴爪将你的平底锅愿望敲成炽热现实！',
                goldDelta: -30,
                waveTwist: 'barrel_bonanza',
                forgedGear: {
                  name: 'E2E Searing Skillet',
                  nameZh: '端到端炙烤平底锅',
                  flavor: 'Real MatchMachine wiring with zero stubs.',
                  flavorZh: '无桩真实状态机联调锻造。',
                  slot: 'weapon',
                  baseId: 'goblin_boomhammer',
                  element: 'fire',
                  statDelta: { str: 4, mag: 2, def: 0, agi: 1 },
                  procTag: 'fire',
                  curseSummary: 'Attracts explosive barrels.',
                  curseSummaryZh: '容易吸引爆炸油桶。',
                },
                mutatorConcept: 'Boost heroes speed and rain drumsticks',
              }),
            };
          }
          if (req.responseJsonSchema === BOSS_BANTER_JSON_SCHEMA) {
            return {
              httpStatus: 200,
              rawText: JSON.stringify({
                text: 'Welcome to my real-engine Boss Arena!',
                textZh: '欢迎来到我的真实引擎首领战区！',
                tone: 'taunt',
              }),
            };
          }
          return {
            httpStatus: 200,
            rawText: JSON.stringify({
              ...makeValidModCandidate('real_e2e_cr_mut'),
              title: 'Real Crossroads Decree',
              titleZh: '真实十字路口法令',
            }),
          };
        },
      }),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      }),
    });
    const code = ((await createRes.json()) as { roomCode: string }).roomCode;
    const room = server.roomManager.getRoomByCode(code)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);

    hostWs.send({ type: 'JOIN_ROOM', playerName: 'RealHost', roomCode: code });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'RealGuest', roomCode: code });
    const guestW = await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // 1. Host syncs world progress unlocking node_crossroads_1; Guest syncs own v2 heroProgress through REAL MatchMachine!
    const syncIdx = hostWs.messages.length;
    hostWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      schemaVersion: 2,
      completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids', 'ch2_emerald_canopy'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 120,
    });
    await hostWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE' && m.state.pveState?.partyGold === 120,
      { fromIndex: syncIdx },
    );

    const guestSyncIdx = guestWs.messages.length;
    guestWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      schemaVersion: 2,
      completedChapters: ['ch8_astral_colosseum'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 99999,
      heroProgress: {
        level: 5,
        xp: 40,
        xpToNext: 340,
        statPoints: 1,
        stats: { str: 6, def: 4, mag: 3, agi: 3 },
        equippedWeaponId: 'rusty_cleaver',
        equippedCompanionId: null,
        unlockedWeaponIds: ['rusty_cleaver'],
        unlockedCompanionIds: [],
        potions: 1,
        tonics: 0,
      },
    });
    const afterGuestSync = await guestWs.waitFor<RoomStateMessage>(
      (m) =>
        m.type === 'ROOM_STATE' && m.state.pveState?.heroProgress?.[guestW.playerId]?.level === 5,
      { fromIndex: guestSyncIdx },
    );
    expect(afterGuestSync.state.pveState?.partyGold).toBe(120);
    expect(afterGuestSync.state.pveState?.completedChapters).not.toContain('ch8_astral_colosseum');

    // 2. Host enters node_crossroads_1 & submits custom wish -> REAL pveCrossroadsCoordinator -> REAL MatchMachine.applyCrossroadsResolution
    hostWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    await waitUntil(() => room.machine.getPhase() === 'PVE_CROSSROADS');

    hostWs.send({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      customWishText: 'Forge a blazing skillet and drop drumsticks',
    });
    await waitUntil(() => room.machine.world.pve?.crossroads?.status === 'resolved');
    await room.waitForInFlightCompiles();

    expect(room.machine.world.pve?.partyGold).toBe(90);
    expect(room.machine.world.pve?.pendingWaveTwist).toBe('barrel_bonanza');
    expect(room.machine.world.pve?.forgedGear.some((g) => g.name === 'E2E Searing Skillet')).toBe(
      true,
    );

    // 3. Return to World Map & enter Chapter 1 -> Wave 1 installs Crossroads mutator + broadcasts RULE_REVEAL!
    const revealIdx = hostWs.messages.length;
    hostWs.send({ type: 'SELECT_MAP_NODE', nodeId: 'node_ch1_keep' });
    await waitUntil(() => room.machine.getPhase() === 'WORLD_MAP');
    hostWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_ch1_keep' });
    await waitUntil(() => room.machine.getPhase() === 'STORY_BRIEFING');
    await room.waitForInFlightCompiles();

    hostWs.send({ type: 'SKIP_STORY' });
    await waitUntil(() => room.machine.getPhase() === 'ROUND_INTRO');
    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const revealMsg = await hostWs.waitFor<RuleRevealMessage>((m) => m.type === 'RULE_REVEAL', {
      fromIndex: revealIdx,
    });
    expect(revealMsg.cards[0]?.rule.title).toBe('Real Crossroads Decree');
    expect(
      room.machine.getActiveRules().some((r) => r.rule.title === 'Real Crossroads Decree'),
    ).toBe(true);

    // 4. Advance straight into Boss Arena -> REAL PVE_BOSS_BANTER_REQUESTED -> REAL MatchMachine.applyBossBanter -> speech_bubble in SNAPSHOT!
    const spec = getPveScrollStage('ch1_crownhold_keep');
    const bossZoneIdx = spec.zones.length - 1;
    const pve = room.machine.world.pve!;
    pve.scrollZoneIndex = bossZoneIdx;
    pve.scrollZoneActive = false;
    pve.scrollBounds = null;
    const hostHero = room.machine.world.players.find((p) => p.id === hostW.playerId)!;
    hostHero.x = spec.zones[bossZoneIdx]!.triggerX + 30;
    hostHero.y = spec.beltPlane.groundY - hostHero.radius;

    const snapIdx = hostWs.messages.length;
    room.stepTicks(2);
    await room.waitForInFlightCompiles();
    room.stepOneTick();

    const banterSnap = await hostWs.waitFor<SnapshotMessage>(
      (m) =>
        m.type === 'SNAPSHOT' &&
        m.snapshot.events.some(
          (e) => e.k === 'speech_bubble' && e.text === 'Welcome to my real-engine Boss Arena!',
        ),
      { fromIndex: snapIdx },
    );
    expect(banterSnap.snapshot.events.some((e) => e.k === 'speech_bubble')).toBe(true);

    // 5. Offline preset Crossroads choice with potionsDelta/tonicsDelta forwards consumable deltas cleanly!
    const offServer = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(offServer);
    const offBound = await offServer.listen(0);
    const offCreate = await fetch(`${offBound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      }),
    });
    const offCode = ((await offCreate.json()) as { roomCode: string }).roomCode;
    const offRoom = offServer.roomManager.getRoomByCode(offCode)!;
    offRoom.stopLoop();

    const offWs = await TestWsClient.connect(offBound.wsUrl);
    activeClients.push(offWs);
    offWs.send({ type: 'JOIN_ROOM', playerName: 'ConsumableHost', roomCode: offCode });
    const offW = await offWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    offWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      schemaVersion: 2,
      completedChapters: ['ch1_crownhold_keep', 'ch_1b_river_rapids', 'ch2_emerald_canopy'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 100,
    });
    await waitUntil(
      () =>
        offRoom.machine.getRoomStatePayload(offRoom.getLlmStatusSummary()).pveState?.partyGold ===
        100,
    );

    offWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    await waitUntil(() => offRoom.machine.getPhase() === 'PVE_CROSSROADS');

    const encounterWithTonic = PVE_CROSSROADS_ENCOUNTERS.find((e) =>
      e.choices.some((c) => (c.fallbackOutcome.tonicsDelta ?? 0) > 0),
    )!;
    const tonicChoice = encounterWithTonic.choices.find(
      (c) => (c.fallbackOutcome.tonicsDelta ?? 0) > 0,
    )!;
    offRoom.machine.world.pve!.crossroads = {
      ...offRoom.machine.world.pve!.crossroads!,
      encounterId: encounterWithTonic.id,
      choices: encounterWithTonic.choices.map((c) => ({
        id: c.id,
        label: c.label,
        labelZh: c.labelZh,
        description: c.description,
        descriptionZh: c.descriptionZh,
      })),
    };
    const tonicsBefore = offRoom.machine.world.pve!.heroProgress[offW.playerId]?.tonics ?? 0;
    offWs.send({ type: 'SUBMIT_CROSSROADS_BARGAIN', choiceId: tonicChoice.id });
    await waitUntil(() => offRoom.machine.world.pve?.crossroads?.status === 'resolved');
    await offRoom.waitForInFlightCompiles();

    const tonicsAfter = offRoom.machine.world.pve!.heroProgress[offW.playerId]?.tonics ?? 0;
    expect(tonicsAfter).toBe(tonicsBefore + (tonicChoice.fallbackOutcome.tonicsDelta ?? 0));
  }, 20_000);

  it('routes all 6 PVE_TOWN WebSocket messages, enforces host-only LEAVE_TOWN, allows town shop/stats, and syncs v3 town fields', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const createRes = await fetch(`${bound.baseUrl}/api/rooms`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      }),
    });
    const { roomCode } = (await createRes.json()) as { roomCode: string };
    const room = server.roomManager.getRoomByCode(roomCode)!;
    room.stopLoop();

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);

    hostWs.send({ type: 'JOIN_ROOM', playerName: 'TownHost', roomCode });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'TownGuest', roomCode });
    await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    // 1. Sync v3 campaign progress with town fields
    hostWs.send({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      schemaVersion: 3,
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: [],
      partyGold: 500,
      completedBountyIds: ['bounty_siege_breakers'],
      purchasedCurioIds: ['curio_spirit_bond'],
      heroProgress: {
        level: 2,
        xp: 0,
        xpToNext: 150,
        statPoints: 1,
        stats: { str: 2, def: 2, mag: 2, agi: 2 },
        equippedWeaponId: 'rusty_cleaver',
        equippedCompanionId: null,
        unlockedWeaponIds: ['rusty_cleaver'],
        unlockedCompanionIds: [],
        potions: 1,
        tonics: 0,
      },
    });
    await waitUntil(
      () =>
        room.machine.getRoomStatePayload(room.getLlmStatusSummary()).pveState?.partyGold === 500,
    );

    // 2. Host enters Oakhaven Sanctuary Town -> transitions to PVE_TOWN
    hostWs.send({ type: 'ENTER_MAP_NODE', nodeId: 'node_town_oakhaven' });
    await waitUntil(() => room.machine.getPhase() === 'PVE_TOWN');
    expect(room.machine.world.pve?.currentTownId).toBe('town_oakhaven');
    expect(room.machine.world.pve?.unlockedNodeIds).toContain('node_shop_keep');

    // 2b. Mid-run joiner enters as SPECTATOR_QUEUED; both connected-host guest and queued spectator are UNAUTHORIZED on all 6 Town WS actions
    const specWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(specWs);
    specWs.send({ type: 'JOIN_ROOM', playerName: 'TownSpec', roomCode });
    const specW = await specWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    expect(room.machine.world.players.find((p) => p.id === specW.playerId)?.lifecycle).toBe(
      'SPECTATOR_QUEUED',
    );

    const townAuthMessages = [
      { type: 'TOWN_TALK_NPC' as const, npcId: 'elder_rowan' as const },
      { type: 'TOWN_ORDER_MEAL' as const, buffId: 'hearth_stew' as const },
      { type: 'TOWN_ACCEPT_BOUNTY' as const, bountyId: 'bounty_ironpaw_sweep' as const },
      { type: 'TOWN_CLAIM_BOUNTY' as const, bountyId: 'bounty_ironpaw_sweep' as const },
      { type: 'TOWN_BUY_CURIO' as const, offerId: 'curio_training_tome' as const },
      { type: 'LEAVE_TOWN' as const },
    ];
    for (const client of [guestWs, specWs]) {
      for (const blockedMsg of townAuthMessages) {
        const fromIdx = client.messages.length;
        client.send(blockedMsg);
        const err = await client.waitFor<ServerErrorMessage>(
          (m) => m.type === 'ERROR' && m.code === 'UNAUTHORIZED',
          { fromIndex: fromIdx },
        );
        expect(err.code).toBe('UNAUTHORIZED');
      }
    }
    expect(room.machine.getPhase()).toBe('PVE_TOWN');
    expect(room.machine.world.pve?.partyGold).toBe(500);
    expect(room.machine.world.pve?.talkedNpcIds).toEqual([]);
    expect(room.machine.world.pve?.activeTownBuff).toBeNull();
    expect(room.machine.world.pve?.activeBounties).toEqual([]);
    expect(room.machine.world.pve?.purchasedCurioIds).toEqual(['curio_spirit_bond']);

    // 3. TOWN_TALK_NPC, TOWN_ORDER_MEAL, TOWN_ACCEPT_BOUNTY, TOWN_BUY_CURIO + BUY_SHOP_ITEM & ALLOCATE_STAT_POINT in PVE_TOWN
    hostWs.send({ type: 'TOWN_TALK_NPC', npcId: 'elder_rowan' });
    await waitUntil(() => room.machine.world.pve?.talkedNpcIds.includes('elder_rowan') === true);
    expect(room.machine.world.pve?.partyGold).toBe(545);

    hostWs.send({ type: 'TOWN_ORDER_MEAL', buffId: 'hearth_stew' });
    await waitUntil(() => room.machine.world.pve?.activeTownBuff === 'hearth_stew');

    hostWs.send({ type: 'TOWN_ACCEPT_BOUNTY', bountyId: 'bounty_ironpaw_sweep' });
    await waitUntil(
      () =>
        room.machine.world.pve?.activeBounties.some(
          (b) => b.bountyId === 'bounty_ironpaw_sweep',
        ) === true,
    );

    hostWs.send({ type: 'TOWN_BUY_CURIO', offerId: 'curio_training_tome' });
    await waitUntil(
      () => room.machine.world.pve?.purchasedCurioIds.includes('curio_training_tome') === true,
    );

    const strBefore = room.machine.world.pve!.heroProgress[hostW.playerId]!.stats.str;
    hostWs.send({ type: 'ALLOCATE_STAT_POINT', stat: 'str' });
    await waitUntil(
      () => room.machine.world.pve!.heroProgress[hostW.playerId]!.stats.str === strBefore + 1,
    );

    hostWs.send({ type: 'BUY_SHOP_ITEM', itemKind: 'potion_heal' });
    await waitUntil(
      () => (room.machine.world.pve!.heroProgress[hostW.playerId]?.potions ?? 0) >= 2,
    );

    // 4. Mark bounty completed & claim via TOWN_CLAIM_BOUNTY
    room.machine.world.pve!.activeBounties[0] = {
      bountyId: 'bounty_ironpaw_sweep',
      progress: 20,
      completed: true,
    };
    const goldBeforeClaim = room.machine.world.pve!.partyGold;
    hostWs.send({ type: 'TOWN_CLAIM_BOUNTY', bountyId: 'bounty_ironpaw_sweep' });
    await waitUntil(
      () => room.machine.world.pve?.completedBountyIds.includes('bounty_ironpaw_sweep') === true,
    );
    expect(room.machine.world.pve!.partyGold).toBe(goldBeforeClaim + 85);

    // 5. Guest LEAVE_TOWN is rejected with UNAUTHORIZED; Host LEAVE_TOWN returns to WORLD_MAP!
    const guestErrIdx = guestWs.messages.length;
    guestWs.send({ type: 'LEAVE_TOWN' });
    const errMsg = await guestWs.waitFor<ServerErrorMessage>((m) => m.type === 'ERROR', {
      fromIndex: guestErrIdx,
    });
    expect(errMsg.code).toBe('UNAUTHORIZED');
    expect(room.machine.getPhase()).toBe('PVE_TOWN');

    hostWs.send({ type: 'LEAVE_TOWN' });
    await waitUntil(() => room.machine.getPhase() === 'WORLD_MAP');
    expect(room.machine.world.pve?.currentTownId).toBeNull();
  }, 15_000);
});
