import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  COMPILE_GEMINI_MAX_OUTPUT_TOKENS,
  COMPILE_HTTP_MAX_RESPONSE_BYTES,
  LLM_ALLOWED_HOSTS,
} from '@monkeys-law/shared';
import { fetch as undiciFetch } from 'undici';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_ORIGIN,
  GEMINI_API_REVISION,
  GEMINI_INTERACTIONS_BETA_PATH,
  GeminiFlashAdapter,
  OpenAICompatibleAdapter,
  ProviderRequestError,
  createSsrfSafeLookup,
  extractInteractionsOutputText,
  getGeminiInteractionFailureStatus,
  getGeminiThinkingLevel,
  isDeprecatedGeminiModel,
  isGlobalUnicastIp,
  redactSecrets,
  validateModelName,
  validateProviderUrl,
  type DnsLookupFn,
  type TransportFetchFn,
} from '../index.js';

describe('T-TOK-03: SSRF Defense, Allowlists, Global-Unicast DNS Policy, Response Cap & Redaction', () => {
  let server: http.Server;
  let serverPort = 0;
  let streamedChunksSent = 0;

  beforeAll(async () => {
    server = http.createServer((req, res) => {
      if (req.url === '/redirect-302') {
        res.statusCode = 302;
        res.setHeader('Location', 'http://169.254.169.254/latest/meta-data/');
        res.end();
        return;
      }

      if (req.url === '/chunked-overflow') {
        // Chunked response with NO Content-Length header, streaming 32 x 8 KB = 256 KB (> 64 KB cap)
        streamedChunksSent = 0;
        res.writeHead(200, { 'content-type': 'application/json' });
        const chunk = Buffer.alloc(8192, 'a');
        let idx = 0;
        const sendNext = (): void => {
          if (res.destroyed || res.writableEnded || idx >= 32) {
            if (!res.writableEnded) {
              res.end();
            }
            return;
          }
          idx += 1;
          streamedChunksSent += 1;
          res.write(chunk, () => {
            setTimeout(sendNext, 5);
          });
        };
        sendNext();
        return;
      }

      if (req.url === '/error-401-echo') {
        res.writeHead(401, { 'content-type': 'application/json' });
        res.end(
          JSON.stringify({
            error: {
              message:
                'Incorrect API key provided: sk-secret-byok-token-9999 at https://api.openai.com/v1/chat/completions',
            },
          }),
        );
        return;
      }

      res.writeHead(200, { 'content-type': 'application/json' });
      res.end(
        JSON.stringify({
          choices: [{ message: { content: '{"ok":true}' } }],
        }),
      );
    });

    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        serverPort = addr.port;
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

  it('enforces default 6-host HTTPS allowlist and rejects malformed URLs, credentials, non-443, traversal, bad models, and Gemini custom baseUrl', () => {
    for (const host of LLM_ALLOWED_HOSTS) {
      const validated = validateProviderUrl('openai_compat', `https://${host}/v1`);
      expect(validated.host).toBe(host);
      expect(validated.isAllowlistedHost).toBe(true);
    }

    const rejectedDefaultUrls = [
      'https://evil.example.com/v1',
      'http://api.openai.com/v1/chat/completions',
      'https://user:pass@api.openai.com/v1',
      'https://api.openai.com@evil.com/v1',
      'https://api.openai.com:8443/v1',
      'https://api.openai.com:8080/v1',
      'https://api.openai.com/v1?key=secret',
      'https://api.openai.com/v1#frag',
      'https://api.openai.com/v1/../admin',
      'https://api.openai.com/v1/%2e%2e/admin',
      'https://api.openai.com/v1\\evil',
      'http://127.0.0.1:11434/v1/chat/completions', // blocked when allowLocalOllama=false
    ];

    for (const badUrl of rejectedDefaultUrls) {
      expect(() => validateProviderUrl('openai_compat', badUrl), `Should reject ${badUrl}`).toThrow(
        ProviderRequestError,
      );
    }

    // Strict model regex rejects path traversal and invalid chars
    const badModels = ['../files#', 'models/gemini', 'gpt 4', '..', '', 'a'.repeat(65)];
    for (const badModel of badModels) {
      expect(() => validateModelName(badModel), `Should reject model ${badModel}`).toThrow(
        ProviderRequestError,
      );
    }
    expect(validateModelName('gemini-4-hydrogen')).toBe('gemini-4-hydrogen');
    expect(validateModelName('gpt-4.1-mini')).toBe('gpt-4.1-mini');

    // Gemini MUST reject ANY custom baseUrl (even allowlisted hosts!)
    expect(
      () =>
        new GeminiFlashAdapter({
          apiKey: 'AIzaTestKey12345',
          baseUrl: 'https://generativelanguage.googleapis.com',
        }),
    ).toThrow(ProviderRequestError);
    expect(
      () =>
        new GeminiFlashAdapter({
          apiKey: 'AIzaTestKey12345',
          baseUrl: 'https://evil.example.com',
        }),
    ).toThrow(ProviderRequestError);
  });

  it('sends Gemini 4 Interactions API requests to /v1/interactions with x-goog-api-key + Api-Revision, store:false, thinking_level, response_format schema, and parses steps[]', async () => {
    expect(DEFAULT_GEMINI_MODEL).toBe('gemini-4-hydrogen');

    let capturedUrl = '';
    let capturedHeaders: Record<string, string> = {};
    let capturedBody = '';

    const mockFetch: TransportFetchFn = async (url, init) => {
      capturedUrl = url;
      capturedHeaders = (init.headers as Record<string, string>) ?? {};
      capturedBody = String(init.body ?? '');
      expect(init.redirect).toBe('error');
      return new Response(
        JSON.stringify({
          id: 'v1_test_interaction',
          status: 'completed',
          steps: [
            { type: 'thought', signature: 'sig_123', summary: 'reasoning' },
            {
              type: 'model_output',
              content: [{ type: 'text', text: '{"title":"Ok"}' }],
            },
          ],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ) as never;
    };

    const adapter = new GeminiFlashAdapter({
      apiKey: 'gemini-secret-key-xyz',
      fetchImpl: mockFetch,
    });

    const res = await adapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2000,
    });

    expect(res.httpStatus).toBe(200);
    expect(res.rawText).toBe('{"title":"Ok"}');
    expect(capturedUrl).toBe('https://generativelanguage.googleapis.com/v1/interactions');
    expect(capturedUrl).not.toContain('key=');
    expect(capturedHeaders['x-goog-api-key']).toBe('gemini-secret-key-xyz');
    expect(capturedHeaders['Api-Revision']).toBe(GEMINI_API_REVISION);

    const parsedBody = JSON.parse(capturedBody) as Record<string, unknown>;
    expect(parsedBody['model']).toBe('gemini-4-hydrogen');
    expect(parsedBody['system_instruction']).toBe('sys');
    expect(parsedBody['input']).toBe('usr');
    expect(parsedBody['store']).toBe(false);
    expect(parsedBody['stream']).toBe(false);

    const genConfig = parsedBody['generation_config'] as Record<string, unknown>;
    expect(genConfig['thinking_level']).toBe('low');
    expect(genConfig['max_output_tokens']).toBe(COMPILE_GEMINI_MAX_OUTPUT_TOKENS);
    expect(genConfig['temperature']).toBeUndefined();
    expect(genConfig['top_p']).toBeUndefined();
    expect(genConfig['top_k']).toBeUndefined();
    expect(genConfig['thinkingConfig']).toBeUndefined();

    const responseFormat = parsedBody['response_format'] as Record<string, unknown>;
    expect(responseFormat['type']).toBe('text');
    expect(responseFormat['mime_type']).toBe('application/json');
    expect(responseFormat['schema']).toBeDefined();

    // gemini-3.5-flash-lite uses thinking_level: 'minimal'
    let liteBody = '';
    const liteAdapter = new GeminiFlashAdapter({
      apiKey: 'gemini-secret-key-xyz',
      model: 'gemini-3.5-flash-lite',
      fetchImpl: async (_url, init) => {
        liteBody = String(init.body ?? '');
        return new Response(
          JSON.stringify({
            steps: [
              { type: 'model_output', content: [{ type: 'text', text: '{"title":"Lite"}' }] },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });
    const liteRes = await liteAdapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2000,
    });
    expect(liteRes.rawText).toBe('{"title":"Lite"}');
    const parsedLiteBody = JSON.parse(liteBody) as {
      model: string;
      generation_config: { thinking_level: string };
    };
    expect(parsedLiteBody.model).toBe('gemini-3.5-flash-lite');
    expect(parsedLiteBody.generation_config.thinking_level).toBe('minimal');

    // Only gemini-3.5-flash-lite uses 'minimal'; gemini-3.1-flash-lite and Gemini 4 models strictly use 'low'
    expect(getGeminiThinkingLevel('gemini-3.5-flash-lite')).toBe('minimal');
    expect(getGeminiThinkingLevel('gemini-3.1-flash-lite')).toBe('low');
    expect(getGeminiThinkingLevel('gemini-4-hydrogen')).toBe('low');
    expect(getGeminiThinkingLevel('gemini-4-neon')).toBe('low');

    // Multi-step thought + multi-part model_output concatenation matches SDK output_text semantics
    const multiStepAdapter = new GeminiFlashAdapter({
      apiKey: 'gemini-secret-key-xyz',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            id: 'v1_multi',
            status: 'completed',
            steps: [
              {
                type: 'thought',
                signature: 'sig_1',
                summary: [{ type: 'text', text: 'plan' }],
              },
              {
                type: 'model_output',
                content: [
                  { type: 'text', text: '{"title":' },
                  { type: 'text', text: '"Split' },
                ],
              },
              { type: 'model_output', content: [{ type: 'text', text: 'Part"}' }] },
            ],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never,
    });
    const multiStepRes = await multiStepAdapter.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2000,
    });
    expect(multiStepRes.rawText).toBe('{"title":"SplitPart"}');

    // SDK output_text semantics: only concatenates trailing consecutive text blocks from trailing model_output steps
    expect(
      extractInteractionsOutputText({
        steps: [
          { type: 'model_output', content: [{ type: 'text', text: 'stale preamble' }] },
          { type: 'thought', signature: 'sig_2', summary: [{ type: 'text', text: 'rethink' }] },
          {
            type: 'model_output',
            content: [
              { type: 'text', text: 'ignored before media' },
              { type: 'image', mime_type: 'image/png', data: 'AAAA' },
              { type: 'text', text: '{"title":' },
              { type: 'text', text: '"Final"}' },
            ],
          },
        ],
      }),
    ).toBe('{"title":"Final"}');
    expect(
      extractInteractionsOutputText({
        steps: [
          {
            type: 'model_output',
            content: [
              { type: 'text', text: '{"title":' },
              { type: 'text', text: '"WithTrailingMedia"}' },
              { type: 'image', mime_type: 'image/png', data: 'BBBB' },
            ],
          },
        ],
      }),
    ).toBe('{"title":"WithTrailingMedia"}');
    expect(
      extractInteractionsOutputText({
        steps: [
          { type: 'model_output', content: [{ type: 'text', text: 'pre-tool' }] },
          { type: 'function_call', id: 'fc_1', name: 'lookup', arguments: {} },
        ],
      }),
    ).toBe('');
    expect(extractInteractionsOutputText({ status: 'completed' })).toBeNull();

    // Opt-in apiVersion: 'v1beta' and explicit store: true keep fixed Google origin & x-goog-api-key auth
    let betaUrl = '';
    let betaBody: Record<string, unknown> = {};
    const betaAdapter = new GeminiFlashAdapter({
      apiKey: 'gemini-secret-key-xyz',
      apiVersion: 'v1beta',
      store: true,
      fetchImpl: async (url, init) => {
        betaUrl = url;
        betaBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({
            status: 'completed',
            steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"ok":true}' }] }],
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });
    expect(betaAdapter.apiVersion).toBe('v1beta');
    await betaAdapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
    expect(betaUrl).toBe(`${GEMINI_API_ORIGIN}${GEMINI_INTERACTIONS_BETA_PATH}`);
    expect(betaBody['store']).toBe(true);

    // Invalid apiVersion is rejected
    expect(
      () =>
        new GeminiFlashAdapter({
          apiKey: 'gemini-secret-key-xyz',
          apiVersion: 'v2' as never,
        }),
    ).toThrow(ProviderRequestError);

    // Deprecated Gemini model filter helper
    expect(isDeprecatedGeminiModel('gemini-2.5-flash')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-2.5-pro')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-2.0-flash-lite')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-1.5-pro')).toBe(true);
    expect(isDeprecatedGeminiModel('models/gemini-2.5-flash')).toBe(true);
    expect(isDeprecatedGeminiModel('google/gemini-2.0-flash')).toBe(true);
    expect(isDeprecatedGeminiModel('gemini-4-hydrogen')).toBe(false);
    expect(isDeprecatedGeminiModel('gemini-4-neon')).toBe(false);
    expect(isDeprecatedGeminiModel('gemini-4-argon')).toBe(false);
    expect(isDeprecatedGeminiModel('gemini-4-carbon')).toBe(false);
    expect(isDeprecatedGeminiModel('gemini-3.5-flash-lite')).toBe(false);
    expect(isDeprecatedGeminiModel('gemini-3.1-flash-lite')).toBe(false);

    // Non-completed status detector
    expect(getGeminiInteractionFailureStatus({ status: 'completed' })).toBeNull();
    expect(getGeminiInteractionFailureStatus({ steps: [] })).toBeNull();
    expect(getGeminiInteractionFailureStatus({ status: 'incomplete' })).toBe('incomplete');
    expect(getGeminiInteractionFailureStatus({ status: 'failed' })).toBe('failed');
    expect(getGeminiInteractionFailureStatus({ status: 'cancelled' })).toBe('cancelled');
    expect(getGeminiInteractionFailureStatus({ status: 'in_progress' })).toBe('in_progress');
    expect(getGeminiInteractionFailureStatus({ status: 'queued' })).toBe('queued');
    expect(getGeminiInteractionFailureStatus({ status: 'requires_action' })).toBe(
      'requires_action',
    );
    expect(getGeminiInteractionFailureStatus({ status: 'requires_continuation' })).toBe(
      'requires_continuation',
    );

    // Non-happy HTTP 200 Gemini envelopes: thought-only/incomplete, failed, in_progress, requires_action MUST fail as INVALID_RESPONSE_JSON
    const badEnvelopes = [
      {
        status: 'incomplete',
        steps: [{ type: 'thought', signature: 'sig_only', summary: 'truncated' }],
      },
      {
        status: 'failed',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"title":"Partial"}' }] }],
      },
      {
        status: 'in_progress',
        steps: [{ type: 'model_output', content: [{ type: 'text', text: '{"title":"Partial"}' }] }],
      },
      {
        status: 'requires_action',
        steps: [{ type: 'function_call', id: 'fc_1', name: 'tool', arguments: {} }],
      },
      {
        status: 'completed',
        steps: [{ type: 'thought', signature: 'sig_only' }],
      },
    ];
    for (const badEnv of badEnvelopes) {
      const badAdapter = new GeminiFlashAdapter({
        apiKey: 'gemini-secret-key-xyz',
        fetchImpl: async () =>
          new Response(JSON.stringify(badEnv), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          }) as never,
      });
      await expect(
        badAdapter.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 }),
      ).rejects.toMatchObject({
        kind: 'INVALID_RESPONSE_JSON',
        httpStatus: 200,
        selfHealEligible: true,
      });
    }

    // OpenRouter openai_compat with Gemini 4 model omits deprecated temperature & uses 8192 max_tokens
    let openRouterGeminiBody: Record<string, unknown> = {};
    const openRouterGemini = new OpenAICompatibleAdapter({
      apiKey: 'sk-or-v1-test-key',
      baseUrl: 'https://openrouter.ai/api/v1',
      model: 'google/gemini-4-hydrogen',
      fetchImpl: async (_url, init) => {
        openRouterGeminiBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"title":"OR"}' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });
    const orRes = await openRouterGemini.generateJson({
      systemPrompt: 'sys',
      userPrompt: 'usr',
      timeoutMs: 2000,
    });
    expect(orRes.rawText).toBe('{"title":"OR"}');
    expect(openRouterGeminiBody['temperature']).toBeUndefined();
    expect(openRouterGeminiBody['max_tokens']).toBe(COMPILE_GEMINI_MAX_OUTPUT_TOKENS);

    // Non-Gemini-4 OpenAI-compat models keep temperature: 0.7 and max_tokens: 900
    let standardOpenAiBody: Record<string, unknown> = {};
    const standardOpenAi = new OpenAICompatibleAdapter({
      apiKey: 'sk-standard-test-key',
      model: 'gpt-4.1-mini',
      fetchImpl: async (_url, init) => {
        standardOpenAiBody = JSON.parse(String(init.body ?? '{}')) as Record<string, unknown>;
        return new Response(
          JSON.stringify({ choices: [{ message: { content: '{"title":"Std"}' } }] }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        ) as never;
      },
    });
    await standardOpenAi.generateJson({ systemPrompt: 'sys', userPrompt: 'usr', timeoutMs: 2000 });
    expect(standardOpenAiBody['temperature']).toBe(0.7);
    expect(standardOpenAiBody['max_tokens']).toBe(900);
  });

  it('rejects 302 redirects and aborts chunked >128KB streaming responses (without Content-Length) mid-stream against a real HTTP server', async () => {
    // 1. Real 302 redirect rejection (redirect: 'error')
    const redirectFetch: TransportFetchFn = (_url, init) =>
      undiciFetch(`http://127.0.0.1:${serverPort}/redirect-302`, init);

    const redirectAdapter = new OpenAICompatibleAdapter({
      apiKey: 'sk-test-redirect-key',
      fetchImpl: redirectFetch,
    });

    await expect(
      redirectAdapter.generateJson({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        timeoutMs: 2000,
      }),
    ).rejects.toMatchObject({
      name: 'ProviderRequestError',
      kind: 'REDIRECT_BLOCKED',
      selfHealEligible: false,
    });

    // 2. Real chunked streaming server without Content-Length exceeding 64 KB cap
    const overflowFetch: TransportFetchFn = (_url, init) =>
      undiciFetch(`http://127.0.0.1:${serverPort}/chunked-overflow`, init);

    const overflowAdapter = new OpenAICompatibleAdapter({
      apiKey: 'sk-test-overflow-key',
      security: { maxResponseBytes: COMPILE_HTTP_MAX_RESPONSE_BYTES },
      fetchImpl: overflowFetch,
    });

    await expect(
      overflowAdapter.generateJson({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        timeoutMs: 3000,
      }),
    ).rejects.toMatchObject({
      name: 'ProviderRequestError',
      kind: 'RESPONSE_TOO_LARGE',
      selfHealEligible: false,
    });

    // Stream was aborted well before all 32 chunks (256 KB) finished (> 128 KB cap triggers around chunk 17)
    expect(streamedChunksSent).toBeLessThan(28);
  });

  it('redacts full URLs, auth headers, API key strings, and raw 401 upstream response bodies in errors', async () => {
    const secretKey = 'sk-secret-byok-token-9999';
    const err401Fetch: TransportFetchFn = (_url, init) =>
      undiciFetch(`http://127.0.0.1:${serverPort}/error-401-echo`, init);

    const adapter = new OpenAICompatibleAdapter({
      apiKey: secretKey,
      fetchImpl: err401Fetch,
    });

    let caught: unknown;
    try {
      await adapter.generateJson({
        systemPrompt: 'sys',
        userPrompt: 'usr',
        timeoutMs: 2000,
      });
    } catch (err: unknown) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ProviderRequestError);
    const providerErr = caught as ProviderRequestError;
    expect(providerErr.kind).toBe('HTTP_ERROR');
    expect(providerErr.httpStatus).toBe(401);
    expect(providerErr.selfHealEligible).toBe(false);
    expect(providerErr.message).not.toContain(secretKey);
    expect(providerErr.message).not.toContain('https://');
    expect(providerErr.message).not.toContain('Incorrect API key provided');

    // Direct redactSecrets verification
    const dirty =
      'Failed POST https://generativelanguage.googleapis.com/v1?key=abc123 Authorization: Bearer tok_999 x-goog-api-key: my-key-777';
    const redacted = redactSecrets(dirty, ['my-key-777', 'tok_999']);
    expect(redacted).not.toContain('https://');
    expect(redacted).not.toContain('my-key-777');
    expect(redacted).not.toContain('tok_999');
    expect(redacted).not.toContain('abc123');
  });

  it('ALLOW_LOCAL_OLLAMA=true allows ONLY exact /v1/chat/completions and strictly rejects /api/pull & /api/delete', () => {
    const okLoopback = validateProviderUrl(
      'openai_compat',
      'http://127.0.0.1:11434/v1/chat/completions',
      { allowLocalOllama: true },
    );
    expect(okLoopback.isLocalOllama).toBe(true);
    expect(okLoopback.endpointUrl).toBe('http://127.0.0.1:11434/v1/chat/completions');

    const okLocalhost = validateProviderUrl(
      'openai_compat',
      'http://localhost:11434/v1/chat/completions',
      { allowLocalOllama: true },
    );
    expect(okLocalhost.isLocalOllama).toBe(true);

    const rejectedOllamaUrls = [
      'http://127.0.0.1:11434/api/pull',
      'http://127.0.0.1:11434/api/delete',
      'http://localhost:11434/api/pull',
      'http://localhost:11434/api/delete',
      'http://127.0.0.1:11434/v1',
      'http://127.0.0.1:11435/v1/chat/completions',
      'http://127.0.0.1:11434/v1/chat/completions?foo=1',
      'http://127.0.0.1:11434/v1/chat/completions/../api/delete',
    ];

    for (const badUrl of rejectedOllamaUrls) {
      expect(
        () => validateProviderUrl('openai_compat', badUrl, { allowLocalOllama: true }),
        `Ollama should reject ${badUrl}`,
      ).toThrow(ProviderRequestError);
    }
  });

  it('ALLOW_CUSTOM_LLM_BASE_URL=true rejects ALL IP literals BEFORE fetch() is ever invoked', () => {
    const fetchSpy = vi.fn<TransportFetchFn>();
    const ipLiteralUrls = [
      'https://127.0.0.1/v1',
      'https://0x7f000001/v1',
      'https://2130706433/v1',
      'https://[::1]/v1',
      'https://[::ffff:127.0.0.1]/v1',
      'https://169.254.169.254/v1',
      'https://100.100.100.200/v1',
      'https://0.0.0.0/v1',
      'https://localhost/v1',
      'https://localhost./v1',
      'https://sub.localhost./v1',
    ];

    for (const ipUrl of ipLiteralUrls) {
      expect(
        () =>
          new OpenAICompatibleAdapter({
            apiKey: 'sk-custom-key',
            baseUrl: ipUrl,
            security: { allowCustomBaseUrl: true },
            fetchImpl: fetchSpy,
          }),
        `Custom baseUrl must reject IP literal before fetch: ${ipUrl}`,
      ).toThrow(ProviderRequestError);
    }

    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('enforces strict Global-Unicast IPv4/IPv6 policy across all reserved/private/IMDS/mapped CIDRs', () => {
    const blockedIps = [
      '0.0.0.0',
      '0.1.2.3',
      '10.0.0.1',
      '100.64.0.1',
      '100.100.100.200', // Alibaba Cloud IMDS
      '100.127.255.254',
      '127.0.0.1',
      '127.255.255.254',
      '169.254.169.254', // Cloud IMDS
      '172.16.0.1',
      '172.31.255.254',
      '192.0.0.1',
      '192.168.0.1',
      '198.18.0.1',
      '198.19.255.254',
      '224.0.0.1',
      '239.255.255.250',
      '240.0.0.1',
      '255.255.255.255',
      '::',
      '::1',
      '::127.0.0.1',
      'fe80::1',
      'fe80::1%en0',
      'fc00::1',
      'fd00::1',
      'ff02::1',
      '64:ff9b::127.0.0.1',
      '64:ff9b::169.254.169.254',
      '2002:7f00:0001::1',
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '::ffff:10.0.0.1',
      '::ffff:169.254.169.254',
      '::ffff:0:127.0.0.1',
    ];

    for (const ip of blockedIps) {
      expect(isGlobalUnicastIp(ip), `Expected ${ip} to be BLOCKED`).toBe(false);
    }

    const allowedIps = [
      '1.1.1.1',
      '8.8.8.8',
      '93.184.216.34',
      '100.63.255.255',
      '100.128.0.1',
      '172.15.255.255',
      '172.32.0.1',
      '203.0.113.5',
      '2606:4700:4700::1111',
      '2001:4860:4860::8888',
    ];

    for (const ip of allowedIps) {
      expect(isGlobalUnicastIp(ip), `Expected ${ip} to be ALLOWED`).toBe(true);
    }
  });

  it('blocks DNS Rebinding in BOTH single-address and Happy Eyeballs (opts.all === true) modes via createSsrfSafeLookup & real undici Agent', async () => {
    const rebindTargets: Array<{ readonly ip: string; readonly family: number }> = [
      { ip: '0.0.0.0', family: 4 },
      { ip: '100.100.100.200', family: 4 },
      { ip: '169.254.169.254', family: 4 },
      { ip: '::ffff:127.0.0.1', family: 6 },
    ];

    // 1. Direct unit tests on createSsrfSafeLookup for single-address AND opts.all === true
    for (const target of rebindTargets) {
      const mockBaseLookup: DnsLookupFn = (_hostname, opts, cb) => {
        const callback = typeof opts === 'function' ? opts : cb!;
        const isAll = typeof opts === 'object' && opts !== null && opts.all === true;
        if (isAll) {
          // Mixed-record Happy Eyeballs attack: 1 public IP + 1 forbidden IP -> MUST REJECT ENTIRE LOOKUP!
          callback(null, [
            { address: '93.184.216.34', family: 4 },
            { address: target.ip, family: target.family },
          ]);
        } else {
          callback(null, target.ip, target.family);
        }
      };

      const safeLookup = createSsrfSafeLookup(mockBaseLookup);

      // Single-address mode
      await new Promise<void>((resolve) => {
        safeLookup('rebind.example.test', { family: 0 }, (err) => {
          expect(err).toBeInstanceOf(ProviderRequestError);
          expect((err as unknown as ProviderRequestError).kind).toBe('SSRF_BLOCKED');
          resolve();
        });
      });

      // Happy Eyeballs opts.all === true mode
      await new Promise<void>((resolve) => {
        safeLookup('rebind.example.test', { all: true }, (err) => {
          expect(err).toBeInstanceOf(ProviderRequestError);
          expect((err as unknown as ProviderRequestError).kind).toBe('SSRF_BLOCKED');
          resolve();
        });
      });
    }

    // Valid global unicast records pass in both single and opts.all === true modes
    const validLookup = createSsrfSafeLookup((_host, opts, cb) => {
      const callback = typeof opts === 'function' ? opts : cb!;
      const isAll = typeof opts === 'object' && opts !== null && opts.all === true;
      if (isAll) {
        callback(null, [
          { address: '93.184.216.34', family: 4 },
          { address: '2606:4700:4700::1111', family: 6 },
        ]);
      } else {
        callback(null, '93.184.216.34', 4);
      }
    });

    await new Promise<void>((resolve) => {
      validLookup('good.example.test', { all: true }, (err, addresses) => {
        expect(err).toBeNull();
        expect(addresses).toEqual([
          { address: '93.184.216.34', family: 4 },
          { address: '2606:4700:4700::1111', family: 6 },
        ]);
        resolve();
      });
    });

    // 2. End-to-end verification through REAL undici.fetch + REAL undici.Agent connect.lookup!
    for (const target of rebindTargets) {
      let lookupInvoked = false;
      const rebindingDns: DnsLookupFn = (_hostname, opts, cb) => {
        lookupInvoked = true;
        const callback = typeof opts === 'function' ? opts : cb!;
        const isAll = typeof opts === 'object' && opts !== null && opts.all === true;
        if (isAll) {
          callback(null, [
            { address: '93.184.216.34', family: 4 },
            { address: target.ip, family: target.family },
          ]);
        } else {
          callback(null, target.ip, target.family);
        }
      };

      const adapter = new OpenAICompatibleAdapter({
        apiKey: 'sk-custom-rebind-test',
        baseUrl: 'https://rebind-target.example.test/v1',
        security: {
          allowCustomBaseUrl: true,
          dnsLookup: rebindingDns,
        },
      });

      await expect(
        adapter.generateJson({
          systemPrompt: 'sys',
          userPrompt: 'usr',
          timeoutMs: 2000,
        }),
        `undici Agent connect.lookup must block DNS rebinding to ${target.ip}`,
      ).rejects.toMatchObject({
        name: 'ProviderRequestError',
        kind: 'SSRF_BLOCKED',
        selfHealEligible: false,
      });
      expect(lookupInvoked).toBe(true);
    }
  });
});
