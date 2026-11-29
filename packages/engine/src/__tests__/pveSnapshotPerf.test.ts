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

it('keeps earlier fighter snapshots independent when temporary campaign effects expire', () => {
  const machine = new MatchMachine({
    matchSeed: 801,
    config: { matchMode: 'pve_campaign', autoFillBots: false },
  });
  machine.addPlayer({ id: 'hero', name: 'Hero', fighterId: 'bramble' });
  expect(machine.startMatch().ok).toBe(true);
  const hero = machine.world.players.find((p) => p.id === 'hero')!;
  hero.mountKind = 'war_boar';
  hero.titanTicks = 45;
  hero.cutscenePose = 300;
  hero.veilGlitchPct = 0.55;
  hero.sealAuraMask = 0xff;
  const first = buildServerSnapshot(machine.world).players[0]!;

  delete hero.mountKind;
  hero.titanTicks = 0;
  delete hero.cutscenePose;
  hero.veilGlitchPct = 0;
  hero.sealAuraMask = 0;
  const next = buildServerSnapshot(machine.world).players[0]!;

  expect(first).toMatchObject({
    mountKind: 'war_boar',
    titanTicks: 45,
    cutscenePose: 255,
    veilGlitchPct: 0.55,
    sealAuraMask: 0x3f,
  });
  for (const key of ['mountKind', 'titanTicks', 'cutscenePose', 'veilGlitchPct', 'sealAuraMask']) {
    expect(next).not.toHaveProperty(key);
  }
});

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

  it('packs full town hub state in PVE_TOWN/WORLD_MAP and prunes heavy town arrays during hot 30Hz combat ticks', () => {
    const machine = new MatchMachine({
      roomId: 'room_pve_town_perf',
      roomCode: 'TWN99',
      matchSeed: 7007,
      config: {
        matchMode: 'pve_campaign',
        campaignMissionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
      },
    });
    expect(machine.addPlayer({ id: 'h1', name: 'Host', fighterId: 'bramble' }).ok).toBe(true);
    expect(
      machine.syncCampaignProgress('h1', {
        schemaVersion: 3,
        completedChapters: ['ch1_crownhold_keep'],
        completedSideQuests: [],
        discoveredSecrets: [],
        partyGold: 500,
        completedBountyIds: ['bounty_siege_breakers'],
        purchasedCurioIds: ['curio_training_tome'],
      }).ok,
    ).toBe(true);

    // Enter Sanctuary Town -> interact with NPC, inn meal, and bounty board
    expect(machine.enterMapNode('h1', 'node_town_oakhaven').ok).toBe(true);
    expect(machine.getPhase()).toBe('PVE_TOWN');
    expect(machine.townTalkNpc('h1', 'elder_rowan').ok).toBe(true);
    expect(machine.townOrderMeal('h1', 'hearth_stew').ok).toBe(true);
    expect(machine.townAcceptBounty('h1', 'bounty_ironpaw_sweep').ok).toBe(true);

    const townSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(townSnap).success).toBe(true);
    expect(PackedPveStateSchema.safeParse(townSnap.pveState).success).toBe(true);
    expect(townSnap.pveState?.currentTownId).toBe('town_oakhaven');
    expect(townSnap.pveState?.talkedNpcIds).toContain('elder_rowan');
    expect(townSnap.pveState?.activeTownBuff).toBe('hearth_stew');
    expect(townSnap.pveState?.activeBounties).toHaveLength(1);
    expect(townSnap.pveState?.completedBountyIds).toContain('bounty_siege_breakers');
    expect(townSnap.pveState?.purchasedCurioIds).toContain('curio_training_tome');

    const townRoomState = machine.getRoomStatePayload(TEST_LLM_STATUS);
    expect(RoomStatePayloadSchema.safeParse(townRoomState).success).toBe(true);
    expect(townRoomState.pveState?.currentTownId).toBe('town_oakhaven');

    // Leave town and enter active combat -> heavy town arrays are pruned during hot ticks!
    expect(machine.leaveTown('h1').ok).toBe(true);
    expect(machine.enterMapNode('h1', 'node_ch1_keep').ok).toBe(true);
    expect(machine.skipStory('h1').ok).toBe(true);
    expect(machine.getPhase()).toBe('ROUND_INTRO');

    const introSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(introSnap).success).toBe(true);
    expect(introSnap.pveState?.currentTownId).toBeUndefined();
    expect(introSnap.pveState?.talkedNpcIds).toBeUndefined();
    expect(introSnap.pveState?.completedBountyIds).toBeUndefined();
    expect(introSnap.pveState?.purchasedCurioIds).toBeUndefined();
    expect(introSnap.pveState?.activeTownBuff).toBe('hearth_stew');
    expect(introSnap.pveState?.activeBounties).toHaveLength(1);

    for (let i = 0; i < 120 && machine.getPhase() !== 'ROUND_ACTIVE'; i++) {
      machine.tick();
    }
    expect(machine.getPhase()).toBe('ROUND_ACTIVE');
    const combatSnap = buildServerSnapshot(machine.world);
    expect(ServerSnapshotSchema.safeParse(combatSnap).success).toBe(true);
    expect(combatSnap.pveState?.currentTownId).toBeUndefined();
    expect(combatSnap.pveState?.talkedNpcIds).toBeUndefined();
    expect(combatSnap.pveState?.completedBountyIds).toBeUndefined();
    expect(combatSnap.pveState?.purchasedCurioIds).toBeUndefined();
    expect(combatSnap.pveState?.activeTownBuff).toBe('hearth_stew');
    expect(combatSnap.pveState?.activeBounties).toHaveLength(1);
    expect(JSON.stringify(combatSnap.pveState).length).toBeLessThan(
      JSON.stringify(townSnap.pveState).length,
    );
  });
});
