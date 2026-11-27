import {
  DRY_RUN_MIN_RADIUS_RATIO,
  DRY_RUN_MIN_SURVIVAL_RATIO,
  StoryDialogueLineSchema,
  getCampaignMission,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import {
  AnthropicMessagesAdapter,
  BOSS_FALLBACK_MUTATORS,
  BOSS_MUTATOR_SYSTEM_PROMPT,
  COMPILED_MOD_JSON_SCHEMA,
  FALLBACK_ORACLE_PROPHECIES,
  GEMINI_API_ORIGIN,
  GEMINI_API_REVISION,
  GEMINI_INTERACTIONS_PATH,
  GeminiInteractionsAdapter,
  ORACLE_PROPHECY_JSON_SCHEMA,
  OpenAICompatibleAdapter,
  ProviderRequestError,
  STORY_BRIEFING_JSON_SCHEMA,
  buildBossMutatorUserPrompt,
  generateOracleProphecy,
  generateStoryBriefing,
  runStaticGate,
  selectBossFallbackMutator,
  verifyCompiledModCandidate,
  type LlmProviderAdapter,
  type TransportFetchFn,
} from '../index.js';
import { STORY_BRIEFING_SYSTEM_PROMPT, parseStoryBriefingLines } from '../storyDirector.js';

function makeGeminiInteractionsResponse(payloadObj: unknown): Response {
  return new Response(
    JSON.stringify({
      id: 'int_story_001',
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

describe('GeminiInteractionsAdapter custom responseJsonSchema & adapter compatibility', () => {
  it('sends custom responseJsonSchema in response_format.schema with x-goog-api-key, Api-Revision, and store: false', async () => {
    const captured: Array<{
      url: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    }> = [];

    const mockFetch: TransportFetchFn = async (url, init) => {
      captured.push({
        url,
        headers: (init.headers as Record<string, string>) ?? {},
        body: JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>,
      });
      return makeGeminiInteractionsResponse({
        title: 'Starlight Omen',
        titleZh: '星光神谕',
        text: 'Brave heroes, the shattered crown bends to your resolve.',
        textZh: '英勇的战士们，碎冠终将向你们的意志低头。',
      }) as never;
    };

    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyTestStoryDirectorKey123456',
      model: 'gemini-4-hydrogen',
      fetchImpl: mockFetch,
    });

    const res = await adapter.generateJson({
      systemPrompt: 'oracle system',
      userPrompt: 'oracle user',
      timeoutMs: 3500,
      maxOutputTokens: 512,
      responseJsonSchema: ORACLE_PROPHECY_JSON_SCHEMA,
    });

    expect(res.httpStatus).toBe(200);
    expect(captured).toHaveLength(1);
    const req = captured[0]!;
    expect(req.url).toBe(`${GEMINI_API_ORIGIN}${GEMINI_INTERACTIONS_PATH}`);
    expect(req.url).not.toContain('key=');
    expect(req.headers['x-goog-api-key']).toBe('AIzaSyTestStoryDirectorKey123456');
    expect(req.headers['Api-Revision']).toBe(GEMINI_API_REVISION);
    expect(req.body['store']).toBe(false);
    expect(req.body['stream']).toBe(false);
    expect(req.body['generation_config']).toEqual({
      thinking_level: 'low',
      max_output_tokens: 512,
    });
    expect(req.body['response_format']).toEqual({
      type: 'text',
      mime_type: 'application/json',
      schema: ORACLE_PROPHECY_JSON_SCHEMA,
    });
  });

  it('defaults response_format.schema to COMPILED_MOD_JSON_SCHEMA when responseJsonSchema is omitted', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    const mockFetch: TransportFetchFn = async (_url, init) => {
      capturedBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
      return makeGeminiInteractionsResponse({ ok: true }) as never;
    };

    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyDefaultSchemaTestKey12345',
      model: 'gemini-3.5-flash-lite',
      fetchImpl: mockFetch,
    });

    await adapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 3000,
    });

    expect(capturedBody).not.toBeNull();
    expect(capturedBody!['generation_config']).toMatchObject({ thinking_level: 'minimal' });
    expect((capturedBody!['response_format'] as { schema?: unknown })?.schema).toEqual(
      COMPILED_MOD_JSON_SCHEMA,
    );
  });

  it('allows OpenAICompatibleAdapter and AnthropicMessagesAdapter to accept responseJsonSchema safely', async () => {
    const openaiAdapter = new OpenAICompatibleAdapter({
      apiKey: 'sk-test-openai-compat-123456',
      model: 'gpt-4.1-mini',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            choices: [{ message: { content: JSON.stringify({ lines: [] }) } }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never,
    });

    const openaiRes = await openaiAdapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2500,
      responseJsonSchema: STORY_BRIEFING_JSON_SCHEMA,
    });
    expect(openaiRes.httpStatus).toBe(200);

    const anthropicAdapter = new AnthropicMessagesAdapter({
      apiKey: 'sk-ant-api03-test-key-abcdef',
      model: 'claude-haiku-4-5',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            content: [{ type: 'text', text: JSON.stringify({ lines: [] }) }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never,
    });

    const anthropicRes = await anthropicAdapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2500,
      responseJsonSchema: ORACLE_PROPHECY_JSON_SCHEMA,
    });
    expect(anthropicRes.httpStatus).toBe(200);
  });
});

describe('generateStoryBriefing (Gemini 4 live-mocked + sanitization + instant fallback)', () => {
  it('calls Gemini Interactions with STORY_BRIEFING_JSON_SCHEMA, strips HTML/bidi/Zalgo, and preserves line 0 audioClipId', async () => {
    let seenSchema: unknown = null;
    const mockFetch: TransportFetchFn = async (_url, init) => {
      const body = JSON.parse(String(init.body ?? '{}')) as {
        response_format?: { schema?: unknown };
      };
      seenSchema = body.response_format?.schema;
      return makeGeminiInteractionsResponse({
        lines: [
          {
            speaker: '<b>Arena\u202E Referee</b>',
            speakerZh: '<script>alert(1)</script>竞技场裁判',
            portraitId: 'referee',
            text: 'Alice and Bob, <img src=x onerror=alert(1)>hold Crownhold Keep! H\u0301\u0302\u0303\u0304old fast!',
            textZh: 'Alice 与 Bob，守住\u202E王冠堡垒！绝不退缩！',
          },
          {
            speaker: 'Warden Crag',
            speakerZh: '岩壁典狱长·克拉格',
            portraitId: 'invalid_portrait_xss',
            text: 'Step onto the bridge and face Hard mode!',
            textZh: '踏上石桥，迎接困难模式的铁壁考验吧！',
          },
        ],
      }) as never;
    };

    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyStoryBriefingTestKey12345',
      fetchImpl: mockFetch,
    });

    const result = await generateStoryBriefing(
      {
        missionId: 'ch1_crownhold_keep',
        difficulty: 'hard',
        squadNames: ['Alice', 'Bob'],
        squadFighters: ['bramble', 'voltbean'],
        activeRelicIds: ['relic_titan_heart'],
      },
      { provider: adapter },
    );

    expect(seenSchema).toEqual(STORY_BRIEFING_JSON_SCHEMA);
    expect(result.source).toBe('gemini');
    expect(result.lines).toHaveLength(2);
    expect(result.lines[0]!.audioClipId).toBe('ch1-intro');
    expect(result.lines[0]!.speaker).toBe('Arena Referee');
    expect(result.lines[0]!.speakerZh).toBe('竞技场裁判');
    expect(result.lines[0]!.text).not.toContain('<img');
    expect(result.lines[0]!.text).not.toContain('onerror');
    expect(result.lines[0]!.text).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    expect(result.lines[0]!.textZh).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    // Invalid portraitId sanitized back to a valid portrait ID
    expect(result.lines[1]!.portraitId).toBe('bramble');
    expect(result.lines[1]!.audioClipId).toBeUndefined();

    for (const line of result.lines) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }
  });

  it('instantly returns squad-personalized curated bilingual fallback when offline (no provider)', async () => {
    const mission = getCampaignMission('ch4_frostpeak_glacier');
    const result = await generateStoryBriefing({
      missionId: 'ch4_frostpeak_glacier',
      difficulty: 'nightmare',
      squadNames: ['<b>Zen\u202E</b>', 'Nova'],
      squadFighters: ['gilded', 'peachy'],
    });

    expect(result.source).toBe('fallback');
    expect(result.lines).toHaveLength(mission.storyBriefing.length);
    expect(result.lines[0]!.audioClipId).toBe('ch4-intro');

    const lastLine = result.lines[result.lines.length - 1]!;
    expect(lastLine.text).toContain('Zen');
    expect(lastLine.text).toContain('Nightmare');
    expect(lastLine.text).not.toContain('<b>');
    expect(lastLine.text).not.toMatch(/[\u202A-\u202E]/);
    expect(lastLine.textZh).toContain('噩梦');

    for (const line of result.lines) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }
  });

  it('gracefully degrades to fallback on provider error, timeout, or invalid schema payload', async () => {
    const failingProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson() {
        throw new ProviderRequestError({
          kind: 'TIMEOUT',
          provider: 'gemini',
          message: 'Timed out',
        });
      },
    };

    const timeoutRes = await generateStoryBriefing(
      {
        missionId: 'ch2_emerald_canopy',
        difficulty: 'normal',
        squadNames: ['Kai'],
        squadFighters: ['peachy'],
      },
      { provider: failingProvider, timeoutMs: 250 },
    );
    expect(timeoutRes.source).toBe('fallback');
    expect(timeoutRes.lines[0]!.audioClipId).toBe('ch2-intro');

    const invalidJsonProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson() {
        return { httpStatus: 200, rawText: JSON.stringify({ lines: [{ speaker: 'only one' }] }) };
      },
    };

    const invalidRes = await generateStoryBriefing(
      {
        missionId: 'sq_monkey_archive',
        difficulty: 'casual',
        squadNames: ['Kai'],
        squadFighters: ['voltbean'],
      },
      { provider: invalidJsonProvider },
    );
    expect(invalidRes.source).toBe('fallback');
    expect(invalidRes.lines.length).toBeGreaterThanOrEqual(2);
    for (const line of invalidRes.lines) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }
  });

  it('explicitly specifies the outer { "lines": [...] } JSON wrapper in STORY_BRIEFING_SYSTEM_PROMPT and supports OpenAI/Anthropic BYOK responses including bare JSON arrays', async () => {
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"lines": [');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"speaker"');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"speakerZh"');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"portraitId"');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"text"');
    expect(STORY_BRIEFING_SYSTEM_PROMPT).toContain('"textZh"');

    const mission = getCampaignMission('ch1_crownhold_keep');

    // Direct parseStoryBriefingLines check: bare JSON array + HTML/bidi/length sanitization
    const bareArrayParsed = parseStoryBriefingLines(
      JSON.stringify([
        {
          speaker: '<b>Referee\u202E</b>',
          speakerZh: '<script>x</script>裁判',
          portraitId: 'referee',
          text: `Hold the keep, ${'A'.repeat(260)}`,
          textZh: '守住\u202E王冠堡垒！',
        },
        {
          speaker: 'Warden Crag',
          speakerZh: '岩壁典狱长',
          portraitId: 'not_a_real_portrait',
          text: '<i>Brace</i> for impact!',
          textZh: '准备迎接冲击！',
        },
      ]),
      mission.storyBriefing,
    );
    expect(bareArrayParsed).not.toBeNull();
    expect(bareArrayParsed).toHaveLength(2);
    expect(bareArrayParsed![0]!.speaker).toBe('Referee');
    expect(bareArrayParsed![0]!.speakerZh).toBe('裁判');
    expect(bareArrayParsed![0]!.text.length).toBeLessThanOrEqual(240);
    expect(bareArrayParsed![0]!.textZh).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    expect(bareArrayParsed![0]!.audioClipId).toBe('ch1-intro');
    expect(bareArrayParsed![1]!.portraitId).toBe('bramble');
    expect(bareArrayParsed![1]!.text).toBe('Brace for impact!');
    for (const line of bareArrayParsed!) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }

    // Rejects malformed / too-short payloads
    expect(parseStoryBriefingLines('{"briefing":[]}', mission.storyBriefing)).toBeNull();
    expect(parseStoryBriefingLines('[{"speaker":"only one"}]', mission.storyBriefing)).toBeNull();

    // OpenAICompatibleAdapter returning canonical { "lines": [...] }
    let openaiSystemPrompt = '';
    const openaiAdapter = new OpenAICompatibleAdapter({
      apiKey: 'sk-test-openai-story-123456',
      model: 'gpt-4.1-mini',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init.body ?? '{}')) as {
          messages?: Array<{ role: string; content: string }>;
        };
        openaiSystemPrompt = body.messages?.find((m) => m.role === 'system')?.content ?? '';
        return new Response(
          JSON.stringify({
            choices: [
              {
                message: {
                  content: JSON.stringify({
                    lines: [
                      {
                        speaker: 'Arena Referee',
                        speakerZh: '竞技场裁判',
                        portraitId: 'referee',
                        text: 'Alice and Bob enter Crownhold Keep on Normal!',
                        textZh: 'Alice 与 Bob 踏入普通难度的王冠堡垒！',
                      },
                      {
                        speaker: 'Warden Crag',
                        speakerZh: '岩壁典狱长',
                        portraitId: 'bramble',
                        text: 'No intruder crosses my bridge.',
                        textZh: '任何闯入者都休想越过此桥。',
                      },
                    ],
                  }),
                },
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });

    const openaiRes = await generateStoryBriefing(
      {
        missionId: 'ch1_crownhold_keep',
        difficulty: 'normal',
        squadNames: ['Alice', 'Bob'],
        squadFighters: ['bramble', 'voltbean'],
      },
      { provider: openaiAdapter },
    );
    expect(openaiSystemPrompt).toContain('"lines": [');
    expect(openaiRes.source).toBe('gemini');
    expect(openaiRes.lines).toHaveLength(2);
    expect(openaiRes.lines[0]!.audioClipId).toBe('ch1-intro');

    // AnthropicMessagesAdapter returning a bare JSON array [...]
    let anthropicSystemPrompt = '';
    const anthropicAdapter = new AnthropicMessagesAdapter({
      apiKey: 'sk-ant-api03-story-test-abcdef',
      model: 'claude-haiku-4-5',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init.body ?? '{}')) as { system?: string };
        anthropicSystemPrompt = body.system ?? '';
        return new Response(
          JSON.stringify({
            content: [
              {
                type: 'text',
                text: JSON.stringify([
                  {
                    speaker: '<b>Referee</b>',
                    speakerZh: '竞技场裁判',
                    portraitId: 'referee',
                    text: 'Kai, watch the frost ledges on Hard!',
                    textZh: 'Kai，小心困难模式的冰封悬崖！',
                  },
                  {
                    speaker: 'Glacier Sentinel',
                    speakerZh: '冰川哨兵',
                    portraitId: 'peachy',
                    text: 'Only the swift survive Frostpeak\u202E.',
                    textZh: '唯有敏捷者能在霜峰生还。',
                  },
                ]),
              },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });

    const anthropicRes = await generateStoryBriefing(
      {
        missionId: 'ch4_frostpeak_glacier',
        difficulty: 'hard',
        squadNames: ['Kai'],
        squadFighters: ['peachy'],
      },
      { provider: anthropicAdapter },
    );
    expect(anthropicSystemPrompt).toContain('"lines": [');
    expect(anthropicRes.source).toBe('gemini');
    expect(anthropicRes.lines).toHaveLength(2);
    expect(anthropicRes.lines[0]!.speaker).toBe('Referee');
    expect(anthropicRes.lines[0]!.audioClipId).toBe('ch4-intro');
    expect(anthropicRes.lines[1]!.text).not.toMatch(/[\u202A-\u202E\u2066-\u2069]/);
    for (const line of anthropicRes.lines) {
      expect(StoryDialogueLineSchema.safeParse(line).success).toBe(true);
    }
  });
});

describe('generateOracleProphecy (Gemini 4 live-mocked + seeded deterministic fallback)', () => {
  it('returns sanitized bilingual prophecy from Gemini 4 Interactions envelope', async () => {
    const adapter = new GeminiInteractionsAdapter({
      apiKey: 'AIzaSyOracleProphecyTestKey1234',
      fetchImpl: async () =>
        makeGeminiInteractionsResponse({
          title: '<i>Omen of the\u202E Crown</i>',
          titleZh: '<script>x</script>星冠天启之谕',
          text: 'Mina the Volt Bean shall outrun Archon Null across Astral Colosseum!',
          textZh: '电光豆 Mina 必将在星穹圣殿中超越虚无执政官！',
        }) as never,
    });

    const prophecy = await generateOracleProphecy(
      {
        missionId: 'ch8_astral_colosseum',
        difficulty: 'hard',
        squadNames: ['Mina', 'Leo'],
        squadFighters: ['voltbean', 'aubergoliath'],
        discoveredSecrets: ['easter_golden_paw', 'easter_oracle_prophecy'],
      },
      { provider: adapter },
    );

    expect(prophecy.source).toBe('gemini');
    expect(prophecy.title).toBe('Omen of the Crown');
    expect(prophecy.titleZh).toBe('星冠天启之谕');
    expect(prophecy.text).toContain('Mina');
    expect(prophecy.textZh).toContain('Mina');
    expect(prophecy.title.length).toBeLessThanOrEqual(64);
    expect(prophecy.text.length).toBeLessThanOrEqual(240);
  });

  it('produces deterministic seeded bilingual fallback referencing leader, fighter, and difficulty when offline or failing', async () => {
    expect(FALLBACK_ORACLE_PROPHECIES.length).toBeGreaterThanOrEqual(4);

    const input = {
      missionId: 'ch4_frostpeak_glacier' as const,
      difficulty: 'hard' as const,
      squadNames: ['Mina', 'Theo'],
      squadFighters: ['bramble' as const, 'gilded' as const],
      discoveredSecrets: ['easter_oracle_prophecy' as const],
      seed: 4242,
    };

    const a = await generateOracleProphecy(input);
    const b = await generateOracleProphecy(input);

    expect(a).toEqual(b);
    expect(a.source).toBe('fallback');
    expect(a.text).toContain('Mina');
    expect(a.textZh).toContain('Mina');
    expect(a.title.length).toBeGreaterThanOrEqual(2);
    expect(a.titleZh.length).toBeGreaterThanOrEqual(2);
    expect(a.text.length).toBeLessThanOrEqual(240);
    expect(a.textZh.length).toBeLessThanOrEqual(240);

    const errorProvider: LlmProviderAdapter = {
      provider: 'gemini',
      model: 'gemini-4-hydrogen',
      async generateJson() {
        throw new Error('network down');
      },
    };
    const c = await generateOracleProphecy(input, { provider: errorProvider });
    expect(c).toEqual(a);
  });
});

describe('Boss Chaos Mutator Prompts & 16 Pre-Verified BOSS_FALLBACK_MUTATORS', () => {
  it('builds sanitized bilingual boss mutator prompts referencing boss, chapter, map, and difficulty', () => {
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('titleZh');
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('monkeyPawNoteZh');
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('api.announce(en, tone, zh)');
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('api.setTeamMod');
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('api.spawnLoot');
    expect(BOSS_MUTATOR_SYSTEM_PROMPT).toContain('world.pve');

    const prompt = buildBossMutatorUserPrompt({
      bossId: 'archon_null',
      bossName: '<b>Archon Null</b>',
      chapterTitle: 'The Shattered Crown Finale',
      difficulty: 'nightmare',
      mapId: 'astral_colosseum',
      existingRuleTitles: ['Moon-Jump Chaos'],
      round: 5,
      chronicleSummary: 'Alice hogged 4 drumsticks',
      combatTelemetry: { bossHpPct: 45, maxCombo: 12, rangedHitRatio: 0.2, heroesDownedCount: 1 },
    });

    expect(prompt).toContain('<BOSS_MUTATOR_CONTEXT>');
    expect(prompt).toContain('Archon Null');
    expect(prompt).not.toContain('<b>');
    expect(prompt).toContain('nightmare');
    expect(prompt).toContain('astral_colosseum');
    expect(prompt).toContain('Moon-Jump Chaos');
    expect(prompt).toContain('Alice hogged 4 drumsticks');
    expect(prompt).toContain('"maxCombo":12');
  });

  it('selects boss-affinity & counterStyle fallback mutators deterministically and honors excludeIds', () => {
    expect(BOSS_FALLBACK_MUTATORS).toHaveLength(16);
    const ids = new Set(BOSS_FALLBACK_MUTATORS.map((m) => m.id));
    expect(ids.size).toBe(16);

    const glitchPick1 = selectBossFallbackMutator('glitch_nine', 'seed_1', undefined, 'anti_magic');
    const glitchPick2 = selectBossFallbackMutator('glitch_nine', 'seed_1', undefined, 'anti_magic');
    expect(glitchPick1.counterStyle).toBe('anti_magic');
    expect(glitchPick1.bossAffinities).toContain('glitch_nine');
    expect(glitchPick2).toEqual(glitchPick1);

    const archonPick = selectBossFallbackMutator('archon_null', 77, undefined, 'slapstick');
    expect(archonPick.counterStyle).toBe('slapstick');
    expect(archonPick.bossAffinities).toContain('archon_null');

    const excludedPick = selectBossFallbackMutator('archon_null', 77, [archonPick.id], 'slapstick');
    expect(excludedPick.id).not.toBe(archonPick.id);
  });

  it('verifies ALL 16 BOSS_FALLBACK_MUTATORS pass runStaticGate and 20-tick PvE verifyCompiledModCandidate cleanly', async () => {
    for (const card of BOSS_FALLBACK_MUTATORS) {
      expect(card.title.length).toBeGreaterThanOrEqual(2);
      expect(card.titleZh && card.titleZh.length).toBeGreaterThanOrEqual(2);
      expect(card.monkeyPawNote.length).toBeGreaterThanOrEqual(10);
      expect(card.monkeyPawNoteZh && card.monkeyPawNoteZh.length).toBeGreaterThanOrEqual(10);

      const staticRes = runStaticGate(card.code);
      expect(staticRes.ok, `Static gate failed for ${card.id}: ${JSON.stringify(staticRes)}`).toBe(
        true,
      );

      const verifyRes = await verifyCompiledModCandidate(
        {
          title: card.title,
          titleZh: card.titleZh,
          monkeyPawNote: card.monkeyPawNote,
          monkeyPawNoteZh: card.monkeyPawNoteZh,
          category: card.category,
          iconEmoji: card.iconEmoji,
          fairnessMode: card.fairnessMode,
          code: card.code,
        },
        { modId: card.id, mode: 'pve', bossId: card.bossAffinities[0] },
      );

      expect(
        verifyRes.ok,
        `Dry-run verification failed for ${card.id}: ${JSON.stringify(verifyRes)}`,
      ).toBe(true);

      if (verifyRes.ok) {
        expect(verifyRes.metrics.ticksSimulated).toBe(20);
        expect(verifyRes.metrics.observedEffects).toBeGreaterThanOrEqual(1);
        expect(verifyRes.metrics.rejectedRatio).toBeLessThan(0.5);
        expect(verifyRes.metrics.survivalRatio).toBeGreaterThanOrEqual(DRY_RUN_MIN_SURVIVAL_RATIO);
        expect(verifyRes.metrics.radiusRatio).toBeGreaterThanOrEqual(DRY_RUN_MIN_RADIUS_RATIO);
      }
    }
  }, 20_000);
});
