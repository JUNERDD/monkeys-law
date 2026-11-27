import {
  PackedPveStateSchema,
  RoomStatePayloadSchema,
  ServerSnapshotSchema,
  type LlmStatusSummary,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { MatchMachine, buildServerSnapshot } from '../index.js';
import { buildPackedPveState } from '../sim/snapshot/pveState.js';

const TEST_LLM_STATUS: LlmStatusSummary = {
  llmMode: 'fallback_only',
  hasHostKey: false,
};

describe('PvE snapshot dialogueLines pruning', () => {
  it('includes dialogueLines during STORY_BRIEFING and omits them outside STORY_BRIEFING without breaking schemas', () => {
    const machine = new MatchMachine({
      roomId: 'room_pve_perf',
      roomCode: 'PVE99',
      matchSeed: 4242,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch8_astral_colosseum',
        difficulty: 'normal',
      },
    });

    const host = machine.addPlayer({
      id: 'h1',
      name: 'HeroHost',
      fighterId: 'bramble',
      isBot: false,
    });
    expect(host.ok).toBe(true);
    if (!host.ok) return;

    const started = machine.startMatch();
    expect(started.ok).toBe(true);
    expect(machine.getPhase()).toBe('STORY_BRIEFING');
    expect(machine.world.pve?.dialogueLines.length).toBeGreaterThan(0);

    // 1. During STORY_BRIEFING: both ServerSnapshot and RoomStatePayload include full dialogue payload
    const briefingSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(briefingSnap).success).toBe(true);
    expect(briefingSnap.pveState?.dialogueLines?.length).toBeGreaterThan(0);
    expect(briefingSnap.pveState?.dialogueIndex).toBe(0);
    expect(briefingSnap.pveState?.storySource).toBe('fallback');

    const briefingRoomState = machine.getRoomStatePayload(TEST_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(briefingRoomState).success).toBe(true);
    expect(briefingRoomState.pveState?.dialogueLines?.length).toBeGreaterThan(0);

    const briefingJsonLen = JSON.stringify(briefingSnap.pveState).length;

    // 2. Skip story -> enters ROUND_INTRO -> advance into ROUND_ACTIVE
    const skipped = machine.skipStory('h1');
    expect(skipped.ok).toBe(true);
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    const introSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(introSnap).success).toBe(true);
    expect(introSnap.pveState).toBeDefined();
    expect(introSnap.pveState?.dialogueLines).toBeUndefined();
    expect(introSnap.pveState?.dialogueIndex).toBeUndefined();
    expect(introSnap.pveState?.storySource).toBeUndefined();

    // Advance into active 30Hz combat
    for (let i = 0; i < 120 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');

    // Engine internal dialogue state stays intact, while 30Hz snapshot omits static dialogueLines
    expect(machine.world.pve?.dialogueLines.length).toBeGreaterThan(0);
    const activeSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(activeSnap).success).toBe(true);
    expect(PackedPveStateSchema.safeParse(activeSnap.pveState).success).toBe(true);
    expect(activeSnap.pveState?.dialogueLines).toBeUndefined();
    expect(activeSnap.pveState?.dialogueIndex).toBeUndefined();
    expect(activeSnap.pveState?.storySource).toBeUndefined();
    expect(activeSnap.pveState?.objective).toBeDefined();
    expect(activeSnap.pveState?.waveIndex).toBeGreaterThanOrEqual(1);

    // Pruning dialogueLines meaningfully trims per-tick serialized pveState size
    const activeJsonLen = JSON.stringify(activeSnap.pveState).length;
    expect(activeJsonLen).toBeLessThan(briefingJsonLen);

    // 3. Other non-briefing phases (WAVE_CLEAR, CHAPTER_COMPLETE) also omit dialogueLines cleanly
    for (const nonBriefingPhase of [
      'WAVE_CLEAR',
      'CHAPTER_COMPLETE',
      'CAMPAIGN_VICTORY',
    ] as const) {
      machine.world.phase = nonBriefingPhase;
      const packed = buildPackedPveState(machine.world);
      expect(PackedPveStateSchema.safeParse(packed).success).toBe(true);
      expect(packed?.dialogueLines).toBeUndefined();
      expect(packed?.dialogueIndex).toBeUndefined();
      expect(packed?.storySource).toBeUndefined();
    }
  });
});
