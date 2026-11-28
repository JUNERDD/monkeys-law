import { describe, expect, it } from 'vitest';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  CredentialBackendStatusSchema,
  HostByokRefreshRequestSchema,
  HostByokVerifyRequestSchema,
  HostLlmConfigRequestSchema,
  LLM_ALLOWED_HOSTS,
  LLM_PROVIDERS,
  LlmStatusSummarySchema,
  OPENCODE_API_KEY_ENV,
  OPENCODE_CLIENT_HEADER,
  OPENCODE_GO_ANTHROPIC_BASE_URL,
  OPENCODE_GO_OPENAI_BASE_URL,
  OPENCODE_HOST,
  OPENCODE_SESSION_HEADER,
  OPENCODE_ZEN_ANTHROPIC_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
  PROVIDER_AUTH_TYPES,
  PROVIDER_CATALOG_ALLOWED_HOSTS,
  PROVIDER_CATEGORIES,
  PROVIDER_PRESETS,
  PROVIDER_SERVICES,
  ProviderAccessResponseSchema,
  ProviderConnectRequestSchema,
  ProviderCreateRequestSchema,
  ProviderDefaultRequestSchema,
  ProviderDisconnectRequestSchema,
  ProviderListResponseSchema,
  ProviderRefreshResponseSchema,
  ProviderUpdateRequestSchema,
  ProviderVerifyRequestSchema,
  ProviderVerifyResponseSchema,
  ServerConnectionsFileSchema,
  ServerProviderConnectionSchema,
  extractValidBaseUrlHost,
  findProviderPresetByService,
  getProviderPreset,
  getProviderService,
  isLocalLoopbackUrl,
  isOpenCodeBaseUrl,
  isOpenCodeHost,
  isStructurallyValidBaseUrl,
  isValidModelId,
  resolveProviderDefaultModel,
  toSafeLlmStatusSummary,
  type LlmStatusSummary,
} from '../index.js';

function extractHostname(rawUrl: string): string {
  const withoutScheme = rawUrl.replace(/^https?:\/\//i, '');
  const authority = withoutScheme.split('/')[0] ?? '';
  if (authority.startsWith('[')) {
    const close = authority.indexOf(']');
    return close === -1 ? authority : authority.slice(1, close).toLowerCase();
  }
  return (authority.split(':')[0] ?? '').toLowerCase();
}

describe('Provider Catalog & Allowlist Integrity (API-Key + Local Only)', () => {
  it('contains all 29 services and 44 presets with zero OAuth/account/IAM entries', () => {
    expect(LLM_PROVIDERS).toEqual(['gemini', 'openai_compat', 'anthropic']);
    expect(PROVIDER_CATEGORIES).toEqual(['api', 'local']);
    expect(PROVIDER_AUTH_TYPES).toEqual(['api_key', 'none']);

    expect(PROVIDER_SERVICES).toHaveLength(29);
    expect(PROVIDER_PRESETS).toHaveLength(44);

    const serviceIds = new Set<string>();
    const presetIds = new Set<string>();
    const allowedHostSet = new Set<string>(PROVIDER_CATALOG_ALLOWED_HOSTS);

    for (const service of PROVIDER_SERVICES) {
      expect(serviceIds.has(service.serviceId)).toBe(false);
      serviceIds.add(service.serviceId);

      expect(PROVIDER_CATEGORIES).toContain(service.category);
      expect(service.name.en.trim().length).toBeGreaterThan(0);
      expect(service.name['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(service.description.en.trim().length).toBeGreaterThan(0);
      expect(service.description['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(service.aliases.trim().length).toBeGreaterThan(0);
      expect(service.plans.length).toBeGreaterThan(0);

      for (const preset of service.plans) {
        expect(presetIds.has(preset.presetId)).toBe(false);
        presetIds.add(preset.presetId);
        expect(preset.serviceId).toBe(service.serviceId);
        expect(preset.category).toBe(service.category);
        expect(LLM_PROVIDERS).toContain(preset.protocol);
        expect(preset.authModes.length).toBeGreaterThan(0);
        expect(preset.authModes).toContain(preset.defaultAuthType);
        for (const mode of preset.authModes) {
          expect(PROVIDER_AUTH_TYPES).toContain(mode);
        }

        expect(preset.planName.en.trim().length).toBeGreaterThan(0);
        expect(preset.planName['zh-CN'].trim().length).toBeGreaterThan(0);
        expect(preset.planDescription.en.trim().length).toBeGreaterThan(0);
        expect(preset.planDescription['zh-CN'].trim().length).toBeGreaterThan(0);
        expect(preset.defaultConnectionName.en.trim().length).toBeGreaterThan(0);
        expect(preset.defaultConnectionName['zh-CN'].trim().length).toBeGreaterThan(0);

        if (preset.protocol === 'gemini') {
          expect(preset.baseUrl).toBe('');
          expect(preset.baseUrlEditable).toBe(false);
        } else if (preset.baseUrl.length > 0) {
          expect(isStructurallyValidBaseUrl(preset.baseUrl)).toBe(true);
          if (preset.baseUrl.startsWith('https://')) {
            const host = extractHostname(preset.baseUrl);
            expect(
              allowedHostSet.has(host),
              `Preset ${preset.presetId} host ${host} must be in PROVIDER_CATALOG_ALLOWED_HOSTS`,
            ).toBe(true);
          } else {
            expect(isLocalLoopbackUrl(preset.baseUrl)).toBe(true);
          }
        }

        if (preset.defaultModel.length > 0) {
          expect(isValidModelId(preset.defaultModel, preset.protocol)).toBe(true);
        }
        for (const model of preset.curatedModels) {
          expect(isValidModelId(model.id, preset.protocol)).toBe(true);
          expect(model.label.trim().length).toBeGreaterThan(0);
        }
      }
    }

    // Lookup helpers & Gemini 4 upgrade invariants
    expect(getProviderPreset('anthropic-api')?.protocol).toBe('anthropic');
    expect(getProviderPreset('minimax-cn-subscription')?.baseUrl).toBe(
      'https://api.minimax.cn/anthropic',
    );
    expect(getProviderPreset('qwen-token-plan-cn')?.baseUrl).toBe(
      'https://token-plan.maas.qianwenaiapi.com/compatible-mode/v1',
    );
    expect(getProviderService('alibaba-model-studio')?.plans).toHaveLength(5);
    expect(findProviderPresetByService('kimi')?.presetId).toBe('kimi-coding');
    expect(getProviderPreset('nonexistent')).toBeUndefined();

    const geminiPreset = getProviderPreset('google-gemini');
    expect(geminiPreset?.defaultModel).toBe('gemini-4-hydrogen');
    expect(geminiPreset?.curatedModels.map((m) => m.id)).toEqual([
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-4-argon',
      'gemini-4-carbon',
    ]);

    const openRouterPreset = getProviderPreset('openrouter-api');
    expect(openRouterPreset?.curatedModels.map((m) => m.id)).toContain('google/gemini-4-hydrogen');

    // Zero deprecated gemini-2.5-*, gemini-2.0-*, or gemini-1.5-* across all presets
    for (const preset of PROVIDER_PRESETS) {
      expect(preset.defaultModel).not.toMatch(/gemini-(?:1\.5|2\.0|2\.5)/i);
      for (const m of preset.curatedModels) {
        expect(m.id).not.toMatch(/gemini-(?:1\.5|2\.0|2\.5)/i);
      }
    }
  });

  it('defines all 31 official HTTPS hosts as a superset of LLM_ALLOWED_HOSTS', () => {
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toHaveLength(31);
    expect(new Set(PROVIDER_CATALOG_ALLOWED_HOSTS).size).toBe(31);
    for (const host of LLM_ALLOWED_HOSTS) {
      expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain(host);
    }
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain('api.anthropic.com');
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain('api.minimax.io');
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain('api.minimax.cn');
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain('dashscope.aliyuncs.com');
    expect(PROVIDER_CATALOG_ALLOWED_HOSTS).toContain('opencode.ai');
  });
});

describe('OpenCode Zen & OpenCode Go Catalog Parity (pi-ai opencode / opencode-go)', () => {
  it('exposes pi-ai OpenCode constants and endpoints', () => {
    expect(OPENCODE_HOST).toBe('opencode.ai');
    expect(OPENCODE_API_KEY_ENV).toBe('OPENCODE_API_KEY');
    expect(OPENCODE_SESSION_HEADER).toBe('x-opencode-session');
    expect(OPENCODE_CLIENT_HEADER).toBe('x-opencode-client');
    expect(OPENCODE_ZEN_OPENAI_BASE_URL).toBe('https://opencode.ai/inference/openai/v1');
    expect(OPENCODE_ZEN_ANTHROPIC_BASE_URL).toBe('https://opencode.ai/inference/anthropic');
    expect(OPENCODE_GO_OPENAI_BASE_URL).toBe('https://opencode.ai/inference/go/openai/v1');
    expect(OPENCODE_GO_ANTHROPIC_BASE_URL).toBe('https://opencode.ai/inference/go/anthropic');
  });

  it('models OpenCode Zen and OpenCode Go as multi-protocol API-key services', () => {
    const zen = getProviderService('opencode');
    const go = getProviderService('opencode-go');
    expect(zen?.name.en).toBe('OpenCode Zen');
    expect(go?.name.en).toBe('OpenCode Go');
    expect(zen?.plans.map((p) => [p.presetId, p.protocol, p.baseUrl])).toEqual([
      ['opencode', 'openai_compat', OPENCODE_ZEN_OPENAI_BASE_URL],
      ['opencode-anthropic', 'anthropic', OPENCODE_ZEN_ANTHROPIC_BASE_URL],
    ]);
    expect(go?.plans.map((p) => [p.presetId, p.protocol, p.baseUrl])).toEqual([
      ['opencode-go', 'openai_compat', OPENCODE_GO_OPENAI_BASE_URL],
      ['opencode-go-anthropic', 'anthropic', OPENCODE_GO_ANTHROPIC_BASE_URL],
    ]);
    expect(findProviderPresetByService('opencode')?.presetId).toBe('opencode');
    expect(findProviderPresetByService('opencode-go')?.presetId).toBe('opencode-go');

    for (const plan of [...zen!.plans, ...go!.plans]) {
      expect(plan.category).toBe('api');
      expect(plan.authModes).toEqual(['api_key']);
      expect(plan.baseUrlEditable).toBe(false);
      expect(plan.curatedModels.map((m) => m.id)).toContain(plan.defaultModel);
      // Responses-only GPT and Google-only Gemini models are not reachable through these adapters
      for (const model of plan.curatedModels) {
        expect(model.id).not.toMatch(/^(gpt-|gemini-)/);
      }
    }
    expect(getProviderPreset('opencode')?.defaultModel).toBe('deepseek-v4.1-flash');
    expect(getProviderPreset('opencode-anthropic')?.defaultModel).toBe('claude-haiku-5-5');
    expect(getProviderPreset('opencode-go')?.curatedModels.map((m) => m.id)).toContain(
      'kimi-k3.1-pro',
    );
    expect(getProviderPreset('opencode-go-anthropic')?.curatedModels.map((m) => m.id)).toContain(
      'qwen4-max',
    );
  });

  it('detects OpenCode hosts and base URLs without URL globals', () => {
    expect(isOpenCodeHost('opencode.ai')).toBe(true);
    expect(isOpenCodeHost('OpenCode.AI')).toBe(true);
    expect(isOpenCodeHost('opencode.ai.')).toBe(true);
    expect(isOpenCodeHost('api.opencode.ai')).toBe(false);
    expect(isOpenCodeHost('evil-opencode.ai')).toBe(false);
    expect(isOpenCodeHost('notopencode.ai')).toBe(false);
    expect(isOpenCodeHost('opencode.ai.evil.com')).toBe(false);

    expect(isOpenCodeBaseUrl(OPENCODE_ZEN_OPENAI_BASE_URL)).toBe(true);
    expect(isOpenCodeBaseUrl('https://OpenCode.AI./zen/v1')).toBe(true);
    expect(isOpenCodeBaseUrl('https://opencode.ai:443/inference/anthropic')).toBe(true);
    // Rejects plain http://, invalid ports, query/fragment, traversal, subdomains, and IP literals
    expect(isOpenCodeBaseUrl('http://opencode.ai/inference/openai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://opencode.ai:99999/inference/openai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://opencode.ai/inference/openai/v1?x=1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://opencode.ai/inference/openai/v1#frag')).toBe(false);
    expect(isOpenCodeBaseUrl('https://opencode.ai/inference/../openai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://api.openai.com/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://user@opencode.ai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://opencode.ai.evil.com/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('opencode.ai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://api.opencode.ai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://104.18.0.1/inference/openai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl('https://[2606:4700::1]/inference/openai/v1')).toBe(false);
    expect(isOpenCodeBaseUrl(undefined)).toBe(false);
  });

  it('extracts normalized scheme and host while preserving http:// local endpoints', () => {
    expect(extractValidBaseUrlHost('https://OpenCode.AI./inference/openai/v1')).toEqual({
      scheme: 'https',
      host: 'opencode.ai',
    });
    expect(extractValidBaseUrlHost('http://localhost:11434/v1')).toEqual({
      scheme: 'http',
      host: 'localhost',
    });
    expect(extractValidBaseUrlHost('http://127.0.0.1:8080/v1')).toEqual({
      scheme: 'http',
      host: '127.0.0.1',
    });
    expect(extractValidBaseUrlHost('http://[::1]:11434/v1')).toEqual({
      scheme: 'http',
      host: '[::1]',
    });
    expect(extractValidBaseUrlHost('http://opencode.ai/v1')).toEqual({
      scheme: 'http',
      host: 'opencode.ai',
    });
    expect(extractValidBaseUrlHost('https://opencode.ai:0/v1')).toBeNull();
    expect(extractValidBaseUrlHost('https://user:pass@opencode.ai/v1')).toBeNull();
    expect(extractValidBaseUrlHost('https://opencode.ai/v1?q=1')).toBeNull();
    expect(extractValidBaseUrlHost('https://./v1')).toBeNull();
    expect(extractValidBaseUrlHost('http://[]:11434/v1')).toBeNull();
  });

  it('resolves catalog default models across all 4 OpenCode presets by presetId and normalized baseUrl', () => {
    // 1. Direct presetId lookup for all 4 OpenCode presets
    expect(resolveProviderDefaultModel({ provider: 'openai_compat', presetId: 'opencode' })).toBe(
      'deepseek-v4.1-flash',
    );
    expect(
      resolveProviderDefaultModel({ provider: 'anthropic', presetId: 'opencode-anthropic' }),
    ).toBe('claude-haiku-5-5');
    expect(
      resolveProviderDefaultModel({ provider: 'openai_compat', presetId: 'opencode-go' }),
    ).toBe('deepseek-v4.1-flash');
    expect(
      resolveProviderDefaultModel({ provider: 'anthropic', presetId: 'opencode-go-anthropic' }),
    ).toBe('claude-haiku-5-5');

    // 2. Fallback to baseUrl matching (including trailing slashes, trailing dot, uppercase, :443, and endpoint suffixes)
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      }),
    ).toBe('deepseek-v4.1-flash');
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: 'https://OpenCode.AI.:443/inference/go/openai/v1/',
      }),
    ).toBe('deepseek-v4.1-flash');
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: `${OPENCODE_ZEN_OPENAI_BASE_URL}/chat/completions`,
      }),
    ).toBe('deepseek-v4.1-flash');
    expect(
      resolveProviderDefaultModel({
        provider: 'anthropic',
        baseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      }),
    ).toBe('claude-haiku-5-5');
    expect(
      resolveProviderDefaultModel({
        provider: 'anthropic',
        baseUrl: `${OPENCODE_GO_ANTHROPIC_BASE_URL}/v1/messages`,
      }),
    ).toBe('claude-haiku-5-5');

    // 3. Mismatched presetId protocol falls back to baseUrl or returns undefined
    expect(
      resolveProviderDefaultModel({
        provider: 'anthropic',
        presetId: 'opencode',
        baseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      }),
    ).toBe('claude-haiku-5-5');
    expect(
      resolveProviderDefaultModel({
        provider: 'anthropic',
        presetId: 'opencode',
      }),
    ).toBeUndefined();

    // 4. Standard official & local presets and unknown/custom empty-default presets
    expect(resolveProviderDefaultModel({ provider: 'gemini', presetId: 'google-gemini' })).toBe(
      'gemini-4-hydrogen',
    );
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: 'https://api.openai.com/v1/chat/completions',
      }),
    ).toBe('gpt-4.1-mini');
    expect(
      resolveProviderDefaultModel({
        provider: 'anthropic',
        baseUrl: 'https://api.anthropic.com/v1/messages',
      }),
    ).toBe('claude-haiku-4-5');
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: 'http://localhost:11434/v1',
      }),
    ).toBe('qwen2.5:7b');
    expect(
      resolveProviderDefaultModel({ provider: 'openai_compat', presetId: 'lm-studio' }),
    ).toBeUndefined();
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: 'https://custom-gateway.example.com/v1',
      }),
    ).toBeUndefined();
    expect(
      resolveProviderDefaultModel({
        provider: 'openai_compat',
        baseUrl: 'http://opencode.ai/inference/openai/v1',
      }),
    ).toBeUndefined();
  });

  it('accepts OpenCode presets in create and Host BYOK request schemas', () => {
    for (const presetId of [
      'opencode',
      'opencode-anthropic',
      'opencode-go',
      'opencode-go-anthropic',
    ]) {
      const preset = getProviderPreset(presetId)!;
      const created = ProviderCreateRequestSchema.safeParse({
        presetId,
        serviceId: preset.serviceId,
        name: preset.defaultConnectionName.en,
        protocol: preset.protocol,
        authType: 'api_key',
        baseUrl: preset.baseUrl,
        defaultModel: preset.defaultModel,
        apiKey: 'sk-opencode-test-key-1234',
      });
      expect(created.success, presetId).toBe(true);

      const config = HostLlmConfigRequestSchema.safeParse({
        provider: preset.protocol,
        presetId,
        apiKey: 'sk-opencode-test-key-1234',
        model: preset.defaultModel,
        baseUrl: preset.baseUrl,
      });
      expect(config.success, presetId).toBe(true);

      const verify = HostByokVerifyRequestSchema.safeParse({
        provider: preset.protocol,
        presetId,
        apiKey: 'sk-opencode-test-key-1234',
        model: preset.defaultModel,
        baseUrl: preset.baseUrl,
      });
      expect(verify.success, presetId).toBe(true);
    }

    // OpenCode is never keyless
    expect(
      HostByokVerifyRequestSchema.safeParse({
        provider: 'openai_compat',
        presetId: 'opencode',
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      }).success,
    ).toBe(false);
  });
});

describe('Model ID & Pure ES2023 URL Validators', () => {
  it('enforces protocol-aware model ID validation', () => {
    // Gemini / omitted protocol keeps strict LLM_MODEL_REGEX
    expect(isValidModelId('gemini-4-hydrogen')).toBe(true);
    expect(isValidModelId('gemini-4-hydrogen', 'gemini')).toBe(true);
    expect(isValidModelId('gemini-3.5-flash-lite', 'gemini')).toBe(true);
    expect(isValidModelId('gemini-3.1-flash-lite', 'gemini')).toBe(true);
    expect(isValidModelId('models/gemini')).toBe(false);
    expect(isValidModelId('models/gemini', 'gemini')).toBe(false);
    expect(isValidModelId('a'.repeat(65))).toBe(false);
    expect(isValidModelId('..')).toBe(false);

    // OpenAI-compat & Anthropic allow slashes, colons, @ up to 128 chars
    expect(isValidModelId('openai/gpt-4.1-mini', 'openai_compat')).toBe(true);
    expect(isValidModelId('qwen2.5:7b', 'openai_compat')).toBe(true);
    expect(isValidModelId('accounts/fireworks/models/deepseek-v3', 'openai_compat')).toBe(true);
    expect(isValidModelId('claude-haiku-4-5', 'anthropic')).toBe(true);
    expect(isValidModelId('MiniMax-M2.5', 'anthropic')).toBe(true);

    // Rejects traversal, empty segments, trailing slash, spaces, and >128 chars
    expect(isValidModelId('../etc/passwd', 'openai_compat')).toBe(false);
    expect(isValidModelId('foo//bar', 'openai_compat')).toBe(false);
    expect(isValidModelId('foo/', 'openai_compat')).toBe(false);
    expect(isValidModelId('gpt 4', 'openai_compat')).toBe(false);
    expect(isValidModelId('a'.repeat(129), 'openai_compat')).toBe(false);
  });

  it('strictly validates local loopback URLs and blocks Ollama management paths', () => {
    const validLocal = [
      'http://localhost:11434/v1',
      'http://127.0.0.1:11434/v1/chat/completions',
      'http://localhost:1234/v1',
      'http://localhost:8000/v1',
      'http://127.0.0.1:8080/v1',
      'http://[::1]:11434/v1',
    ];
    for (const url of validLocal) {
      expect(isLocalLoopbackUrl(url), `Should allow ${url}`).toBe(true);
      expect(isStructurallyValidBaseUrl(url)).toBe(true);
    }

    const rejectedLocal = [
      'http://localhost:11434',
      'http://localhost:11434/',
      'http://localhost:11434/V1',
      'http://localhost:11434/v1/Chat/Completions',
      'http://127.0.0.1:8080',
      'http://[::1]:11434',
      'http://127.0.0.1:11434/api/pull',
      'http://127.0.0.1:11434/api/delete',
      'http://localhost:11434/api/create',
      'http://localhost:0/v1',
      'http://localhost:70000/v1',
      'https://localhost:11434/v1',
      'http://10.0.0.1:11434/v1',
      'http://169.254.169.254/v1',
      'http://127.0.0.1:11434/v1?x=1',
    ];
    for (const url of rejectedLocal) {
      expect(isLocalLoopbackUrl(url), `Should reject ${url}`).toBe(false);
    }
  });
});

describe('Protocol Backward Compatibility & Server Provider DTO Schemas', () => {
  it('supports anthropic, presetId, and local keyless BYOK while preserving strict guards', () => {
    // Anthropic API key accepted
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'anthropic',
        apiKey: 'sk-ant-api03-valid-key-12345',
        model: 'claude-haiku-4-5',
        baseUrl: 'https://api.anthropic.com',
        presetId: 'anthropic-api',
      }).success,
    ).toBe(true);

    // Claude OAuth subscription token rejected with explicit message
    const oatRes = HostLlmConfigRequestSchema.safeParse({
      provider: 'anthropic',
      apiKey: 'sk-ant-oat01-forbidden-token',
    });
    expect(oatRes.success).toBe(false);
    if (!oatRes.success) {
      expect(oatRes.error.issues[0]?.message).toBe(ANTHROPIC_OAUTH_TOKEN_ERROR);
    }

    // Local loopback keyless openai_compat accepted ONLY with /v1 or /v1/chat/completions
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: '',
        baseUrl: 'http://localhost:11434/v1',
        model: 'qwen2.5:7b',
        presetId: 'ollama',
      }).success,
    ).toBe(true);

    // Bare local loopback without /v1 is rejected for keyless BYOK (aligns with validateProviderUrl)
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: '',
        baseUrl: 'http://localhost:11434',
        model: 'qwen2.5:7b',
      }).success,
    ).toBe(false);

    // Non-local empty apiKey STILL rejected
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'openai_compat',
        apiKey: '',
        baseUrl: 'https://api.openai.com/v1',
      }).success,
    ).toBe(false);

    // Gemini empty apiKey and custom baseUrl STILL rejected
    expect(HostLlmConfigRequestSchema.safeParse({ provider: 'gemini', apiKey: '' }).success).toBe(
      false,
    );
    expect(
      HostLlmConfigRequestSchema.safeParse({
        provider: 'gemini',
        apiKey: 'AIzaValid123456',
        baseUrl: 'https://api.openai.com/v1',
      }).success,
    ).toBe(false);

    // LlmStatusSummary allows presetId, connectionName, and slash model IDs, while stripping secrets
    const dirty = {
      llmMode: 'platform_free' as const,
      hasHostKey: false,
      provider: 'openai_compat' as const,
      model: 'openai/gpt-4.1-mini',
      presetId: 'openrouter-api',
      connectionName: 'OpenRouter',
      apiKey: 'sk-must-not-leak',
      baseUrl: 'https://openrouter.ai/api/v1',
    } as unknown as LlmStatusSummary;

    const clean = toSafeLlmStatusSummary(dirty);
    expect(clean).toEqual({
      llmMode: 'platform_free',
      hasHostKey: false,
      provider: 'openai_compat',
      model: 'openai/gpt-4.1-mini',
      presetId: 'openrouter-api',
      connectionName: 'OpenRouter',
    });
    expect(LlmStatusSummarySchema.safeParse(clean).success).toBe(true);
    expect('apiKey' in clean).toBe(false);
    expect('baseUrl' in clean).toBe(false);
  });

  it('validates all non-secret server connection and management DTO schemas strictly', () => {
    const sampleConnection = {
      connectionId: 'conn_1',
      presetId: 'anthropic-api',
      serviceId: 'anthropic',
      name: 'Anthropic Claude',
      protocol: 'anthropic' as const,
      authType: 'api_key' as const,
      baseUrl: 'https://api.anthropic.com',
      defaultModel: 'claude-haiku-4-5',
      customModels: ['claude-sonnet-4-5'],
      discoveredModels: [{ id: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' }],
      connected: true,
      hasCredential: true,
      verifiedModel: 'claude-haiku-4-5',
      configurationId: 'sha256_abc',
      revision: 1,
      createdAt: '2026-11-25T10:00:00.000Z',
      updatedAt: '2026-11-25T10:00:00.000Z',
    };

    expect(ServerProviderConnectionSchema.safeParse(sampleConnection).success).toBe(true);
    // Secret fields strictly forbidden on ServerProviderConnectionSchema
    expect(
      ServerProviderConnectionSchema.safeParse({
        ...sampleConnection,
        apiKey: 'sk-ant-secret',
      }).success,
    ).toBe(false);

    expect(
      ServerConnectionsFileSchema.safeParse({
        version: 1,
        defaultConnectionId: 'conn_1',
        connections: [sampleConnection],
      }).success,
    ).toBe(true);

    const backendStatus = {
      available: true,
      backend: 'encrypted-file' as const,
      persistent: true,
      detail: 'AES-256-GCM encrypted credential file',
    };
    expect(CredentialBackendStatusSchema.safeParse(backendStatus).success).toBe(true);

    expect(
      ProviderCreateRequestSchema.safeParse({
        presetId: 'openai-api',
        name: 'My OpenAI',
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        apiKey: 'sk-valid-key-123',
      }).success,
    ).toBe(true);

    // Rejects sk-ant-oat* on create
    expect(
      ProviderCreateRequestSchema.safeParse({
        presetId: 'anthropic-api',
        name: 'Bad Claude',
        protocol: 'anthropic',
        authType: 'api_key',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-haiku-4-5',
        apiKey: 'sk-ant-oat01-bad',
      }).success,
    ).toBe(false);

    expect(
      ProviderUpdateRequestSchema.safeParse({
        expectedRevision: 1,
        name: 'Updated Name',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-sonnet-4-5',
        credential: { action: 'keep' },
      }).success,
    ).toBe(true);
    expect(
      ProviderUpdateRequestSchema.safeParse({
        expectedRevision: 2,
        name: 'Updated Name',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-sonnet-4-5',
        credential: { action: 'replace', apiKey: 'sk-ant-api03-new' },
      }).success,
    ).toBe(true);
    expect(
      ProviderConnectRequestSchema.safeParse({ expectedRevision: 1, apiKey: 'sk-test-1' }).success,
    ).toBe(true);
    expect(ProviderDisconnectRequestSchema.safeParse({ expectedRevision: 1 }).success).toBe(true);
    expect(ProviderDefaultRequestSchema.safeParse({ expectedRevision: 1 }).success).toBe(true);
    expect(ProviderVerifyRequestSchema.safeParse({ model: 'gpt-4.1-mini' }).success).toBe(true);
    expect(
      ProviderVerifyResponseSchema.safeParse({
        ok: true,
        model: 'claude-haiku-4-5',
        latencyMs: 142,
        connection: sampleConnection,
      }).success,
    ).toBe(true);
    expect(
      ProviderRefreshResponseSchema.safeParse({
        ok: true,
        models: [{ id: 'claude-haiku-4-5' }],
        connection: sampleConnection,
      }).success,
    ).toBe(true);
    expect(
      ProviderListResponseSchema.safeParse({
        defaultConnectionId: 'conn_1',
        connections: [sampleConnection],
        envFallbackActive: false,
        credentialBackend: backendStatus,
      }).success,
    ).toBe(true);
    expect(
      ProviderAccessResponseSchema.safeParse({
        canManage: true,
        requiresToken: false,
        credentialBackend: backendStatus,
      }).success,
    ).toBe(true);
    expect(
      HostByokVerifyRequestSchema.safeParse({
        provider: 'anthropic',
        useActiveRoomKey: true,
        model: 'claude-haiku-4-5',
      }).success,
    ).toBe(true);
    expect(
      HostByokRefreshRequestSchema.safeParse({
        provider: 'openai_compat',
        baseUrl: 'http://localhost:11434/v1',
      }).success,
    ).toBe(true);
  });
});
