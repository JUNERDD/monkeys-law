import {
  OPENCODE_CLIENT_HEADER,
  OPENCODE_CLIENT_NAME,
  OPENCODE_GO_ANTHROPIC_BASE_URL,
  OPENCODE_GO_OPENAI_BASE_URL,
  OPENCODE_SESSION_HEADER,
  OPENCODE_ZEN_ANTHROPIC_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
  getProviderPreset,
  type LlmProvider,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { compileWish } from '../compilePipeline.js';
import { discoverProviderModels, verifyProviderConnection } from '../providerOps.js';
import {
  AnthropicMessagesAdapter,
  OpenAICompatibleAdapter,
  ProviderRequestError,
  anthropicModelSupportsTemperature,
  createLlmProviderAdapter,
  isOpenCodeEndpoint,
  openCodeRequestHeaders,
  validateProviderUrl,
  type TransportFetchFn,
} from '../providers.js';

// ---------------------------------------------------------------------------
// OpenCode Zen / Go: endpoints + x-opencode-session / x-opencode-client headers
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

interface CapturedRequest {
  readonly url: string;
  readonly method: string;
  readonly headers: Record<string, string>;
  readonly body: Record<string, unknown>;
}

function makeCapturingFetch(captured: CapturedRequest[]): TransportFetchFn {
  return async (url, init) => {
    captured.push({
      url,
      method: String(init.method ?? 'GET'),
      headers: { ...(init.headers as Record<string, string>) },
      body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
    });
    let body: unknown;
    if (url.endsWith('/models')) {
      body = { data: [{ id: 'glm-5.3' }, { id: 'kimi-k3' }] };
    } else if (url.endsWith('/v1/messages')) {
      body = { content: [{ type: 'text', text: '{"ok":true}' }] };
    } else {
      body = { choices: [{ message: { content: '{"ok":true}' } }] };
    }
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }) as never;
  };
}

function expectOpenCodeHeaders(headers: Record<string, string>): string {
  expect(headers[OPENCODE_CLIENT_HEADER]).toBe(OPENCODE_CLIENT_NAME);
  const session = headers[OPENCODE_SESSION_HEADER];
  expect(session).toMatch(UUID_RE);
  return session!;
}

function expectNoOpenCodeHeaders(headers: Record<string, string>): void {
  for (const name of Object.keys(headers)) {
    expect(name.toLowerCase().startsWith('x-opencode')).toBe(false);
  }
}

const OPENCODE_TARGETS: ReadonlyArray<{
  readonly label: string;
  readonly provider: Exclude<LlmProvider, 'gemini'>;
  readonly baseUrl: string;
  readonly model: string;
  readonly completionUrl: string;
  readonly modelsUrl: string;
}> = [
  {
    label: 'OpenCode Zen (openai_compat)',
    provider: 'openai_compat',
    baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
    model: 'deepseek-v4.1-flash',
    completionUrl: 'https://opencode.ai/inference/openai/v1/chat/completions',
    modelsUrl: 'https://opencode.ai/inference/openai/v1/models',
  },
  {
    label: 'OpenCode Zen (anthropic)',
    provider: 'anthropic',
    baseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
    model: 'claude-haiku-5-5',
    completionUrl: 'https://opencode.ai/inference/anthropic/v1/messages',
    modelsUrl: 'https://opencode.ai/inference/anthropic/v1/models',
  },
  {
    label: 'OpenCode Go (openai_compat)',
    provider: 'openai_compat',
    baseUrl: OPENCODE_GO_OPENAI_BASE_URL,
    model: 'kimi-k3.1-pro',
    completionUrl: 'https://opencode.ai/inference/go/openai/v1/chat/completions',
    modelsUrl: 'https://opencode.ai/inference/go/openai/v1/models',
  },
  {
    label: 'OpenCode Go (anthropic)',
    provider: 'anthropic',
    baseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
    model: 'qwen4-max',
    completionUrl: 'https://opencode.ai/inference/go/anthropic/v1/messages',
    modelsUrl: 'https://opencode.ai/inference/go/anthropic/v1/models',
  },
];

describe('OpenCode endpoint detection', () => {
  it('detects exactly opencode.ai (pi-ai matchesHost parity) from the validated endpoint host', () => {
    expect(isOpenCodeEndpoint({ host: 'opencode.ai' })).toBe(true);
    expect(isOpenCodeEndpoint({ host: 'OpenCode.AI' })).toBe(true);
    expect(isOpenCodeEndpoint({ host: 'opencode.ai.' })).toBe(true);
    expect(isOpenCodeEndpoint({ host: 'api.opencode.ai' })).toBe(false);
    expect(isOpenCodeEndpoint({ host: 'evil-opencode.ai' })).toBe(false);
    expect(isOpenCodeEndpoint({ host: '104.18.0.1' })).toBe(false);
    expect(isOpenCodeEndpoint({ host: 'notopencode.ai' })).toBe(false);
    expect(isOpenCodeEndpoint({ host: 'opencode.ai.evil.com' })).toBe(false);
    expect(isOpenCodeEndpoint({ host: 'api.openai.com' })).toBe(false);

    expect(openCodeRequestHeaders({ host: 'api.openai.com' })).toEqual({});
    expect(openCodeRequestHeaders({ host: 'opencode.ai' }, 'session-1')).toEqual({
      'x-opencode-client': 'monkeys-law',
      'x-opencode-session': 'session-1',
    });
  });

  it('allowlists the OpenCode presets without enabling custom base URLs', () => {
    for (const target of OPENCODE_TARGETS) {
      const endpoint = validateProviderUrl(target.provider, target.baseUrl);
      expect(endpoint.endpointUrl).toBe(target.completionUrl);
      expect(endpoint.isAllowlistedHost).toBe(true);
    }
    // Plain HTTP, other ports, and lookalike hosts remain blocked
    expect(() =>
      validateProviderUrl('openai_compat', 'http://opencode.ai/inference/openai/v1'),
    ).toThrow(/HTTPS/);
    expect(() =>
      validateProviderUrl('openai_compat', 'https://opencode.ai:8443/inference/openai/v1'),
    ).toThrow(/443/);
    expect(() => validateProviderUrl('openai_compat', 'https://opencode.ai.evil.com/v1')).toThrow(
      /allowlist/,
    );
    expect(() => validateProviderUrl('openai_compat', 'https://api.opencode.ai/v1')).toThrow(
      /allowlist/,
    );
    expect(() => validateProviderUrl('openai_compat', 'https://104.18.0.1/v1')).toThrow(/IP/);
    // Uppercase & trailing-dot spellings both normalize onto the allowlisted host
    const upper = validateProviderUrl('openai_compat', 'https://OPENCODE.AI/inference/openai/v1');
    expect(upper.host).toBe('opencode.ai');
    expect(upper.isAllowlistedHost).toBe(true);
    const trailingDot = validateProviderUrl(
      'openai_compat',
      'https://opencode.ai./inference/openai/v1',
    );
    expect(trailingDot.host).toBe('opencode.ai');
    expect(trailingDot.endpointUrl).toBe(
      'https://opencode.ai/inference/openai/v1/chat/completions',
    );
    expect(trailingDot.isAllowlistedHost).toBe(true);
  });

  it('executes adapter and verify requests against trailing-dot opencode.ai URLs without SSRF_BLOCKED', async () => {
    const captured: CapturedRequest[] = [];
    const fetchImpl = makeCapturingFetch(captured);
    const adapter = createLlmProviderAdapter({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-dot-123456',
      baseUrl: 'https://opencode.ai./inference/openai/v1',
      fetchImpl,
    });
    expect(adapter.model).toBe('deepseek-v4.1-flash');
    await adapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });

    const verify = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-dot-123456',
      baseUrl: 'https://opencode.ai./inference/openai/v1',
      fetchImpl,
    });
    expect(verify.ok).toBe(true);
    expect(verify.model).toBe('deepseek-v4.1-flash');
    expect(captured.map((r) => r.url)).toEqual([
      'https://opencode.ai/inference/openai/v1/chat/completions',
      'https://opencode.ai/inference/openai/v1/chat/completions',
    ]);
    for (const req of captured) {
      expectOpenCodeHeaders(req.headers);
    }
  });
});

describe('OpenCode live completions send OpenCode identity headers', () => {
  it.each(OPENCODE_TARGETS)(
    '$label keeps one x-opencode-session across compileWish beforeAttempt(1 | 2) retries with fresh adapters',
    async (target) => {
      const captured: CapturedRequest[] = [];
      const validModJson = JSON.stringify({
        title: 'Feather Gravity',
        titleZh: '轻盈重力',
        monkeyPawNote: 'Everyone floats higher, and knockback sends fighters farther.',
        monkeyPawNoteZh: '所有人都跳得更高，但击飞距离也随之加大。',
        category: 'physics',
        iconEmoji: '🪶',
        fairnessMode: 'symmetric',
        code: 'function onRoundStart(api) { api.setGravity(0.7); }',
      });

      let callIndex = 0;
      const retryFetch: TransportFetchFn = async (url, init) => {
        captured.push({
          url,
          method: String(init.method ?? 'GET'),
          headers: { ...(init.headers as Record<string, string>) },
          body: init.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : {},
        });
        callIndex += 1;
        // Call 1 returns invalid JSON (HTTP 200) to trigger self-heal Attempt 2; calls 2 & 3 succeed.
        const text = callIndex === 1 ? 'not-valid-json' : validModJson;
        const envelope =
          target.provider === 'anthropic'
            ? { content: [{ type: 'text', text }] }
            : { choices: [{ message: { content: text } }] };
        return new Response(JSON.stringify(envelope), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }) as never;
      };

      const makeFreshAdapter = () => {
        const adapter = createLlmProviderAdapter({
          provider: target.provider,
          apiKey: 'sk-opencode-test-key-123456',
          model: target.model,
          baseUrl: target.baseUrl,
          fetchImpl: retryFetch,
        });
        expect(adapter).toBeInstanceOf(
          target.provider === 'anthropic' ? AnthropicMessagesAdapter : OpenAICompatibleAdapter,
        );
        return adapter;
      };

      const acceptCandidate = (candidate: unknown) => ({
        ok: true as const,
        mod: candidate as never,
        hooks: ['onRoundStart'] as const,
        metrics: {
          ticksSimulated: 1,
          initCpuMs: 0.1,
          maxTickCpuMs: 0.1,
          totalCommands: 1,
          appliedCommands: 1,
          rejectedCommands: 0,
          rejectedRatio: 0,
          observedEffects: 1,
          alivePlayers: 2,
          totalPlayers: 2,
          survivalRatio: 1,
          finalArenaRadius: 500,
          initialArenaRadius: 500,
          radiusRatio: 1,
          hooksTriggered: ['onRoundStart'] as const,
        },
      });

      const compile1 = await compileWish({
        wishText: 'make everyone jump with low gravity',
        wisherId: 'p1',
        wishEpoch: 'epoch-1',
        beforeAttempt: (_attempt) => ({ ok: true, provider: makeFreshAdapter() }),
        verifyCandidate: acceptCandidate,
      });
      expect(compile1.status).toBe('healed');
      expect(compile1.attempts).toBe(2);
      expect(captured).toHaveLength(2);
      expect(captured[0]!.url).toBe(target.completionUrl);
      expect(captured[1]!.url).toBe(target.completionUrl);
      const attempt1Session = expectOpenCodeHeaders(captured[0]!.headers);
      const attempt2Session = expectOpenCodeHeaders(captured[1]!.headers);
      expect(attempt2Session).toBe(attempt1Session);
      if (target.provider === 'anthropic') {
        expect(captured[0]!.headers['x-api-key']).toBe('sk-opencode-test-key-123456');
      } else {
        expect(captured[0]!.headers['authorization']).toBe('Bearer sk-opencode-test-key-123456');
      }

      // A separate compileWish invocation starts a distinct OpenCode session
      const compile2 = await compileWish({
        wishText: 'make everyone jump with low gravity',
        wisherId: 'p1',
        wishEpoch: 'epoch-2',
        beforeAttempt: (_attempt) => ({ ok: true, provider: makeFreshAdapter() }),
        verifyCandidate: acceptCandidate,
      });
      expect(compile2.status).toBe('compiled');
      expect(captured).toHaveLength(3);
      const nextCompileSession = expectOpenCodeHeaders(captured[2]!.headers);
      expect(nextCompileSession).not.toBe(attempt1Session);
    },
  );

  it('adds headers only for custom URLs on exactly opencode.ai, never on subdomains', async () => {
    const captured: CapturedRequest[] = [];
    const fetchImpl = makeCapturingFetch(captured);
    for (const baseUrl of ['https://opencode.ai/zen/v1', 'https://api.opencode.ai/zen/v1']) {
      const adapter = new OpenAICompatibleAdapter({
        apiKey: 'sk-opencode-custom-123456',
        model: 'glm-5.3',
        baseUrl,
        security: { allowCustomBaseUrl: true },
        fetchImpl,
      });
      await adapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
    }
    expect(captured[0]!.url).toBe('https://opencode.ai/zen/v1/chat/completions');
    expectOpenCodeHeaders(captured[0]!.headers);
    expect(captured[1]!.url).toBe('https://api.opencode.ai/zen/v1/chat/completions');
    expectNoOpenCodeHeaders(captured[1]!.headers);
  });

  it('omits temperature for OpenCode Claude models that reject it and keeps it otherwise', async () => {
    const cases: ReadonlyArray<readonly [string, string, boolean]> = [
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'claude-haiku-5-5', false],
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'claude-sonnet-5-5', false],
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'claude-opus-5-5', false],
      [OPENCODE_GO_ANTHROPIC_BASE_URL, 'claude-haiku-5-5', false],
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'claude-haiku-4-5', true],
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'claude-sonnet-4-6', true],
      [OPENCODE_ZEN_ANTHROPIC_BASE_URL, 'qwen3.8-flash', true],
      [OPENCODE_GO_ANTHROPIC_BASE_URL, 'qwen4-max', true],
    ];
    for (const [baseUrl, model, keepsTemperature] of cases) {
      const captured: CapturedRequest[] = [];
      const adapter = new AnthropicMessagesAdapter({
        apiKey: 'sk-opencode-temp-123456',
        model,
        baseUrl,
        fetchImpl: makeCapturingFetch(captured),
      });
      await adapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
      expect('temperature' in captured[0]!.body, model).toBe(keepsTemperature);
      if (keepsTemperature) {
        expect(captured[0]!.body['temperature']).toBe(0.7);
      }
    }
    // Every curated default of the OpenCode Anthropic presets is compile-safe
    for (const presetId of ['opencode-anthropic', 'opencode-go-anthropic']) {
      expect(anthropicModelSupportsTemperature(getProviderPreset(presetId)!.defaultModel)).toBe(
        false,
      );
    }
  });

  it('maps Claude generations onto pi-ai compat.supportsTemperature', () => {
    for (const model of [
      'claude-opus-4-7',
      'claude-opus-4-8',
      'claude-opus-4-10',
      'claude-opus-5',
      'claude-opus-4.8-fast',
      'claude-sonnet-5',
      'claude-sonnet-5.5',
      'claude-haiku-5-5',
      'anthropic/claude-haiku-5.5-batch',
      'openrouter/anthropic/claude-haiku-5-5',
      'aws:anthropic/claude-opus-4-7',
      'bedrock:claude-opus-4-7',
      'claude-opus-4-7:thinking',
      'CLAUDE-SONNET-5-5',
    ]) {
      expect(anthropicModelSupportsTemperature(model), model).toBe(false);
    }
    for (const model of [
      'claude-haiku-4-5',
      'claude-haiku-4-15',
      'claude-sonnet-4-5',
      'claude-sonnet-4-6',
      'claude-sonnet-4-10',
      'claude-opus-4-1',
      'claude-opus-4-6',
      'claude-opus-4-20250514',
      'claude-3-7-sonnet-latest',
      'claude-3-5-haiku-latest',
      'MiniMax-M2.5',
      'qwen3.8-flash',
    ]) {
      expect(anthropicModelSupportsTemperature(model), model).toBe(true);
    }
  });

  it('rejects redirects from OpenCode endpoints without following them', async () => {
    const redirectFetch: TransportFetchFn = async (_url, init) => {
      expect(init.redirect).toBe('error');
      return new Response(null, {
        status: 302,
        headers: { location: 'https://evil.example/steal' },
      }) as never;
    };
    const adapter = createLlmProviderAdapter({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-redirect-123456',
      model: 'glm-5.3',
      baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      fetchImpl: redirectFetch,
    });
    const err = await adapter
      .generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ProviderRequestError);
    expect((err as ProviderRequestError).kind).toBe('REDIRECT_BLOCKED');

    const verify = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'sk-opencode-redirect-123456',
      model: 'claude-haiku-5-5',
      baseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
      fetchImpl: redirectFetch,
    });
    expect(verify).toMatchObject({ ok: false, errorCode: 'REDIRECT_BLOCKED' });
    const refreshed = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-redirect-123456',
      baseUrl: OPENCODE_GO_OPENAI_BASE_URL,
      fetchImpl: redirectFetch,
    });
    expect(refreshed).toMatchObject({ ok: false, errorCode: 'REDIRECT_BLOCKED' });
    expect(JSON.stringify([verify, refreshed])).not.toContain('sk-opencode-redirect-123456');
  });

  it('never leaks OpenCode headers to unrelated third-party providers', async () => {
    const captured: CapturedRequest[] = [];
    const fetchImpl = makeCapturingFetch(captured);
    const thirdParty: ReadonlyArray<{
      readonly provider: Exclude<LlmProvider, 'gemini'>;
      readonly baseUrl: string;
      readonly model: string;
    }> = [
      { provider: 'openai_compat', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4.1-mini' },
      {
        provider: 'openai_compat',
        baseUrl: 'https://openrouter.ai/api/v1',
        model: 'openai/gpt-4.1',
      },
      { provider: 'anthropic', baseUrl: 'https://api.anthropic.com', model: 'claude-haiku-4-5' },
      { provider: 'anthropic', baseUrl: 'https://api.minimax.io/anthropic', model: 'MiniMax-M2.5' },
    ];
    for (const target of thirdParty) {
      const adapter = createLlmProviderAdapter({
        provider: target.provider,
        apiKey: 'sk-third-party-key-123456',
        model: target.model,
        baseUrl: target.baseUrl,
        fetchImpl,
      });
      await adapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
      await verifyProviderConnection({
        provider: target.provider,
        apiKey: 'sk-third-party-key-123456',
        model: target.model,
        baseUrl: target.baseUrl,
        fetchImpl,
      });
      await discoverProviderModels({
        provider: target.provider,
        apiKey: 'sk-third-party-key-123456',
        baseUrl: target.baseUrl,
        fetchImpl,
      });
    }
    expect(captured).toHaveLength(thirdParty.length * 3);
    for (const request of captured) {
      expectNoOpenCodeHeaders(request.headers);
    }
  });
});

describe('OpenCode verifyProviderConnection & discoverProviderModels', () => {
  it.each(OPENCODE_TARGETS)(
    '$label verification and discovery carry fresh sessions',
    async (target) => {
      const captured: CapturedRequest[] = [];
      const fetchImpl = makeCapturingFetch(captured);

      const verify1 = await verifyProviderConnection({
        provider: target.provider,
        apiKey: 'sk-opencode-verify-123456',
        model: target.model,
        baseUrl: target.baseUrl,
        fetchImpl,
      });
      const verify2 = await verifyProviderConnection({
        provider: target.provider,
        apiKey: 'sk-opencode-verify-123456',
        model: target.model,
        baseUrl: target.baseUrl,
        fetchImpl,
      });
      expect(verify1.ok).toBe(true);
      expect(verify2.ok).toBe(true);
      expect(captured[0]!.url).toBe(target.completionUrl);
      expect(captured[0]!.method).toBe('POST');
      const session1 = expectOpenCodeHeaders(captured[0]!.headers);
      const session2 = expectOpenCodeHeaders(captured[1]!.headers);
      expect(session2).not.toBe(session1);

      const refreshed = await discoverProviderModels({
        provider: target.provider,
        apiKey: 'sk-opencode-verify-123456',
        baseUrl: target.baseUrl,
        fetchImpl,
      });
      expect(captured[2]!.url).toBe(target.modelsUrl);
      expect(captured[2]!.method).toBe('GET');
      expectOpenCodeHeaders(captured[2]!.headers);
      if (target.provider === 'openai_compat') {
        expect(refreshed.ok).toBe(true);
        expect(refreshed.models.map((m) => m.id)).toEqual(['glm-5.3', 'kimi-k3']);
      }
    },
  );

  it('verifies and discovers on a custom opencode.ai URL with headers', async () => {
    const captured: CapturedRequest[] = [];
    const fetchImpl = makeCapturingFetch(captured);
    const security = { allowCustomBaseUrl: true };
    const verify = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-custom-123456',
      model: 'glm-5.3',
      baseUrl: 'https://opencode.ai/zen/v1',
      security,
      fetchImpl,
    });
    const refreshed = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-opencode-custom-123456',
      baseUrl: 'https://opencode.ai/zen/v1',
      security,
      fetchImpl,
    });
    expect(verify.ok).toBe(true);
    expect(refreshed.ok).toBe(true);
    expect(captured.map((r) => r.url)).toEqual([
      'https://opencode.ai/zen/v1/chat/completions',
      'https://opencode.ai/zen/v1/models',
    ]);
    for (const request of captured) {
      expectOpenCodeHeaders(request.headers);
    }
  });

  it('uses catalog preset defaults for every OpenCode plan even when model is blank or omitted', async () => {
    for (const presetId of [
      'opencode',
      'opencode-anthropic',
      'opencode-go',
      'opencode-go-anthropic',
    ]) {
      const preset = getProviderPreset(presetId)!;
      const captured: CapturedRequest[] = [];
      const fetchImpl = makeCapturingFetch(captured);

      // Omitted model with presetId + baseUrl resolves curated OpenCode model on /verify
      const verify = await verifyProviderConnection({
        provider: preset.protocol,
        presetId,
        apiKey: 'sk-opencode-preset-123456',
        baseUrl: preset.baseUrl,
        fetchImpl,
      });
      expect(verify.ok, presetId).toBe(true);
      expect(verify.model, presetId).toBe(preset.defaultModel);
      expect(captured[0]!.body['model'], presetId).toBe(preset.defaultModel);
      expectOpenCodeHeaders(captured[0]!.headers);

      // Omitted model on adapter construction also resolves curated OpenCode model (not gpt-4.1-mini / claude-haiku-4-5)
      const adapter = createLlmProviderAdapter({
        provider: preset.protocol,
        presetId,
        apiKey: 'sk-opencode-preset-123456',
        baseUrl: preset.baseUrl,
        fetchImpl,
      });
      expect(adapter.model, presetId).toBe(preset.defaultModel);
      await adapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
      expect(captured[1]!.body['model'], presetId).toBe(preset.defaultModel);
      expectOpenCodeHeaders(captured[1]!.headers);
    }
  });
});
