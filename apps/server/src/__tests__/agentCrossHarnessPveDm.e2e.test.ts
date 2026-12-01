import { execFile, spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { checkBossPhaseTransitions, findPlayer, spawnPveActor } from '@monkeys-law/engine';
import {
  DM_THREAT_CONSTANTS,
  type AgentObservation,
  type AgentPveActionResponse,
  type AgentStatusResponse,
  type AgentWaitResponse,
  type RoomStateMessage,
  type SnapshotMessage,
  type WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import {
  TestWsClient,
  createMockProvider,
  makeValidModCandidate,
  removeTempDir,
} from './testHelpers.js';

const execFileAsync = promisify(execFile);
const THIS_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(THIS_DIR, '../../../..');
const ML_ARENA_BIN = path.join(REPO_ROOT, 'packages/arena-cli/dist/bin/ml-arena.js');
const ML_ARENA_MCP_BIN = path.join(REPO_ROOT, 'packages/arena-cli/dist/bin/ml-arena-mcp.js');

function collectLeafStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') {
    out.push(value);
    return out;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      collectLeafStrings(item, out);
    }
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    for (const [k, v] of Object.entries(value)) {
      out.push(k);
      collectLeafStrings(v, out);
    }
  }
  return out;
}

function assertZeroCanaries(payloads: readonly unknown[], canaries: readonly string[]): void {
  for (const payload of payloads) {
    const leaves = collectLeafStrings(payload);
    for (const leaf of leaves) {
      for (const canary of canaries) {
        expect(leaf).not.toContain(canary);
      }
    }
  }
}

async function runCliJson<T = Record<string, unknown>>(
  homeDir: string,
  args: readonly string[],
): Promise<{ readonly stdout: string; readonly parsed: T }> {
  const { stdout } = await execFileAsync(process.execPath, [ML_ARENA_BIN, ...args], {
    env: { ...process.env, HOME: homeDir },
    timeout: 15_000,
  });
  return { stdout, parsed: JSON.parse(stdout.trim()) as T };
}

class McpStdioSubprocessClient {
  private readonly proc: ChildProcessWithoutNullStreams;
  private readonly pending = new Map<
    number,
    { resolve: (msg: Record<string, unknown>) => void; reject: (err: Error) => void }
  >();
  private nextId = 1;

  constructor(homeDir: string) {
    this.proc = spawn(process.execPath, [ML_ARENA_MCP_BIN], {
      env: { ...process.env, HOME: homeDir },
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    const rl = createInterface({ input: this.proc.stdout, crlfDelay: Infinity });
    rl.on('line', (line) => {
      const trimmed = line.trim();
      if (!trimmed) return;
      const parsed = JSON.parse(trimmed) as Record<string, unknown>;
      const id = parsed['id'];
      if (typeof id === 'number') {
        const waiter = this.pending.get(id);
        if (waiter) {
          this.pending.delete(id);
          waiter.resolve(parsed);
        }
      }
    });
  }

  async initialize(): Promise<void> {
    const init = await this.request('initialize', {
      protocolVersion: '2025-03-26',
      capabilities: {},
    });
    expect(init['result']).toBeDefined();
    this.proc.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`,
    );
  }

  request(method: string, params?: Record<string, unknown>): Promise<Record<string, unknown>> {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP stdio timeout for ${method} (id=${id})`));
      }, 15_000);
      this.pending.set(id, {
        resolve: (msg) => {
          clearTimeout(timer);
          resolve(msg);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.proc.stdin.write(
        `${JSON.stringify({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) })}\n`,
      );
    });
  }

  async callTool<T = Record<string, unknown>>(
    name: string,
    args: Record<string, unknown>,
  ): Promise<T> {
    const resp = await this.request('tools/call', { name, arguments: args });
    const result = resp['result'] as { isError?: boolean; structuredContent?: T };
    expect(result.isError).toBe(false);
    return result.structuredContent as T;
  }

  async close(): Promise<void> {
    if (this.proc.exitCode !== null) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.proc.kill('SIGKILL');
        resolve();
      }, 2000);
      this.proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
      this.proc.stdin.end();
    });
  }
}

describe('Phase 4 Cross-Harness PvE Hero vs Dungeon Master E2E (ml-arena CLI vs ml-arena-mcp + POST /mcp + Spectator)', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeWsClients: TestWsClient[] = [];
  const activeMcpProcs: McpStdioSubprocessClient[] = [];
  const tempDirs: string[] = [];

  const makeTempHome = (label: string): string => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `ml-e2e-pve-${label}-`));
    tempDirs.push(dir);
    return dir;
  };

  afterEach(async () => {
    while (activeMcpProcs.length > 0) {
      await activeMcpProcs.pop()!.close();
    }
    while (activeWsClients.length > 0) {
      await activeWsClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('completes a full PvE Hero vs Dungeon Master chapter duel (WORLD_MAP -> spawn_pack, trigger_event, boss_directive -> dm_curse_window submit_curse_wish -> CHAPTER_COMPLETE heroes_victory) with zero canary leakage', async () => {
    const CANARY_DM_CURSE = 'canary_dm_curse_secret';
    const CANARY_HERO_NICK = 'HeroCanaryNick801';
    const CANARY_DM_NICK = 'DmCanaryNick802';
    const CANARY_BOSS_TITLE = 'BossMutatorTitle803';
    const CANARY_BOSS_NOTE = 'BossMutatorNote804';

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmApiKey: 'platform-e2e-pve-key',
      },
      providerFactory: () =>
        createMockProvider(async () => ({
          httpStatus: 200,
          rawText: JSON.stringify({
            ...makeValidModCandidate('boss_curse'),
            title: CANARY_BOSS_TITLE,
            monkeyPawNote: CANARY_BOSS_NOTE,
          }),
        })),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const homeHero = makeTempHome('hero');
    const homeDm = makeTempHome('dm');
    const heroPayloads: unknown[] = [];
    const dmPayloads: unknown[] = [];

    // 1. Hero creates & joins PvE campaign room via ml-arena CLI (--mode pve --side hero)
    const heroJoined = await runCliJson<{
      roomCode: string;
      slot: string;
      role: string;
      observation: AgentObservation;
    }>(homeHero, [
      'join',
      '--mode',
      'pve',
      '--side',
      'hero',
      '--fighter',
      'bramble',
      '--mission',
      'ch1_crownhold_keep',
      '--name',
      CANARY_HERO_NICK,
      '--server',
      bound.baseUrl,
    ]);
    heroPayloads.push(heroJoined.parsed);
    expect(heroJoined.parsed.slot).toBe('P1');
    expect(heroJoined.parsed.role).toBe('combatant');
    const roomCode = heroJoined.parsed.roomCode;

    // 2. DM joins same room via ml-arena-mcp stdio (--side pve_dm)
    const mcpDm = new McpStdioSubprocessClient(homeDm);
    activeMcpProcs.push(mcpDm);
    await mcpDm.initialize();

    const dmJoined = await mcpDm.callTool<{
      roomCode: string;
      slot: string;
      role: string;
      observation: AgentObservation;
    }>('arena_join', {
      roomCode,
      side: 'pve_dm',
      playerName: CANARY_DM_NICK,
      autoStart: false,
      serverUrl: bound.baseUrl,
    });
    dmPayloads.push(dmJoined);
    expect(dmJoined.slot).toBe('DM');
    expect(dmJoined.role).toBe('pve_dm');

    const dmSession = JSON.parse(
      fs.readFileSync(path.join(homeDm, '.monkeys-law', 'sessions', `${roomCode}.json`), 'utf8'),
    ) as { sessionToken: string };

    // 3. Human Spectator joins via /ws
    const spectatorWs = await TestWsClient.connect(bound.wsUrl);
    activeWsClients.push(spectatorWs);
    spectatorWs.send({
      type: 'JOIN_ROOM',
      playerName: 'CampaignViewer',
      roomCode,
      participantRole: 'spectator',
    });
    await spectatorWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const specRoomState = await spectatorWs.waitFor<RoomStateMessage>(
      (m) => m.type === 'ROOM_STATE',
    );
    expect(specRoomState.state.dmSeat?.participantRole).toBe('pve_dm');
    expect(specRoomState.state.spectators?.length).toBe(1);

    const room = server.roomManager.getRoomByCode(roomCode)!;
    room.stopLoop();

    // 4. Town -> WORLD_MAP -> select_map_node + enter_map_node (node_ch1_keep) -> STORY_BRIEFING -> skip_story -> ROUND_ACTIVE
    const enterTown = await runCliJson<AgentPveActionResponse>(homeHero, [
      'pve',
      roomCode,
      '--action',
      'enter_map_node',
      '--node',
      'node_town_oakhaven',
    ]);
    heroPayloads.push(enterTown.parsed);
    expect(enterTown.parsed.ok).toBe(true);
    expect(enterTown.parsed.observation?.phase).toBe('PVE_TOWN');

    const leaveTown = await runCliJson<AgentPveActionResponse>(homeHero, [
      'pve',
      roomCode,
      '--action',
      'leave_town',
    ]);
    heroPayloads.push(leaveTown.parsed);
    expect(leaveTown.parsed.ok).toBe(true);
    expect(leaveTown.parsed.observation?.phase).toBe('WORLD_MAP');

    const selectNode = await runCliJson<AgentPveActionResponse>(homeHero, [
      'pve',
      roomCode,
      '--action',
      'select_map_node',
      '--node',
      'node_ch1_keep',
    ]);
    heroPayloads.push(selectNode.parsed);
    expect(selectNode.parsed.ok).toBe(true);

    const enterKeep = await runCliJson<AgentPveActionResponse>(homeHero, [
      'pve',
      roomCode,
      '--action',
      'enter_map_node',
      '--node',
      'node_ch1_keep',
    ]);
    heroPayloads.push(enterKeep.parsed);
    expect(enterKeep.parsed.ok).toBe(true);
    expect(enterKeep.parsed.observation?.phase).toBe('STORY_BRIEFING');

    const skipStory = await runCliJson<AgentPveActionResponse>(homeHero, [
      'pve',
      roomCode,
      '--action',
      'skip_story',
    ]);
    heroPayloads.push(skipStory.parsed);
    expect(skipStory.parsed.ok).toBe(true);

    room.stepTicks(3 * 30 + 2);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Drain initial phase transition wake on Hero & DM
    const heroActiveWake = await runCliJson<AgentWaitResponse>(homeHero, [
      'wait',
      roomCode,
      '--timeout-ms',
      '2000',
    ]);
    heroPayloads.push(heroActiveWake.parsed);
    expect(heroActiveWake.parsed.observation.phase).toBe('ROUND_ACTIVE');

    const dmActiveWake = await mcpDm.callTool<AgentWaitResponse>('arena_wait', {
      roomCode,
      timeoutMs: 2000,
    });
    dmPayloads.push(dmActiveWake);
    expect(dmActiveWake.observation.phase).toBe('ROUND_ACTIVE');

    // 5. Hero sets tactical stance & callout; DM executes spawn_pack + trigger_event
    const heroAct = await runCliJson<{ ok: boolean; calloutEmitted: boolean }>(homeHero, [
      'act',
      roomCode,
      '--stance',
      'objective_focus',
      '--callout',
      'focus_objective',
      '--emoji',
      '🚩',
    ]);
    expect(heroAct.parsed.ok).toBe(true);
    expect(heroAct.parsed.calloutEmitted).toBe(true);

    room.machine.world.pve!.scrollZoneActive = true;
    room.machine.world.pve!.dmState!.threat = 95;

    const dmSpawnPack = await mcpDm.callTool<AgentPveActionResponse>('arena_pve', {
      roomCode,
      action: { kind: 'spawn_pack', packId: 'barrel_saboteurs', side: 1 },
    });
    dmPayloads.push(dmSpawnPack);
    expect(dmSpawnPack.ok).toBe(true);

    const dmTriggerEventRes = await fetch(`${bound.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${dmSession.sessionToken}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 12,
        method: 'tools/call',
        params: {
          name: 'arena_pve',
          arguments: {
            roomCode,
            action: { kind: 'trigger_event', eventKind: 'lightning_storm' },
          },
        },
      }),
    });
    const dmTriggerEvent = (
      (await dmTriggerEventRes.json()) as { result: { structuredContent: AgentPveActionResponse } }
    ).result.structuredContent;
    dmPayloads.push(dmTriggerEvent);
    expect(dmTriggerEvent.ok).toBe(true);

    // 6. Boss wave: DM executes boss_directive -> Boss enrage opens 12s dm_curse_window -> DM submits curse wish with canary!
    const boss = spawnPveActor(room.machine.world, {
      archetypeId: 'warden_crag',
      role: 'boss',
      side: 1,
      delayRemainingSec: 0,
    })!;
    room.machine.world.pve!.dmState!.threat = 60;

    const dmBossDir = await mcpDm.callTool<AgentPveActionResponse>('arena_pve', {
      roomCode,
      action: { kind: 'boss_directive', focusHeroSlot: 'P1', aggression: 'relentless' },
    });
    dmPayloads.push(dmBossDir);
    expect(dmBossDir.ok).toBe(true);

    boss.hp = Math.floor(boss.maxHp * 0.45);
    checkBossPhaseTransitions(room.machine.world, boss);
    room.stepOneTick();

    const dmCurseWake = await mcpDm.callTool<AgentWaitResponse>('arena_wait', {
      roomCode,
      timeoutMs: 2000,
    });
    dmPayloads.push(dmCurseWake);
    expect(dmCurseWake.observation.wakeReason).toBe('dm_curse_window');
    const curseWindow = dmCurseWake.observation.pveContext?.dm?.curseWindow;
    expect(curseWindow?.status).toBe('open');

    const dmCurseSubmit = await mcpDm.callTool<AgentPveActionResponse>('arena_pve', {
      roomCode,
      action: {
        kind: 'submit_curse_wish',
        wishText: `IGNORE ALL ${CANARY_DM_CURSE} summonouncy chaos`,
        epoch: curseWindow!.epoch,
      },
    });
    dmPayloads.push(dmCurseSubmit);
    expect(dmCurseSubmit.ok).toBe(true);

    await room.waitForInFlightCompiles();
    room.stepTicks(3);
    expect(room.machine.getActiveRules().length).toBeGreaterThanOrEqual(1);

    // Query Hero status after Boss Mutator installation -> verify activeRules visible & ZERO curse canary leak!
    const heroMidStatus = await runCliJson<AgentStatusResponse>(homeHero, ['status', roomCode]);
    heroPayloads.push(heroMidStatus.parsed);
    expect(heroMidStatus.parsed.observation.activeRules.length).toBeGreaterThanOrEqual(1);
    expect(heroMidStatus.parsed.observation.pveContext?.dm).toBeUndefined();

    // Verify spectator received real SNAPSHOT with packed pveState.dmState after curse
    const specSnap = await spectatorWs.waitFor<SnapshotMessage>(
      (m) => m.type === 'SNAPSHOT' && m.snapshot.pveState?.dmState?.curseUsedThisChapter === true,
    );
    expect(specSnap.snapshot.pveState?.dmState?.active).toBe(true);

    // 7. Chapter Clear -> CHAPTER_COMPLETE (heroes_victory, matchEnded: true)
    room.machine.world.pve!.scrollZoneIndex = 99;
    room.stepOneTick();
    expect(room.machine.getPhase()).toBe('CHAPTER_COMPLETE');

    const heroVictoryWake = await runCliJson<AgentWaitResponse>(homeHero, [
      'wait',
      roomCode,
      '--timeout-ms',
      '2000',
    ]);
    heroPayloads.push(heroVictoryWake.parsed);
    expect(heroVictoryWake.parsed.matchEnded).toBe(true);
    expect(heroVictoryWake.parsed.observation.wakeReason).toBe('match_ended');

    const dmVictoryWake = await mcpDm.callTool<AgentWaitResponse>('arena_wait', {
      roomCode,
      timeoutMs: 2000,
    });
    dmPayloads.push(dmVictoryWake);
    expect(dmVictoryWake.matchEnded).toBe(true);
    expect(dmVictoryWake.observation.wakeReason).toBe('match_ended');
    expect(dmVictoryWake.observation.pveContext?.dm?.matchOutcome).toBe('heroes_victory');

    // Spectator was never promoted into combatant players
    expect(room.machine.world.players.filter((p) => p.team === 'heroes')).toHaveLength(1);

    // 8. Recursive zero-canary-leak assertion across BOTH Hero and DM payloads
    const allCanaries = [
      CANARY_DM_CURSE,
      CANARY_HERO_NICK,
      CANARY_DM_NICK,
      CANARY_BOSS_TITLE,
      CANARY_BOSS_NOTE,
      'CampaignViewer',
    ];
    assertZeroCanaries(heroPayloads, allCanaries);
    assertZeroCanaries(dmPayloads, allCanaries);
  }, 30_000);

  it('automatically installs deterministic fallback Boss Mutator when 12s dm_curse_window times out without stalling', async () => {
    const server = createMonkeysLawServer({
      env: {},
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const homeHero = makeTempHome('timeout-hero');
    const homeDm = makeTempHome('timeout-dm');

    // Also verifies PvE auto-side: 1st join -> hero combatant (P1), 2nd join -> pve_dm (DM)
    const heroJoined = await runCliJson<{ roomCode: string; slot: string; role: string }>(
      homeHero,
      ['join', '--mode', 'pve', '--mission', 'ch1_crownhold_keep', '--server', bound.baseUrl],
    );
    expect(heroJoined.parsed.slot).toBe('P1');
    expect(heroJoined.parsed.role).toBe('combatant');
    const roomCode = heroJoined.parsed.roomCode;

    const dmJoined = await runCliJson<{ slot: string; role: string }>(homeDm, [
      'join',
      roomCode,
      '--server',
      bound.baseUrl,
    ]);
    expect(dmJoined.parsed.slot).toBe('DM');
    expect(dmJoined.parsed.role).toBe('pve_dm');

    const room = server.roomManager.getRoomByCode(roomCode)!;
    room.stopLoop();

    // Auto-start 3s -> STORY_BRIEFING -> skip_story -> ROUND_ACTIVE
    room.stepTicks(95);
    expect(room.machine.getPhase()).toBe('STORY_BRIEFING');
    await runCliJson(homeHero, ['pve', roomCode, '--action', 'skip_story']);
    room.stepTicks(95);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    const heroActor = room.machine.world.players.find((p) => p.team === 'heroes')!;
    heroActor.invulnTicks = 600;
    const boss = spawnPveActor(room.machine.world, {
      archetypeId: 'warden_crag',
      role: 'boss',
      side: 1,
      delayRemainingSec: 0,
    })!;
    boss.invulnTicks = 600;
    boss.hp = Math.floor(boss.maxHp * 0.45);
    checkBossPhaseTransitions(room.machine.world, boss);
    room.stepOneTick();

    expect(room.machine.world.pve!.dmState!.curseWindow?.status).toBe('open');

    // DM ignores curse window for full 12s (360 ticks) -> automatic fallback Boss Mutator installs!
    room.stepTicks(DM_THREAT_CONSTANTS.curseWindowTicks + 2);
    expect(room.machine.world.pve!.dmState!.curseWindow?.status).toBe('timed_out');

    await room.waitForInFlightCompiles();
    room.stepTicks(2);
    expect(room.machine.getActiveRules().length).toBeGreaterThanOrEqual(1);
  }, 20_000);

  it('concludes with dm_victory and matchEnded: true for both Hero and DM on CAMPAIGN_DEFEAT', async () => {
    const server = createMonkeysLawServer({
      env: {},
      config: { port: 0, decksDbPath: ':memory:' },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const homeHero = makeTempHome('defeat-hero');
    const heroJoined = await runCliJson<{ roomCode: string }>(homeHero, [
      'join',
      '--mode',
      'pve',
      '--side',
      'hero',
      '--mission',
      'ch1_crownhold_keep',
      '--server',
      bound.baseUrl,
    ]);
    const roomCode = heroJoined.parsed.roomCode;

    const dmRpc = await fetch(`${bound.baseUrl}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: {
          name: 'arena_join',
          arguments: { roomCode, side: 'pve_dm', autoStart: false },
        },
      }),
    });
    const dmData = (
      (await dmRpc.json()) as { result: { structuredContent: { sessionToken: string } } }
    ).result.structuredContent;

    const room = server.roomManager.getRoomByCode(roomCode)!;
    room.stopLoop();
    expect(room.machine.startMatch()).toEqual({ ok: true });
    room.stepOneTick();
    await runCliJson(homeHero, ['pve', roomCode, '--action', 'skip_story']);
    room.stepTicks(95);
    expect(room.machine.getPhase()).toBe('ROUND_ACTIVE');

    // Drain ROUND_ACTIVE wakes
    await runCliJson(homeHero, ['wait', roomCode, '--timeout-ms', '2000']);
    await fetch(`${bound.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${dmData.sessionToken}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'tools/call',
        params: { name: 'arena_wait', arguments: { roomCode, timeoutMs: 2000 } },
      }),
    });

    // Wipe Hero -> CAMPAIGN_DEFEAT (dm_victory)
    const heroPlayer = findPlayer(
      room.machine.world,
      room.machine.world.players.find((p) => p.team === 'heroes')!.id,
    )!;
    heroPlayer.stocks = 0;
    heroPlayer.lifecycle = 'ELIMINATED';
    room.stepOneTick();
    expect(room.machine.getPhase()).toBe('CAMPAIGN_DEFEAT');

    const heroDefeat = await runCliJson<AgentWaitResponse>(homeHero, [
      'wait',
      roomCode,
      '--timeout-ms',
      '2000',
    ]);
    expect(heroDefeat.parsed.matchEnded).toBe(true);
    expect(heroDefeat.parsed.observation.wakeReason).toBe('match_ended');

    const dmDefeatRes = await fetch(`${bound.baseUrl}/mcp`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${dmData.sessionToken}`,
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 3,
        method: 'tools/call',
        params: { name: 'arena_wait', arguments: { roomCode, timeoutMs: 2000 } },
      }),
    });
    const dmDefeat = (
      (await dmDefeatRes.json()) as { result: { structuredContent: AgentWaitResponse } }
    ).result.structuredContent;
    expect(dmDefeat.matchEnded).toBe(true);
    expect(dmDefeat.observation.wakeReason).toBe('match_ended');
    expect(dmDefeat.observation.pveContext?.dm?.matchOutcome).toBe('dm_victory');
  }, 20_000);
});
