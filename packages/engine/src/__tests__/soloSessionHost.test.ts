import {
  GRAVITY_Y,
  RuleCardMetaSchema,
  RuleDeckEntrySchema,
  ServerMessageSchema,
  type ServerMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  CURATED_SOLO_ALL_RULES,
  CURATED_SOLO_PVE_BOSS_RULES,
  CURATED_SOLO_PVP_RULES,
  CuratedSoloModRuntime,
  ResourceQuotaTracker,
  SoloSessionHost,
  applyModCommands,
  buildWorldView,
  createPlayerState,
  createWorld,
  finalizePveEnemyDefeat,
  formatNativeSoloRuleCode,
  populateMapLayout,
  toCompiledSoloRule,
} from '../index.js';

function createTestSoloHost(options?: {
  initialConfig?: ConstructorParameters<typeof SoloSessionHost>[0]['initialConfig'];
  matchSeed?: number;
  tickMs?: number;
  nowMs?: () => number;
}) {
  const messages: ServerMessage[] = [];
  const host = new SoloSessionHost({
    matchSeed: options?.matchSeed ?? 4242,
    ...(options?.initialConfig ? { initialConfig: options.initialConfig } : {}),
    ...(options?.tickMs !== undefined ? { tickMs: options.tickMs } : {}),
    ...(options?.nowMs ? { nowMs: options.nowMs } : {}),
    onServerMessage: (msg) => {
      // Every emitted ServerMessage must strictly satisfy the shared protocol schema!
      ServerMessageSchema.parse(msg);
      messages.push(msg);
    },
  });
  return { host, messages };
}

function stepUntil(host: SoloSessionHost, predicate: () => boolean, maxTicks = 500): number {
  let ticks = 0;
  while (ticks < maxTicks && !predicate()) {
    host.stepTick();
    ticks += 1;
  }
  return ticks;
}

afterEach(() => {
  vi.useRealTimers();
});

describe('CuratedSoloModRuntime', () => {
  it('provides >= 8 bilingual PvP rules and >= 4 bilingual PvE boss mutators with valid schemas', () => {
    expect(CURATED_SOLO_PVP_RULES.length).toBeGreaterThanOrEqual(8);
    expect(CURATED_SOLO_PVE_BOSS_RULES.length).toBeGreaterThanOrEqual(4);

    const ids = new Set<string>();
    for (const def of CURATED_SOLO_ALL_RULES) {
      expect(ids.has(def.id)).toBe(false);
      ids.add(def.id);
      expect(def.fairnessMode).toBe('symmetric');
      expect(def.title.length).toBeGreaterThanOrEqual(2);
      expect(def.titleZh.length).toBeGreaterThanOrEqual(2);
      expect(def.monkeyPawNote.length).toBeGreaterThanOrEqual(10);
      expect(def.monkeyPawNoteZh.length).toBeGreaterThanOrEqual(10);

      const compiled = toCompiledSoloRule(def, { authorId: 'p1', authorName: 'Hero' });
      expect(() => RuleCardMetaSchema.parse(compiled.meta)).not.toThrow();
      expect(() => RuleDeckEntrySchema.parse(compiled)).not.toThrow();
      expect(compiled.code).toBe(formatNativeSoloRuleCode(def.id));
    }
  });

  it('rejects arbitrary untrusted JS code and handles malformed worldJson/eventJson safely', () => {
    const runtime = new CuratedSoloModRuntime();
    const badLoad = runtime.loadMod('untrusted_mod', 'exports.onTick = () => eval("1+1");');
    expect(badLoad.ok).toBe(false);

    const goodLoad = runtime.loadMod(
      'solo_test_1',
      formatNativeSoloRuleCode('low_gravity_meteors'),
    );
    expect(goodLoad.ok).toBe(true);
    expect(runtime.hasHook('solo_test_1', 'onRoundStart')).toBe(true);
    expect(runtime.hasHook('solo_test_1', 'onTick')).toBe(true);
    expect(runtime.hasHook('solo_test_1', 'onPlayerDash')).toBe(false);

    const badWorld = runtime.dispatchHook('solo_test_1', 'onRoundStart', '{not json');
    expect(badWorld.ok).toBe(false);
    expect(badWorld.error?.code).toBe('INVALID_ENVELOPE');

    const badEvent = runtime.invokeHook('solo_test_1', 'onEntityHit', '{"tick":1}', 'not-json');
    expect(badEvent.ok).toBe(false);
    expect(badEvent.error?.code).toBe('INVALID_ENVELOPE');

    runtime.unloadMod('solo_test_1');
    expect(runtime.hasHook('solo_test_1', 'onRoundStart')).toBe(false);
    runtime.disposeAll();
  });

  it('executes every curated PvP & PvE rule deterministically with zero command violations', () => {
    for (const def of CURATED_SOLO_ALL_RULES) {
      const world = createWorld({
        matchId: `test_${def.id}`,
        matchSeed: 9001,
        phase: 'ROUND_ACTIVE',
        round: 1,
        totalRounds: 3,
      });
      populateMapLayout(world);
      world.players.push(
        createPlayerState({
          id: 'p1',
          name: 'HeroOne',
          color: '#FF595E',
          fighterId: 'peachy',
          isBot: false,
          isHost: true,
          connected: true,
          joinedOrder: 1,
          lifecycle: 'ALIVE',
          stocks: 3,
          team: def.kind === 'pve_boss' ? 'heroes' : 'ffa',
          role: 'hero',
          x: -180,
          y: 120,
        }),
        createPlayerState({
          id: 'p2',
          name: 'RivalTwo',
          color: '#00BBF9',
          fighterId: 'voltbean',
          isBot: true,
          isHost: false,
          connected: true,
          joinedOrder: 2,
          lifecycle: 'ALIVE',
          stocks: 3,
          team: def.kind === 'pve_boss' ? 'enemies' : 'ffa',
          role: def.kind === 'pve_boss' ? 'boss' : 'hero',
          x: 180,
          y: 120,
        }),
      );

      const runtimeA = new CuratedSoloModRuntime();
      const runtimeB = new CuratedSoloModRuntime();
      const quota = new ResourceQuotaTracker(0);
      const code = formatNativeSoloRuleCode(def.id);

      expect(runtimeA.loadMod(def.id, code).ok).toBe(true);
      expect(runtimeB.loadMod(def.id, code).ok).toBe(true);
      runtimeA.resetRound(1, 9001, def.id);
      runtimeB.resetRound(1, 9001, def.id);

      const worldJsonStart = JSON.stringify(buildWorldView(world));
      const startA = runtimeA.dispatchHook(def.id, 'onRoundStart', worldJsonStart);
      const startB = runtimeB.dispatchHook(def.id, 'onRoundStart', worldJsonStart);

      expect(startA.ok).toBe(true);
      expect(startA.commands.length).toBeGreaterThan(0);
      expect(startA.commands).toEqual(startB.commands);

      const reportStart = applyModCommands(world, def.id, startA.commands, quota);
      expect(reportStart.invalidViolations).toBe(0);
      expect(reportStart.applied).toBeGreaterThan(0);

      // Exercise onTick across key cadence ticks
      for (const tick of [45, 48, 54, 58, 60, 90, 120, 135]) {
        world.roundTick = tick;
        world.matchTick = tick;
        const tickRes = runtimeA.dispatchHook(
          def.id,
          'onTick',
          JSON.stringify(buildWorldView(world)),
        );
        expect(tickRes.ok).toBe(true);
        if (tickRes.commands.length > 0) {
          const tickReport = applyModCommands(world, def.id, tickRes.commands, quota);
          expect(tickReport.invalidViolations).toBe(0);
        }
      }

      // Exercise event hooks with JSON string parsing via invokeHook
      if (runtimeA.hasHook(def.id, 'onPlayerDash')) {
        const dashRes = runtimeA.invokeHook(
          def.id,
          'onPlayerDash',
          JSON.stringify(buildWorldView(world)),
          JSON.stringify({ playerId: 'p1', x: -100, y: 100, dirX: 1, dirY: 0 }),
        );
        expect(dashRes.ok).toBe(true);
        expect(applyModCommands(world, def.id, dashRes.commands, quota).invalidViolations).toBe(0);
      }
      if (runtimeA.hasHook(def.id, 'onPlayerHit')) {
        const hitRes = runtimeA.invokeHook(
          def.id,
          'onPlayerHit',
          JSON.stringify(buildWorldView(world)),
          JSON.stringify({
            attackerId: 'p1',
            targetId: 'p2',
            damageDealt: 18,
            damagePct: 40,
            knockback: 320,
            x: 0,
            y: 100,
            attackKind: 'side_smash',
          }),
        );
        expect(hitRes.ok).toBe(true);
        expect(applyModCommands(world, def.id, hitRes.commands, quota).invalidViolations).toBe(0);
      }

      runtimeA.disposeAll();
      runtimeB.disposeAll();
    }
  });
});

describe('SoloSessionHost — Protocol, Loopback & Phase-Adaptive Snapshots', () => {
  it('handles JOIN_ROOM, reconnectToken, PING/PONG, VIBE_REACT, and fixed-timestep timer loop', () => {
    vi.useFakeTimers();
    let clockMs = 10_000;
    const { host, messages } = createTestSoloHost({ nowMs: () => clockMs });

    host.handleClientMessage({ type: 'PING', clientTimeMs: 9999 });
    expect(messages[0]).toEqual({ type: 'PONG', clientTimeMs: 9999, serverTimeMs: 10_000 });
    messages.length = 0;

    host.handleClientMessage({
      type: 'JOIN_ROOM',
      playerName: 'SoloAce',
      fighterId: 'zestlock',
      wireEncoding: 'bin_v1',
    });

    expect(messages.map((m) => m.type)).toEqual([
      'WELCOME',
      'ROOM_STATE',
      'LLM_STATUS',
      'SNAPSHOT',
    ]);
    const welcome = messages[0]!;
    expect(welcome.type).toBe('WELCOME');
    if (welcome.type === 'WELCOME') {
      expect(welcome.roomCode).toBe('SOLO');
      expect(welcome.isHost).toBe(true);
      expect(welcome.wireEncoding).toBe('bin_v1');
      expect(welcome.serverTimeMs).toBe(10_000);

      // Verify LLM status summary is strictly fallback_only without host key
      const llm = messages[2]!;
      expect(llm).toEqual({
        type: 'LLM_STATUS',
        llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
      });

      // Verify reconnect by reconnectToken preserves playerId and host ownership
      messages.length = 0;
      host.handleClientMessage({
        type: 'JOIN_ROOM',
        playerName: 'SoloAce',
        reconnectToken: welcome.reconnectToken,
        wireEncoding: 'json',
      });
      const reWelcome = messages.find((m) => m.type === 'WELCOME');
      expect(reWelcome?.type === 'WELCOME' ? reWelcome.playerId : null).toBe(welcome.playerId);
      expect(reWelcome?.type === 'WELCOME' ? reWelcome.isHost : false).toBe(true);
      expect(reWelcome?.type === 'WELCOME' ? reWelcome.wireEncoding : null).toBe('json');
    }

    // Verify 30Hz timer loop started on JOIN_ROOM and stops cleanly on stopLoop/dispose
    messages.length = 0;
    const tickBefore = host.getMachine().world.matchTick;
    clockMs += 100;
    vi.advanceTimersByTime(100);
    expect(host.getMachine().world.matchTick).toBeGreaterThan(tickBefore);
    expect(messages.some((m) => m.type === 'SNAPSHOT')).toBe(true);

    host.stopLoop();
    const tickAfterStop = host.getMachine().world.matchTick;
    clockMs += 200;
    vi.advanceTimersByTime(200);
    expect(host.getMachine().world.matchTick).toBe(tickAfterStop);

    // VIBE_REACT injects emoji particles into next snapshot
    messages.length = 0;
    host.handleClientMessage({ type: 'VIBE_REACT', emoji: '🔥' });
    const snap = host.stepTick();
    expect(snap?.events.some((e) => e.k === 'fx' && e.preset === 'emoji' && e.emoji === '🔥')).toBe(
      true,
    );

    host.dispose();
    expect(host.stepTick()).toBeNull();
  });

  it('adapts snapshot cadence: 30Hz in active phases and 5Hz (every 6 ticks) in quiet modal phases', () => {
    const { host, messages } = createTestSoloHost({
      initialConfig: { matchMode: 'pve_campaign', campaignMissionId: 'ch1_crownhold_keep' },
    });

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'CadenceTester' });
    host.stopLoop();

    // Active phase: LOBBY_WARMUP -> emits every tick (12 snapshots for 12 ticks)
    messages.length = 0;
    for (let i = 0; i < 12; i++) {
      host.stepTick();
    }
    expect(messages.filter((m) => m.type === 'SNAPSHOT').length).toBe(12);

    // Enter modal phase: STORY_BRIEFING
    host.handleClientMessage({ type: 'START_MATCH' });
    expect(host.getMachine().getPhase()).toBe('STORY_BRIEFING');
    messages.length = 0;

    // 18 quiet ticks in STORY_BRIEFING -> exactly 3 snapshots (every 6 ticks = 5Hz)
    for (let i = 0; i < 18; i++) {
      host.stepTick();
    }
    expect(messages.filter((m) => m.type === 'SNAPSHOT').length).toBe(3);

    // An immediate sensory event in a modal phase flushes a snapshot immediately
    messages.length = 0;
    host.handleClientMessage({ type: 'VIBE_REACT', emoji: '🎉' });
    host.stepTick();
    expect(messages.filter((m) => m.type === 'SNAPSHOT').length).toBe(1);

    host.dispose();
  });

  it('honors configured tickMs on initial JOIN_ROOM and after LEAVE_ROOM -> JOIN_ROOM without emitting pre-JOIN snapshots', () => {
    vi.useFakeTimers();
    let clockMs = 10_000;
    const { host, messages } = createTestSoloHost({
      tickMs: 80,
      nowMs: () => clockMs,
    });

    // Zero snapshots or ticks before JOIN_ROOM
    clockMs += 400;
    vi.advanceTimersByTime(400);
    expect(messages).toHaveLength(0);
    expect(host.getMachine().world.matchTick).toBe(0);

    // JOIN_ROOM starts loop at configured 80ms cadence
    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'CustomTickHero' });
    expect(messages[0]?.type).toBe('WELCOME');
    messages.length = 0;

    clockMs += 79;
    vi.advanceTimersByTime(79);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    clockMs += 1;
    vi.advanceTimersByTime(1);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    // LEAVE_ROOM stops the loop; re-joining restarts strictly at 80ms
    host.handleClientMessage({ type: 'LEAVE_ROOM' });
    messages.length = 0;
    clockMs += 240;
    vi.advanceTimersByTime(240);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'CustomTickHero2' });
    expect(messages[0]?.type).toBe('WELCOME');
    messages.length = 0;

    clockMs += 79;
    vi.advanceTimersByTime(79);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    clockMs += 1;
    vi.advanceTimersByTime(1);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    host.dispose();
  });

  it('pauses simulation on CLIENT_VISIBILITY hidden=true, resets timing on resume with zero catch-up burst, and respects stopLoop', () => {
    vi.useFakeTimers();
    let clockMs = 10_000;
    const { host, messages } = createTestSoloHost({
      tickMs: 50,
      nowMs: () => clockMs,
    });

    // Pre-join CLIENT_VISIBILITY is accepted without UNAUTHORIZED and keeps loop paused until visible
    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: true });
    expect(messages).toHaveLength(0);
    expect(host.isPaused()).toBe(true);

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'PauseHero' });
    expect(messages[0]?.type).toBe('WELCOME');
    messages.length = 0;

    const tickBeforeResume = host.getMachine().world.matchTick;
    clockMs += 5_000;
    vi.advanceTimersByTime(5_000);
    expect(host.getMachine().world.matchTick).toBe(tickBeforeResume);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    // Resume -> resets lastMs & accumulatorMs -> ZERO immediate catch-up ticks!
    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: false });
    expect(host.isPaused()).toBe(false);
    expect(host.getMachine().world.matchTick).toBe(tickBeforeResume);

    clockMs += 49;
    vi.advanceTimersByTime(49);
    expect(host.getMachine().world.matchTick).toBe(tickBeforeResume);

    clockMs += 1;
    vi.advanceTimersByTime(1);
    expect(host.getMachine().world.matchTick).toBe(tickBeforeResume + 1);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    // Mid-session pause for 12 seconds -> 0 ticks while paused, exactly 1 tick after 50ms post-resume
    messages.length = 0;
    const tickAtPause = host.getMachine().world.matchTick;
    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: true });
    expect(host.isPaused()).toBe(true);

    clockMs += 12_000;
    vi.advanceTimersByTime(12_000);
    expect(host.getMachine().world.matchTick).toBe(tickAtPause);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(0);

    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: false });
    clockMs += 50;
    vi.advanceTimersByTime(50);
    expect(host.getMachine().world.matchTick).toBe(tickAtPause + 1);
    expect(messages.filter((m) => m.type === 'SNAPSHOT')).toHaveLength(1);

    // Explicit stopLoop() is never overridden by CLIENT_VISIBILITY hidden=false
    host.stopLoop();
    const tickStopped = host.getMachine().world.matchTick;
    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: true });
    host.handleClientMessage({ type: 'CLIENT_VISIBILITY', hidden: false });
    clockMs += 500;
    vi.advanceTimersByTime(500);
    expect(host.getMachine().world.matchTick).toBe(tickStopped);

    host.dispose();
  });
});

describe('SoloSessionHost — Full Solo PvP Lifecycle', () => {
  it('runs join -> config -> start -> round 1 KO -> wish submission -> curated rule reveal & real mod execution -> play again', () => {
    const { host, messages } = createTestSoloHost({ matchSeed: 7777 });

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'PawMaster', fighterId: 'peachy' });
    host.stopLoop();

    host.handleClientMessage({ type: 'SELECT_FIGHTER', fighterId: 'voltbean' });
    host.handleClientMessage({
      type: 'UPDATE_ROOM_CONFIG',
      patch: {
        matchMode: 'standard',
        totalRounds: 2,
        stocks: 1,
        autoFillBots: true,
        botFillCount: 2,
        chaosBotEnabled: true,
      },
    });
    host.handleClientMessage({ type: 'START_MATCH' });

    const machine = host.getMachine();
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    // Advance ROUND_INTRO -> ROUND_ACTIVE
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE', 150);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Feed player input cleanly
    host.handleClientMessage({
      type: 'INPUT',
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: true,
      attack: false,
      special: false,
      shield: false,
    });
    host.stepTick();

    // Eliminate bot combatant to finish Round 1 naturally
    const bot = machine.world.players.find((p) => p.isBot);
    expect(bot).toBeDefined();
    if (bot) {
      bot.stocks = 0;
      bot.lifecycle = 'ELIMINATED';
    }

    // Advance through KO beat + ROUND_END -> WISH_PHASE
    stepUntil(host, () => machine.getPhase() === 'WISH_PHASE', 300);
    expect(machine.getPhase()).toBe('WISH_PHASE');

    // If a bot is in wishSlots, SoloSessionHost automatically submitted & delivered its curated rule
    const wishSlots = machine.getWishSlotStatuses();
    const botWishSlot = wishSlots.find((s) => s.isBot);
    if (botWishSlot) {
      expect(botWishSlot.submitted).toBe(true);
      expect(botWishSlot.status).toBe('ready');
    }

    // Human submits a themed wish -> immediate curated rule reveal!
    messages.length = 0;
    host.handleClientMessage({
      type: 'SUBMIT_WISH',
      text: 'Give us low gravity moon jump meteors!',
      wishEpoch: machine.getWishEpoch(),
    });

    const revealMsg = messages.find((m) => m.type === 'RULE_REVEAL');
    expect(revealMsg).toBeDefined();
    if (revealMsg?.type === 'RULE_REVEAL') {
      expect(revealMsg.cards.length).toBeGreaterThanOrEqual(1);
      const humanCard = revealMsg.cards.find((c) => c.rule.title === 'Moon-Jump Meteors');
      expect(humanCard).toBeDefined();
      expect(humanCard?.rule.titleZh).toBe('月球陨石狂潮');
      expect(humanCard?.rule.fairnessMode).toBe('symmetric');
    }

    expect(machine.getPhase()).toBe('CARD_REVEAL');

    // Advance CARD_REVEAL -> ROUND_INTRO -> ROUND_ACTIVE (Round 2)
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE' && machine.world.round === 2, 400);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.round).toBe(2);

    // Step 55 ticks in Round 2 so onRoundStart + tick 48 meteor spawn both execute!
    for (let i = 0; i < 55; i++) {
      host.stepTick();
    }

    // Real ModCommand effects from CuratedSoloModRuntime applied directly to world!
    // Base GRAVITY_Y (1500) + low_gravity_meteors delta (-780) = 720
    expect(machine.world.arena.gravityY).toBe(GRAVITY_Y - 780);
    expect(machine.world.arena.themeTint).toBe('#1E293B');
    expect(machine.world.entities.some((e) => e.kind === 'solo_meteor')).toBe(true);

    // Abort back to lobby and verify PLAY_AGAIN works cleanly
    host.handleClientMessage({ type: 'ABORT_MATCH' });
    expect(machine.getPhase()).toBe('LOBBY_WARMUP');
    host.handleClientMessage({ type: 'PLAY_AGAIN', mode: 'replay' });
    expect(machine.getPhase()).toBe('LOBBY_WARMUP');

    host.dispose();
  });

  it('validates unauthorized/invalid-phase errors and supports VOTE_EVICT during WISH_PHASE', () => {
    const { host, messages } = createTestSoloHost({
      matchSeed: 5555,
      initialConfig: { totalRounds: 3, stocks: 1, botFillCount: 2, chaosBotEnabled: false },
    });

    // Action before JOIN_ROOM -> UNAUTHORIZED
    host.handleClientMessage({ type: 'START_MATCH' });
    expect(messages[0]?.type === 'ERROR' ? messages[0].code : null).toBe('UNAUTHORIZED');

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'Voter', fighterId: 'peachy' });
    host.stopLoop();
    messages.length = 0;

    // SUBMIT_WISH in lobby -> INVALID_PHASE
    host.handleClientMessage({ type: 'SUBMIT_WISH', text: 'Moon gravity' });
    expect(messages[0]?.type === 'ERROR' ? messages[0].code : null).toBe('INVALID_PHASE');

    // Start match -> finish Round 1 -> submit wish in Round 1 -> finish Round 2 -> VOTE_EVICT in Round 2 wish phase
    host.handleClientMessage({ type: 'START_MATCH' });
    const machine = host.getMachine();
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE', 150);
    const bot1 = machine.world.players.find((p) => p.isBot);
    if (bot1) {
      bot1.stocks = 0;
      bot1.lifecycle = 'ELIMINATED';
    }
    stepUntil(host, () => machine.getPhase() === 'WISH_PHASE', 300);
    host.handleClientMessage({
      type: 'SUBMIT_WISH',
      text: 'Pinball bumpers everywhere!',
      wishEpoch: machine.getWishEpoch(),
    });
    expect(machine.getPhase()).toBe('CARD_REVEAL');
    const ruleId = machine.getActiveRules()[0]?.rule.id;
    expect(ruleId).toBeDefined();

    // Advance to Round 2 -> KO bot -> enter Round 2 WISH_PHASE -> VOTE_EVICT
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE' && machine.world.round === 2, 400);
    const bot2 = machine.world.players.find((p) => p.isBot);
    if (bot2) {
      bot2.stocks = 0;
      bot2.lifecycle = 'ELIMINATED';
    }
    stepUntil(host, () => machine.getPhase() === 'WISH_PHASE', 300);

    messages.length = 0;
    host.handleClientMessage({ type: 'VOTE_EVICT', ruleId: ruleId! });
    const updatedSlot = machine.getActiveRules().find((s) => s.rule.id === ruleId);
    expect(updatedSlot?.evictVotes).toBe(1);
    expect(messages.some((m) => m.type === 'ROOM_STATE')).toBe(true);

    host.dispose();
  });
});

describe('SoloSessionHost — Full Solo PvE Campaign Lifecycle', () => {
  it('installs both new arena mutators on the clearing tick and resumes a legacy cleared wave', () => {
    const { host, messages } = createTestSoloHost({
      initialConfig: { matchMode: 'pve_side_quest', campaignMissionId: 'sq_monkey_archive' },
    });
    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'Archivist' });
    host.stopLoop();
    host.handleClientMessage({ type: 'START_MATCH' });
    host.handleClientMessage({ type: 'SKIP_STORY' });
    const machine = host.getMachine();
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE');
    const world = machine.world;
    const pve = world.pve!;
    pve.pendingSpawns.length = 0;
    for (const enemy of world.players.filter((p) => p.team === 'enemies')) {
      finalizePveEnemyDefeat(world, enemy, null, 'hp');
    }
    pve.pendingEffects.push({ type: 'PVE_ORACLE_TRIGGERED' });
    messages.length = 0;
    expect(host.stepTick()).toMatchObject({ phase: 'ROUND_ACTIVE', round: 2, roundTick: 0 });
    expect(messages.filter((m) => m.type === 'RULE_REVEAL' && m.round === 2)).toHaveLength(2);
    expect(pve.oracleProphecy).toBeNull();
    expect(machine.getActiveRules()).toHaveLength(3);

    world.phase = 'WAVE_CLEAR';
    world.phaseTimeLeftSec = 4;
    const resumed = host.stepTick();
    expect(resumed).toMatchObject({ phase: 'ROUND_ACTIVE', round: 3, roundTick: 0 });
    expect(resumed?.players.some((p) => p.role === 'boss')).toBe(true);
    host.dispose();
  });

  it('runs join -> campaign progress sync -> story briefing -> skip -> combat -> boss mutator/banter -> crossroads -> town forward-compat', () => {
    const { host, messages } = createTestSoloHost({
      matchSeed: 8888,
      initialConfig: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
      },
    });

    host.handleClientMessage({
      type: 'JOIN_ROOM',
      playerName: 'CampaignHero',
      fighterId: 'peachy',
    });
    host.stopLoop();

    // Sync persisted campaign progress in lobby (including gold + unlocked crossroads node!)
    messages.length = 0;
    host.handleClientMessage({
      type: 'SYNC_CAMPAIGN_PROGRESS',
      completedChapters: ['ch1_crownhold_keep'],
      completedSideQuests: [],
      discoveredSecrets: [],
      schemaVersion: 2,
      partyGold: 250,
      unlockedNodeIds: ['node_ch1_keep', 'node_crossroads_1'],
      completedNodeIds: ['node_ch1_keep'],
    });
    const syncState = messages.find((m) => m.type === 'ROOM_STATE');
    expect(syncState?.type === 'ROOM_STATE' ? syncState.state.pveState?.partyGold : 0).toBe(250);

    // Start PvE match -> STORY_BRIEFING
    host.handleClientMessage({ type: 'START_MATCH' });
    const machine = host.getMachine();
    expect(machine.getPhase()).toBe('STORY_BRIEFING');

    // Advance one line, then skip story -> ROUND_INTRO -> ROUND_ACTIVE
    host.handleClientMessage({ type: 'ADVANCE_STORY' });
    host.handleClientMessage({ type: 'SKIP_STORY' });
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE', 150);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.pve).not.toBeNull();

    // Step combat ticks
    for (let i = 0; i < 10; i++) {
      host.stepTick();
    }

    // Trigger Boss Mutator + Boss Banter side effects (same path as PvE boss wave)
    messages.length = 0;
    machine.world.pve!.pendingEffects.push(
      {
        type: 'PVE_BOSS_MUTATOR_REQUESTED',
        bossId: 'warden_crag',
        bossName: 'Warden Crag',
      },
      {
        type: 'PVE_BOSS_BANTER_REQUESTED',
        bossId: 'warden_crag',
        bossActorId: 'boss_actor_1',
        bossName: 'Warden Crag',
        trigger: 'intro',
        bossHpPct: 100,
      },
    );
    host.stepTick();
    // Next tick flushes pendingSensoryEvents (speech_bubble + boss mutator announce)
    const afterBanterSnap = host.stepTick();

    const bossReveal = messages.find((m) => m.type === 'RULE_REVEAL');
    expect(bossReveal).toBeDefined();
    expect(machine.getActiveRules().length).toBeGreaterThanOrEqual(1);
    expect(machine.world.arena.themeTint).not.toBeNull();
    expect(
      afterBanterSnap?.events.some(
        (ev) => ev.k === 'speech_bubble' && ev.speakerId === 'boss_actor_1' && ev.textZh.length > 0,
      ),
    ).toBe(true);

    // Enter World Map -> Crossroads node -> submit custom Monkey's Paw bargain
    machine.world.phase = 'WORLD_MAP';
    host.handleClientMessage({ type: 'SELECT_MAP_NODE', nodeId: 'node_crossroads_1' });
    host.handleClientMessage({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    expect(machine.getPhase()).toBe('PVE_CROSSROADS');
    expect(machine.world.pve?.crossroads?.status).toBe('choosing');

    messages.length = 0;
    host.handleClientMessage({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      customWishText: 'Freeze the battlefield into a glacial rink!',
    });

    const crossroads = machine.world.pve?.crossroads;
    expect(crossroads?.status).toBe('resolved');
    expect(crossroads?.resolution?.source).toBe('fallback');
    expect(crossroads?.resolution?.summary.length).toBeGreaterThan(5);
    expect(crossroads?.resolution?.summaryZh.length).toBeGreaterThan(3);

    // Also test preset-choice crossroads bargain resolution cleanly
    machine.world.phase = 'WORLD_MAP';
    host.handleClientMessage({ type: 'ENTER_MAP_NODE', nodeId: 'node_crossroads_1' });
    expect(machine.getPhase()).toBe('PVE_CROSSROADS');
    const firstChoiceId = machine.world.pve?.crossroads?.choices[0]?.id;
    expect(firstChoiceId).toBeDefined();
    host.handleClientMessage({
      type: 'SUBMIT_CROSSROADS_BARGAIN',
      choiceId: firstChoiceId!,
    });
    expect(machine.world.pve?.crossroads?.status).toBe('resolved');
    expect(machine.world.pve?.crossroads?.resolution?.source).toBe('fallback');

    // Forward-compatible PvE Town messages must not throw even before Town methods exist on MatchMachine
    expect(() => {
      host.handleClientMessage({ type: 'TOWN_TALK_NPC', npcId: 'smith_gorim' });
      host.handleClientMessage({ type: 'TOWN_ORDER_MEAL', buffId: 'hearth_stew' });
      host.handleClientMessage({ type: 'TOWN_ACCEPT_BOUNTY', bountyId: 'bounty_ironpaw_sweep' });
      host.handleClientMessage({ type: 'TOWN_CLAIM_BOUNTY', bountyId: 'bounty_ironpaw_sweep' });
      host.handleClientMessage({ type: 'TOWN_BUY_CURIO', offerId: 'curio_field_rations' });
      host.handleClientMessage({ type: 'LEAVE_TOWN' });
    }).not.toThrow();

    // And when a Town method IS present on MatchMachine, SoloSessionHost forwards it cleanly
    const mockTownTalk = vi.fn(() => ({ ok: true }));
    (machine as unknown as { townTalkNpc?: typeof mockTownTalk }).townTalkNpc = mockTownTalk;
    host.handleClientMessage({ type: 'TOWN_TALK_NPC', npcId: 'smith_gorim' });
    expect(mockTownTalk).toHaveBeenCalledWith(expect.any(String), 'smith_gorim');
    delete (machine as unknown as { townTalkNpc?: typeof mockTownTalk }).townTalkNpc;

    // LEAVE_ROOM cleanly removes human player and stops loop
    host.handleClientMessage({ type: 'LEAVE_ROOM' });
    expect(machine.getHumanCount()).toBe(0);

    host.dispose();
  });

  it('routes COMMIT_SKETCH in sketch_brawl mode, broadcasts SKETCH_DEFINED, and delivers human sensory events on next tick', () => {
    const { host, messages } = createTestSoloHost({
      matchSeed: 3131,
      initialConfig: {
        matchMode: 'sketch_brawl',
        autoFillBots: true,
        botFillCount: 2,
      },
    });

    host.handleClientMessage({ type: 'JOIN_ROOM', playerName: 'SoloInker', fighterId: 'peachy' });
    host.stopLoop();
    const machine = host.getMachine();
    const human = machine.world.players.find((p) => !p.isBot)!;
    human.chalk = 100;

    messages.length = 0;
    host.handleClientMessage({
      type: 'COMMIT_SKETCH',
      strokes: [
        [
          { x: human.x - 60, y: human.y + 40 },
          { x: human.x + 60, y: human.y + 42 },
        ],
      ],
    });

    const definedMsg = messages.find((m) => m.type === 'SKETCH_DEFINED');
    expect(definedMsg).toBeDefined();
    expect(definedMsg?.type === 'SKETCH_DEFINED' ? definedMsg.sketch.kind : null).toBe('platform');

    // B1 in offline Solo: human commit sensory events survive into the next stepped snapshot
    const nextSnap = host.stepTick();
    expect(nextSnap?.events.some((e) => e.k === 'sfx' && e.id === 'chalk_draw')).toBe(true);
    expect(nextSnap?.events.some((e) => e.k === 'fx' && e.preset === 'chalk_dust')).toBe(true);

    // Also verify forged weapon peel in ROUND_ACTIVE
    host.handleClientMessage({ type: 'START_MATCH' });
    stepUntil(host, () => machine.getPhase() === 'ROUND_ACTIVE', 150);
    human.chalk = 100;
    human.sketchCooldownTicks = 0;
    messages.length = 0;
    host.handleClientMessage({
      type: 'COMMIT_SKETCH',
      gamepadPreset: { kind: 'melee', sizeRatio: 0.7, angleRad: 0, attachment: 'heavy_head' },
    });

    const weaponDefined = messages.find((m) => m.type === 'SKETCH_DEFINED');
    expect(weaponDefined).toBeDefined();
    const weaponSnap = host.stepTick();
    expect(weaponSnap?.events.some((e) => e.k === 'sfx' && e.id === 'chalk_peel')).toBe(true);
    const packedHuman = weaponSnap?.players.find((p) => p.id === human.id);
    expect(packedHuman?.heldSketchId).toBe(
      weaponDefined?.type === 'SKETCH_DEFINED' ? weaponDefined.sketch.id : null,
    );

    host.dispose();
  });
});
