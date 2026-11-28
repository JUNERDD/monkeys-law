import {
  ALL_TOWN_NPC_IDS,
  ENEMY_ARCHETYPE_IDS,
  FIGHTER_IDS,
  LOCAL_TOWN_RESIDENT_IDS,
  PVE_CROSSROADS_ENCOUNTERS,
  PVE_NPC_IDS,
  StoryDialogueLineSchema,
  createInitialEpochState,
  type ConservedEpochState,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  ALLOWED_PORTRAIT_ID_SET,
  BOSS_BANTER_JSON_SCHEMA,
  BOSS_BANTER_TEMPLATES,
  BOSS_BANTER_TEXT_MAX_LEN,
  BOSS_BANTER_TONES,
  BOSS_FALLBACK_MUTATORS,
  GeminiFlashAdapter,
  ProviderRequestError,
  STORY_BRIEFING_SYSTEM_PROMPT,
  generateBossBanter,
  generateCrossroadsBargain,
  generateOracleProphecy,
  generateStoryBriefing,
  getFallbackBossBanter,
  getFallbackCrossroadsBargain,
  getFallbackOracleProphecy,
  getFallbackStoryBriefing,
  getStoryBriefingSystemPrompt,
  getVisibleCrossroadsChoices,
  runStaticGate,
  selectBossFallbackMutator,
  verifyCompiledModCandidate,
  verifyProviderConnection,
  type LlmProviderAdapter,
} from '../index.js';
import { parseStoryBriefingLines } from '../storyDirector.js';

const SIX_NEW_BOSSES = [
  'brigand_weld',
  'mirage_siren',
  'dune_sultan',
  'arch_auditor',
  'justiciar_vow',
  'censor_vellum',
] as const;

describe('M0 F1 & F4 — Portrait Allowlist & Cycle-Aware Counts', () => {
  it('allows all 6 PVE_NPC_IDS, 6 LOCAL_TOWN_RESIDENT_IDS, 10 FIGHTER_IDS, 31 ENEMY_ARCHETYPE_IDS, referee, and oracle', () => {
    expect(ALLOWED_PORTRAIT_ID_SET.has('referee')).toBe(true);
    expect(ALLOWED_PORTRAIT_ID_SET.has('oracle')).toBe(true);
    for (const id of PVE_NPC_IDS) {
      expect(ALLOWED_PORTRAIT_ID_SET.has(id)).toBe(true);
    }
    for (const id of LOCAL_TOWN_RESIDENT_IDS) {
      expect(ALLOWED_PORTRAIT_ID_SET.has(id)).toBe(true);
    }
    for (const id of ALL_TOWN_NPC_IDS) {
      expect(ALLOWED_PORTRAIT_ID_SET.has(id)).toBe(true);
    }
    for (const id of FIGHTER_IDS) {
      expect(ALLOWED_PORTRAIT_ID_SET.has(id)).toBe(true);
    }
    for (const id of ENEMY_ARCHETYPE_IDS) {
      expect(ALLOWED_PORTRAIT_ID_SET.has(id)).toBe(true);
    }

    const parsed = parseStoryBriefingLines(
      JSON.stringify({
        lines: [
          {
            speaker: 'Elder Rowan',
            speakerZh: '罗文长老',
            portraitId: 'elder_rowan',
            text: 'The forged wax seal is peeling away.',
            textZh: '伪造的红蜡封条正在剥落。',
          },
          {
            speaker: 'Vespera',
            speakerZh: '星灯墨徒·薇丝帕',
            portraitId: 'npc_cloister_vesper',
            text: 'Hold fast to the ledger of six realms.',
            textZh: '守住六大界域的总册。',
          },
        ],
      }),
      [],
    );
    expect(parsed).not.toBeNull();
    expect(parsed![0]!.portraitId).toBe('elder_rowan');
    expect(parsed![1]!.portraitId).toBe('npc_cloister_vesper');
  });

  it('eliminates stale chapter/kingdom counts across prompts and offline templates', () => {
    expect(STORY_BRIEFING_SYSTEM_PROMPT).not.toContain('12 chaotic');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('16');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('6 parallel realms');
    expect(getStoryBriefingSystemPrompt('convergence_act5')).toContain('20-chapter');

    for (const tpl of BOSS_BANTER_TEMPLATES) {
      expect(tpl.text).not.toContain('Twelve stages');
      expect(tpl.text).not.toContain('four kingdoms');
      expect(tpl.textZh).not.toContain('十二关');
      expect(tpl.textZh).not.toContain('四国');
    }
  });
});

describe('Two-Cycle Story, Oracle, Socratic Banter & 3-Choice Paradox Crossroads Directors', () => {
  it('switches Story Director prompts and fallbacks across chronicle_1, chronicle_2 (INV-3), and convergence_act5', async () => {
    const c2Prompt = getStoryBriefingSystemPrompt('chronicle_2');
    expect(c2Prompt).toContain('INV-3');
    expect(c2Prompt).toContain('masked wayfarers');

    const c2Lines = getFallbackStoryBriefing({
      missionId: 'ch1_crownhold_keep',
      difficulty: 'hard',
      squadNames: ['UniqueRealName'],
      squadFighters: ['aubergoliath'],
      cycle: 'chronicle_2',
    });
    expect(c2Lines.length).toBeGreaterThanOrEqual(2);
    for (const line of c2Lines) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }

    let capturedSystem = '';
    let capturedUser = '';
    const mockProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson(req) {
        capturedSystem = req.systemPrompt;
        capturedUser = req.userPrompt;
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            lines: [
              {
                speaker: 'Guardian Null',
                speakerZh: '守护者·努尔',
                portraitId: 'archon_null',
                text: 'Six seals ignite across all 20 chapters of the Unwritten Dawn.',
                textZh: '六枚主权真印在二十章的无字黎明中齐鸣点燃。',
              },
              {
                speaker: 'High Censor Vellum',
                speakerZh: '无字僭主·维勒姆',
                portraitId: 'censor_vellum',
                text: 'Wipe the page blank and nobody bleeds.',
                textZh: '把书页抹白，就没人再流血。',
              },
            ],
          }),
        };
      },
    };

    const act5Res = await generateStoryBriefing(
      {
        missionId: 'ch20_unwritten_dawn',
        difficulty: 'nightmare',
        squadNames: ['Alice'],
        squadFighters: ['vesper_playable'],
        cycle: 'convergence_act5',
      },
      { provider: mockProvider },
    );
    expect(act5Res.source).toBe('gemini');
    expect(capturedSystem).toContain('Dawn of the Unwritten Clause');
    expect(capturedUser).toContain('"totalChapters":20');
    expect(act5Res.lines[1]!.portraitId).toBe('censor_vellum');
  });

  it('supports all 5 BossBanterTone values, all 6 new bosses, and Socratic Cycle-2 debate templates <= 96 chars', async () => {
    expect(BOSS_BANTER_TONES).toEqual(['taunt', 'panic', 'chronicler', 'paradox', 'awakening']);
    expect(
      (BOSS_BANTER_JSON_SCHEMA['properties'] as { tone: { enum: string[] } }).tone.enum,
    ).toEqual(['taunt', 'panic', 'chronicler', 'paradox', 'awakening']);

    for (const tpl of BOSS_BANTER_TEMPLATES) {
      expect(tpl.text.length, tpl.id).toBeGreaterThanOrEqual(4);
      expect(tpl.text.length, tpl.id).toBeLessThanOrEqual(BOSS_BANTER_TEXT_MAX_LEN);
      expect(tpl.textZh.length, tpl.id).toBeGreaterThanOrEqual(4);
      expect(tpl.textZh.length, tpl.id).toBeLessThanOrEqual(BOSS_BANTER_TEXT_MAX_LEN);
    }

    for (const bossId of SIX_NEW_BOSSES) {
      const c1 = getFallbackBossBanter({
        missionId: 'ch1_crownhold_keep',
        bossId,
        bossName: bossId,
        trigger: 'intro',
        bossHpPct: 100,
        cycle: 'chronicle_1',
      });
      expect(c1.text.length).toBeLessThanOrEqual(96);
      expect(c1.textZh.length).toBeLessThanOrEqual(96);

      const c2Paradox = getFallbackBossBanter({
        missionId: 'ch1_crownhold_keep',
        bossId,
        bossName: bossId,
        trigger: bossId === 'censor_vellum' ? 'intro' : 'enrage',
        bossHpPct: 50,
        cycle: 'chronicle_2',
      });
      expect(c2Paradox.tone).toBe('paradox');

      const c2Awaken = getFallbackBossBanter({
        missionId: 'ch1_crownhold_keep',
        bossId,
        bossName: bossId,
        trigger: 'high_combo',
        bossHpPct: 45,
        cycle: 'chronicle_2',
      });
      expect(c2Awaken.tone).toBe('awakening');
    }

    let seenUserPrompt = '';
    const provider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson(req) {
        seenUserPrompt = req.userPrompt;
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            text: 'Twenty ticks of breath is still a life—who licensed your reset?',
            textZh: '二十帧的呼吸也是生命——是谁授权你们按下重置键的？',
            tone: 'paradox',
          }),
        };
      },
    };
    const live = await generateBossBanter(
      {
        missionId: 'ch6_neon_arcade',
        bossId: 'glitch_nine',
        bossName: 'Glitch Nine',
        trigger: 'enrage',
        bossHpPct: 50,
        squadNames: ['SecretHeroName'],
        cycle: 'chronicle_2',
      },
      { provider },
    );
    expect(live.source).toBe('gemini');
    expect(live.tone).toBe('paradox');
    // Temporal Veil INV-3: squadNames omitted from Chronicle II boss banter context
    expect(seenUserPrompt).not.toContain('SecretHeroName');
  });

  it('provides static-gate-clean fallback counter-rule cards for all 6 new bosses', () => {
    for (const bossId of SIX_NEW_BOSSES) {
      const card = selectBossFallbackMutator(bossId, 'lore_seed');
      expect(card.bossAffinities).toContain(bossId);
      expect(runStaticGate(card.code).ok).toBe(true);
    }
    expect(BOSS_FALLBACK_MUTATORS.length).toBe(22);
  });

  it('gates 3rd Paradox Insight Crossroads choice behind Chronicle II & requiresCycle2Insight', async () => {
    const encounter = PVE_CROSSROADS_ENCOUNTERS[0]!;
    const paradoxChoice = encounter.choices[2]!;
    expect(paradoxChoice.tone).toBe('paradox_insight');

    // Cycle 1 exposes only the 2 standard choices
    const c1Choices = getVisibleCrossroadsChoices(encounter.id, createInitialEpochState());
    expect(c1Choices).toHaveLength(2);

    // Cycle 2 without required flag still hides the 3rd choice if requiresCycle2Insight is set
    const c2NoFlag: ConservedEpochState = {
      ...createInitialEpochState(),
      cycle: 'chronicle_2',
      rewindCount: 1,
      blindSpotFlags: [],
    };
    if (paradoxChoice.requiresCycle2Insight) {
      expect(getVisibleCrossroadsChoices(encounter.id, c2NoFlag)).toHaveLength(2);
    }

    // Cycle 2 with required flag unlocks the 3rd paradox_insight choice
    const c2Unlocked: ConservedEpochState = {
      ...c2NoFlag,
      blindSpotFlags: paradoxChoice.requiresCycle2Insight
        ? [paradoxChoice.requiresCycle2Insight]
        : [],
    };
    const c2Choices = getVisibleCrossroadsChoices(encounter.id, c2Unlocked);
    expect(c2Choices).toHaveLength(3);

    const res = getFallbackCrossroadsBargain({
      nodeId: 'node_cr_1',
      encounterId: encounter.id,
      choiceId: paradoxChoice.id,
      difficulty: 'hard',
      partyGold: 200,
      squadNames: ['Alice'],
      squadFighters: ['bramble'],
      epochState: c2Unlocked,
    });
    expect(res.choiceTone).toBe('paradox_insight');
    if (paradoxChoice.grantsSealId) {
      expect(res.grantsSealId).toBe(paradoxChoice.grantsSealId);
    }

    // Attempting to select the paradox choice in Cycle 1 does not grant seals
    const c1Attempt = await generateCrossroadsBargain({
      nodeId: 'node_cr_1',
      encounterId: encounter.id,
      choiceId: paradoxChoice.id,
      difficulty: 'normal',
      partyGold: 200,
      squadNames: ['Alice'],
      squadFighters: ['bramble'],
      epochState: createInitialEpochState(),
    });
    expect(c1Attempt.grantsSealId).toBeUndefined();
    expect(c1Attempt.choiceTone).toBeUndefined();
  });

  it('honors oracleRememberedHeroIds across Epochal Rewinds in Oracle Director', async () => {
    const epochState: ConservedEpochState = {
      ...createInitialEpochState(),
      cycle: 'chronicle_2',
      rewindCount: 1,
      oracleRememberedHeroIds: ['bramble', 'vesper_playable'],
      plantedSeals: ['seal_crownlands_quarantine', 'seal_highpeaks_bridge_oath'],
    };

    const offline = getFallbackOracleProphecy({
      missionId: 'ch4_frostpeak_glacier',
      difficulty: 'hard',
      squadNames: ['Mina'],
      squadFighters: ['bramble'],
      epochState,
      seed: 99,
    });
    expect(offline.source).toBe('fallback');
    expect(offline.text).toContain('Mina');
    expect(offline.text).toContain('2/6');
    expect(offline.text).toContain('Bramble');

    let seenPrompt = '';
    const provider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson(req) {
        seenPrompt = req.userPrompt;
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            title: 'Beyond the Veil',
            titleZh: '越纱之铭',
            text: 'Mina, the Oracle remembers Bramble and Vespera across every rewind.',
            textZh: 'Mina，神谕碑跨越回溯依然铭记莓刃骑士与薇丝帕的真名。',
          }),
        };
      },
    };
    const live = await generateOracleProphecy(
      {
        missionId: 'ch4_frostpeak_glacier',
        difficulty: 'hard',
        squadNames: ['Mina'],
        squadFighters: ['bramble'],
        epochState,
      },
      { provider },
    );
    expect(live.source).toBe('gemini');
    expect(seenPrompt).toContain('vesper_playable');
    expect(seenPrompt).toContain('seal_crownlands_quarantine');
  });

  it('verifies PvE dry-runs across new challenger fighters, new enemies, six_bridges, and walkable_town', async () => {
    const sampleMod = {
      title: 'Six-Bridge Starlight Boost',
      titleZh: '六界星桥星光强化',
      monkeyPawNote: 'Boosts heroes across six bridges and drops celebratory loot!',
      monkeyPawNoteZh: '在六界星桥上加速英雄并掉落庆典补给！',
      category: 'power',
      iconEmoji: '🌉',
      fairnessMode: 'symmetric',
      code: [
        'exports.onRoundStart = function (world, api) {',
        "  api.setTeamMod('heroes', 'speedMult', 1.2, 15);",
        "  api.spawnLoot('gold_coin', 0, 150);",
        "  api.announce('Bridge surge!', 'hype', '星桥加速！');",
        '};',
      ].join('\n'),
    };

    const sixBridgesRes = await verifyCompiledModCandidate(sampleMod, {
      mode: 'pve',
      missionId: 'ch18_six_realm_bridge',
      bossId: 'censor_vellum',
      bossPhase: 3,
      fighterIds: ['vesper_playable', 'aeris_playable'],
      enemyArchetypeIds: ['chancellery_bailiff', 'sky_relay_interceptor'],
      stageStyle: 'belt_scroll',
    });
    expect(sixBridgesRes.ok, JSON.stringify(sixBridgesRes)).toBe(true);

    const townRes = await verifyCompiledModCandidate(sampleMod, {
      mode: 'pve',
      missionId: 'ch1_crownhold_keep',
      bossId: 'brigand_weld',
      fighterIds: ['solenne_playable', 'glitch_playable'],
      enemyArchetypeIds: ['foundry_riveter', 'pixel_drone'],
      stageStyle: 'walkable_town',
      townId: 'town_starlight_cloister',
    });
    expect(townRes.ok, JSON.stringify(townRes)).toBe(true);
  }, 20_000);

  it('rejects deprecated Gemini 2.5/2.0/1.5 models in GeminiFlashAdapter and verifyProviderConnection', async () => {
    for (const legacyModel of ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-pro']) {
      expect(
        () =>
          new GeminiFlashAdapter({
            apiKey: 'AIzaSyDeprecatedModelRejection123',
            model: legacyModel,
          }),
      ).toThrowError(ProviderRequestError);

      let fetchCalled = false;
      const verifyRes = await verifyProviderConnection({
        provider: 'gemini',
        apiKey: 'AIzaSyDeprecatedModelRejection123',
        model: legacyModel,
        fetchImpl: async () => {
          fetchCalled = true;
          throw new Error('should not fetch deprecated model');
        },
      });
      expect(verifyRes.ok).toBe(false);
      expect(verifyRes.errorCode).toBe('INVALID_CONFIG');
      expect(verifyRes.message).toContain('gemini-4-hydrogen');
      expect(fetchCalled).toBe(false);
    }
  });
});
