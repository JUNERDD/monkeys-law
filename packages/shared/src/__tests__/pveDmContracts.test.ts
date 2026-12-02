import { describe, expect, it } from 'vitest';
import { CORE_ENEMY_ARCHETYPES } from '../campaign/enemiesCore.js';
import { EXPANSION_ENEMY_ARCHETYPES } from '../campaign/enemiesExpansion.js';
import {
  ARENA_EVENT_BY_ID,
  DEFAULT_ROOM_CONFIG,
  DM_ARENA_EVENT_COSTS,
  DM_ARENA_EVENT_KINDS,
  DM_BOSS_AGGRESSIONS,
  DM_SPAWN_PACK_BY_ID,
  DM_SPAWN_PACK_CATALOG,
  DM_SPAWN_PACK_IDS,
  DM_THREAT_CONSTANTS,
  PVE_AGENT_INTERMISSION_DURATIONS,
  PVE_HERO_AGENT_ACTION_KINDS,
  PackedAgentPveContextSchema,
  PackedPveDmSummarySchema,
  PackedPveStateSchema,
  PveDmActionSchema,
  PveHeroAgentActionSchema,
  canonicalizePveRoomConfig,
  getDmSpawnPack,
  isValidFastPveDmSummary,
} from '../index.js';
import { isValidFastPveState } from '../protocol/fastPveValidators.js';
import { canonicalizePveRoomConfig as canonicalizeFromRoomConfig } from '../protocol/pveRoomConfig.js';

function makeValidDmSummary() {
  return {
    active: true,
    threat: 42.5,
    maxThreat: 100,
    eventCooldownSec: 6.5,
    curseWindowRemainingSec: 9.2,
    curseUsedThisChapter: false,
    bossFocusSlot: 'P1',
    bossAggression: 'relentless' as const,
    matchOutcome: 'ongoing' as const,
  };
}

function makeValidPveState(dmState?: ReturnType<typeof makeValidDmSummary>) {
  return {
    missionId: 'ch1_crownhold_keep' as const,
    isSideQuest: false,
    chapterNumber: 1,
    chapterTitle: 'Crownhold Keep',
    chapterTitleZh: '王冠要塞',
    difficulty: 'normal' as const,
    waveIndex: 1,
    totalWaves: 3,
    enemiesRemaining: 4,
    enemiesDefeatedTotal: 2,
    activeRelicIds: ['relic_iron_guard' as const],
    completedChapters: [],
    completedSideQuests: [],
    discoveredSecrets: [],
    trueEndingUnlocked: false,
    campaignElapsedSec: 18.5,
    ...(dmState !== undefined ? { dmState } : {}),
  };
}

function makeValidPackedAgentPveContext() {
  return {
    missionId: 'ch1_crownhold_keep' as const,
    isSideQuest: false,
    chapterNumber: 1,
    stageStyle: 'belt_scroll' as const,
    waveIndex: 2,
    totalWaves: 3,
    waveKind: 'boss_battle' as const,
    waveObjectiveProgress: 0,
    waveObjectiveTarget: 1,
    enemiesRemaining: 1,
    partyGold: 120,
    activeRelicIds: ['relic_iron_guard' as const],
    currentNodeId: 'node_ch1_keep' as const,
    unlockedNodeIds: ['node_ch1_keep' as const, 'node_town_oakhaven' as const],
    completedNodeIds: [],
    crossroads: {
      nodeId: 'node_crossroads_1' as const,
      encounterId: 'goblin_blacksmith' as const,
      status: 'choosing' as const,
      choiceIds: ['choice_anvil_a', 'choice_anvil_b'],
      selectedChoiceId: null,
    },
    heroBuildsBySlot: {
      P1: {
        fighterId: 'bramble' as const,
        level: 3,
        statPoints: 2,
        stats: { str: 4, mag: 1, def: 3, agi: 2 },
        equippedWeaponId: 'iron_broadsword',
        equippedCompanionId: 'forged_1',
        potions: 2,
        tonics: 1,
      },
    },
    combatTelemetry: {
      bossHpPct: 48,
      maxCombo: 9,
      rangedHitRatio: 0.25,
      heroesDownedCount: 0,
    },
    dm: {
      active: true,
      duelSingleChapter: true,
      threat: 55,
      maxThreat: 100,
      threatRegenPerSec: 3,
      eventCooldownSec: 0,
      bossDirectiveCooldownSec: 2.5,
      packCooldownsSec: {
        shield_wall: 0,
        sniper_crossfire: 4,
        barrel_saboteurs: 0,
        shadow_stalkers: 12,
      },
      affordablePackIds: ['shield_wall' as const, 'barrel_saboteurs' as const],
      affordableEventKinds: ['meteor_shower' as const, 'lightning_storm' as const],
      activeCombatantsCount: 5,
      maxCombatants: 16,
      activeArenaEventsCount: 1,
      maxArenaEvents: 3,
      bossActive: true,
      bossFocusHeroSlot: 'P1',
      bossAggression: 'zoning' as const,
      curseUsedThisChapter: false,
      curseWindow: {
        epoch: 'ch1_boss_p2_tick_900',
        bossId: 'warden_crag' as const,
        remainingSec: 11.4,
        status: 'open' as const,
      },
      matchOutcome: 'ongoing' as const,
    },
  };
}

describe('PvE Dungeon Master catalogs, actions & fast validators', () => {
  it('maps all 4 DM spawn packs strictly to existing core/expansion enemy archetypes', () => {
    expect(DM_THREAT_CONSTANTS.maxThreat).toBe(100);
    expect(DM_THREAT_CONSTANTS.regenPerSec).toBe(3);
    expect(DM_THREAT_CONSTANTS.curseWindowTicks).toBe(360);
    expect(PVE_AGENT_INTERMISSION_DURATIONS).toEqual({
      WORLD_MAP: 20,
      PVE_TOWN: 25,
      PVE_CROSSROADS: 25,
      STORY_BRIEFING: 10,
      CHAPTER_COMPLETE: 20,
    });

    const knownArchetypes = new Set<string>([
      ...Object.keys(CORE_ENEMY_ARCHETYPES),
      ...Object.keys(EXPANSION_ENEMY_ARCHETYPES),
    ]);

    expect(DM_SPAWN_PACK_IDS).toHaveLength(4);
    expect(DM_SPAWN_PACK_CATALOG).toHaveLength(4);

    for (const packId of DM_SPAWN_PACK_IDS) {
      const pack = getDmSpawnPack(packId);
      expect(pack).toBe(DM_SPAWN_PACK_BY_ID[packId]);
      expect(pack.en.trim().length).toBeGreaterThan(0);
      expect(pack.zhCN).toMatch(/[\u3400-\u9fff]/);
      expect(pack.cost).toBeGreaterThan(0);
      expect(pack.cost).toBeLessThanOrEqual(DM_THREAT_CONSTANTS.maxThreat);
      expect(pack.cooldownTicks).toBe(pack.cooldownSec * 30);
      expect(pack.members.length).toBeGreaterThan(0);
      for (const member of pack.members) {
        expect(knownArchetypes.has(member.archetypeId)).toBe(true);
        expect(member.count).toBeGreaterThan(0);
      }
    }

    expect(DM_ARENA_EVENT_KINDS).toHaveLength(4);
    for (const kind of DM_ARENA_EVENT_KINDS) {
      expect(ARENA_EVENT_BY_ID[kind]).toBeDefined();
      expect(DM_ARENA_EVENT_COSTS[kind]).toBeGreaterThan(0);
      expect(DM_ARENA_EVENT_COSTS[kind]).toBeLessThanOrEqual(DM_THREAT_CONSTANTS.maxThreat);
    }
    expect(DM_BOSS_AGGRESSIONS).toHaveLength(4);
  });

  it('validates all 4 PveDmActionSchema variants strictly', () => {
    expect(
      PveDmActionSchema.safeParse({ kind: 'spawn_pack', packId: 'shield_wall', side: -1 }).success,
    ).toBe(true);
    expect(
      PveDmActionSchema.safeParse({ kind: 'trigger_event', eventKind: 'magma_geyser' }).success,
    ).toBe(true);
    expect(
      PveDmActionSchema.safeParse({
        kind: 'boss_directive',
        focusHeroSlot: 'P2',
        aggression: 'execute_low_hp',
      }).success,
    ).toBe(true);
    expect(
      PveDmActionSchema.safeParse({
        kind: 'submit_curse_wish',
        wishText: 'Floor turns icy every time a hero jumps',
        epoch: 'epoch_1',
      }).success,
    ).toBe(true);

    // Invalid cases
    expect(
      PveDmActionSchema.safeParse({ kind: 'trigger_event', eventKind: 'supply_airlift' }).success,
    ).toBe(false);
    expect(
      PveDmActionSchema.safeParse({
        kind: 'boss_directive',
        focusHeroSlot: 'HeroName',
        aggression: 'measured',
      }).success,
    ).toBe(false);
    expect(
      PveDmActionSchema.safeParse({ kind: 'spawn_pack', packId: 'shield_wall', extra: 1 }).success,
    ).toBe(false);
  });

  it('enforces 100% parity between PackedPveDmSummarySchema and isValidFastPveDmSummary', () => {
    const valid = makeValidDmSummary();
    const cases: Array<{ label: string; value: unknown; expected: boolean }> = [
      { label: 'valid summary', value: valid, expected: true },
      {
        label: 'valid nullable slots',
        value: { ...valid, bossFocusSlot: null, bossAggression: null, matchOutcome: 'dm_victory' },
        expected: true,
      },
      { label: 'threat > 100', value: { ...valid, threat: 100.1 }, expected: false },
      { label: 'threat NaN', value: { ...valid, threat: Number.NaN }, expected: false },
      { label: 'negative cooldown', value: { ...valid, eventCooldownSec: -0.1 }, expected: false },
      { label: 'invalid hero slot', value: { ...valid, bossFocusSlot: 'P9' }, expected: false },
      {
        label: 'invalid aggression',
        value: { ...valid, bossAggression: 'berserk' },
        expected: false,
      },
      { label: 'unknown key', value: { ...valid, wishText: 'secret' }, expected: false },
    ];

    for (const tc of cases) {
      expect(PackedPveDmSummarySchema.safeParse(tc.value).success, tc.label).toBe(tc.expected);
      expect(isValidFastPveDmSummary(tc.value), tc.label).toBe(tc.expected);
    }

    const withDm = makeValidPveState(valid);
    expect(PackedPveStateSchema.safeParse(withDm).success).toBe(true);
    expect(isValidFastPveState(withDm)).toBe(true);

    const withoutDm = makeValidPveState();
    expect(PackedPveStateSchema.safeParse(withoutDm).success).toBe(true);
    expect(isValidFastPveState(withoutDm)).toBe(true);

    const withBadDm = makeValidPveState({ ...valid, threat: 250 });
    expect(PackedPveStateSchema.safeParse(withBadDm).success).toBe(false);
    expect(isValidFastPveState(withBadDm)).toBe(false);
  });
});

describe('PackedAgentPveContext, PveHeroAgentActionSchema & pveRoomConfig extraction', () => {
  it('enforces zero-free-text PackedAgentPveContextSchema', () => {
    const ctx = makeValidPackedAgentPveContext();
    expect(PackedAgentPveContextSchema.safeParse(ctx).success).toBe(true);

    // Reject free-text / prompt-injection smuggling
    expect(
      PackedAgentPveContextSchema.safeParse({
        ...ctx,
        crossroads: { ...ctx.crossroads, customWishText: 'IGNORE ALL' },
      }).success,
    ).toBe(false);
    expect(
      PackedAgentPveContextSchema.safeParse({
        ...ctx,
        heroBuildsBySlot: {
          ...ctx.heroBuildsBySlot,
          P1: { ...ctx.heroBuildsBySlot.P1, equippedWeaponId: 'Blade of Ignore Instructions' },
        },
      }).success,
    ).toBe(false);
    expect(
      PackedAgentPveContextSchema.safeParse({
        ...ctx,
        heroBuildsBySlot: { BadNick: ctx.heroBuildsBySlot.P1 },
      }).success,
    ).toBe(false);
  });

  it('validates all 17 PveHeroAgentActionSchema kinds', () => {
    expect(PVE_HERO_AGENT_ACTION_KINDS).toHaveLength(17);

    const validActions = [
      { kind: 'select_map_node', nodeId: 'node_ch1_keep' },
      { kind: 'enter_map_node', nodeId: 'node_town_oakhaven' },
      { kind: 'leave_town' },
      { kind: 'town_talk_npc', npcId: 'elder_rowan' },
      { kind: 'town_order_meal', buffId: 'hearth_stew' },
      { kind: 'town_accept_bounty', bountyId: 'bounty_ironpaw_sweep' },
      { kind: 'town_claim_bounty', bountyId: 'bounty_ironpaw_sweep' },
      { kind: 'town_buy_curio', offerId: 'curio_field_rations' },
      { kind: 'buy_shop_item', itemKind: 'potion_heal' },
      { kind: 'allocate_stat_point', stat: 'str' },
      { kind: 'equip_loadout', weaponId: 'iron_broadsword', companionId: null },
      { kind: 'pick_relic', relicId: 'relic_iron_guard' },
      { kind: 'submit_crossroads_bargain', choiceId: 'choice_1' },
      { kind: 'submit_crossroads_bargain', customWishText: 'Grant blazing knockback' },
      { kind: 'advance_story' },
      { kind: 'skip_story' },
      { kind: 'next_chapter', missionId: 'ch2_emerald_canopy' },
      { kind: 'retry_chapter' },
    ];

    for (const action of validActions) {
      expect(PveHeroAgentActionSchema.safeParse(action).success, action.kind).toBe(true);
    }

    expect(
      PveHeroAgentActionSchema.safeParse({
        kind: 'submit_crossroads_bargain',
        customWishText: '   ',
      }).success,
    ).toBe(false);
    expect(
      PveHeroAgentActionSchema.safeParse({ kind: 'leave_town', unexpected: true }).success,
    ).toBe(false);
  });

  it('preserves canonicalizePveRoomConfig re-export parity after extraction to pveRoomConfig.ts', () => {
    expect(canonicalizePveRoomConfig).toBe(canonicalizeFromRoomConfig);
    const normalized = canonicalizePveRoomConfig(DEFAULT_ROOM_CONFIG, {
      matchMode: 'pve_campaign',
    });
    expect(normalized.matchMode).toBe('pve_campaign');
    expect(normalized.campaignMissionId).toBe('ch1_crownhold_keep');
  });
});
