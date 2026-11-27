import {
  OPENCODE_GO_ANTHROPIC_BASE_URL,
  OPENCODE_GO_OPENAI_BASE_URL,
  OPENCODE_ZEN_ANTHROPIC_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
  getProviderPreset,
} from '@monkeys-law/shared';
import type {
  ProviderRefreshResponse,
  ProviderVerifyResponse,
  ServerProviderConnection,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { resolveOpenCodeEnvSelection } from '../config/opencodeEnv.js';
import {
  MemoryCredentialBackend,
  createMonkeysLawServer,
  loadServerConfig,
  type MonkeysLawServerInstance,
} from '../index.js';
import { TestWsClient } from './testHelpers.js';

// ---------------------------------------------------------------------------
// OpenCode Zen / Go: env key, Server Providers API, and Host BYOK routes
// ---------------------------------------------------------------------------

interface CapturedRequest {
  readonly url: string;
  readonly headers: Record<string, string>;
}

function makeOpenCodeFetch(captured: CapturedRequest[]) {
  return (async (url: string, init: { headers?: unknown }) => {
    captured.push({ url, headers: { ...(init.headers as Record<string, string>) } });
    const body = url.endsWith('/models')
      ? { data: [{ id: 'glm-5.3' }, { id: 'kimi-k3' }] }
      : url.endsWith('/v1/messages')
        ? { content: [{ type: 'text', text: 'OK' }] }
        : { choices: [{ message: { content: 'OK' } }] };
    return new Response(JSON.stringify(body), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    }) as never;
  }) as never;
}

function expectOpenCodeHeaders(headers: Record<string, string>): void {
  expect(headers['x-opencode-client']).toBe('monkeys-law');
  expect(headers['x-opencode-session']).toMatch(/^[0-9a-f-]{36}$/);
}

describe('OpenCode provider support on the server', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
  });

  it('reads OPENCODE_API_KEY only for OpenCode base URLs and lets LLM_API_KEY win', () => {
    const fromOpenCodeEnv = loadServerConfig({
      LLM_PROVIDER: 'openai_compat',
      LLM_BASE_URL: OPENCODE_ZEN_OPENAI_BASE_URL,
      LLM_MODEL: 'deepseek-v4.1-flash',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(fromOpenCodeEnv.llmProvider).toBe('openai_compat');
    expect(fromOpenCodeEnv.llmBaseUrl).toBe(OPENCODE_ZEN_OPENAI_BASE_URL);
    expect(fromOpenCodeEnv.llmModel).toBe('deepseek-v4.1-flash');
    expect(fromOpenCodeEnv.llmApiKey).toBe('sk-opencode-env-key-1234');

    const anthropicGo = loadServerConfig({
      LLM_PROVIDER: 'anthropic',
      LLM_BASE_URL: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      OPENCODE_API_KEY: 'sk-opencode-env-key-5678',
    });
    expect(anthropicGo.llmApiKey).toBe('sk-opencode-env-key-5678');

    const explicitWins = loadServerConfig({
      LLM_PROVIDER: 'openai_compat',
      LLM_BASE_URL: OPENCODE_GO_OPENAI_BASE_URL,
      LLM_API_KEY: 'sk-explicit-llm-key-1234',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(explicitWins.llmApiKey).toBe('sk-explicit-llm-key-1234');

    const otherHost = loadServerConfig({
      LLM_PROVIDER: 'openai_compat',
      LLM_BASE_URL: 'https://api.openai.com/v1',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(otherHost.llmApiKey).toBeUndefined();
  });

  it('never falls back to gemini (and Google) for LLM_PROVIDER=opencode with a foreign LLM_BASE_URL', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      for (const provider of ['opencode', 'opencode-go', ' OpenCode ']) {
        const cfg = loadServerConfig({
          LLM_PROVIDER: provider,
          LLM_BASE_URL: 'https://api.openai.com/v1',
          LLM_API_KEY: 'sk-operator-llm-key-1234',
          OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
        });
        expect(cfg.llmApiKey).toBeUndefined();
      }
      expect(warn).toHaveBeenCalledTimes(3);
    } finally {
      warn.mockRestore();
    }
  });

  it('keeps the OpenCode default model when LLM_MODEL is a leftover Gemini id', () => {
    const geminiLeftover = loadServerConfig({
      LLM_PROVIDER: 'opencode',
      LLM_MODEL: 'gemini-4-hydrogen',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(geminiLeftover.llmModel).toBe('deepseek-v4.1-flash');
    const standalone = loadServerConfig({
      LLM_MODEL: 'gemini-4-hydrogen',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(standalone.llmModel).toBe('deepseek-v4.1-flash');
    const plainGemini = loadServerConfig({ LLM_MODEL: 'gemini-4-hydrogen' });
    expect(plainGemini.llmModel).toBe('gemini-4-hydrogen');
  });

  it('auto-configures OpenCode from OPENCODE_API_KEY alone or LLM_PROVIDER=opencode|opencode-go', () => {
    const standalone = loadServerConfig({ OPENCODE_API_KEY: 'sk-opencode-env-key-1234' });
    expect(standalone).toMatchObject({
      llmProvider: 'openai_compat',
      llmBaseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      llmModel: 'deepseek-v4.1-flash',
      llmApiKey: 'sk-opencode-env-key-1234',
    });

    const go = loadServerConfig({
      LLM_PROVIDER: 'opencode-go',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
      LLM_MODEL: 'kimi-k3.1-pro',
    });
    expect(go).toMatchObject({
      llmProvider: 'openai_compat',
      llmBaseUrl: OPENCODE_GO_OPENAI_BASE_URL,
      llmModel: 'kimi-k3.1-pro',
      llmApiKey: 'sk-opencode-env-key-1234',
    });

    const zenClaude = loadServerConfig({
      LLM_PROVIDER: 'opencode',
      LLM_BASE_URL: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      LLM_API_KEY: 'sk-explicit-llm-key-1234',
    });
    expect(zenClaude).toMatchObject({
      llmProvider: 'anthropic',
      llmBaseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      llmModel: 'claude-haiku-5-5',
      llmApiKey: 'sk-explicit-llm-key-1234',
    });

    // An explicit openai_compat + OpenCode URL uses an OpenCode default model, not gpt-4.1-mini
    expect(
      loadServerConfig({
        LLM_PROVIDER: 'openai_compat',
        LLM_BASE_URL: OPENCODE_GO_OPENAI_BASE_URL,
        OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
      }).llmModel,
    ).toBe('deepseek-v4.1-flash');
  });

  it('never sends OPENCODE_API_KEY to Gemini or any non-OpenCode endpoint', () => {
    const geminiWithOpenCodeUrl = loadServerConfig({
      LLM_PROVIDER: 'gemini',
      LLM_BASE_URL: OPENCODE_ZEN_OPENAI_BASE_URL,
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(geminiWithOpenCodeUrl.llmProvider).toBe('gemini');
    expect(geminiWithOpenCodeUrl.llmApiKey).toBeUndefined();

    const geminiAlone = loadServerConfig({
      LLM_PROVIDER: 'gemini',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(geminiAlone.llmApiKey).toBeUndefined();

    const subdomain = loadServerConfig({
      LLM_PROVIDER: 'openai_compat',
      LLM_BASE_URL: 'https://api.opencode.ai/v1',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(subdomain.llmApiKey).toBeUndefined();

    // Generic LLM_API_KEY setups keep their legacy gemini default
    const legacy = loadServerConfig({
      LLM_API_KEY: 'AIzaSyLegacyGeminiKey123456',
      OPENCODE_API_KEY: 'sk-opencode-env-key-1234',
    });
    expect(legacy.llmProvider).toBe('gemini');
    expect(legacy.llmApiKey).toBe('AIzaSyLegacyGeminiKey123456');
    expect(legacy.llmBaseUrl).toBeUndefined();
  });

  it('enables the platform pool from OPENCODE_API_KEY alone on an OpenCode endpoint', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      env: { OPENCODE_API_KEY: 'sk-opencode-platform-1234' },
      credentialBackend: new MemoryCredentialBackend(),
    });
    activeServers.push(server);
    expect(server.config).toMatchObject({
      llmProvider: 'openai_compat',
      llmBaseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      llmModel: 'deepseek-v4.1-flash',
    });
    expect(server.quotaManager.hasPlatformPoolConfigured()).toBe(true);

    const geminiServer = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      env: { LLM_PROVIDER: 'gemini', OPENCODE_API_KEY: 'sk-opencode-platform-1234' },
      credentialBackend: new MemoryCredentialBackend(),
    });
    activeServers.push(geminiServer);
    expect(geminiServer.quotaManager.hasPlatformPoolConfigured()).toBe(false);
  });

  it('creates, verifies, and refreshes OpenCode connections via the Server Providers API', async () => {
    const captured: CapturedRequest[] = [];
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      credentialBackend: new MemoryCredentialBackend(),
      fetchImpl: makeOpenCodeFetch(captured),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const catalog = (await (await fetch(`${bound.baseUrl}/api/providers/catalog`)).json()) as {
      services: Array<{ serviceId: string; plans: Array<{ presetId: string }> }>;
    };
    const opencode = catalog.services.find((s) => s.serviceId === 'opencode');
    const opencodeGo = catalog.services.find((s) => s.serviceId === 'opencode-go');
    expect(opencode?.plans.map((p) => p.presetId)).toEqual(['opencode', 'opencode-anthropic']);
    expect(opencodeGo?.plans.map((p) => p.presetId)).toEqual([
      'opencode-go',
      'opencode-go-anthropic',
    ]);

    const createRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'opencode',
        serviceId: 'opencode',
        name: 'OpenCode Zen',
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
        defaultModel: 'deepseek-v4.1-flash',
        apiKey: 'sk-opencode-server-key-1234',
      }),
    });
    expect(createRes.status).toBe(201);
    const conn = ((await createRes.json()) as { connection: ServerProviderConnection }).connection;
    expect(conn.presetId).toBe('opencode');
    expect(conn.baseUrl).toBe(OPENCODE_ZEN_OPENAI_BASE_URL);
    expect(JSON.stringify(conn)).not.toContain('sk-opencode-server-key-1234');

    const verifyRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'deepseek-v4.1-flash' }),
    });
    const verifyJson = (await verifyRes.json()) as ProviderVerifyResponse;
    expect(verifyJson.ok).toBe(true);
    expect(verifyJson.connection?.verifiedModel).toBe('deepseek-v4.1-flash');

    const refreshRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    const refreshJson = (await refreshRes.json()) as ProviderRefreshResponse;
    expect(refreshJson.ok).toBe(true);
    expect(refreshJson.models.map((m) => m.id)).toEqual(['glm-5.3', 'kimi-k3']);

    expect(captured.map((r) => r.url)).toEqual([
      'https://opencode.ai/inference/openai/v1/chat/completions',
      'https://opencode.ai/inference/openai/v1/models',
    ]);
    for (const request of captured) {
      expectOpenCodeHeaders(request.headers);
      expect(request.headers['authorization']).toBe('Bearer sk-opencode-server-key-1234');
    }

    // OpenCode Go Anthropic plan stores and verifies through /inference/go/anthropic/v1/messages
    const goRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'opencode-go-anthropic',
        serviceId: 'opencode-go',
        name: 'OpenCode Go Claude',
        protocol: 'anthropic',
        authType: 'api_key',
        baseUrl: 'https://opencode.ai/inference/go/anthropic',
        defaultModel: 'claude-haiku-5-5',
        apiKey: 'sk-opencode-go-key-5678',
      }),
    });
    expect(goRes.status).toBe(201);
    const goConn = ((await goRes.json()) as { connection: ServerProviderConnection }).connection;
    const goVerify = await fetch(`${bound.baseUrl}/api/providers/${goConn.connectionId}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'claude-haiku-5-5' }),
    });
    expect(((await goVerify.json()) as ProviderVerifyResponse).ok).toBe(true);
    const last = captured.at(-1)!;
    expect(last.url).toBe('https://opencode.ai/inference/go/anthropic/v1/messages');
    expect(last.headers['x-api-key']).toBe('sk-opencode-go-key-5678');
    expectOpenCodeHeaders(last.headers);
  });

  it('accepts OpenCode presets in Host BYOK config, verify, and refresh routes', async () => {
    const captured: CapturedRequest[] = [];
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      credentialBackend: new MemoryCredentialBackend(),
      fetchImpl: makeOpenCodeFetch(captured),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'Host' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const base = `${bound.baseUrl}/api/rooms/${encodeURIComponent(welcome.roomCode)}/llm-config`;
    const authHeaders = {
      'content-type': 'application/json',
      authorization: `Bearer ${welcome.reconnectToken}`,
    };

    const verifyRes = await fetch(`${base}/verify`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'openai_compat',
        presetId: 'opencode-go',
        apiKey: 'sk-opencode-byok-key-1234',
        model: 'kimi-k3.1-pro',
        baseUrl: OPENCODE_GO_OPENAI_BASE_URL,
      }),
    });
    expect(verifyRes.status).toBe(200);
    expect(((await verifyRes.json()) as ProviderVerifyResponse).ok).toBe(true);

    const refreshRes = await fetch(`${base}/refresh`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'openai_compat',
        presetId: 'opencode-go',
        apiKey: 'sk-opencode-byok-key-1234',
        baseUrl: OPENCODE_GO_OPENAI_BASE_URL,
      }),
    });
    expect(((await refreshRes.json()) as ProviderRefreshResponse).models.map((m) => m.id)).toEqual([
      'glm-5.3',
      'kimi-k3',
    ]);

    expect(captured.map((r) => r.url)).toEqual([
      'https://opencode.ai/inference/go/openai/v1/chat/completions',
      'https://opencode.ai/inference/go/openai/v1/models',
    ]);
    for (const request of captured) {
      expectOpenCodeHeaders(request.headers);
    }

    const configRes = await fetch(base, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'anthropic',
        presetId: 'opencode-anthropic',
        apiKey: 'sk-opencode-byok-key-1234',
        model: 'claude-haiku-5-5',
        baseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
      }),
    });
    expect(configRes.status).toBe(200);
    const configJson = (await configRes.json()) as {
      ok: boolean;
      llmStatus: { llmMode: string; presetId?: string; provider?: string; model?: string };
    };
    expect(configJson.ok).toBe(true);
    expect(configJson.llmStatus).toMatchObject({
      llmMode: 'byok',
      presetId: 'opencode-anthropic',
      provider: 'anthropic',
      model: 'claude-haiku-5-5',
    });
    expect(JSON.stringify(configJson)).not.toContain('sk-opencode-byok-key-1234');

    // Lookalike hosts are still rejected by the SSRF allowlist
    const spoofRes = await fetch(base, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'openai_compat',
        presetId: 'opencode',
        apiKey: 'sk-opencode-byok-key-1234',
        baseUrl: 'https://opencode.ai.evil.example/inference/openai/v1',
      }),
    });
    expect(spoofRes.status).toBe(400);
  });

  it('resolves OpenCode env discriminated union cleanly and rejects Object.prototype keys safely', () => {
    expect(
      resolveOpenCodeEnvSelection({
        rawProvider: 'opencode',
        baseUrl: undefined,
        hasLlmApiKey: false,
        hasOpenCodeApiKey: true,
      }),
    ).toEqual({
      kind: 'selected',
      provider: 'openai_compat',
      baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
      defaultModel: 'deepseek-v4.1-flash',
    });

    expect(
      resolveOpenCodeEnvSelection({
        rawProvider: 'opencode-go',
        baseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
        hasLlmApiKey: true,
        hasOpenCodeApiKey: false,
      }),
    ).toEqual({
      kind: 'selected',
      provider: 'anthropic',
      baseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
      defaultModel: 'claude-haiku-5-5',
    });

    expect(
      resolveOpenCodeEnvSelection({
        rawProvider: ' OpenCode ',
        baseUrl: 'https://api.openai.com/v1',
        hasLlmApiKey: true,
        hasOpenCodeApiKey: true,
      }),
    ).toEqual({
      kind: 'misconfigured',
      providerAlias: 'OpenCode',
      baseUrl: 'https://api.openai.com/v1',
    });

    expect(
      resolveOpenCodeEnvSelection({
        rawProvider: 'gemini',
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
        hasLlmApiKey: false,
        hasOpenCodeApiKey: true,
      }),
    ).toEqual({ kind: 'none' });

    for (const protoKey of ['constructor', '__proto__', 'toString', 'hasOwnProperty']) {
      // Without LLM_BASE_URL: must return none (never crash on non-string prototype lookup)
      expect(
        resolveOpenCodeEnvSelection({
          rawProvider: protoKey,
          baseUrl: undefined,
          hasLlmApiKey: false,
          hasOpenCodeApiKey: true,
        }),
      ).toEqual({ kind: 'none' });
      const noBaseCfg = loadServerConfig({
        LLM_PROVIDER: protoKey,
        OPENCODE_API_KEY: 'sk-opencode-proto-1234',
      });
      expect(noBaseCfg.llmProvider).toBe('gemini');
      expect(noBaseCfg.llmApiKey).toBeUndefined();

      // With OpenCode LLM_BASE_URL: unknown provider must NOT activate OpenCode or leak key
      expect(
        resolveOpenCodeEnvSelection({
          rawProvider: protoKey,
          baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
          hasLlmApiKey: false,
          hasOpenCodeApiKey: true,
        }),
      ).toEqual({ kind: 'none' });
      const withOpenCodeBaseCfg = loadServerConfig({
        LLM_PROVIDER: protoKey,
        LLM_BASE_URL: OPENCODE_ZEN_OPENAI_BASE_URL,
        OPENCODE_API_KEY: 'sk-opencode-proto-1234',
      });
      expect(withOpenCodeBaseCfg.llmProvider).toBe('gemini');
      expect(withOpenCodeBaseCfg.llmApiKey).toBeUndefined();

      // With foreign LLM_BASE_URL: returns none without crashing
      expect(
        resolveOpenCodeEnvSelection({
          rawProvider: protoKey,
          baseUrl: 'https://api.openai.com/v1',
          hasLlmApiKey: false,
          hasOpenCodeApiKey: true,
        }),
      ).toEqual({ kind: 'none' });
    }
  });

  it('verifies, activates, and compiles all 4 OpenCode BYOK presets with blank/omitted model', async () => {
    const captured: CapturedRequest[] = [];
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      credentialBackend: new MemoryCredentialBackend(),
      fetchImpl: makeOpenCodeFetch(captured),
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'BlankModelHost' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const base = `${bound.baseUrl}/api/rooms/${encodeURIComponent(welcome.roomCode)}/llm-config`;
    const authHeaders = {
      'content-type': 'application/json',
      authorization: `Bearer ${welcome.reconnectToken}`,
    };
    const room = server.roomManager.getRoomByCode(welcome.roomCode)!;

    for (const presetId of [
      'opencode',
      'opencode-anthropic',
      'opencode-go',
      'opencode-go-anthropic',
    ]) {
      const preset = getProviderPreset(presetId)!;

      // 1. /verify with omitted model resolves curated OpenCode model
      const verifyRes = await fetch(`${base}/verify`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          presetId,
          apiKey: 'sk-opencode-blank-model-1234',
          baseUrl: preset.baseUrl,
        }),
      });
      expect(verifyRes.status, presetId).toBe(200);
      const verifyJson = (await verifyRes.json()) as ProviderVerifyResponse;
      expect(verifyJson.ok, presetId).toBe(true);
      expect(verifyJson.model, presetId).toBe(preset.defaultModel);

      // 2. Activate BYOK with omitted model -> 200 OK
      const activateRes = await fetch(base, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          presetId,
          apiKey: 'sk-opencode-blank-model-1234',
          baseUrl: preset.baseUrl,
        }),
      });
      expect(activateRes.status, presetId).toBe(200);

      // 3. Compile authorizer builds adapter with curated OpenCode model (never gpt-4.1-mini / claude-haiku-4-5)
      const authorizer = server.quotaManager.createCompileAuthorizer({
        roomId: room.roomId,
        matchId: `match-${presetId}`,
        getHostIp: () => '127.0.0.1',
        vault: room.llmKeyVault,
      });
      expect(authorizer.tier, presetId).toBe('byok');
      const attempt1 = authorizer.beforeAttempt!(1);
      expect(attempt1.ok, presetId).toBe(true);
      if (attempt1.ok) {
        expect(attempt1.provider?.model, presetId).toBe(preset.defaultModel);
      }
    }
  });

  it('matches trailing-dot opencode.ai BYOK baseUrl with canonical URL on useActiveRoomKey verify and refresh', async () => {
    const captured: CapturedRequest[] = [];
    let fakeNowMs = 1_700_000_000_000;
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      credentialBackend: new MemoryCredentialBackend(),
      fetchImpl: makeOpenCodeFetch(captured),
      nowMs: () => fakeNowMs,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'TrailingDotHost' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const base = `${bound.baseUrl}/api/rooms/${encodeURIComponent(welcome.roomCode)}/llm-config`;
    const authHeaders = {
      'content-type': 'application/json',
      authorization: `Bearer ${welcome.reconnectToken}`,
    };

    for (const presetId of [
      'opencode',
      'opencode-anthropic',
      'opencode-go',
      'opencode-go-anthropic',
    ]) {
      fakeNowMs += 61_000;
      const preset = getProviderPreset(presetId)!;
      const trailingDotUrl = preset.baseUrl.replace(
        'https://opencode.ai/',
        'https://opencode.ai./',
      );

      // 1. Activate BYOK using trailing-dot FQDN
      const activateRes = await fetch(base, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          presetId,
          apiKey: 'sk-opencode-trailing-dot-1234',
          baseUrl: trailingDotUrl,
        }),
      });
      expect(activateRes.status, presetId).toBe(200);

      // 2. Verify with canonical URL + useActiveRoomKey: true must succeed (never 400 BASE_URL_KEY_REENTRY_REQUIRED)
      const verifyRes = await fetch(`${base}/verify`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          presetId,
          baseUrl: preset.baseUrl,
          useActiveRoomKey: true,
        }),
      });
      expect(verifyRes.status, presetId).toBe(200);
      const verifyJson = (await verifyRes.json()) as ProviderVerifyResponse;
      expect(verifyJson.ok, presetId).toBe(true);
      expect(verifyJson.model, presetId).toBe(preset.defaultModel);

      // 3. Refresh with canonical URL + useActiveRoomKey: true must also match active room key
      const refreshRes = await fetch(`${base}/refresh`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          presetId,
          baseUrl: preset.baseUrl,
          useActiveRoomKey: true,
        }),
      });
      expect(refreshRes.status, presetId).toBe(200);
      const refreshJson = (await refreshRes.json()) as ProviderRefreshResponse;
      if (preset.protocol === 'openai_compat') {
        expect(refreshJson.ok, presetId).toBe(true);
        expect(
          refreshJson.models.map((m) => m.id),
          presetId,
        ).toEqual(['glm-5.3', 'kimi-k3']);
      }

      // 4. Different host still triggers 400 BASE_URL_KEY_REENTRY_REQUIRED
      const mismatchRes = await fetch(`${base}/verify`, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          provider: preset.protocol,
          baseUrl: 'https://opencode.ai.evil.example/inference/openai/v1',
          useActiveRoomKey: true,
        }),
      });
      expect(mismatchRes.status, presetId).toBe(400);
    }
  });
});
