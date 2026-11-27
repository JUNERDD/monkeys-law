import {
  ForgedPveGearSchema,
  PVE_CROSSROADS_ENCOUNTERS,
  PackedCrossroadsResolutionSchema,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  BOSS_BANTER_JSON_SCHEMA,
  BOSS_BANTER_TEMPLATES,
  CROSSROADS_BARGAIN_JSON_SCHEMA,
  DEFAULT_GEMINI_MODEL,
  GEMINI_APEX_FORGE_MODEL,
  GEMINI_BANTER_MODEL,
  GeminiInteractionsAdapter,
  compileBossMutator,
  compileWish,
  generateBossBanter,
  generateCrossroadsBargain,
  generateStoryBriefing,
  getFallbackBossBanter,
  getFallbackCrossroadsBargain,
  inferBossCounterStyle,
  resolveGeminiTaskModel,
  verifyCompiledModCandidate,
  type LlmProviderAdapter,
  type TransportFetchFn,
} from '../index.js';

function makeGeminiResponse(payloadObj: unknown): Response {
  return new Response(
    JSON.stringify({
      id: 'int_chronicler_test',
      status: 'completed',
      steps: [
        {
          type: 'model_output',
          content: [{ type: 'text', text: JSON.stringify(payloadObj) }],
        },
      ],
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

describe('Gemini 4 Task-Tier Routing & PvE Dry-Run Harness', () => {
  it('routes default gemini-4-hydrogen across banter/narrative/forge/apex_forge while preserving custom pins', async () => {
    expect(resolveGeminiTaskModel(DEFAULT_GEMINI_MODEL, 'banter')).toBe(GEMINI_BANTER_MODEL);
    expect(resolveGeminiTaskModel(DEFAULT_GEMINI_MODEL, 'narrative')).toBe(DEFAULT_GEMINI_MODEL);
    expect(resolveGeminiTaskModel(DEFAULT_GEMINI_MODEL, 'forge')).toBe(DEFAULT_GEMINI_MODEL);
    expect(resolveGeminiTaskModel(DEFAULT_GEMINI_MODEL, 'apex_forge')).toBe(
      GEMINI_APEX_FORGE_MODEL,
    );
    expect(resolveGeminiTaskModel('gemini-4-argon', 'banter')).toBe('gemini-4-argon');
    expect(resolveGeminiTaskModel('gemini-4-argon', 'apex_forge')).toBe('gemini-4-argon');

    const sentPayloads: Array<{ model?: string; thinkingLevel?: string }> = [];
    const mockFetch: TransportFetchFn = async (_url, init) => {
      const body = JSON.parse(String(init.body ?? '{}')) as {
        model?: string;
        generation_config?: { thinking_level?: string };
      };
      sentPayloads.push({
        model: body.model,
        thinkingLevel: body.generation_config?.thinking_level,
      });
      return makeGeminiResponse({ ok: true }) as never;
    };

    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyTaskTierRoutingKey123456',
      model: DEFAULT_GEMINI_MODEL,
      fetchImpl: mockFetch,
    });

    await adapter.generateJson({
      systemPrompt: 's',
      userPrompt: 'u',
      timeoutMs: 1500,
      taskTier: 'banter',
    });
    await adapter.generateJson({
      systemPrompt: 's',
      userPrompt: 'u',
      timeoutMs: 2500,
      taskTier: 'narrative',
    });
    await adapter.generateJson({
      systemPrompt: 's',
      userPrompt: 'u',
      timeoutMs: 3500,
      taskTier: 'apex_forge',
    });

    expect(sentPayloads).toEqual([
      { model: 'gemini-3.5-flash-lite', thinkingLevel: 'minimal' },
      { model: 'gemini-4-hydrogen', thinkingLevel: 'low' },
      { model: 'gemini-4-neon', thinkingLevel: 'low' },
    ]);
  });

  it('escalates Attempt 2 self-heal and Nightmare boss enrage to apex_forge', async () => {
    const seenTiers: Array<string | undefined> = [];
    const mockProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      async generateJson(req) {
        seenTiers.push(req.taskTier);
        if (seenTiers.length === 1) {
          return { httpStatus: 200, rawText: JSON.stringify({ title: 'Bad' }) };
        }
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            title: 'Healed PvE Twist',
            titleZh: '修复后的变异',
            monkeyPawNote: 'Heroes sprint faster while golden drumsticks drop onto the road!',
            monkeyPawNoteZh: '英雄疾奔加速，金色烤鸡腿不断掉落在战道上！',
            category: 'chaos',
            iconEmoji: '🍗',
            fairnessMode: 'symmetric',
            code: [
              'exports.onRoundStart = function (world, api) {',
              "  api.setTeamMod('heroes', 'speedMult', 1.25, 15);",
              "  api.spawnLoot('food_drumstick', 0, 160);",
              "  api.announce('Drumstick rush!', 'hype', '烤鸡狂潮！');",
              '};',
            ].join('\n'),
          }),
        };
      },
    };

    const wishRes = await compileWish({
      wishText: 'speedy drumsticks',
      wisherId: 'p1',
      wishEpoch: 'm1:1',
      provider: mockProvider,
    });
    expect(wishRes.status).toBe('healed');
    expect(seenTiers).toEqual(['forge', 'apex_forge']);

    const bossTiers: Array<string | undefined> = [];
    const nightmareProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      async generateJson(req) {
        bossTiers.push(req.taskTier);
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            title: 'Nightmare Paw Decree',
            titleZh: '噩梦猴爪法令',
            monkeyPawNote: 'Enemies bulk up while heroes score a Titan Tonic counterplay!',
            monkeyPawNoteZh: '敌军全面狂暴，英雄获得巨神狂暴饮反击！',
            category: 'chaos',
            iconEmoji: '🔥',
            fairnessMode: 'monkey_paw_twist',
            code: [
              'exports.onRoundStart = function (world, api) {',
              '  var hp = world.pve && world.pve.bossHpPct !== null ? world.pve.bossHpPct : 50;',
              "  api.setTeamMod('enemies', 'scale', hp < 80 ? 1.3 : 1.15, 20);",
              "  api.spawnLoot('titan_tonic', 0, 150);",
              "  api.announce('Nightmare surge!', 'warning', '噩梦狂潮降临！');",
              '};',
            ].join('\n'),
          }),
        };
      },
    };

    const bossRes = await compileBossMutator({
      epoch: 'm1:bossmut:ch1_crownhold_keep:w4:1',
      missionId: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      bossName: 'Warden Crag',
      chapterTitle: 'Siege of Crownhold Keep',
      difficulty: 'nightmare',
      mapId: 'crownhold_keep',
      provider: nightmareProvider,
    });
    expect(bossRes.status).toBe('compiled');
    expect(bossTiers).toEqual(['apex_forge']);
  });

  it('verifies PvE mods reading world.pve and calling api.setTeamMod / api.spawnLoot in mode: pve dry-run', async () => {
    const res = await verifyCompiledModCandidate(
      {
        title: 'PvE Team Loot Check',
        titleZh: 'PvE 团队战利品测试',
        monkeyPawNote: 'Reads world.pve boss phase, buffs heroes, and drops golden loot!',
        monkeyPawNoteZh: '读取首领阶段、强化英雄并掉落王国战利品！',
        category: 'power',
        iconEmoji: '🐾',
        fairnessMode: 'symmetric',
        code: [
          'exports.onRoundStart = function (world, api, store) {',
          '  if (!world.pve || !world.pve.bossId) { throw new Error("missing world.pve"); }',
          '  store.hasEnemies = world.players.some(function (p) { return p.team === "enemies"; });',
          '  if (!store.hasEnemies) { throw new Error("missing enemy team"); }',
          "  api.setTeamMod('heroes', 'speedMult', 1.25, 12);",
          "  api.setTeamMod('enemies', 'gravityMult', 1.2, 12);",
          "  api.spawnLoot('food_drumstick', 0, 160);",
          "  api.spawnLoot('gold_coin', 120, 160, -18);",
          "  api.announce('Chronicler loot drop!', 'hype', '编年史官掉落补给！');",
          '};',
        ].join('\n'),
      },
      { mode: 'pve', missionId: 'ch1_crownhold_keep', bossId: 'warden_crag', bossPhase: 2 },
    );

    expect(res.ok, JSON.stringify(res)).toBe(true);
    if (res.ok) {
      expect(res.metrics.observedEffects).toBeGreaterThanOrEqual(4);
      expect(res.metrics.totalPlayers).toBe(5);
    }
  });
});

describe('Cursed Paw Chronicler Story, Crossroads Bargain Director & Boss Banter Director', () => {
  it('passes chronicleSummary and taskTier: narrative into storyDirector prompts', async () => {
    let seenUserPrompt = '';
    let seenTier: string | undefined;
    const provider: LlmProviderAdapter = {
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      async generateJson(req) {
        seenUserPrompt = req.userPrompt;
        seenTier = req.taskTier;
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            lines: [
              {
                speaker: 'Cursed Paw Chronicler',
                speakerZh: '诅咒猴爪编年史官',
                portraitId: 'referee',
                text: 'After Alice hoarded every roast chicken in Act 1, Warden Crag wants a word!',
                textZh: '自从 Alice 在第一幕抢光全部烤鸡，典狱长克拉格决定找你们算账！',
              },
              {
                speaker: 'Warden Crag',
                speakerZh: '岩壁典狱长·克拉格',
                portraitId: 'warden_crag',
                text: 'Hand over the drumsticks!',
                textZh: '把烤鸡腿交出来！',
              },
            ],
          }),
        };
      },
    };

    const out = await generateStoryBriefing(
      {
        missionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        squadNames: ['Alice', 'Bob'],
        squadFighters: ['bramble', 'voltbean'],
        chronicleSummary: 'Alice hogged 5 drumsticks; Bob fell off twice.',
      },
      { provider },
    );

    expect(out.source).toBe('gemini');
    expect(seenTier).toBe('narrative');
    expect(seenUserPrompt).toContain('Alice hogged 5 drumsticks');
    expect(out.lines[0]!.speaker).toBe('Cursed Paw Chronicler');
  });

  it('resolves Crossroads bargains offline for all 12 encounters and clamps live AI forgedGear + compiles optional stage mutator', async () => {
    for (const encounter of PVE_CROSSROADS_ENCOUNTERS) {
      const presetRes = getFallbackCrossroadsBargain({
        nodeId: 'node_crossroads_1',
        encounterId: encounter.id,
        choiceId: encounter.choices[0].id,
        difficulty: 'normal',
        partyGold: 100,
        squadNames: ['Alice'],
        squadFighters: ['bramble'],
      });
      expect(PackedCrossroadsResolutionSchema.safeParse(presetRes.resolution).success).toBe(true);
      expect(presetRes.resolution.source).toBe('fallback');

      const customRes = getFallbackCrossroadsBargain({
        nodeId: 'node_crossroads_1',
        encounterId: encounter.id,
        customWishText: 'Give us blazing hammers!',
        difficulty: 'hard',
        partyGold: 80,
        squadNames: ['Alice'],
        squadFighters: ['bramble'],
      });
      expect(PackedCrossroadsResolutionSchema.safeParse(customRes.resolution).success).toBe(true);
      expect(customRes.resolution.summary).toContain('Alice');
    }

    // Long custom wish quotes cleanly with ellipsis without cutting mid-word
    const longWishRes = getFallbackCrossroadsBargain({
      nodeId: 'node_crossroads_1',
      encounterId: 'goblin_blacksmith',
      customWishText: 'Forge a mighty blazing broadsword for our knight squad immediately',
      difficulty: 'normal',
      partyGold: 80,
      squadNames: ['Alice'],
      squadFighters: ['bramble'],
    });
    expect(longWishRes.resolution.summary).toContain('…")');
    expect(longWishRes.resolution.summary).not.toContain('knigh"');
    expect(longWishRes.resolution.summaryZh).toContain('…」）');

    // Live mocked LLM attempting over-budget stats (+99 STR, invalid baseId, HTML injection)
    const liveProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: DEFAULT_GEMINI_MODEL,
      async generateJson(req) {
        if (req.responseJsonSchema === CROSSROADS_BARGAIN_JSON_SCHEMA) {
          return {
            httpStatus: 200,
            rawText: JSON.stringify({
              summary: '<b>The Goblin cackles</b> and hammers your wish into a blazing pan!',
              summaryZh: '<script>x</script>哥布林怪笑着把你的愿望敲成烈焰平底锅！',
              goldDelta: -999,
              waveTwist: 'barrel_bonanza',
              forgedGear: {
                name: '<b>Blazing Skillet</b>',
                nameZh: '烈焰平底锅',
                flavor: 'Sears goblins to perfection.',
                flavorZh: '煎烤哥布林外焦里嫩。',
                slot: 'weapon',
                baseId: 'nonexistent_cheat_weapon',
                element: 'fire',
                statDelta: { str: 99, mag: 99, def: 99, agi: 99 },
                procTag: 'fire',
                curseSummary: 'Attracts hungry goblins.',
                curseSummaryZh: '容易招来饥饿哥布林。',
              },
              mutatorConcept: 'Rain explosive barrels and drumsticks on the next stage',
            }),
          };
        }
        return {
          httpStatus: 200,
          rawText: JSON.stringify({
            title: 'Skillet Barrel Fiesta',
            titleZh: '平底锅油桶狂欢',
            monkeyPawNote: 'Heroes swing faster while drumsticks drop onto the stage!',
            monkeyPawNoteZh: '英雄攻速暴涨，同时香烤鸡腿不断掉落！',
            category: 'chaos',
            iconEmoji: '🍳',
            fairnessMode: 'monkey_paw_twist',
            code: [
              'exports.onRoundStart = function (world, api) {',
              "  api.setTeamMod('heroes', 'speedMult', 1.2, 18);",
              "  api.spawnLoot('food_drumstick', 0, 150);",
              "  api.announce('Skillet Fiesta!', 'hype', '平底锅狂欢开始！');",
              '};',
            ].join('\n'),
          }),
        };
      },
    };

    const liveOut = await generateCrossroadsBargain(
      {
        nodeId: 'node_crossroads_1',
        encounterId: 'goblin_blacksmith',
        customWishText: 'Forge a blazing frying pan and make it rain food!',
        difficulty: 'hard',
        partyGold: 45,
        squadNames: ['Alice', 'Bob'],
        squadFighters: ['bramble', 'peachy'],
      },
      { provider: liveProvider, compileMutator: true },
    );

    expect(liveOut.resolution.source).toBe('gemini');
    expect(liveOut.resolution.summary).not.toContain('<b>');
    expect(liveOut.resolution.summaryZh).not.toContain('<script>');
    expect(liveOut.resolution.goldDelta).toBe(-45); // Clamped to partyGold!
    expect(liveOut.resolution.forgedGear).toBeDefined();
    const gear = liveOut.resolution.forgedGear!;
    expect(ForgedPveGearSchema.safeParse(gear).success).toBe(true);
    expect(gear.baseId).toBe('rusty_cleaver');
    const statSum =
      gear.statDelta.str + gear.statDelta.mag + gear.statDelta.def + gear.statDelta.agi;
    expect(statSum).toBeLessThanOrEqual(14);
    expect(liveOut.compiledMutator).toBeDefined();
    expect(liveOut.mutatorStatus).toBe('compiled');
  });

  it('serves 40+ telemetry-reactive bilingual offline Boss Banter templates and routes live banter to gemini-3.5-flash-lite', async () => {
    expect(BOSS_BANTER_TEMPLATES.length).toBeGreaterThanOrEqual(40);
    for (const tpl of BOSS_BANTER_TEMPLATES) {
      expect(tpl.text.length).toBeGreaterThanOrEqual(4);
      expect(tpl.text.length).toBeLessThanOrEqual(96);
      expect(tpl.textZh.length).toBeGreaterThanOrEqual(4);
      expect(tpl.textZh.length).toBeLessThanOrEqual(96);
    }

    const offlinePanic = getFallbackBossBanter({
      missionId: 'ch1_crownhold_keep',
      bossId: 'warden_crag',
      bossName: 'Warden Crag',
      trigger: 'high_combo',
      bossHpPct: 24,
      seed: 1,
    });
    expect(offlinePanic.source).toBe('fallback');
    expect(offlinePanic.tone).toBe('panic');
    expect(offlinePanic.text.length).toBeGreaterThan(4);
    expect(offlinePanic.textZh.length).toBeGreaterThan(4);

    let capturedModel = '';
    let capturedThinking = '';
    let capturedSchema: unknown = null;
    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyBossBanterLiteKey123456',
      model: DEFAULT_GEMINI_MODEL,
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init.body ?? '{}')) as {
          model?: string;
          generation_config?: { thinking_level?: string };
          response_format?: { schema?: unknown };
        };
        capturedModel = body.model ?? '';
        capturedThinking = body.generation_config?.thinking_level ?? '';
        capturedSchema = body.response_format?.schema;
        return makeGeminiResponse({
          text: 'Stop juggling me like a royal turnip!',
          textZh: '别把我当皇家萝卜一样浮空乱颠！',
          tone: 'panic',
        }) as never;
      },
    });

    const liveBanter = await generateBossBanter(
      {
        missionId: 'ch1_crownhold_keep',
        bossId: 'warden_crag',
        bossName: 'Warden Crag',
        trigger: 'high_combo',
        bossHpPct: 55,
        squadNames: ['Alice'],
      },
      { provider: adapter },
    );

    expect(liveBanter.source).toBe('gemini');
    expect(liveBanter.tone).toBe('panic');
    expect(capturedModel).toBe('gemini-3.5-flash-lite');
    expect(capturedThinking).toBe('minimal');
    expect(capturedSchema).toEqual(BOSS_BANTER_JSON_SCHEMA);

    // Telemetry counter-style inference sanity checks
    expect(inferBossCounterStyle({ maxCombo: 11 })).toBe('anti_air');
    expect(inferBossCounterStyle({ rangedHitRatio: 0.6 })).toBe('anti_magic');
    expect(inferBossCounterStyle({ heroesDownedCount: 2 })).toBe('slapstick');
    expect(inferBossCounterStyle({ bossHpPct: 45 })).toBe('anti_rush');
  });
});
