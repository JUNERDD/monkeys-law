import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  ANTHROPIC_OAUTH_TOKEN_ERROR,
  PROVIDER_CATALOG_ALLOWED_HOSTS,
  getProviderPreset,
} from '@monkeys-law/shared';
import { fetch as undiciFetch } from 'undici';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  ANTHROPIC_API_VERSION,
  AnthropicMessagesAdapter,
  DISCOVER_MODELS_MAX_RESPONSE_BYTES,
  FALLBACK_DECK,
  GEMINI_API_REVISION,
  OpenAICompatibleAdapter,
  ProviderRequestError,
  compileWish,
  createLlmProviderAdapter,
  discoverProviderModels,
  redactSecrets,
  validateModelName,
  validateProviderUrl,
  verifyProviderConnection,
  type DnsLookupFn,
  type TransportFetchFn,
} from '../index.js';

describe('AnthropicMessagesAdapter, Local Providers & Catalog Allowlist', () => {
  it('sends x-api-key + anthropic-version headers, normalizes MiniMax /anthropic prefix, and extracts fenced JSON', async () => {
    const captured: Array<{
      url: string;
      headers: Record<string, string>;
      body: Record<string, unknown>;
    }> = [];

    const validMod = {
      title: FALLBACK_DECK[0]!.title,
      monkeyPawNote: FALLBACK_DECK[0]!.monkeyPawNote,
      category: FALLBACK_DECK[0]!.category,
      iconEmoji: FALLBACK_DECK[0]!.iconEmoji,
      fairnessMode: FALLBACK_DECK[0]!.fairnessMode,
      code: FALLBACK_DECK[0]!.code,
    };

    const mockFetch: TransportFetchFn = async (url, init) => {
      captured.push({
        url,
        headers: (init.headers as Record<string, string>) ?? {},
        body: JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>,
      });
      expect(init.redirect).toBe('error');
      return new Response(
        JSON.stringify({
          id: 'msg_123',
          type: 'message',
          content: [
            { type: 'thinking', text: 'ignore non-text block' },
            { type: 'text', text: `\`\`\`json\n${JSON.stringify(validMod)}\n\`\`\`` },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ) as never;
    };

    // 1. Default Anthropic endpoint
    const adapter = createLlmProviderAdapter({
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-test-key-abcdef',
      model: 'claude-haiku-4-5',
      fetchImpl: mockFetch,
    });
    expect(adapter).toBeInstanceOf(AnthropicMessagesAdapter);

    const compileResult = await compileWish({
      wishText: 'make dashes drop banana peels',
      wisherId: 'p1',
      wishEpoch: 'm1:1',
      provider: adapter,
    });
    expect(compileResult.status).toBe('compiled');
    expect(compileResult.attempts).toBe(1);
    expect(captured[0]!.url).toBe('https://api.anthropic.com/v1/messages');
    expect(captured[0]!.headers['x-api-key']).toBe('sk-ant-api03-test-key-abcdef');
    expect(captured[0]!.headers['anthropic-version']).toBe(ANTHROPIC_API_VERSION);
    expect(captured[0]!.body['model']).toBe('claude-haiku-4-5');
    expect(typeof captured[0]!.body['system']).toBe('string');

    // 2. MiniMax /anthropic prefix normalization -> /anthropic/v1/messages
    const minimaxAdapter = new AnthropicMessagesAdapter({
      apiKey: 'mm-api-key-123456',
      model: 'MiniMax-M2.5',
      baseUrl: 'https://api.minimax.io/anthropic',
      fetchImpl: mockFetch,
    });
    const mmRes = await minimaxAdapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2000,
    });
    expect(mmRes.httpStatus).toBe(200);
    expect(captured[1]!.url).toBe('https://api.minimax.io/anthropic/v1/messages');

    // Also test /v1 and /v1/messages suffixes
    expect(validateProviderUrl('anthropic', 'https://api.minimax.cn/anthropic').endpointUrl).toBe(
      'https://api.minimax.cn/anthropic/v1/messages',
    );
    expect(validateProviderUrl('anthropic', 'https://api.anthropic.com/v1').endpointUrl).toBe(
      'https://api.anthropic.com/v1/messages',
    );
    expect(
      validateProviderUrl('anthropic', 'https://api.anthropic.com/v1/messages').endpointUrl,
    ).toBe('https://api.anthropic.com/v1/messages');
  });

  it('rejects sk-ant-oat* tokens, never self-heals on 401, and redacts Anthropic/OpenAI/Gemini keys', async () => {
    expect(
      () =>
        new AnthropicMessagesAdapter({
          apiKey: 'sk-ant-oat01-subscription-token-blocked',
        }),
    ).toThrow(ANTHROPIC_OAUTH_TOKEN_ERROR);

    const secretKey = 'sk-ant-api03-never-leak-998877';
    let calls = 0;
    const adapter = new AnthropicMessagesAdapter({
      apiKey: secretKey,
      fetchImpl: async () => {
        calls += 1;
        return new Response(
          JSON.stringify({
            error: { message: `Invalid x-api-key: ${secretKey}` },
          }),
          { status: 401 },
        ) as never;
      },
    });

    const result = await compileWish({
      wishText: 'bouncy floor',
      wisherId: 'p1',
      wishEpoch: 'm2:1',
      provider: adapter,
    });
    expect(calls).toBe(1);
    expect(result.status).toBe('fallback');
    expect(result.attempts).toBe(1);
    expect(result.errors.join(' ')).not.toContain(secretKey);
    expect(result.errors.join(' ')).not.toContain('Invalid x-api-key');

    // HTTP 200 empty text blocks -> selfHealEligible = true
    const emptyAdapter = new AnthropicMessagesAdapter({
      apiKey: secretKey,
      fetchImpl: async () =>
        new Response(JSON.stringify({ content: [] }), { status: 200 }) as never,
    });
    await expect(
      emptyAdapter.generateJson({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 1000 }),
    ).rejects.toMatchObject({
      kind: 'INVALID_RESPONSE_JSON',
      httpStatus: 200,
      selfHealEligible: true,
    });

    // Redaction covers x-api-key, sk-ant-*, sk-*, AIza*
    const dirty =
      'x-api-key: raw-header-secret sk-ant-api03-abcdefghij sk-proj-1234567890abcdef AIzaSyAbCdEfGhIjKlMnOpQr';
    const clean = redactSecrets(dirty);
    expect(clean).not.toContain('raw-header-secret');
    expect(clean).not.toContain('sk-ant-api03-abcdefghij');
    expect(clean).not.toContain('sk-proj-1234567890abcdef');
    expect(clean).not.toContain('AIzaSyAbCdEfGhIjKlMnOpQr');
  });

  it('enforces SSRF for Anthropic custom hosts and DNS rebinding', async () => {
    expect(() =>
      validateProviderUrl('anthropic', 'https://unlisted.example.test/anthropic'),
    ).toThrow(ProviderRequestError);
    expect(() => validateProviderUrl('anthropic', 'http://localhost:8080/v1')).toThrow(
      ProviderRequestError,
    );

    const rebindingDns: DnsLookupFn = (_hostname, opts, cb) => {
      const callback = typeof opts === 'function' ? opts : cb!;
      const isAll = typeof opts === 'object' && opts !== null && opts.all === true;
      if (isAll) {
        callback(null, [{ address: '169.254.169.254', family: 4 }]);
      } else {
        callback(null, '169.254.169.254', 4);
      }
    };

    const adapter = new AnthropicMessagesAdapter({
      apiKey: 'sk-ant-api03-rebind-test',
      baseUrl: 'https://custom-anthropic.example.test',
      security: { allowCustomBaseUrl: true, dnsLookup: rebindingDns },
    });

    await expect(
      adapter.generateJson({ systemPrompt: 's', userPrompt: 'u', timeoutMs: 2000 }),
    ).rejects.toMatchObject({
      kind: 'SSRF_BLOCKED',
      selfHealEligible: false,
    });
  });

  it('supports allowLocalProviders for loopback /v1 while blocking /api/pull & /api/delete, and allows all 30 catalog hosts', () => {
    // All 30 catalog hosts pass default HTTPS allowlist
    for (const host of PROVIDER_CATALOG_ALLOWED_HOSTS) {
      const validated = validateProviderUrl('openai_compat', `https://${host}/v1`);
      expect(validated.isAllowlistedHost).toBe(true);
      expect(validated.isLocalEndpoint).toBe(false);
    }

    // Protocol-aware model names
    expect(validateModelName('openai/gpt-4.1-mini', 'openai_compat')).toBe('openai/gpt-4.1-mini');
    expect(validateModelName('qwen2.5:7b', 'openai_compat')).toBe('qwen2.5:7b');
    expect(() => validateModelName('models/gemini', 'gemini')).toThrow(ProviderRequestError);

    // Local loopback providers permitted ONLY when allowLocalProviders: true
    const localUrls = [
      ['http://localhost:11434/v1', 'http://localhost:11434/v1/chat/completions'],
      ['http://localhost:1234/v1', 'http://localhost:1234/v1/chat/completions'],
      ['http://localhost:8000/v1', 'http://localhost:8000/v1/chat/completions'],
      ['http://127.0.0.1:8080/v1', 'http://127.0.0.1:8080/v1/chat/completions'],
      ['http://[::1]:11434/v1', 'http://[::1]:11434/v1/chat/completions'],
    ] as const;

    for (const [input, expected] of localUrls) {
      expect(() => validateProviderUrl('openai_compat', input)).toThrow(ProviderRequestError);
      const ok = validateProviderUrl('openai_compat', input, { allowLocalProviders: true });
      expect(ok.endpointUrl).toBe(expected);
      expect(ok.isLocalEndpoint).toBe(true);
    }

    // Keyless OpenAICompatibleAdapter works on allowed local provider
    const localAdapter = new OpenAICompatibleAdapter({
      apiKey: '',
      baseUrl: 'http://localhost:1234/v1',
      model: 'qwen2.5:7b',
      security: { allowLocalProviders: true },
    });
    expect(localAdapter.model).toBe('qwen2.5:7b');

    // Management & non-loopback paths MUST still be blocked even with allowLocalProviders: true
    const blockedLocal = [
      'http://127.0.0.1:11434/api/pull',
      'http://127.0.0.1:11434/api/delete',
      'http://localhost:11434/api/create',
      'http://localhost:1234/v1/files',
      'http://10.0.0.1:8080/v1',
      'http://169.254.169.254/v1',
    ];
    for (const bad of blockedLocal) {
      expect(
        () => validateProviderUrl('openai_compat', bad, { allowLocalProviders: true }),
        `Should block ${bad}`,
      ).toThrow(ProviderRequestError);
    }
  });
});

describe('verifyProviderConnection & discoverProviderModels across all 3 protocols', () => {
  let server: http.Server;
  let serverPort = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/redirect') {
        res.statusCode = 302;
        res.setHeader('Location', 'http://169.254.169.254/latest/meta-data/');
        res.end();
        return;
      }
      if (req.url === '/error-401') {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Secret echoed: sk-should-never-appear-999' }));
        return;
      }
      if (req.url === '/models-overflow-2mib') {
        // Chunked streaming response exceeding 2 MiB DISCOVER_MODELS_MAX_RESPONSE_BYTES without Content-Length
        res.writeHead(200, { 'content-type': 'application/json' });
        const chunk = Buffer.alloc(64 * 1024, 'a');
        let idx = 0;
        const sendNext = (): void => {
          if (res.destroyed || res.writableEnded || idx >= 40) {
            if (!res.writableEnded) {
              res.end();
            }
            return;
          }
          idx += 1;
          res.write(chunk, () => {
            setImmediate(sendNext);
          });
        };
        sendNext();
        return;
      }
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ data: [{ id: 'gpt-4.1-mini' }] }));
    });
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        serverPort = (server.address() as AddressInfo).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
  });

  it('verifies Gemini, Anthropic (incl. MiniMax), OpenAI-compat, and local keyless connections', async () => {
    // 1. Gemini 4 Interactions API verify (gemini-4-hydrogen -> thinking_level: 'low')
    const geminiRes = await verifyProviderConnection({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeVerifyKey123456',
      model: 'gemini-4-hydrogen',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://generativelanguage.googleapis.com/v1/interactions');
        const headers = init.headers as Record<string, string>;
        expect(headers['x-goog-api-key']).toBe('AIzaSyFakeVerifyKey123456');
        expect(headers['Api-Revision']).toBe(GEMINI_API_REVISION);
        const body = JSON.parse(String(init.body)) as {
          model: string;
          input: string;
          store: boolean;
          stream: boolean;
          generation_config: { thinking_level: string; max_output_tokens: number };
        };
        expect(body.model).toBe('gemini-4-hydrogen');
        expect(body.input).toBe('Reply OK.');
        expect(body.store).toBe(false);
        expect(body.stream).toBe(false);
        expect(body.generation_config.thinking_level).toBe('low');
        expect(body.generation_config.max_output_tokens).toBe(512);
        return new Response(
          JSON.stringify({
            id: 'v1_verify',
            status: 'completed',
            steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
          }),
          { status: 200 },
        ) as never;
      },
    });
    expect(geminiRes.ok).toBe(true);
    expect(geminiRes.model).toBe('gemini-4-hydrogen');

    // 1b. Gemini 3.5 Flash-Lite verify uses thinking_level: 'minimal' and max_output_tokens: 512
    const geminiLiteRes = await verifyProviderConnection({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeVerifyKey123456',
      model: 'gemini-3.5-flash-lite',
      fetchImpl: async (_url, init) => {
        const body = JSON.parse(String(init.body)) as {
          generation_config: { thinking_level: string; max_output_tokens: number };
        };
        expect(body.generation_config.thinking_level).toBe('minimal');
        expect(body.generation_config.max_output_tokens).toBe(512);
        return new Response(
          JSON.stringify({
            status: 'completed',
            steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
          }),
          { status: 200 },
        ) as never;
      },
    });
    expect(geminiLiteRes.ok).toBe(true);
    expect(geminiLiteRes.model).toBe('gemini-3.5-flash-lite');

    // 1c. Gemini verify rejects HTTP 200 failed, incomplete/thought-only, in_progress/requires_action, and empty model_output envelopes
    const badGeminiVerifyEnvelopes = [
      { status: 'failed', steps: [] },
      {
        status: 'cancelled',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
      },
      {
        status: 'incomplete',
        steps: [{ type: 'thought', signature: 'sig_1', summary: 'thinking' }],
      },
      {
        status: 'in_progress',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
      },
      {
        status: 'requires_action',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: 'OK' }] }],
      },
      { status: 'completed', steps: [{ type: 'thought', signature: 'sig_1' }] },
    ];
    for (const badEnv of badGeminiVerifyEnvelopes) {
      const badVerify = await verifyProviderConnection({
        provider: 'gemini',
        apiKey: 'AIzaSyFakeVerifyKey123456',
        model: 'gemini-4-hydrogen',
        fetchImpl: async () => new Response(JSON.stringify(badEnv), { status: 200 }) as never,
      });
      expect(badVerify.ok).toBe(false);
      expect(badVerify.errorCode).toBe('INVALID_RESPONSE_JSON');
      expect(badVerify.httpStatus).toBe(200);
    }

    // 2. Anthropic / MiniMax verify
    const anthropicRes = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-verify-key-1234',
      baseUrl: 'https://api.minimax.io/anthropic',
      model: 'MiniMax-M2.5',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://api.minimax.io/anthropic/v1/messages');
        const headers = init.headers as Record<string, string>;
        expect(headers['x-api-key']).toBe('sk-ant-api03-verify-key-1234');
        expect(headers['anthropic-version']).toBe(ANTHROPIC_API_VERSION);
        const body = JSON.parse(String(init.body)) as {
          max_tokens: number;
          response_format?: unknown;
        };
        expect(body.max_tokens).toBe(16);
        expect(body.response_format).toBeUndefined();
        return new Response(JSON.stringify({ content: [{ type: 'text', text: 'OK' }] }), {
          status: 200,
        }) as never;
      },
    });
    expect(anthropicRes.ok).toBe(true);
    expect(anthropicRes.model).toBe('MiniMax-M2.5');

    // 3. Local keyless Ollama verify
    const localRes = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: '',
      baseUrl: 'http://localhost:11434/v1',
      model: 'qwen2.5:7b',
      security: { allowLocalProviders: true },
      fetchImpl: async (url, init) => {
        expect(url).toBe('http://localhost:11434/v1/chat/completions');
        const headers = init.headers as Record<string, string>;
        expect(headers['authorization']).toBeUndefined();
        const body = JSON.parse(String(init.body)) as {
          max_tokens: number;
          response_format?: unknown;
        };
        expect(body.max_tokens).toBe(16);
        expect(body.response_format).toBeUndefined();
        return new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }), {
          status: 200,
        }) as never;
      },
    });
    expect(localRes.ok).toBe(true);

    // 3b. OpenRouter openai_compat with Gemini 4 model uses max_tokens: 512 (never 16) and omits temperature
    const openRouterGeminiVerify = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-or-v1-verify-gemini4',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'google/gemini-4-hydrogen',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://openrouter.ai/api/v1/chat/completions');
        const body = JSON.parse(String(init.body)) as {
          model: string;
          max_tokens: number;
          temperature?: unknown;
          response_format?: unknown;
        };
        expect(body.model).toBe('google/gemini-4-hydrogen');
        expect(body.max_tokens).toBe(512);
        expect(body.temperature).toBeUndefined();
        expect(body.response_format).toBeUndefined();
        return new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }), {
          status: 200,
        }) as never;
      },
    });
    expect(openRouterGeminiVerify.ok).toBe(true);
    expect(openRouterGeminiVerify.model).toBe('google/gemini-4-hydrogen');

    // 4. Rejects sk-ant-oat* token & redacts 401/redirect failures
    const oatFail = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'sk-ant-oat01-blocked-token',
    });
    expect(oatFail.ok).toBe(false);
    expect(oatFail.errorCode).toBe('ANTHROPIC_OAUTH_TOKEN_FORBIDDEN');

    const redirectFail = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-should-never-appear-999',
      fetchImpl: (_url, init) => undiciFetch(`http://127.0.0.1:${serverPort}/redirect`, init),
    });
    expect(redirectFail.ok).toBe(false);
    expect(redirectFail.errorCode).toBe('REDIRECT_BLOCKED');

    const authFail = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-should-never-appear-999',
      fetchImpl: (_url, init) => undiciFetch(`http://127.0.0.1:${serverPort}/error-401`, init),
    });
    expect(authFail.ok).toBe(false);
    expect(authFail.httpStatus).toBe(401);
    expect(authFail.message).not.toContain('sk-should-never-appear-999');
    expect(authFail.message).not.toContain('Secret echoed');
  });

  it('discovers models across Gemini, Anthropic, and OpenAI-compat with strict ID filtering, dedupe, and 200 cap', async () => {
    // 1. Gemini discovery merges curated Gemini 4 & Flash-Lite models cleanly with live responses,
    // filtering deprecated 2.5/2.0/1.5 generations, embeddings, and traversal IDs
    const geminiDisc = await discoverProviderModels({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeDiscoverKey123456',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models');
        expect(init.method).toBe('GET');
        expect((init.headers as Record<string, string>)['x-goog-api-key']).toBe(
          'AIzaSyFakeDiscoverKey123456',
        );
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-4-hydrogen',
                displayName: 'Gemini 4 Hydrogen',
                supportedGenerationMethods: ['generateContent', 'createInteraction'],
              },
              {
                name: 'models/gemini-3.1-flash-lite',
                displayName: 'Gemini 3.1 Flash-Lite',
                supportedGenerationMethods: ['createInteraction'],
              },
              {
                name: 'models/gemini-3.8-flash',
                displayName: 'Gemini 3.8 Flash',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-2.5-flash',
                displayName: 'Gemini 2.5 Flash (Deprecated)',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-2.5-pro',
                displayName: 'Gemini 2.5 Pro (Deprecated)',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-2.0-flash',
                displayName: 'Gemini 2.0 Flash (Shut down)',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/gemini-1.5-pro',
                displayName: 'Gemini 1.5 Pro (Shut down)',
                supportedGenerationMethods: ['generateContent'],
              },
              {
                name: 'models/embedding-001',
                displayName: 'Embedding',
                supportedGenerationMethods: ['embedContent'],
              },
              {
                name: 'models/../evil-model',
                displayName: 'Bad',
                supportedGenerationMethods: ['generateContent'],
              },
            ],
          }),
          { status: 200 },
        ) as never;
      },
    });
    expect(geminiDisc.ok).toBe(true);
    expect(geminiDisc.models).toEqual([
      { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen' },
      { id: 'gemini-4-neon' },
      { id: 'gemini-3.5-flash-lite' },
      { id: 'gemini-3.1-flash-lite', label: 'Gemini 3.1 Flash-Lite' },
      { id: 'gemini-4-argon' },
      { id: 'gemini-4-carbon' },
      { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' },
    ]);

    // 1b. Gemini discovery returns curated Gemini 4 & Flash-Lite models when live list is `{ models: [] }`, and fails cleanly on non-200
    const geminiEmptyDisc = await discoverProviderModels({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeDiscoverKey123456',
      fetchImpl: async () => new Response(JSON.stringify({ models: [] }), { status: 200 }) as never,
    });
    expect(geminiEmptyDisc.ok).toBe(true);
    expect(geminiEmptyDisc.models.map((m) => m.id)).toEqual([
      'gemini-4-hydrogen',
      'gemini-4-neon',
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-4-argon',
      'gemini-4-carbon',
    ]);

    const geminiErrDisc = await discoverProviderModels({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeDiscoverKey123456',
      fetchImpl: async () =>
        new Response(JSON.stringify({ error: 'API key AIzaSyFakeDiscoverKey123456 invalid' }), {
          status: 403,
        }) as never,
    });
    expect(geminiErrDisc.ok).toBe(false);
    expect(geminiErrDisc.httpStatus).toBe(403);
    expect(geminiErrDisc.models).toEqual([]);
    expect(geminiErrDisc.message).not.toContain('AIzaSyFakeDiscoverKey123456');

    // 2. Anthropic discovery handles /anthropic prefix -> /anthropic/v1/models
    const anthropicDisc = await discoverProviderModels({
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-discover-key-1234',
      baseUrl: 'https://api.minimax.io/anthropic',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://api.minimax.io/anthropic/v1/models');
        expect(init.method).toBe('GET');
        const headers = init.headers as Record<string, string>;
        expect(headers['x-api-key']).toBe('sk-ant-api03-discover-key-1234');
        expect(headers['anthropic-version']).toBe(ANTHROPIC_API_VERSION);
        return new Response(
          JSON.stringify({
            data: [
              { id: 'MiniMax-M2.5', display_name: 'MiniMax M2.5' },
              { id: 'MiniMax-M2.5', display_name: 'Duplicate' },
              { id: 'bad//id' },
            ],
          }),
          { status: 200 },
        ) as never;
      },
    });
    expect(anthropicDisc.ok).toBe(true);
    expect(anthropicDisc.models).toEqual([{ id: 'MiniMax-M2.5', label: 'MiniMax M2.5' }]);

    // 3. OpenAI-compat discovery filters invalid IDs, deduplicates, and caps at 200
    const manyModels = [
      { id: '../traversal' },
      { id: 'trailing/' },
      { id: 'openai/gpt-4.1-mini' },
      { id: 'openai/gpt-4.1-mini' },
      ...Array.from({ length: 250 }, (_, idx) => ({ id: `model-${idx}` })),
    ];
    const openaiDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-discover-test-1234',
      baseUrl: 'https://openrouter.ai/api/v1',
      fetchImpl: async (url, init) => {
        expect(url).toBe('https://openrouter.ai/api/v1/models');
        expect(init.method).toBe('GET');
        return new Response(JSON.stringify({ data: manyModels }), { status: 200 }) as never;
      },
    });
    expect(openaiDisc.ok).toBe(true);
    expect(openaiDisc.models).toHaveLength(200);
    expect(openaiDisc.models[0]).toEqual({ id: 'openai/gpt-4.1-mini' });

    // 4. SSRF blocked & zero-leak error on 401
    const ssrfDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-discover-ssrf',
      baseUrl: 'https://evil.unlisted.example.test/v1',
    });
    expect(ssrfDisc.ok).toBe(false);
    expect(ssrfDisc.errorCode).toBe('SSRF_BLOCKED');

    const errDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-should-never-appear-999',
      fetchImpl: (_url, init) => undiciFetch(`http://127.0.0.1:${serverPort}/error-401`, init),
    });
    expect(errDisc.ok).toBe(false);
    expect(errDisc.httpStatus).toBe(401);
    expect(errDisc.message).not.toContain('sk-should-never-appear-999');

    // 5. openai_compat `{ models: [...] }` response shape (strings + object items + invalid ID filtering)
    const modelsShapeDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: '',
      baseUrl: 'http://localhost:11434/v1',
      security: { allowLocalProviders: true },
      fetchImpl: async (url, init) => {
        expect(url).toBe('http://localhost:11434/v1/models');
        expect(init.method).toBe('GET');
        return new Response(
          JSON.stringify({
            models: [
              'qwen2.5:7b',
              { id: 'llama3.2:latest', label: 'Llama 3.2' },
              { name: 'deepseek-r1:8b' },
              { id: '../bad-model' },
              'qwen2.5:7b',
            ],
          }),
          { status: 200 },
        ) as never;
      },
    });
    expect(modelsShapeDisc.ok).toBe(true);
    expect(modelsShapeDisc.models).toEqual([
      { id: 'qwen2.5:7b' },
      { id: 'llama3.2:latest', label: 'Llama 3.2' },
      { id: 'deepseek-r1:8b' },
    ]);

    // 6. 2 MiB DISCOVER_MODELS_MAX_RESPONSE_BYTES streaming overflow rejection
    expect(DISCOVER_MODELS_MAX_RESPONSE_BYTES).toBe(2 * 1024 * 1024);
    const overflowDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: 'sk-overflow-test-1234',
      fetchImpl: (_url, init) =>
        undiciFetch(`http://127.0.0.1:${serverPort}/models-overflow-2mib`, init),
    });
    expect(overflowDisc.ok).toBe(false);
    expect(overflowDisc.errorCode).toBe('RESPONSE_TOO_LARGE');
    expect(overflowDisc.models).toEqual([]);

    // 7. Curated `ollama` preset baseUrl works under `{ allowLocalOllama: true, allowLocalProviders: false }`
    const ollamaPreset = getProviderPreset('ollama')!;
    expect(ollamaPreset.baseUrl).toBe('http://localhost:11434/v1/chat/completions');
    const ollamaEndpoint = validateProviderUrl('openai_compat', ollamaPreset.baseUrl, {
      allowLocalOllama: true,
      allowLocalProviders: false,
    });
    expect(ollamaEndpoint.isLocalOllama).toBe(true);
    expect(ollamaEndpoint.isLocalEndpoint).toBe(true);
    expect(ollamaEndpoint.endpointUrl).toBe('http://localhost:11434/v1/chat/completions');
    expect(() =>
      validateProviderUrl('openai_compat', 'http://localhost:11434/api/pull', {
        allowLocalOllama: true,
        allowLocalProviders: false,
      }),
    ).toThrow(ProviderRequestError);
    expect(() =>
      validateProviderUrl('openai_compat', 'http://localhost:1234/v1', {
        allowLocalOllama: true,
        allowLocalProviders: false,
      }),
    ).toThrow(ProviderRequestError);

    const ollamaDisc = await discoverProviderModels({
      provider: 'openai_compat',
      apiKey: '',
      baseUrl: ollamaPreset.baseUrl,
      security: { allowLocalOllama: true, allowLocalProviders: false },
      fetchImpl: async (url, init) => {
        expect(url).toBe('http://localhost:11434/v1/models');
        expect(init.method).toBe('GET');
        return new Response(JSON.stringify({ data: [{ id: 'qwen2.5:7b' }] }), {
          status: 200,
        }) as never;
      },
    });
    expect(ollamaDisc.ok).toBe(true);
    expect(ollamaDisc.models).toEqual([{ id: 'qwen2.5:7b' }]);
  });

  it('handles verifyProviderConnection INVALID_RESPONSE_JSON, TIMEOUT, ABORTED, non-local empty key, and custom/local empty model guards', async () => {
    // 1. Malformed JSON -> INVALID_RESPONSE_JSON
    const badJsonRes = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-verify-malformed-1234',
      model: 'gpt-4.1-mini',
      fetchImpl: async () => new Response('{not valid json', { status: 200 }) as never,
    });
    expect(badJsonRes.ok).toBe(false);
    expect(badJsonRes.errorCode).toBe('INVALID_RESPONSE_JSON');
    expect(badJsonRes.httpStatus).toBe(200);

    // 2. Unexpected envelope -> INVALID_RESPONSE_JSON
    const badEnvelopeRes = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-verify-envelope',
      model: 'claude-haiku-4-5',
      fetchImpl: async () => new Response(JSON.stringify({ ok: true }), { status: 200 }) as never,
    });
    expect(badEnvelopeRes.ok).toBe(false);
    expect(badEnvelopeRes.errorCode).toBe('INVALID_RESPONSE_JSON');
    expect(badEnvelopeRes.httpStatus).toBe(200);

    // 3. TIMEOUT propagation
    const timeoutRes = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-verify-timeout-1234',
      model: 'gpt-4.1-mini',
      timeoutMs: 60,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted by timeout')), {
            once: true,
          });
        }),
    });
    expect(timeoutRes.ok).toBe(false);
    expect(timeoutRes.errorCode).toBe('TIMEOUT');

    // 4. ABORTED signal propagation (both pre-aborted and mid-flight)
    const preAborted = new AbortController();
    preAborted.abort();
    const preAbortRes = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-verify-abort-1234',
      model: 'gpt-4.1-mini',
      signal: preAborted.signal,
      fetchImpl: async () => {
        throw new Error('should not dispatch');
      },
    });
    expect(preAbortRes.ok).toBe(false);
    expect(preAbortRes.errorCode).toBe('ABORTED');

    const liveAborter = new AbortController();
    const midAbortPromise = verifyProviderConnection({
      provider: 'gemini',
      apiKey: 'AIzaSyFakeAbortVerifyKey123456',
      model: 'gemini-4-hydrogen',
      signal: liveAborter.signal,
      fetchImpl: (_url, init) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('caller abort')), {
            once: true,
          });
        }),
    });
    setTimeout(() => liveAborter.abort(), 20);
    const midAbortRes = await midAbortPromise;
    expect(midAbortRes.ok).toBe(false);
    expect(midAbortRes.errorCode).toBe('ABORTED');

    // 5. Non-local empty API key -> INVALID_CONFIG
    const emptyKeyOpenAi = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: '',
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4.1-mini',
    });
    expect(emptyKeyOpenAi.ok).toBe(false);
    expect(emptyKeyOpenAi.errorCode).toBe('INVALID_CONFIG');

    const emptyKeyGemini = await verifyProviderConnection({
      provider: 'gemini',
      apiKey: '',
    });
    expect(emptyKeyGemini.ok).toBe(false);
    expect(emptyKeyGemini.errorCode).toBe('INVALID_CONFIG');

    // 6. Empty/omitted model on local/custom endpoints without a catalog default -> INVALID_CONFIG
    const missingModelCases = [
      {
        provider: 'openai_compat' as const,
        apiKey: '',
        baseUrl: 'http://localhost:1234/v1',
        model: '',
        security: { allowLocalProviders: true },
      },
      {
        provider: 'openai_compat' as const,
        apiKey: 'sk-custom-key-1234',
        baseUrl: 'https://custom.example.test/v1',
        security: { allowCustomBaseUrl: true },
      },
      {
        provider: 'anthropic' as const,
        apiKey: 'sk-ant-api03-custom-1234',
        baseUrl: 'https://custom.example.test/anthropic',
        model: '   ',
        security: { allowCustomBaseUrl: true },
      },
    ];

    for (const cfg of missingModelCases) {
      const res = await verifyProviderConnection({
        ...cfg,
        fetchImpl: async () => {
          throw new Error('must not call fetch when model is missing on custom/local endpoint');
        },
      });
      expect(res).toEqual({
        ok: false,
        model: '',
        latencyMs: 0,
        errorCode: 'INVALID_CONFIG',
        message: 'A model ID is required to verify this provider.',
      });
    }

    // Catalog presets (e.g. MiniMax) resolve their curated catalog default (never claude-haiku-4-5)
    const defaultMiniMaxRes = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'mm-api-key-1234',
      baseUrl: 'https://api.minimax.io/anthropic',
      model: '',
      fetchImpl: async () =>
        new Response(JSON.stringify({ content: [{ type: 'text', text: 'OK' }] }), {
          status: 200,
        }) as never,
    });
    expect(defaultMiniMaxRes.ok).toBe(true);
    expect(defaultMiniMaxRes.model).toBe('MiniMax-M2.5');

    // Default official OpenAI & Anthropic without explicit model still fall back to built-in defaults
    const defaultOpenAiRes = await verifyProviderConnection({
      provider: 'openai_compat',
      apiKey: 'sk-default-openai-1234',
      baseUrl: 'https://api.openai.com/v1',
      fetchImpl: async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: 'OK' } }] }), {
          status: 200,
        }) as never,
    });
    expect(defaultOpenAiRes.ok).toBe(true);
    expect(defaultOpenAiRes.model).toBe('gpt-4.1-mini');

    const defaultAnthropicRes = await verifyProviderConnection({
      provider: 'anthropic',
      apiKey: 'sk-ant-api03-default-1234',
      baseUrl: 'https://api.anthropic.com',
      fetchImpl: async () =>
        new Response(JSON.stringify({ content: [{ type: 'text', text: 'OK' }] }), {
          status: 200,
        }) as never,
    });
    expect(defaultAnthropicRes.ok).toBe(true);
    expect(defaultAnthropicRes.model).toBe('claude-haiku-4-5');
  });
});
