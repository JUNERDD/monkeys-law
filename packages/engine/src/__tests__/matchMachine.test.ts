import { describe, expect, it } from 'vitest';
import {
  DECK_SCHEMA_VERSION,
  MAX_ACTIVE_COMBATANTS,
  MatchAwardSchema,
  PHASE_DURATIONS,
  PVE_PHASE_DURATIONS,
  R_BASE,
  RECONNECT_GRACE_COMBAT_SEC,
  RECONNECT_GRACE_LOBBY_SEC,
  RECONNECT_GRACE_SEC,
  RoomStatePayloadSchema,
  SUDDEN_DEATH_DAMAGE_PCT,
  SUDDEN_DEATH_DURATION_SEC,
  ServerSnapshotSchema,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
} from '@monkeys-law/shared';
import type { LlmStatusSummary, RuleCardMeta, RuleDeckSnapshot } from '@monkeys-law/shared';
import {
  MatchMachine,
  buildServerSnapshot,
  createMockModRuntime,
  createPlayerState,
  type CompiledRuleInput,
} from '../index.js';

function makeRule(id: string, title: string, authorId = 'p1'): CompiledRuleInput {
  const meta: RuleCardMeta = {
    id,
    title,
    monkeyPawNote: `Monkey paw note for ${title}`,
    category: 'chaos',
    iconEmoji: '🐒',
    fairnessMode: 'symmetric',
    authorId,
    authorName: 'Alice',
    origin: 'compiled',
  };
  return { meta, code: id };
}

function advanceTicks(machine: MatchMachine, count: number) {
  const effects = [];
  let last = machine.tick();
  effects.push(...last.sideEffects);
  for (let i = 1; i < count; i++) {
    last = machine.tick();
    effects.push(...last.sideEffects);
  }
  return { last, effects };
}

function finishActiveRoundNow(machine: MatchMachine) {
  machine.world.arena.suddenDeath = true;
  machine.world.phaseTimeLeftSec = 0;
  advanceTicks(machine, 1 + PHASE_DURATIONS.ROUND_END * TICK_RATE + 1);
}

const SAMPLE_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};

describe('MatchMachine 8-Phase Lifecycle, Fighter Selection, Stocks, Sudden Death & Eviction', () => {
  it('supports SELECT_FIGHTER, stocks config, announcer voices, and locks physics/Mod hooks during ROUND_INTRO', () => {
    const hooksCalled: Array<{ hook: string; tick: number }> = [];
    const runtime = createMockModRuntime({
      rule_r1: {
        onRoundStart(w, ctx) {
          hooksCalled.push({ hook: 'onRoundStart', tick: w.tick });
          ctx.emit({ type: 'setArenaRule', patch: { gravityX: 120 } });
        },
        onTick(w) {
          hooksCalled.push({ hook: 'onTick', tick: w.tick });
        },
      },
    });

    const deck: RuleDeckSnapshot = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'va_intro_test',
      createdAt: '2026-11-25T00:00:00Z',
      rules: [makeRule('rule_r1', 'Wind Gust')],
    };

    const machine = new MatchMachine({
      roomId: 'r_intro',
      modRuntime: runtime,
      config: { totalRounds: 2, stocks: 4, autoFillBots: false },
    });
    machine.loadDeck(deck);
    machine.addPlayer({ id: 'p1', name: 'Alice', fighterId: 'voltbean' });
    machine.addPlayer({ id: 'p2', name: 'Bob' });

    // Lobby fighter switching works
    expect(machine.setPlayerFighter('p2', 'aubergoliath')).toBe(true);
    expect(machine.world.players[0]?.fighterId).toBe('voltbean');
    expect(machine.world.players[1]?.fighterId).toBe('aubergoliath');
    expect(machine.world.players[0]?.stocks).toBe(4);

    // RoomStatePayload includes fighterId & stocks and validates strictly
    const lobbyState = machine.getRoomStatePayload(SAMPLE_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(lobbyState).success).toBe(true);
    expect(lobbyState.config.stocks).toBe(4);
    expect(lobbyState.players[1]?.fighterId).toBe('aubergoliath');

    expect(machine.startMatch().ok).toBe(true);
    expect(machine.getPhase()).toBe('ROUND_INTRO');
    expect(machine.world.arena.radius).toBe(R_BASE);
    // Fighter switching is rejected outside LOBBY_WARMUP
    expect(machine.setPlayerFighter('p1', 'gilded')).toBe(false);

    const startPositions = machine.world.players.map((p) => ({ x: p.x, y: p.y }));

    machine.ingestInput('p1', {
      seq: 1,
      moveX: 1,
      moveY: 0,
      jump: true,
      attack: true,
      special: true,
      shield: false,
    });

    const introTicks = PHASE_DURATIONS.ROUND_INTRO * TICK_RATE;
    const firstTick = machine.tick();
    expect(
      firstTick.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_ready'),
    ).toBe(true);
    advanceTicks(machine, introTicks - 2);
    expect(machine.getPhase()).toBe('ROUND_INTRO');
    expect(hooksCalled).toHaveLength(0);
    expect(machine.world.players[0]?.x).toBeCloseTo(startPositions[0]!.x, 6);
    expect(machine.world.players[0]?.y).toBeCloseTo(startPositions[0]!.y, 6);

    const transition = machine.tick();
    expect(transition.currentPhase).toBe('ROUND_ACTIVE');
    expect(runtime.resetRoundCalls).toHaveLength(1);
    expect(transition.snapshot.events.some((e) => e.k === 'sfx' && e.id === 'countdown_go')).toBe(
      true,
    );
    expect(
      transition.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_fight'),
    ).toBe(true);

    machine.tick();
    expect(hooksCalled.some((h) => h.hook === 'onRoundStart' && h.tick === 0)).toBe(true);
    expect(machine.world.arena.gravityX).toBe(120);
  });

  it('triggers Sudden Death symmetrically (150% dmg, 0 invuln), never rescues dying FALLING final-stock fighters, and handles 0-survivor double KO', () => {
    // 1. P1 #2: FALLING final-stock fighter is finalized on timer=0 instead of rescued into Sudden Death
    const rescueMachine = new MatchMachine({
      config: { totalRounds: 2, stocks: 2, autoFillBots: false, pureDeckReplay: true },
    });
    rescueMachine.addPlayer({ id: 'p1', name: 'Survivor' });
    rescueMachine.addPlayer({ id: 'p2', name: 'StarKoVictim' });
    rescueMachine.startMatch();
    advanceTicks(rescueMachine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    const p2Victim = rescueMachine.world.players[1]!;
    p2Victim.stocks = 1;
    p2Victim.lifecycle = 'FALLING';
    p2Victim.koType = 'star';
    p2Victim.fallTicks = 17;
    p2Victim.damagePct = 240;
    rescueMachine.world.phaseTimeLeftSec = 0;

    const noRescueTick = rescueMachine.tick();
    expect(rescueMachine.world.arena.suddenDeath).toBe(false);
    expect(p2Victim.stocks).toBe(0);
    expect(p2Victim.lifecycle).toBe('ELIMINATED');
    expect(noRescueTick.currentPhase).toBe('ROUND_END');
    expect(rescueMachine.getLastRoundSummary()?.winnerIds).toEqual(['p1']);

    // 2. P1 #2: Legitimate Sudden Death resets ALL surviving contenders symmetrically (150% dmg, 1 stock, 0 invuln)
    const machine = new MatchMachine({
      config: { totalRounds: 2, stocks: 3, autoFillBots: false, pureDeckReplay: true },
    });
    machine.addPlayer({ id: 'p1', name: 'Alice' });
    machine.addPlayer({ id: 'p2', name: 'Bob' });
    machine.startMatch();
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Give p1 190% alive and p2 respawning with 2 stocks -> both must enter Sudden Death identically (with 100% Ultimate charge)!
    machine.world.players[0]!.damagePct = 190;
    machine.world.players[0]!.ultimateCharge = 12;
    machine.world.players[1]!.lifecycle = 'ELIMINATED';
    machine.world.players[1]!.stocks = 2;
    machine.world.players[1]!.respawnTimer = 0.5;
    machine.world.players[1]!.ultimateCharge = 0;

    const initialRightBz = machine.world.arena.blastZone.right;
    machine.world.phaseTimeLeftSec = 0;
    const sdTick = machine.tick();
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    expect(machine.world.arena.suddenDeath).toBe(true);
    expect(machine.world.phaseTimeLeftSec).toBeCloseTo(SUDDEN_DEATH_DURATION_SEC, 1);
    expect(
      sdTick.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_sudden_death'),
    ).toBe(true);
    for (const p of machine.world.players) {
      expect(p.lifecycle).toBe('ALIVE');
      expect(p.stocks).toBe(1);
      expect(p.damagePct).toBe(SUDDEN_DEATH_DAMAGE_PCT);
      expect(p.invulnTicks).toBe(0);
      expect(p.ultimateCharge).toBe(ULTIMATE_CHARGE_MAX);
    }

    // Blast zones tighten progressively during Sudden Death
    advanceTicks(machine, 60);
    expect(machine.world.arena.blastZone.right).toBeLessThan(initialRightBz - 20);

    // Expiring the 20s Sudden Death cap resolves round tie-breaker cleanly
    machine.world.players[0]!.damagePct = 150;
    machine.world.players[1]!.damagePct = 210;
    machine.world.phaseTimeLeftSec = 0;
    const endTick = machine.tick();
    expect(endTick.currentPhase).toBe('ROUND_END');
    expect(machine.getLastRoundSummary()?.winnerIds).toEqual(['p1']);

    // 3. P2 #3: Simultaneous final-stock Double-KO leaving 0 contenders -> winnerIds: []
    const dblMachine = new MatchMachine({
      config: { totalRounds: 2, stocks: 1, autoFillBots: false, pureDeckReplay: true },
    });
    dblMachine.addPlayer({ id: 'a', name: 'A' });
    dblMachine.addPlayer({ id: 'b', name: 'B' });
    dblMachine.startMatch();
    advanceTicks(dblMachine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    dblMachine.world.players[0]!.x = -2250;
    dblMachine.world.players[1]!.x = 2250;
    advanceTicks(dblMachine, 2 * TICK_RATE + 5);
    expect(dblMachine.getPhase()).toBe('ROUND_END');
    expect(dblMachine.getLastRoundSummary()?.winnerIds).toEqual([]);
  });

  it('guards updateConfig strictly to LOBBY_WARMUP (P1 #6) and deduplicates colliding rule.id slots cleanly (P1 #5)', () => {
    const tickHits: Record<string, number> = {};
    const runtime = createMockModRuntime({
      dup_code: {
        onTick(_w, ctx) {
          tickHits[ctx.modId] = (tickHits[ctx.modId] ?? 0) + 1;
        },
      },
      extra_code: {
        onTick() {},
      },
    });

    const dupDeck: RuleDeckSnapshot = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'va_dup_deck',
      createdAt: '2026-11-25T00:00:00Z',
      rules: [
        { meta: makeRule('dup_rule', 'Dup One').meta, code: 'dup_code' },
        { meta: makeRule('dup_rule', 'Dup Two').meta, code: 'dup_code' },
        { meta: makeRule('r3', 'Three').meta, code: 'extra_code' },
        { meta: makeRule('r4', 'Four').meta, code: 'extra_code' },
        { meta: makeRule('r5', 'Five').meta, code: 'extra_code' },
        { meta: makeRule('r6', 'Six').meta, code: 'extra_code' },
      ],
    };

    const machine = new MatchMachine({
      modRuntime: runtime,
      config: {
        totalRounds: 3,
        stocks: 3,
        mapId: 'crownhold_keep',
        autoFillBots: false,
        chaosBotEnabled: false,
      },
    });
    machine.loadDeck(dupDeck, { pureDeckReplay: false });
    const ruleIds = machine.getActiveRules().map((r) => r.rule.id);
    expect(new Set(ruleIds).size).toBe(6);
    expect(ruleIds[0]).toBe('dup_rule');
    expect(ruleIds[1]).toBe('dup_rule_s2');

    machine.addPlayer({ id: 'p1', name: 'Alice' });
    machine.addPlayer({ id: 'p2', name: 'Bob' });
    machine.startMatch();
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 1);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Both duplicate slots ran exactly ONCE on tick 0 under distinct runtime modIds
    expect(tickHits['dup_rule']).toBe(1);
    expect(tickHits['dup_rule_s2']).toBe(1);

    // P1 #6: updateConfig outside LOBBY_WARMUP MUST NOT mutate mapId, stocks, or totalRounds!
    const guarded = machine.updateConfig({ mapId: 'magma_foundry', stocks: 1, totalRounds: 10 });
    expect(guarded.mapId).toBe('crownhold_keep');
    expect(guarded.stocks).toBe(3);
    expect(guarded.totalRounds).toBe(3);
    expect(machine.world.arena.mapId).toBe('crownhold_keep');

    // Evicting the first duplicate slot leaves sibling 'dup_rule_s2' ACTIVE and loaded in modRuntime!
    finishActiveRoundNow(machine);
    expect(machine.getPhase()).toBe('WISH_PHASE');
    const epoch = machine.getWishEpoch();
    const wishers = machine.getWishSlotStatuses().map((s) => s.playerId);
    machine.submitWish(wishers[0]!, 'One new rule', epoch);
    machine.deliverCompiledWish(epoch, wishers[0]!, {
      meta: makeRule('fresh_rule', 'Fresh').meta,
      code: 'extra_code',
    });
    machine.world.phaseTimeLeftSec = 0;
    machine.tick(); // enters CARD_REVEAL -> evicts FIFO slot 0 ('dup_rule')
    expect(runtime.unloadedModIds).toContain('dup_rule');
    expect(runtime.loadedModIds.has('dup_rule_s2')).toBe(true);
    expect(
      machine.getActiveRules().some((r) => r.rule.id === 'dup_rule_s2' && r.status === 'ACTIVE'),
    ).toBe(true);
  });

  it('enforces >= 2 combatants guard before ROUND_INTRO (autoFillBots on vs off)', () => {
    const machineNoBots = new MatchMachine({
      config: { totalRounds: 3, autoFillBots: false, pureDeckReplay: true },
    });
    machineNoBots.addPlayer({ id: 'p1', name: 'Alice' });
    machineNoBots.addPlayer({ id: 'p2', name: 'Bob' });
    expect(machineNoBots.startMatch().ok).toBe(true);

    advanceTicks(machineNoBots, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(machineNoBots.getPhase()).toBe('ROUND_ACTIVE');
    machineNoBots.removePlayer('p2');
    advanceTicks(machineNoBots, (2 + PHASE_DURATIONS.ROUND_END + 1) * TICK_RATE);
    expect(machineNoBots.getPhase()).toBe('MATCH_AWARDS');

    const machineWithBots = new MatchMachine({
      config: { totalRounds: 3, autoFillBots: true, botFillCount: 2, pureDeckReplay: true },
    });
    machineWithBots.addPlayer({ id: 'p1', name: 'Alice' });
    machineWithBots.addPlayer({ id: 'p2', name: 'Bob' });
    expect(machineWithBots.startMatch().ok).toBe(true);
    advanceTicks(machineWithBots, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    machineWithBots.removePlayer('p2');
    advanceTicks(machineWithBots, (2 + PHASE_DURATIONS.ROUND_END + 1) * TICK_RATE);
    expect(machineWithBots.getPhase()).toBe('ROUND_INTRO');
    expect(
      machineWithBots.world.players.filter((p) => p.lifecycle !== 'SPECTATOR_QUEUED').length,
    ).toBeGreaterThanOrEqual(2);
  });

  it('supports pureDeckReplay, emits announce_victory on MATCH_AWARDS, and handles Play Again vs Remix Deck', () => {
    const runtime = createMockModRuntime({
      d1: {
        onRoundStart(_w, ctx) {
          ctx.emit({ type: 'setArenaRule', patch: { frictionMult: 0.4 } });
        },
      },
      d2: {
        onRoundStart(_w, ctx) {
          ctx.emit({ type: 'setArenaRule', patch: { bumpBorder: true } });
        },
      },
    });

    const deck: RuleDeckSnapshot = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'va_deck_01',
      createdAt: '2026-11-25T00:00:00Z',
      rules: [makeRule('d1', 'Ice Floor'), makeRule('d2', 'Pinball Rim')],
    };

    const machine = new MatchMachine({
      modRuntime: runtime,
      config: { totalRounds: 2, stocks: 1, autoFillBots: true, botFillCount: 2 },
    });
    machine.loadDeck(deck, { pureDeckReplay: true });
    machine.addPlayer({ id: 'p1', name: 'Alice' });
    expect(machine.startMatch().ok).toBe(true);

    const visitedPhases = new Set<string>();
    let sawVictoryVoice = false;
    for (let t = 0; t < 8000; t++) {
      const res = machine.tick();
      visitedPhases.add(res.currentPhase);
      if (res.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_victory')) {
        sawVictoryVoice = true;
      }
      if (res.currentPhase === 'MATCH_AWARDS') {
        break;
      }
    }
    expect(visitedPhases.has('WISH_PHASE')).toBe(false);
    expect(machine.getPhase()).toBe('MATCH_AWARDS');
    expect(sawVictoryVoice).toBe(true);

    const roomState = machine.getRoomStatePayload(SAMPLE_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(roomState).success).toBe(true);
    expect(machine.getAwards()?.length).toBe(4);
    for (const award of machine.getAwards() ?? []) {
      expect(MatchAwardSchema.safeParse(award).success).toBe(true);
    }

    const prevMatchId = machine.getMatchId();
    machine.playAgain('replay');
    expect(machine.getPhase()).toBe('LOBBY_WARMUP');
    expect(machine.getMatchId()).not.toBe(prevMatchId);
    expect(machine.getActiveRules()).toHaveLength(2);

    machine.playAgain('remix');
    expect(machine.getConfig().pureDeckReplay).toBe(false);
    expect(machine.getActiveRules()).toHaveLength(2);
  });

  it('enforces 6-slot rolling eviction priority (DISABLED_BY_BREAKER -> votes -> FIFO), wishEpoch fencing, and announce_monkeys_paw', () => {
    const runtime = createMockModRuntime({
      r0: {
        onRoundStart(_w, ctx) {
          ctx.emit({ type: 'setArenaRule', patch: { gravityX: 200 } });
        },
      },
      r1: { onTick() {} },
      r2: { onTick() {} },
      r3: { onTick() {} },
      r4: { onTick() {} },
      r5_crash: {
        onTick() {
          throw new Error('always crashes');
        },
      },
      r_new_1: { onTick() {} },
      r_new_2: { onTick() {} },
    });

    const deck6: RuleDeckSnapshot = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'va_full6',
      createdAt: '2026-11-25T00:00:00Z',
      rules: [
        makeRule('r0', 'Rule Zero'),
        makeRule('r1', 'Rule One'),
        makeRule('r2', 'Rule Two'),
        makeRule('r3', 'Rule Three'),
        makeRule('r4', 'Rule Four'),
        makeRule('r5_crash', 'Crash Rule'),
      ],
    };

    const machine = new MatchMachine({
      modRuntime: runtime,
      config: { totalRounds: 3, autoFillBots: false, chaosBotEnabled: false },
    });
    machine.loadDeck(deck6, { pureDeckReplay: false });
    machine.addPlayer({ id: 'p1', name: 'Alice' });
    machine.addPlayer({ id: 'p2', name: 'Bob' });
    machine.addPlayer({ id: 'p3', name: 'Cara' });
    machine.startMatch();

    // Advance into ROUND_ACTIVE -> r5_crash trips naturally after 3 ticks
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 3);
    expect(machine.getActiveRules().find((r) => r.rule.id === 'r5_crash')?.status).toBe(
      'DISABLED_BY_BREAKER',
    );

    finishActiveRoundNow(machine);
    expect(machine.getPhase()).toBe('WISH_PHASE');

    const currentEpoch = machine.getWishEpoch();
    expect(machine.deliverCompiledWish('wrong:1', 'p1', makeRule('r_new_1', 'Stale'))).toEqual({
      accepted: false,
      reason: 'STALE_EPOCH',
    });

    const wishers = machine.getWishSlotStatuses().map((s) => s.playerId);
    const nonWisher = ['p1', 'p2', 'p3'].find((id) => !wishers.includes(id))!;
    expect(machine.voteEvict(nonWisher, 'r3')).toBe(true);

    machine.submitWish(wishers[0]!, 'Make gravity wild', currentEpoch);
    machine.submitWish(wishers[1]!, 'Spawn hammers', currentEpoch);
    expect(machine.getPhase()).toBe('COMPILING');

    machine.deliverCompiledWish(currentEpoch, wishers[0]!, makeRule('r_new_1', 'Wild Gravity'));
    machine.deliverCompiledWish(currentEpoch, wishers[1]!, makeRule('r_new_2', 'Hammer Time'));
    expect(machine.getPhase()).toBe('CARD_REVEAL');

    const effects = machine.drainPendingSideEffects();
    const reveal = effects.find((e) => e.type === 'RULE_REVEAL');
    if (reveal?.type === 'RULE_REVEAL') {
      // DISABLED_BY_BREAKER (r5_crash) evicted first, then highest votes (r3)!
      expect(reveal.evictedRuleIds).toEqual(['r5_crash', 'r3']);
    }

    const revealTick = machine.tick();
    expect(
      revealTick.snapshot.events.some((e) => e.k === 'voice' && e.id === 'announce_monkeys_paw'),
    ).toBe(true);
  });

  it('handles 25s combat disconnect grace, reconnect restoration, deterministic host migration, and fallback compile budget', () => {
    const runtime = createMockModRuntime({
      fb_0: { onTick() {} },
      fb_1: { onTick() {} },
    });

    const machine = new MatchMachine({
      modRuntime: runtime,
      config: { totalRounds: 3, autoFillBots: false, chaosBotEnabled: false },
      fallbackRuleProvider: (_epoch, playerId, idx) =>
        makeRule(`fb_${idx}`, `Fallback ${idx}`, playerId),
    });

    machine.addPlayer({ id: 'h1', name: 'Host1', reconnectToken: 'tok_1' });
    machine.addPlayer({ id: 'h2', name: 'Human2', reconnectToken: 'tok_2' });
    machine.addPlayer({ id: 'h3', name: 'Human3', reconnectToken: 'tok_3' });
    expect(machine.getHostPlayerId()).toBe('h1');

    machine.startMatch();
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE + 1);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    expect(machine.disconnectPlayer('h2')).toBe(true);
    expect(machine.reconnectPlayer('h2', 'wrong')).toBe(false);
    expect(machine.reconnectPlayer('h2', 'tok_2')).toBe(true);

    expect(machine.disconnectPlayer('h1')).toBe(true);
    expect(machine.isHostConnected()).toBe(false);
    // 1 tick before 25s combat grace expires -> still held in room
    advanceTicks(machine, RECONNECT_GRACE_COMBAT_SEC * TICK_RATE - 1);
    expect(machine.getHostPlayerId()).toBe('h1');

    const { effects } = advanceTicks(machine, 1);
    expect(machine.getHostPlayerId()).toBe('h2');
    expect(machine.isHostConnected()).toBe(true);
    expect(
      effects.some(
        (e) => e.type === 'HOST_MIGRATED' && e.previousHostId === 'h1' && e.newHostId === 'h2',
      ),
    ).toBe(true);

    finishActiveRoundNow(machine);
    expect(machine.getPhase()).toBe('WISH_PHASE');
    const epoch = machine.getWishEpoch();
    const wishers = machine.getWishSlotStatuses().map((s) => s.playerId);
    machine.submitWish(wishers[0]!, 'Wish 1', epoch);
    machine.submitWish(wishers[1]!, 'Wish 2', epoch);
    expect(machine.getPhase()).toBe('COMPILING');

    const { last } = advanceTicks(machine, PHASE_DURATIONS.COMPILING_BUDGET * TICK_RATE);
    expect(last.currentPhase).toBe('CARD_REVEAL');
    expect(machine.getActiveRules().map((r) => r.rule.id)).toEqual(['fb_0', 'fb_1']);
  });

  it('enforces deterministic 45s lobby/intermission vs 25s combat grace and clamps lobby disconnect grace on combat transition', () => {
    expect(RECONNECT_GRACE_LOBBY_SEC).toBe(45);
    expect(RECONNECT_GRACE_COMBAT_SEC).toBe(25);
    expect(RECONNECT_GRACE_SEC).toBe(45);

    // 1. Lobby disconnect gets full 45s (1350 ticks) grace
    const lobbyMachine = new MatchMachine({
      config: { totalRounds: 2, autoFillBots: false },
    });
    lobbyMachine.addPlayer({ id: 'h1', name: 'Host', reconnectToken: 't1' });
    lobbyMachine.addPlayer({ id: 'h2', name: 'Guest', reconnectToken: 't2' });
    expect(lobbyMachine.disconnectPlayer('h2')).toBe(true);
    const h2Lobby = lobbyMachine.world.players.find((p) => p.id === 'h2')!;
    expect(h2Lobby.disconnectGraceTicks).toBe(45 * TICK_RATE);

    advanceTicks(lobbyMachine, 25 * TICK_RATE);
    expect(lobbyMachine.world.players.some((p) => p.id === 'h2')).toBe(true);
    advanceTicks(lobbyMachine, 20 * TICK_RATE - 1);
    expect(lobbyMachine.world.players.some((p) => p.id === 'h2')).toBe(true);
    advanceTicks(lobbyMachine, 1);
    expect(lobbyMachine.world.players.some((p) => p.id === 'h2')).toBe(false);

    // 2. Lobby disconnect transitioning INTO active combat clamps remaining grace to <= 25s (750 ticks)
    const clampMachine = new MatchMachine({
      config: { totalRounds: 2, autoFillBots: false, pureDeckReplay: true },
    });
    clampMachine.addPlayer({ id: 'h1', name: 'Host', reconnectToken: 't1' });
    clampMachine.addPlayer({ id: 'h2', name: 'LongGrace', reconnectToken: 't2' });
    clampMachine.addPlayer({ id: 'h3', name: 'ShortGrace', reconnectToken: 't3' });

    // h3 disconnects early (35s elapses in lobby -> 10s / 300 ticks left)
    expect(clampMachine.disconnectPlayer('h3')).toBe(true);
    advanceTicks(clampMachine, 30 * TICK_RATE);
    // h2 disconnects later (5s elapses in lobby -> 40s / 1200 ticks left)
    expect(clampMachine.disconnectPlayer('h2')).toBe(true);
    advanceTicks(clampMachine, 5 * TICK_RATE);

    const h2BeforeStart = clampMachine.world.players.find((p) => p.id === 'h2')!;
    const h3BeforeStart = clampMachine.world.players.find((p) => p.id === 'h3')!;
    expect(h2BeforeStart.disconnectGraceTicks).toBe(40 * TICK_RATE);
    expect(h3BeforeStart.disconnectGraceTicks).toBe(10 * TICK_RATE);

    // Start match -> enters ROUND_INTRO -> h2 clamped immediately to 25s, h3 NOT extended!
    expect(clampMachine.startMatch().ok).toBe(true);
    expect(clampMachine.getPhase()).toBe('ROUND_INTRO');
    expect(h2BeforeStart.disconnectGraceTicks).toBe(25 * TICK_RATE);
    expect(h3BeforeStart.disconnectGraceTicks).toBe(10 * TICK_RATE);

    // h3 expires after its remaining 10s; h2 survives until 25s total in combat
    advanceTicks(clampMachine, 10 * TICK_RATE);
    expect(clampMachine.world.players.some((p) => p.id === 'h3')).toBe(false);
    expect(clampMachine.world.players.some((p) => p.id === 'h2')).toBe(true);

    advanceTicks(clampMachine, 15 * TICK_RATE - 1);
    expect(clampMachine.world.players.some((p) => p.id === 'h2')).toBe(true);
    advanceTicks(clampMachine, 1);
    expect(clampMachine.world.players.some((p) => p.id === 'h2')).toBe(false);

    // 3. PvE STORY_BRIEFING (intermission: 45s) -> skipStory() into ROUND_INTRO clamps to 25s
    const pveMachine = new MatchMachine({
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });
    pveMachine.addPlayer({ id: 'h1', name: 'Host', reconnectToken: 'p1' });
    pveMachine.addPlayer({ id: 'h2', name: 'Ally', reconnectToken: 'p2' });
    expect(pveMachine.startMatch().ok).toBe(true);
    expect(pveMachine.getPhase()).toBe('STORY_BRIEFING');
    expect(pveMachine.disconnectPlayer('h2')).toBe(true);
    const pveAlly = pveMachine.world.players.find((p) => p.id === 'h2')!;
    expect(pveAlly.disconnectGraceTicks).toBe(45 * TICK_RATE);

    advanceTicks(pveMachine, 30);
    expect(pveAlly.disconnectGraceTicks).toBe(45 * TICK_RATE - 30);
    expect(pveMachine.skipStory('h1').ok).toBe(true);
    expect(pveMachine.getPhase()).toBe('ROUND_INTRO');
    expect(pveAlly.disconnectGraceTicks).toBe(25 * TICK_RATE);
  });

  it('aligns auto-filled bot display names with their assigned fighterId and suffixes duplicates (#43 P3)', () => {
    const machine = new MatchMachine({
      config: { autoFillBots: true, botFillCount: 6, totalRounds: 3 },
    });
    // Slot 0 human takes default bramble -> bots fill slots 1..5
    machine.addPlayer({ id: 'human_1', name: 'Alice' });
    expect(machine.startMatch().ok).toBe(true);

    const bots = machine.world.players.filter((p) => p.isBot);
    expect(bots.map((b) => [b.fighterId, b.name])).toEqual([
      ['voltbean', 'VoltBot'],
      ['aubergoliath', 'GoliathBot'],
      ['peachy', 'PeachyBot'],
      ['zestlock', 'ZestBot'],
      ['gilded', 'GildedBot'],
    ]);

    // Duplicate-name suffixing: if a player already uses 'VoltBot', auto-filled voltbean bot gets 'VoltBot 2'
    const dupMachine = new MatchMachine({
      config: { autoFillBots: true, botFillCount: 3, totalRounds: 3 },
    });
    dupMachine.addPlayer({ id: 'human_volt', name: 'VoltBot', fighterId: 'voltbean' });
    expect(dupMachine.startMatch().ok).toBe(true);
    const dupBots = dupMachine.world.players.filter((p) => p.isBot);
    expect(dupBots.map((b) => [b.fighterId, b.name])).toEqual([
      ['voltbean', 'VoltBot 2'],
      ['aubergoliath', 'GoliathBot'],
    ]);

    // Slot 0 pure-bot room starts with bramble -> BrambleBot
    const allBots = new MatchMachine({
      config: { autoFillBots: true, botFillCount: 2, totalRounds: 3 },
    });
    expect(allBots.startMatch().ok).toBe(true);
    expect(allBots.world.players.map((b) => [b.fighterId, b.name])).toEqual([
      ['bramble', 'BrambleBot'],
      ['voltbean', 'VoltBot'],
    ]);
  });

  it('B1: syncs world.matchMode when loadDeck follows PvE init so PvP ROUND_ACTIVE terminates on KO and clock expiry', () => {
    const runtime = createMockModRuntime({
      deck_rule_1: {
        onTick() {},
      },
    });
    const deck: RuleDeckSnapshot = {
      schemaVersion: DECK_SCHEMA_VERSION,
      deckId: 'va_b1_deck',
      createdAt: '2026-11-26T00:00:00Z',
      rules: [makeRule('deck_rule_1', 'Deck Sync Rule')],
    };

    // 1. PvE constructor -> loadDeck (deck mode) -> KO termination
    const koMachine = new MatchMachine({
      modRuntime: runtime,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch5_magma_foundry',
        totalRounds: 2,
        stocks: 1,
        autoFillBots: false,
      },
    });
    koMachine.addPlayer({ id: 'p1', name: 'Alice' });
    koMachine.addPlayer({ id: 'p2', name: 'Bob' });
    expect(koMachine.world.matchMode).toBe('pve_campaign');

    koMachine.loadDeck(deck, { pureDeckReplay: false });
    expect(koMachine.getConfig().matchMode).toBe('deck');
    expect(koMachine.world.matchMode).toBe('deck');
    expect(koMachine.world.pve).toBeNull();
    expect(koMachine.world.players.every((p) => p.team === 'ffa' && p.role === 'hero')).toBe(true);

    expect(koMachine.startMatch().ok).toBe(true);
    advanceTicks(koMachine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(koMachine.getPhase()).toBe('ROUND_ACTIVE');
    expect(koMachine.world.matchMode).toBe('deck');

    // Blast-zone KO of p2 must terminate ROUND_ACTIVE after KO beat instead of soft-locking
    koMachine.world.players[1]!.x = 3000;
    advanceTicks(koMachine, 2 * TICK_RATE + 6);
    expect(koMachine.getPhase()).toBe('ROUND_END');
    expect(koMachine.getLastRoundSummary()?.winnerIds).toEqual(['p1']);

    // 2. PvE lobby updateConfig -> loadDeck (pure_deck_replay) -> clock expiry triggers Sudden Death & terminates
    const clockMachine = new MatchMachine({
      modRuntime: runtime,
      config: { totalRounds: 2, stocks: 2, autoFillBots: false },
    });
    clockMachine.addPlayer({ id: 'p1', name: 'Alice' });
    clockMachine.addPlayer({ id: 'p2', name: 'Bob' });
    clockMachine.updateConfig({
      matchMode: 'pve_side_quest',
      campaignMissionId: 'sq_monkey_archive',
    });
    expect(clockMachine.world.matchMode).toBe('pve_side_quest');

    clockMachine.loadDeck(deck, { pureDeckReplay: true });
    expect(clockMachine.getConfig().matchMode).toBe('pure_deck_replay');
    expect(clockMachine.world.matchMode).toBe('pure_deck_replay');

    expect(clockMachine.startMatch().ok).toBe(true);
    advanceTicks(clockMachine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(clockMachine.getPhase()).toBe('ROUND_ACTIVE');

    // Clock expiry enters Sudden Death cleanly
    clockMachine.world.phaseTimeLeftSec = 0;
    clockMachine.tick();
    expect(clockMachine.world.arena.suddenDeath).toBe(true);
    expect(clockMachine.getPhase()).toBe('ROUND_ACTIVE');

    // Sudden Death timer expiry terminates ROUND_ACTIVE into ROUND_END
    clockMachine.world.players[0]!.damagePct = 150;
    clockMachine.world.players[1]!.damagePct = 200;
    clockMachine.world.phaseTimeLeftSec = 0;
    const endTick = clockMachine.tick();
    expect(endTick.currentPhase).toBe('ROUND_END');
    expect(clockMachine.getLastRoundSummary()?.winnerIds).toEqual(['p1']);
  });

  it('B13: exposes synced campaign progress in RoomStatePayload.pveState during PvE LOBBY_WARMUP', () => {
    const machine = new MatchMachine({
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch2_emerald_canopy',
        difficulty: 'hard',
        autoFillBots: false,
      },
    });
    machine.addPlayer({ id: 'host', name: 'Host' });
    machine.addPlayer({ id: 'guest', name: 'Guest' });
    expect(machine.getPhase()).toBe('LOBBY_WARMUP');
    expect(machine.world.pve).toBeNull();

    const syncRes = machine.syncCampaignProgress('host', {
      completedChapters: ['ch1_crownhold_keep', 'ch2_emerald_canopy'],
      completedSideQuests: ['sq_monkey_archive'],
      discoveredSecrets: ['easter_golden_paw'],
    });
    expect(syncRes).toEqual({ ok: true });

    const payload = machine.getRoomStatePayload(SAMPLE_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(payload).success).toBe(true);
    expect(payload.pveState).toBeDefined();
    expect(payload.pveState?.missionId).toBe('ch2_emerald_canopy');
    expect(payload.pveState?.waveIndex).toBe(0);
    expect(payload.pveState?.completedChapters).toEqual([
      'ch1_crownhold_keep',
      'ch2_emerald_canopy',
    ]);
    expect(payload.pveState?.completedSideQuests).toEqual(['sq_monkey_archive']);
    expect(payload.pveState?.discoveredSecrets).toEqual(['easter_golden_paw']);

    // Switching back to PvP clears lobby pveState
    machine.updateConfig({ matchMode: 'standard' });
    const pvpPayload = machine.getRoomStatePayload(SAMPLE_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(pvpPayload).success).toBe(true);
    expect(pvpPayload.pveState).toBeUndefined();
  });

  it('B16: installBossMutator suppresses BOSS MUTATOR announce and returns false on load failure or immediate breaker trip', () => {
    const runtime = createMockModRuntime({
      stall_mutator: {
        onRoundStart() {
          return { ok: true, cpuMs: 25, timedOut: false };
        },
      },
    });

    const machine = new MatchMachine({
      roomId: 'b16_room',
      matchSeed: 5150,
      modRuntime: runtime,
      config: {
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_monkey_archive',
        difficulty: 'normal',
        autoFillBots: false,
      },
    });
    machine.addPlayer({ id: 'h1', name: 'Hero1' });
    expect(machine.startMatch().ok).toBe(true);
    expect(machine.skipStory('h1').ok).toBe(true);
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Clear Wave 1 so Wave 2 starts and requests 2 boss mutators (`sq_monkey_archive` Wave 2)
    machine.world.pve!.pendingSpawns.length = 0;
    for (let i = machine.world.players.length - 1; i >= 0; i--) {
      if (machine.world.players[i]?.team === 'enemies') {
        machine.world.players.splice(i, 1);
      }
    }
    machine.tick();
    expect(machine.getPhase()).toBe('WAVE_CLEAR');
    advanceTicks(machine, PVE_PHASE_DURATIONS.WAVE_CLEAR * TICK_RATE);
    expect(machine.getPhase()).toBe('ROUND_INTRO');
    const { effects: wave2Effects } = advanceTicks(
      machine,
      PHASE_DURATIONS.ROUND_INTRO * TICK_RATE,
    );
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    const mutReqs = wave2Effects.filter(
      (ef): ef is Extract<(typeof wave2Effects)[number], { type: 'PVE_BOSS_MUTATOR_REQUESTED' }> =>
        ef.type === 'PVE_BOSS_MUTATOR_REQUESTED',
    );
    expect(mutReqs.length).toBeGreaterThanOrEqual(2);

    // 1. loadMod failure (unknown mock mod) -> returns false, no BOSS MUTATOR announce / card_flip
    const loadFailInstalled = machine.installBossMutator(
      mutReqs[0]!.epoch,
      makeRule('missing_mod_code', 'Broken Load Mutator', 'boss_glitch_nine'),
    );
    expect(loadFailInstalled).toBe(false);
    expect(machine.getActiveRules().find((r) => r.rule.id === 'missing_mod_code')?.status).toBe(
      'DISABLED_BY_BREAKER',
    );
    const afterLoadFailTick = machine.tick();
    expect(
      afterLoadFailTick.snapshot.events.some(
        (ev) => ev.k === 'announce' && ev.text.includes('BOSS MUTATOR'),
      ),
    ).toBe(false);
    expect(
      afterLoadFailTick.snapshot.events.some((ev) => ev.k === 'sfx' && ev.id === 'card_flip'),
    ).toBe(false);

    // 2. Immediate onRoundStart extreme-stall breaker trip -> returns false, emits tripped announce, no BOSS MUTATOR announce
    const tripInstalled = machine.installBossMutator(
      mutReqs[1]!.epoch,
      makeRule('stall_mutator', 'Stalling Boss Rule', 'boss_glitch_nine'),
    );
    expect(tripInstalled).toBe(false);
    expect(machine.getActiveRules().find((r) => r.rule.id === 'stall_mutator')?.status).toBe(
      'DISABLED_BY_BREAKER',
    );
    const tripEffects = machine.drainPendingSideEffects();
    expect(tripEffects.some((ef) => ef.type === 'BREAKER_TRIPPED')).toBe(true);

    const afterTripTick = machine.tick();
    expect(
      afterTripTick.snapshot.events.some(
        (ev) => ev.k === 'announce' && ev.text.includes('BOSS MUTATOR'),
      ),
    ).toBe(false);
    expect(
      afterTripTick.snapshot.events.some((ev) => ev.k === 'sfx' && ev.id === 'card_flip'),
    ).toBe(false);
    expect(
      afterTripTick.snapshot.events.some(
        (ev) => ev.k === 'announce' && ev.tone === 'referee' && ev.text.includes('tripped'),
      ),
    ).toBe(true);
  });

  it('B17: prioritizes human room members and mid-wave SPECTATOR_QUEUED guests over trailing enemy bots at 16-combatant snapshot cap', () => {
    const machine = new MatchMachine({
      roomId: 'b17_room',
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'nightmare',
        autoFillBots: false,
      },
    });
    for (let i = 1; i <= 5; i++) {
      machine.addPlayer({ id: `h${i}`, name: `Hero${i}` });
    }
    expect(machine.startMatch().ok).toBe(true);
    expect(machine.skipStory('h1').ok).toBe(true);
    advanceTicks(machine, PHASE_DURATIONS.ROUND_INTRO * TICK_RATE);
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Fill active combatants to the full 16-slot cap (5 heroes + 1 boss + 10 enemies)
    machine.world.players.splice(5);
    const boss = createPlayerState({
      id: 'enemy_boss_0',
      name: 'Warden Crag',
      isBot: true,
      team: 'enemies',
      role: 'boss',
      enemyKind: 'warden_crag',
      hp: 400,
      maxHp: 400,
    });
    machine.world.players.push(boss);
    for (let i = 1; i <= 10; i++) {
      machine.world.players.push(
        createPlayerState({
          id: `enemy_grunt_${i}`,
          name: `Grunt ${i}`,
          isBot: true,
          team: 'enemies',
          role: 'minion',
          enemyKind: 'ironpaw_raider',
          hp: 40,
          maxHp: 40,
        }),
      );
    }
    expect(machine.world.players).toHaveLength(MAX_ACTIVE_COMBATANTS);

    // 6th human joins mid-wave at index 16 as SPECTATOR_QUEUED
    const lateJoin = machine.addPlayer({ id: 'h6_spec', name: 'LateSpectator' });
    expect(lateJoin.ok).toBe(true);
    expect(lateJoin.player?.lifecycle).toBe('SPECTATOR_QUEUED');
    expect(machine.world.players).toHaveLength(MAX_ACTIVE_COMBATANTS + 1);

    const snapshot = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(snapshot).success).toBe(true);
    expect(snapshot.players).toHaveLength(MAX_ACTIVE_COMBATANTS);

    const packedIds = snapshot.players.map((p) => p.id);
    for (let i = 1; i <= 5; i++) {
      expect(packedIds).toContain(`h${i}`);
    }
    expect(packedIds).toContain('h6_spec');
    expect(snapshot.players.find((p) => p.id === 'h6_spec')?.lifecycle).toBe('SPECTATOR_QUEUED');
    expect(packedIds).toContain('enemy_boss_0');
    // Trailing grunt was dropped instead of the human spectator
    expect(packedIds).not.toContain('enemy_grunt_10');
  });
});
