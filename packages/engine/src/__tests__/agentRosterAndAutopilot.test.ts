import {
  CALLOUT_COOLDOWN_TICKS,
  CombatantStyleTelemetrySchema,
  EMERGENCY_RECOVERY_IDLE_TICKS,
  MACRO_BURST_MAX_TICKS,
  MANEUVER_TTL_TICKS,
  MANUAL_OVERRIDE_BACKOFF_TICKS,
  MAX_PLAYERS,
  MAX_SPECTATOR_SEATS,
  PHASE_DURATIONS,
  RoomStatePayloadSchema,
  TICK_RATE,
  ULTIMATE_CHARGE_MAX,
  getCalloutPreset,
  type LlmStatusSummary,
  type MacroBurstMessage,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { computeBotInput, modulateBotTuning } from '../sim/bots.js';
import { applyWeaponGrantToPlayer } from '../sim/combat.js';
import { createStageItemEntity } from '../sim/maps.js';
import {
  computeCombatantStyleTelemetry,
  createPlayerState,
  findPlayer,
  getOrCreatePlayerTelemetry,
} from '../sim/world.js';
import { LOBBY_RECONNECT_GRACE_TICKS } from '../state/disconnectGrace.js';
import { MatchMachine } from '../state/matchMachine.js';

const TEST_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};

function advanceTicks(machine: MatchMachine, ticks: number) {
  let last = machine.tick();
  for (let i = 1; i < ticks; i++) {
    last = machine.tick();
  }
  return last;
}

function advanceToRoundActive(machine: MatchMachine): void {
  const start = machine.startMatch();
  expect(start.ok).toBe(true);
  if (machine.getPhase() === 'STORY_BRIEFING') {
    const hero = machine.world.players.find((p) => !p.isBot && p.team === 'heroes');
    expect(hero).toBeDefined();
    expect(machine.skipStory(hero!.id).ok).toBe(true);
  }
  const maxWait = (PHASE_DURATIONS.ROUND_INTRO + 2) * TICK_RATE;
  for (let i = 0; i < maxWait && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
    machine.tick();
  }
  expect(machine.getPhase()).toBe('ROUND_ACTIVE');
}

describe('Phase 1: Non-Combatant Seats, Pure Spectator Host & Auth Gates', () => {
  it('isolates spectator and pve_dm seats from world.players, MAX_PLAYERS, promotion, wishes, and telemetry', () => {
    const machine = new MatchMachine({
      roomId: 'seat_iso',
      roomCode: 'ISO1',
      matchSeed: 101,
      config: { matchMode: 'standard', autoFillBots: false, totalRounds: 3, stocks: 2 },
    });

    // Pure spectator claims host first
    const specHost = machine.agent.addSeat({
      id: 'spec_host',
      name: 'Director',
      participantRole: 'spectator',
      reconnectToken: 'tok_spec_host',
    });
    expect(specHost.ok).toBe(true);
    expect(machine.getHostPlayerId()).toBe('spec_host');
    expect(machine.isHostConnected()).toBe(true);
    expect(findPlayer(machine.world, 'spec_host')).toBeUndefined();

    // pve_dm rejected in PvP mode
    expect(
      machine.agent.addSeat({
        id: 'dm_bad',
        name: 'DM',
        participantRole: 'pve_dm',
        isAgent: true,
      }),
    ).toEqual({ ok: false, reason: 'INVALID_ROLE_FOR_MODE' });

    // Fill all 6 combatant slots (with agents) + remaining 11 spectator slots
    for (let i = 1; i <= MAX_PLAYERS; i++) {
      const res = machine.addPlayer({
        id: `agent_${i}`,
        name: `Agent ${i}`,
        isAgent: true,
        agentControlMode: 'hybrid',
      });
      expect(res.ok).toBe(true);
      expect(res.player?.isHost).toBe(false); // Spectator host stays host!
      expect(res.player?.agent?.slotLabel).toBe(`P${i}`);
    }
    // 7th combatant rejected with ROOM_FULL
    expect(machine.addPlayer({ id: 'agent_7', name: 'Overflow', isAgent: true })).toEqual({
      ok: false,
      reason: 'ROOM_FULL',
    });
    // Duplicate ID across combatant & seat rejected
    expect(
      machine.agent.addSeat({ id: 'agent_1', name: 'Dup', participantRole: 'spectator' }),
    ).toEqual({ ok: false, reason: 'DUPLICATE_ID' });
    expect(machine.addPlayer({ id: 'spec_host', name: 'DupPlayer' })).toEqual({
      ok: false,
      reason: 'DUPLICATE_ID',
    });

    // Fill up to MAX_SPECTATOR_SEATS (12 total, 1 already added)
    for (let s = 2; s <= MAX_SPECTATOR_SEATS; s++) {
      const sRes = machine.agent.addSeat({
        id: `spec_${s}`,
        name: `Viewer ${s}`,
        participantRole: 'spectator',
      });
      expect(sRes.ok).toBe(true);
    }
    expect(
      machine.agent.addSeat({ id: 'spec_13', name: 'TooMany', participantRole: 'spectator' }),
    ).toEqual({ ok: false, reason: 'ROOM_FULL' });

    // Count methods accurately split human spectators, agents, and combatants
    expect(machine.agent.getConnectedCombatantHumanCount()).toBe(0);
    expect(machine.agent.getConnectedSpectatorCount()).toBe(MAX_SPECTATOR_SEATS);
    expect(machine.agent.getConnectedAgentCount()).toBe(MAX_PLAYERS);
    expect(machine.agent.getActiveParticipantCount()).toBe(MAX_PLAYERS + MAX_SPECTATOR_SEATS);
    expect(machine.getConnectedHumanCount()).toBe(MAX_SPECTATOR_SEATS);
    expect(machine.getHumanCount()).toBe(MAX_SPECTATOR_SEATS);

    // RoomStatePayload strictly validates and exposes spectators, dmSeat=null, and agent metadata
    const state = machine.getRoomStatePayload(TEST_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(state).success).toBe(true);
    expect(state.players).toHaveLength(MAX_PLAYERS);
    expect(state.spectators).toHaveLength(MAX_SPECTATOR_SEATS);
    expect(state.dmSeat).toBeNull();
    expect(state.players[0]?.isAgent).toBe(true);
    expect(state.players[0]?.controlMode).toBe('hybrid');
    expect(state.players[0]?.slotLabel).toBe('P1');
    expect(state.players[0]?.currentStance).toBe('balanced');

    // 0-human match starts cleanly, spectators never enter world.players or telemetry
    advanceToRoundActive(machine);
    expect(machine.world.players).toHaveLength(MAX_PLAYERS);
    expect(machine.world.telemetry.byPlayer.has('spec_host')).toBe(false);

    // Pure spectator host can abort match and playAgain preserves all spectator seats
    expect(machine.abortMatch('agent_1')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.abortMatch('spec_host')).toEqual({ ok: true });
    expect(machine.getPhase()).toBe('LOBBY_WARMUP');
    expect(machine.agent.getSpectators()).toHaveLength(MAX_SPECTATOR_SEATS);
  });

  it('enforces pve_dm cap=1, never grants pve_dm host, blocks pve_dm/spectator PvE actions, and delegates under pure spectator host', () => {
    const machine = new MatchMachine({
      roomId: 'pve_auth',
      roomCode: 'PVE1',
      matchSeed: 202,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });

    // DM joining empty room NEVER becomes host
    const dm1 = machine.agent.addSeat({
      id: 'dm_1',
      name: 'Overlord',
      role: 'pve_dm',
      isAgent: true,
    });
    expect(dm1.ok).toBe(true);
    expect(machine.getHostPlayerId()).toBeNull();
    expect(machine.agent.getDmSeat()?.isHost).toBe(false);
    expect(machine.agent.getDmSeat()?.slotLabel).toBe('DM');
    expect(machine.agent.hasAutonomousPveParticipants()).toBe(true);

    // Second DM rejected with DM_SEAT_TAKEN
    expect(
      machine.agent.addSeat({ id: 'dm_2', name: 'Overlord2', role: 'pve_dm', isAgent: true }),
    ).toEqual({ ok: false, reason: 'DM_SEAT_TAKEN' });

    // Even with hostPlayerId === null, pve_dm NEVER passes PvE hero actions!
    expect(machine.selectMapNode('dm_1', 'node_ch1_keep')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(machine.enterMapNode('dm_1', 'node_ch1_keep')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });

    // Pure spectator joins and claims host
    expect(machine.agent.addSeat({ id: 'spec_1', name: 'HostViewer', role: 'spectator' }).ok).toBe(
      true,
    );
    expect(machine.getHostPlayerId()).toBe('spec_1');

    // Add 2 Agent heroes (0 human combatants)
    expect(
      machine.addPlayer({ id: 'hero_a', name: 'HeroA', isAgent: true, fighterId: 'bramble' }).ok,
    ).toBe(true);
    expect(
      machine.addPlayer({ id: 'hero_b', name: 'HeroB', isAgent: true, fighterId: 'peachy' }).ok,
    ).toBe(true);
    expect(machine.getHostPlayerId()).toBe('spec_1');

    // 0-human PvE match starts legally; autoFillBots=false does not delete Agent heroes
    expect(machine.startMatch()).toEqual({ ok: true });
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    expect(machine.world.players).toHaveLength(2);
    expect(findPlayer(machine.world, 'dm_1')).toBeUndefined();

    // Pure spectator host & pve_dm are BOTH rejected by isAuthorizedPveActor!
    expect(machine.skipStory('spec_1')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.skipStory('dm_1')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.allocateStatPoint('dm_1', 'str')).toEqual({
      ok: false,
      reason: 'UNAUTHORIZED',
    });
    expect(machine.buyShopItem('dm_1', 'potion_heal')).toEqual({
      ok: false,
      reason: 'INVALID_PHASE',
    });

    // Under pure spectator host during PvE intermission, lowest-joined hero (hero_a) is authorized, hero_b is not!
    expect(machine.skipStory('hero_b')).toEqual({ ok: false, reason: 'UNAUTHORIZED' });
    expect(machine.skipStory('hero_a')).toEqual({ ok: true });
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    // playAgain preserves both spectator and pve_dm seats
    machine.playAgain('replay');
    expect(machine.agent.getDmSeat()?.id).toBe('dm_1');
    expect(machine.agent.getSpectators().map((s) => s.id)).toEqual(['spec_1']);

    // Host migration order: spec_1 leaves -> hero_a (earliest combatant) -> hero_a leaves -> hero_b ->
    // add spec_2 -> hero_b leaves -> spec_2 (spectator) -> spec_2 leaves -> null (NEVER dm_1!)
    expect(
      machine.agent.addSeat({ id: 'spec_2', name: 'BackupViewer', role: 'spectator' }).ok,
    ).toBe(true);
    expect(machine.removePlayer('spec_1', 'left')).toBe(true);
    expect(machine.getHostPlayerId()).toBe('hero_a');
    expect(machine.removePlayer('hero_a', 'left')).toBe(true);
    expect(machine.getHostPlayerId()).toBe('hero_b');
    expect(machine.removePlayer('hero_b', 'left')).toBe(true);
    expect(machine.getHostPlayerId()).toBe('spec_2');
    expect(machine.agent.removeSeat('spec_2', 'left')).toBe(true);
    // Reconnect token verification for pve_dm: wrong token rejected, valid token succeeds and STILL never claims host!
    expect(machine.disconnectPlayer('dm_1')).toBe(true);
    expect(machine.reconnectPlayer('dm_1', 'wrong_tok')).toBe(true); // dm_1 had no reconnectToken
    expect(machine.getHostPlayerId()).toBeNull();
    expect(machine.agent.getDmSeat()?.isHost).toBe(false);
    expect(machine.agent.removeSeat('dm_1', 'left')).toBe(true);
    expect(
      machine.agent.addSeat({
        id: 'dm_tok',
        name: 'TokenDM',
        role: 'pve_dm',
        isAgent: true,
        reconnectToken: 'secret_dm',
      }).ok,
    ).toBe(true);
    expect(machine.disconnectPlayer('dm_tok')).toBe(true);
    expect(machine.reconnectPlayer('dm_tok', 'wrong')).toBe(false);
    expect(machine.reconnectPlayer('dm_tok', 'secret_dm')).toBe(true);
    expect(machine.getHostPlayerId()).toBeNull();
    expect(machine.agent.getDmSeat()?.isHost).toBe(false);
  });

  it('protects graceExempt agents from grace expiry and keeps connected + wish eligibility after detachWsStream', () => {
    const machine = new MatchMachine({
      roomId: 'ws_detach',
      roomCode: 'DET1',
      matchSeed: 303,
      config: { matchMode: 'standard', autoFillBots: false, totalRounds: 3, stocks: 1 },
    });

    expect(
      machine.addPlayer({
        id: 'a1',
        name: 'Alpha',
        isAgent: true,
        graceExempt: true,
        agentControlMode: 'hybrid',
      }).ok,
    ).toBe(true);
    expect(
      machine.addPlayer({
        id: 'a2',
        name: 'Beta',
        isAgent: true,
        graceExempt: true,
        agentControlMode: 'hybrid',
      }).ok,
    ).toBe(true);
    expect(
      machine.agent.addSeat({
        id: 'human_spec',
        name: 'HumanViewer',
        participantRole: 'spectator',
        isAgent: false,
        graceExempt: false,
      }).ok,
    ).toBe(true);

    // Disconnected graceExempt agent is NOT removed after full lobby grace expiry; non-exempt spectator IS removed
    expect(machine.disconnectPlayer('a2')).toBe(true);
    expect(machine.disconnectPlayer('human_spec')).toBe(true);
    advanceTicks(machine, LOBBY_RECONNECT_GRACE_TICKS + 5);
    expect(findPlayer(machine.world, 'a2')).toBeDefined();
    expect(machine.agent.getSeat('human_spec')).toBeUndefined();

    // Reconnect a2 and start match
    expect(machine.reconnectPlayer('a2')).toBe(true);
    advanceToRoundActive(machine);

    // Send live /ws input + macro burst, then call detachWsStream (simulating ws-stream EOF)
    expect(
      machine.ingestInput('a1', {
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: true,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    const a1 = findPlayer(machine.world, 'a1')!;
    expect(a1.agent!.manualOverrideUntilTick).toBeGreaterThan(machine.world.matchTick);
    expect(
      machine.agent.enqueueMacroBurst('a1', {
        type: 'MACRO_BURST',
        seq: 2,
        frames: [
          {
            moveX: -1,
            moveY: 0,
            jump: false,
            attack: true,
            special: false,
            shield: false,
            holdTicks: 4,
          },
        ],
      }).ok,
    ).toBe(true);
    expect(a1.agent!.macroBurstQueue.length).toBe(4);

    expect(machine.agent.detachWsStream('a1')).toBe(true);
    expect(a1.connected).toBe(true);
    expect(a1.lastAckSeq).toBe(-1);
    expect(a1.input.moveX).toBe(0);
    expect(a1.input.jump).toBe(false);
    expect(a1.agent!.macroBurstQueue.length).toBe(0);
    expect(a1.agent!.manualOverrideUntilTick).toBe(-1);
    expect(a1.agent!.idleInputTicks).toBe(0);
    // Re-attaching a new ws-stream starting from seq=1 works cleanly after detachWsStream
    expect(
      machine.ingestInput('a1', {
        seq: 1,
        moveX: -1,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    expect(machine.agent.detachWsStream('a1')).toBe(true);

    // Finish round 1 to enter WISH_PHASE; a1 must remain a valid wisher (NOT skipped!)
    const a2 = findPlayer(machine.world, 'a2')!;
    a2.y = machine.world.arena.blastZone.bottom + 120;
    for (let i = 0; i < 300 && machine.getPhase() !== 'WISH_PHASE'; i++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('WISH_PHASE');
    // Even if detachWsStream is called AGAIN during WISH_PHASE, a1 stays eligible!
    expect(machine.agent.detachWsStream('a1')).toBe(true);
    const wishRes = machine.submitWish('a1', 'Give everyone bouncier jumps');
    expect(wishRes.ok).toBe(true);
  });
});

describe('Phase 1: Dual-Layer 30Hz Autopilot, MACRO_BURST, Stances, Maneuvers & Determinism', () => {
  it('enforces control modes, 45-tick manual override backoff, MACRO_BURST execution, and hybrid off-stage emergency recovery', () => {
    const machine = new MatchMachine({
      roomId: 'dual_layer',
      roomCode: 'DUAL',
      matchSeed: 404,
      config: { matchMode: 'standard', autoFillBots: false, stocks: 3 },
    });

    machine.addPlayer({
      id: 'auto_agent',
      name: 'AutoOnly',
      isAgent: true,
      agentControlMode: 'autopilot',
    });
    machine.addPlayer({
      id: 'hybrid_agent',
      name: 'Hybrid',
      isAgent: true,
      agentControlMode: 'hybrid',
    });
    machine.addPlayer({
      id: 'manual_agent',
      name: 'ManualOnly',
      isAgent: true,
      agentControlMode: 'manual_ws',
    });

    advanceToRoundActive(machine);
    const autoP = findPlayer(machine.world, 'auto_agent')!;
    const hybridP = findPlayer(machine.world, 'hybrid_agent')!;
    const manualP = findPlayer(machine.world, 'manual_agent')!;

    // 1. autopilot mode rejects external INPUT & MACRO_BURST
    expect(
      machine.ingestInput('auto_agent', {
        seq: 1,
        moveX: 1,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(false);
    expect(
      machine.agent.enqueueMacroBurst('auto_agent', {
        type: 'MACRO_BURST',
        seq: 1,
        frames: [{ moveX: 1, moveY: 0, jump: false, attack: false, special: false, shield: false }],
      }),
    ).toEqual({ ok: false, reason: 'CONTROL_MODE_LOCKED' });

    // 2. Rejects > 30 expanded ticks MACRO_BURST
    const oversized: MacroBurstMessage = {
      type: 'MACRO_BURST',
      seq: 1,
      frames: [
        {
          moveX: 1,
          moveY: 0,
          jump: false,
          attack: false,
          special: false,
          shield: false,
          holdTicks: 15,
        },
        {
          moveX: 1,
          moveY: 0,
          jump: false,
          attack: false,
          special: false,
          shield: false,
          holdTicks: 15,
        },
        {
          moveX: 1,
          moveY: 0,
          jump: false,
          attack: false,
          special: false,
          shield: false,
          holdTicks: 1,
        },
      ],
    };
    expect(machine.agent.enqueueMacroBurst('hybrid_agent', oversized)).toEqual({
      ok: false,
      reason: 'INVALID_MACRO',
    });

    // 3. Valid MACRO_BURST expands holdTicks and drains 1 frame/tick
    const startTick = machine.world.matchTick;
    expect(
      machine.agent.enqueueMacroBurst('hybrid_agent', {
        type: 'MACRO_BURST',
        seq: 2,
        frames: [
          {
            moveX: -1,
            moveY: 0,
            jump: false,
            attack: false,
            special: false,
            shield: false,
            holdTicks: 3,
          },
          {
            moveX: 1,
            moveY: 0,
            jump: false,
            attack: true,
            special: false,
            shield: false,
            holdTicks: 2,
          },
        ],
      }),
    ).toEqual({ ok: true });
    expect(hybridP.agent!.macroBurstQueue).toHaveLength(5);
    expect(hybridP.agent!.manualOverrideUntilTick).toBe(startTick + MANUAL_OVERRIDE_BACKOFF_TICKS);

    machine.tick();
    expect(hybridP.input.moveX).toBe(-1);
    expect(hybridP.agent!.macroBurstQueue).toHaveLength(4);
    advanceTicks(machine, 3);
    expect(hybridP.input.moveX).toBe(1);
    expect(hybridP.input.attack).toBe(true);
    expect(hybridP.agent!.macroBurstQueue).toHaveLength(1);

    // 4. External /ws INPUT clears macroBurstQueue and enforces exact 45-tick override window
    const overrideStart = machine.world.matchTick;
    expect(
      machine.ingestInput('hybrid_agent', {
        seq: hybridP.lastAckSeq + 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: true,
      }),
    ).toBe(true);
    expect(hybridP.agent!.macroBurstQueue).toHaveLength(0);
    expect(hybridP.agent!.manualOverrideUntilTick).toBe(
      overrideStart + MANUAL_OVERRIDE_BACKOFF_TICKS,
    );
    const prevDecisionTick = hybridP.botDecisionTick;
    advanceTicks(machine, MANUAL_OVERRIDE_BACKOFF_TICKS);
    expect(hybridP.botDecisionTick).toBe(prevDecisionTick); // Autopilot stayed silent during 45-tick window
    machine.tick(); // Tick +46 -> autopilot resumes!
    expect(hybridP.botDecisionTick).toBe(machine.world.matchTick);

    // 5. Hybrid off-stage emergency recovery triggers after 6 idle ticks, while manual_ws does NOT
    expect(
      machine.ingestInput('hybrid_agent', {
        seq: hybridP.lastAckSeq + 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    expect(
      machine.ingestInput('manual_agent', {
        seq: manualP.lastAckSeq + 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    // Place both agents truly off the right edge of all platforms (outside playableBounds, inside blastZone)
    const offStageRightX = Math.min(
      machine.world.arena.playableBounds.right + 140,
      machine.world.arena.blastZone.right - 80,
    );
    for (const p of [hybridP, manualP]) {
      p.x = offStageRightX;
      p.y = 260;
      p.vx = 0;
      p.vy = 120;
      p.grounded = false;
      p.standingPlatformId = null;
      p.jumpsLeft = 2;
      p.upSpecialUsed = false;
      p.hitstunTicks = 0;
      p.actionState = 'fall';
      p.prevJump = false;
    }

    // Advance 5 ticks (< 6): hybrid has NOT overridden manual idle yet
    advanceTicks(machine, EMERGENCY_RECOVERY_IDLE_TICKS - 1);
    expect(hybridP.agent!.idleInputTicks).toBe(EMERGENCY_RECOVERY_IDLE_TICKS - 1);
    // Keep off-stage for tick 6 -> emergency recovery kicks in for hybrid, steering left toward center!
    hybridP.x = offStageRightX;
    hybridP.y = 280;
    hybridP.vy = 140;
    hybridP.grounded = false;
    manualP.x = offStageRightX;
    manualP.y = 280;
    manualP.vy = 140;
    manualP.grounded = false;
    machine.tick();
    expect(hybridP.agent!.idleInputTicks).toBe(EMERGENCY_RECOVERY_IDLE_TICKS);
    expect(hybridP.input.moveX).toBeLessThan(0); // Steered back toward stage center!
    expect(manualP.input.moveX).toBe(0); // manual_ws stays strictly manual
    expect(autoP.botDecisionTick).toBeGreaterThan(0); // autopilot ran throughout
    expect(MACRO_BURST_MAX_TICKS).toBe(30);

    // 6. Hybrid ledge-hang emergency recovery triggers after 6 idle ticks
    expect(
      machine.ingestInput('hybrid_agent', {
        seq: hybridP.lastAckSeq + 1,
        moveX: 0,
        moveY: 0,
        jump: false,
        attack: false,
        special: false,
        shield: false,
      }),
    ).toBe(true);
    hybridP.actionState = 'ledge_hang';
    hybridP.ledgeSide = 1;
    hybridP.ledgeHangTicks = 0;
    hybridP.agent!.idleInputTicks = EMERGENCY_RECOVERY_IDLE_TICKS - 1;
    machine.tick();
    expect(hybridP.input.moveX).toBeLessThan(0); // Climbed inward from right ledge

    // 7. Non-agent combatants & unknown IDs rejected cleanly by AgentMatchController
    expect(machine.addPlayer({ id: 'human_p', name: 'Human' }).ok).toBe(true);
    expect(machine.agent.setTacticalDirective('human_p', { stance: 'rushdown' })).toEqual({
      ok: false,
      reason: 'NOT_AN_AGENT',
    });
    expect(machine.agent.issueAgentManeuver('missing_id', 'trigger_ultimate')).toEqual({
      ok: false,
      reason: 'UNKNOWN_PLAYER',
    });
  });

  it('produces bit-identical simulation results across two same-seed Agent-vs-Agent runs', () => {
    const runMatch = () => {
      const m = new MatchMachine({
        roomId: 'det_room',
        roomCode: 'DETM',
        matchSeed: 9001,
        config: { matchMode: 'standard', autoFillBots: false, stocks: 3, totalRounds: 3 },
      });
      m.addPlayer({
        id: 'p1',
        name: 'A1',
        fighterId: 'bramble',
        isAgent: true,
        agentControlMode: 'hybrid',
      });
      m.addPlayer({
        id: 'p2',
        name: 'A2',
        fighterId: 'voltbean',
        isAgent: true,
        agentControlMode: 'hybrid',
      });
      advanceToRoundActive(m);
      m.agent.setTacticalDirective('p1', { stance: 'rushdown', aggression: 0.9 });
      m.agent.setTacticalDirective('p2', {
        stance: 'keepaway',
        preferredRangePx: 300,
        aggression: 0.35,
      });

      const trace: string[] = [];
      for (let t = 0; t < 180; t++) {
        if (t === 30) {
          m.agent.enqueueMacroBurst('p1', {
            type: 'MACRO_BURST',
            seq: 100,
            frames: [
              {
                moveX: 1,
                moveY: 0,
                jump: true,
                attack: false,
                special: false,
                shield: false,
                holdTicks: 4,
              },
              {
                moveX: 1,
                moveY: 0,
                jump: false,
                attack: true,
                special: false,
                shield: false,
                holdTicks: 3,
              },
            ],
          });
        }
        if (t === 90) {
          m.agent.issueAgentManeuver('p2', 'disengage_to_center');
        }
        m.tick();
        const a = findPlayer(m.world, 'p1')!;
        const b = findPlayer(m.world, 'p2')!;
        trace.push(
          `${m.world.matchTick}:${a.x.toFixed(4)},${a.y.toFixed(4)},${a.damagePct.toFixed(2)},${a.actionState}|${b.x.toFixed(4)},${b.y.toFixed(4)},${b.damagePct.toFixed(2)},${b.actionState}`,
        );
      }
      return {
        trace,
        t1: computeCombatantStyleTelemetry(m.world.telemetry.byPlayer.get('p1')),
        t2: computeCombatantStyleTelemetry(m.world.telemetry.byPlayer.get('p2')),
      };
    };

    const r1 = runMatch();
    const r2 = runMatch();
    expect(r1.trace).toEqual(r2.trace);
    expect(r1.t1).toEqual(r2.t1);
    expect(r1.t2).toEqual(r2.t2);
  });

  it('applies all 7 TacticalStances, focusTargetSlot, reserveUltimate, and all 5 AGENT_MANEUVERS', () => {
    const machine = new MatchMachine({
      roomId: 'stances_test',
      roomCode: 'STNC',
      matchSeed: 505,
      config: { matchMode: 'standard', autoFillBots: false, stocks: 3 },
    });
    machine.addPlayer({ id: 'p1', name: 'A1', fighterId: 'voltbean', isAgent: true });
    machine.addPlayer({ id: 'p2', name: 'A2', fighterId: 'bramble', isAgent: true });
    machine.addPlayer({ id: 'p3', name: 'A3', fighterId: 'peachy', isAgent: true });
    advanceToRoundActive(machine);

    const p1 = findPlayer(machine.world, 'p1')!;
    const p2 = findPlayer(machine.world, 'p2')!;
    const p3 = findPlayer(machine.world, 'p3')!;

    // Verify tuning modulation matrix across all 7 stances
    const baseTuning = {
      decisionIntervalTicks: 2,
      attackIntervalTicks: 8,
      aggressionScale: 1.0,
      shieldChance: 0.3,
      counterChance: 0.4,
      comboFollowupChance: 0.5,
      smashFinishChance: 0.5,
      edgeguardChance: 0.4,
      itemGreedRange: 300,
      diQuality: 0.6,
      recoveryReliability: 0.9,
    };
    const rush = modulateBotTuning(baseTuning, {
      stance: 'rushdown',
      focusTargetSlot: null,
      preferredRangePx: 100,
      aggression: 0.8,
      reserveUltimate: false,
      updatedAtTick: 0,
    });
    const keep = modulateBotTuning(baseTuning, {
      stance: 'keepaway',
      focusTargetSlot: null,
      preferredRangePx: 320,
      aggression: 0.3,
      reserveUltimate: false,
      updatedAtTick: 0,
    });
    const edge = modulateBotTuning(baseTuning, {
      stance: 'edgeguard',
      focusTargetSlot: null,
      preferredRangePx: 160,
      aggression: 0.9,
      reserveUltimate: false,
      updatedAtTick: 0,
    });
    const item = modulateBotTuning(baseTuning, {
      stance: 'item_control',
      focusTargetSlot: null,
      preferredRangePx: 160,
      aggression: 0.5,
      reserveUltimate: false,
      updatedAtTick: 0,
    });
    expect(rush.aggressionScale).toBeGreaterThan(baseTuning.aggressionScale);
    expect(rush.shieldChance).toBeLessThan(keep.shieldChance);
    expect(edge.edgeguardChance).toBeGreaterThanOrEqual(0.55);
    expect(item.itemGreedRange).toBeCloseTo(baseTuning.itemGreedRange * 1.6, 5);

    // 1. keepaway retreats when opponent is closer than preferredRangePx
    p1.x = 0;
    p1.y = 140;
    p1.grounded = true;
    p1.actionState = 'idle';
    p2.x = 120;
    p2.y = 140;
    p2.grounded = true;
    p3.x = -500;
    p3.y = 140;
    machine.agent.setTacticalDirective('p1', {
      stance: 'keepaway',
      preferredRangePx: 300,
      aggression: 0.2,
    });
    const keepInput = computeBotInput(machine.world, p1, () => 0.99);
    expect(keepInput.moveX).toBeLessThan(0); // Backs away from p2 (+120)

    // 2. focusTargetSlot 'P3' overrides closer p2 (+120) to pursue p3 (-240)
    p3.x = -240;
    machine.agent.setTacticalDirective('p1', {
      stance: 'rushdown',
      focusTargetSlot: 'P3',
      aggression: 0.9,
    });
    const focusInput = computeBotInput(machine.world, p1, () => 0.99);
    expect(focusInput.moveX).toBeLessThan(0); // Chases P3 on left instead of closer P2 on right

    // 3. item_control chases pickup at 110px even when enemy is at 115px (< standard 150px threshold)
    p2.x = 115;
    p3.x = 400;
    const katana = createStageItemEntity(machine.world, 'katana', -110, 140, '__map__');
    machine.world.entities.push(katana);
    machine.agent.setTacticalDirective('p1', {
      stance: 'item_control',
      focusTargetSlot: null,
      aggression: 0.5,
    });
    const itemInput = computeBotInput(machine.world, p1, () => 0.99);
    expect(itemInput.moveX).toBeLessThan(0); // Heads left for the katana!
    machine.world.entities.length = 0;

    // 4. reserveUltimate blocks auto-ultimate until trigger_ultimate maneuver is issued
    p1.ultimateCharge = ULTIMATE_CHARGE_MAX;
    p1.prevUltimate = false;
    p2.x = 100;
    machine.agent.setTacticalDirective('p1', { stance: 'balanced', reserveUltimate: true });
    const heldUlt = computeBotInput(machine.world, p1, () => 0.99);
    expect(heldUlt.ultimate).toBe(false);

    expect(machine.agent.issueAgentManeuver('p1', 'trigger_ultimate')).toEqual({ ok: true });
    const firedUlt = computeBotInput(machine.world, p1, () => 0.99);
    expect(firedUlt.ultimate).toBe(true);
    expect(p1.agent!.pendingManeuver).toBeNull();

    // 5. throw_held_item maneuver
    applyWeaponGrantToPlayer(machine.world, p1, 'hammer');
    p1.prevThrowItem = false;
    expect(machine.agent.issueAgentManeuver('p1', 'throw_held_item')).toEqual({ ok: true });
    const throwIn = computeBotInput(machine.world, p1, () => 0.99);
    expect(throwIn.throwItem).toBe(true);
    expect(p1.agent!.pendingManeuver).toBeNull();

    // 6. heavy_smash_punish maneuver
    p1.heldItem = null;
    p1.grounded = true;
    p1.prevAttack = false;
    p2.x = 100;
    expect(machine.agent.issueAgentManeuver('p1', 'heavy_smash_punish')).toEqual({ ok: true });
    const smashIn = computeBotInput(machine.world, p1, () => 0.99);
    expect(smashIn.attack).toBe(true);
    expect(smashIn.moveX).toBe(1);
    expect(p1.agent!.pendingManeuver).toBeNull();

    // 7. disengage_to_center maneuver steers toward center and consumes when within 110px
    p1.x = 260;
    expect(machine.agent.issueAgentManeuver('p1', 'disengage_to_center')).toEqual({ ok: true });
    const disIn = computeBotInput(machine.world, p1, () => 0.99);
    expect(disIn.moveX).toBeLessThan(0);
    expect(p1.agent!.pendingManeuver).not.toBeNull();
    p1.x = 20;
    computeBotInput(machine.world, p1, () => 0.99);
    expect(p1.agent!.pendingManeuver).toBeNull();

    // 8. edgeguard stance performs downward aerial spike over off-stage opponent (where balanced holds back)
    const rightMostSolid = machine.world.arena.platforms
      .filter((plat) => plat.kind === 'solid' && plat.state !== 'broken')
      .sort((a, b) => b.x + b.w * 0.5 - (a.x + a.w * 0.5))[0]!;
    const deckRightEdge = rightMostSolid.x + rightMostSolid.w * 0.5;
    const deckTopY = rightMostSolid.y - rightMostSolid.h * 0.5;
    p1.x = deckRightEdge - 18;
    p1.y = deckTopY - 70;
    p1.vy = 0;
    p1.grounded = false;
    p1.standingPlatformId = null;
    p1.actionState = 'fall';
    p1.prevAttack = false;
    p1.heldItem = null;
    p1.ultimateCharge = 0;
    p1.botNextAttackTick = 0;
    p2.x = deckRightEdge + 36;
    p2.y = deckTopY - 10;
    p2.grounded = false;
    p2.standingPlatformId = null;
    machine.agent.setTacticalDirective('p1', {
      stance: 'balanced',
      focusTargetSlot: 'P2',
      aggression: 0.5,
    });
    const balancedEdgeIn = computeBotInput(machine.world, p1, () => 0.8);
    expect(balancedEdgeIn.moveY === 1 && balancedEdgeIn.attack).toBe(false);

    p1.botNextAttackTick = 0;
    machine.agent.setTacticalDirective('p1', {
      stance: 'edgeguard',
      focusTargetSlot: 'P2',
      aggression: 1.0,
    });
    const spikeIn = computeBotInput(machine.world, p1, () => 0.8);
    expect(spikeIn.attack).toBe(true);
    expect(spikeIn.moveY).toBe(1);

    // 9. Directive survives playAgain / transient combat reset while pendingManeuver & macroBurstQueue clear
    p1.x = 0;
    p1.y = 140;
    p1.grounded = true;
    machine.agent.setTacticalDirective('p1', { stance: 'keepaway', preferredRangePx: 320 });
    machine.agent.issueAgentManeuver('p1', 'trigger_ultimate');
    machine.playAgain('replay');
    const p1After = findPlayer(machine.world, 'p1')!;
    expect(p1After.agent!.directive.stance).toBe('keepaway');
    expect(p1After.agent!.directive.preferredRangePx).toBe(320);
    expect(p1After.agent!.pendingManeuver).toBeNull();
    expect(p1After.agent!.macroBurstQueue).toHaveLength(0);

    // 10. Maneuver TTL expiration after MANEUVER_TTL_TICKS
    p1After.ultimateCharge = 0;
    expect(machine.agent.issueAgentManeuver('p1', 'trigger_ultimate')).toEqual({ ok: true });
    machine.world.matchTick += MANEUVER_TTL_TICKS + 1;
    computeBotInput(machine.world, p1After, () => 0.99);
    expect(p1After.agent!.pendingManeuver).toBeNull();

    // 9. PvE protect_ally, objective_focus, focusTargetSlot='boss', and revive_ally_now
    const pve = new MatchMachine({
      roomId: 'pve_stances',
      roomCode: 'PVES',
      matchSeed: 606,
      config: {
        matchMode: 'pve_side_quest',
        campaignMissionId: 'sq_monkey_archive',
        autoFillBots: false,
      },
    });
    pve.addPlayer({ id: 'h1', name: 'Hero1', isAgent: true, fighterId: 'bramble' });
    pve.addPlayer({ id: 'h2', name: 'Hero2', isAgent: true, fighterId: 'peachy' });
    advanceToRoundActive(pve);
    const h1 = findPlayer(pve.world, 'h1')!;
    const h2 = findPlayer(pve.world, 'h2')!;
    h1.x = 0;
    h1.y = 140;
    h1.grounded = true;
    h1.actionState = 'idle';

    // Spawn a closer minion on right (+100) and a boss on left (-250)
    const minion = createPlayerState({
      id: 'e_minion',
      name: 'Minion',
      isBot: true,
      team: 'enemies',
      role: 'minion',
      enemyKind: 'ironpaw_raider',
      x: 100,
      y: 140,
    });
    const boss = createPlayerState({
      id: 'e_boss',
      name: 'Boss',
      isBot: true,
      team: 'enemies',
      role: 'boss',
      enemyKind: 'cinder_ignis',
      x: -250,
      y: 140,
    });
    pve.world.players.push(minion, boss);

    pve.agent.setTacticalDirective('h1', { stance: 'balanced', focusTargetSlot: 'boss' });
    expect(computeBotInput(pve.world, h1, () => 0.99).moveX).toBeLessThan(0); // Targets boss on left!

    // protect_ally targets enemy closest to injured ally h2 on left
    h2.x = -230;
    h2.y = 140;
    h2.damagePct = 80;
    pve.agent.setTacticalDirective('h1', { stance: 'protect_ally', focusTargetSlot: null });
    expect(computeBotInput(pve.world, h1, () => 0.99).moveX).toBeLessThan(0);

    // objective_focus steers toward beacon_holdout while ignoring enemy > 95px away
    pve.world.pve!.waveKind = 'beacon_holdout';
    pve.world.pve!.beaconX = 240;
    pve.world.pve!.beaconY = 140;
    minion.x = -120;
    boss.x = -280;
    pve.agent.setTacticalDirective('h1', { stance: 'objective_focus', focusTargetSlot: null });
    expect(computeBotInput(pve.world, h1, () => 0.99).moveX).toBeGreaterThan(0);

    // revive_ally_now steers directly to downed ally h2
    h2.lifecycle = 'ELIMINATED';
    h2.stocks = 0;
    h2.x = -210;
    h2.y = 140;
    expect(pve.agent.issueAgentManeuver('h1', 'revive_ally_now')).toEqual({ ok: true });
    const reviveIn = computeBotInput(pve.world, h1, () => 0.99);
    expect(reviveIn.moveX).toBeLessThan(0);
    // Once ally is back alive, revive_ally_now consumes cleanly
    h2.lifecycle = 'ALIVE';
    h2.stocks = 1;
    computeBotInput(pve.world, h1, () => 0.99);
    expect(h1.agent!.pendingManeuver).toBeNull();
  });

  it('tracks styleTelemetry deterministically and enforces 60-tick callout cooldown with bilingual SpeechBubble events', () => {
    const machine = new MatchMachine({
      roomId: 'tele_callout',
      roomCode: 'TEL1',
      matchSeed: 707,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });
    machine.addPlayer({ id: 'h1', name: 'Hero1', isAgent: true, fighterId: 'bramble' });
    machine.agent.addSeat({ id: 'dm1', name: 'DM', participantRole: 'pve_dm', isAgent: true });
    machine.agent.addSeat({ id: 'spec1', name: 'Spec', participantRole: 'spectator' });
    advanceToRoundActive(machine);

    const h1 = findPlayer(machine.world, 'h1')!;
    // Lift hero genuinely airborne and perform an aerial attack while holding a weapon pickup
    h1.y -= 90;
    h1.vy = -120;
    h1.grounded = false;
    h1.standingPlatformId = null;
    h1.actionState = 'forward_air';
    h1.actionDurationTicks = 12;
    applyWeaponGrantToPlayer(machine.world, h1, 'katana');
    advanceTicks(machine, 10);

    const stats = getOrCreatePlayerTelemetry(machine.world.telemetry, 'h1');
    expect(stats.aliveTicks).toBeGreaterThanOrEqual(10);
    expect(stats.itemPickups).toBeGreaterThanOrEqual(1);
    const computed = computeCombatantStyleTelemetry(stats);
    expect(CombatantStyleTelemetrySchema.safeParse(computed).success).toBe(true);
    expect(computed.itemPickups).toBeGreaterThanOrEqual(1);
    expect(computed.aerialRate).toBeGreaterThan(0);
    expect(computed.aggressionScore).toBeGreaterThan(0);
    // Spectators & DM never pollute telemetry.byPlayer
    expect(machine.world.telemetry.byPlayer.has('dm1')).toBe(false);
    expect(machine.world.telemetry.byPlayer.has('spec1')).toBe(false);

    // Preset callouts: spectator rejected, combatant & pve_dm accepted with bilingual speech_bubble + 60-tick cooldown
    expect(machine.agent.emitPresetCallout('spec1', 'gl_hf')).toEqual({
      ok: false,
      reason: 'INVALID_ROLE',
    });
    expect(machine.agent.emitPresetCallout('unknown_id', 'gl_hf')).toEqual({
      ok: false,
      reason: 'UNKNOWN_PARTICIPANT',
    });

    expect(machine.agent.emitPresetCallout('h1', 'rush_in', '⚡')).toEqual({ ok: true });
    expect(machine.agent.emitPresetCallout('dm1', 'dm_wave_incoming')).toEqual({ ok: true });
    // Immediate repeat rate-limited
    expect(machine.agent.emitPresetCallout('h1', 'ult_ready')).toEqual({
      ok: false,
      reason: 'RATE_LIMITED',
    });

    const tickSnap = machine.tick();
    const bubbles = tickSnap.snapshot.events.filter((e) => e.k === 'speech_bubble');
    const rushPreset = getCalloutPreset('rush_in');
    const dmPreset = getCalloutPreset('dm_wave_incoming');
    expect(bubbles).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          k: 'speech_bubble',
          speakerId: 'h1',
          text: rushPreset.en,
          textZh: rushPreset.zhCN,
          tone: rushPreset.tone,
        }),
        expect.objectContaining({
          k: 'speech_bubble',
          speakerId: 'dm1',
          text: dmPreset.en,
          textZh: dmPreset.zhCN,
          tone: dmPreset.tone,
        }),
      ]),
    );

    // After 58 more ticks (total 59 since callout), still rate limited; after tick 60, allowed again!
    advanceTicks(machine, CALLOUT_COOLDOWN_TICKS - 2);
    expect(machine.agent.emitPresetCallout('h1', 'ult_ready')).toEqual({
      ok: false,
      reason: 'RATE_LIMITED',
    });
    machine.tick();
    expect(machine.agent.emitPresetCallout('h1', 'ult_ready')).toEqual({ ok: true });
  });

  it('evicts active pve_dm seat while keeping spectator seats on PvE -> PvP updateConfig and loadDeck', () => {
    const machine = new MatchMachine({
      roomId: 'dm_mode_switch',
      roomCode: 'DMSW',
      matchSeed: 707,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        autoFillBots: false,
      },
    });

    expect(
      machine.agent.addSeat({ id: 'spec_host', name: 'HostViewer', role: 'spectator' }).ok,
    ).toBe(true);
    expect(
      machine.agent.addSeat({ id: 'dm_1', name: 'Overlord', role: 'pve_dm', isAgent: true }).ok,
    ).toBe(true);
    expect(machine.getRoomStatePayload(TEST_LLM_STATUS).dmSeat?.id).toBe('dm_1');
    machine.drainPendingSideEffects();

    // 1. updateConfig leaving PvE -> standard PvP evicts dm_1 and keeps spec_host intact
    machine.updateConfig({ matchMode: 'standard' });
    expect(machine.agent.getDmSeat()).toBeNull();
    expect(machine.agent.getSeat('dm_1')).toBeUndefined();
    expect(machine.agent.getSpectators().map((s) => s.id)).toEqual(['spec_host']);
    expect(machine.getHostPlayerId()).toBe('spec_host');
    expect(machine.getRoomStatePayload(TEST_LLM_STATUS).dmSeat).toBeNull();
    expect(machine.drainPendingSideEffects()).toEqual(
      expect.arrayContaining([{ type: 'PLAYER_REMOVED', playerId: 'dm_1', reason: 'left' }]),
    );

    // 2. Switching back to PvE allows a new pve_dm seat; loading a PvP deck evicts it again
    machine.updateConfig({ matchMode: 'pve_campaign', campaignMissionId: 'ch1_crownhold_keep' });
    expect(
      machine.agent.addSeat({ id: 'dm_2', name: 'Overlord2', role: 'pve_dm', isAgent: true }).ok,
    ).toBe(true);
    expect(machine.getRoomStatePayload(TEST_LLM_STATUS).dmSeat?.id).toBe('dm_2');
    machine.drainPendingSideEffects();

    machine.loadDeck({
      schemaVersion: 1,
      deckId: 'deck_pvp_switch',
      title: 'PvP Deck',
      createdAt: '2026-12-01T00:00:00Z',
      rules: [
        {
          meta: {
            id: 'rule_pvp_switch',
            title: 'Low Gravity',
            titleZh: '低重力场',
            monkeyPawNote: 'Jumps float much higher across the arena.',
            monkeyPawNoteZh: '所有战士的跳跃都会变得更轻盈飘浮。',
            category: 'physics',
            authorId: 'spec_host',
            authorName: 'HostViewer',
            wishText: 'Low gravity',
            iconEmoji: '🌙',
            fairnessMode: 'symmetric',
          },
          code: 'export const onTick = () => {};',
        },
      ],
    });
    expect(machine.getConfig().matchMode).toBe('deck');
    expect(machine.agent.getDmSeat()).toBeNull();
    expect(machine.agent.getSeat('dm_2')).toBeUndefined();
    expect(machine.agent.getSpectators().map((s) => s.id)).toEqual(['spec_host']);
    expect(machine.getRoomStatePayload(TEST_LLM_STATUS).dmSeat).toBeNull();
    expect(machine.drainPendingSideEffects()).toEqual(
      expect.arrayContaining([{ type: 'PLAYER_REMOVED', playerId: 'dm_2', reason: 'left' }]),
    );
  });
});
