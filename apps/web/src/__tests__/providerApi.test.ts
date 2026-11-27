import { ANTHROPIC_OAUTH_TOKEN_ERROR, PROVIDER_SERVICES } from '@monkeys-law/shared';
import type {
  CredentialBackendStatus,
  ProviderListResponse,
  ServerProviderConnection,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiClientError,
  GameTransport,
  deleteHostLlmConfig,
  refreshHostLlmModels,
  setHostLlmConfig,
  verifyHostLlmConfig,
} from '../transport/GameTransport.js';
import type { FetchLike } from '../transport/GameTransport.js';
import {
  clearDefaultServerProvider,
  connectServerProvider,
  createServerProvider,
  deleteServerProvider,
  disconnectServerProvider,
  fetchProviderAccess,
  fetchProviderCatalog,
  getServerProvider,
  getServerProviderStatus,
  listServerProviders,
  refreshServerProviderModels,
  setDefaultServerProvider,
  updateServerProvider,
  verifyServerProvider,
} from '../transport/providerApi.js';

const SAMPLE_BACKEND: CredentialBackendStatus = {
  available: true,
  backend: 'encrypted-file',
  persistent: true,
  detail: 'AES-256-GCM encrypted file store',
};

function makeConnection(
  overrides: Partial<ServerProviderConnection> = {},
): ServerProviderConnection {
  return {
    connectionId: 'conn_openai_1',
    presetId: 'openai-api',
    serviceId: 'openai',
    name: 'OpenAI Primary',
    protocol: 'openai_compat',
    authType: 'api_key',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4.1-mini',
    customModels: [],
    discoveredModels: [{ id: 'gpt-4.1-mini' }, { id: 'gpt-4.1' }],
    connected: true,
    hasCredential: true,
    verifiedModel: 'gpt-4.1-mini',
    configurationId: 'cfg_sha256_abc',
    revision: 1,
    createdAt: '2026-11-25T10:00:00Z',
    updatedAt: '2026-11-25T10:00:00Z',
    ...overrides,
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('providerApi & Host BYOK verify/refresh REST client', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('performs full CRUD, status, connect/disconnect, default, verify & refresh with ZERO browser storage writes', async () => {
    const localSetItem = vi.fn();
    const sessionSetItem = vi.fn();
    vi.stubGlobal('window', {
      localStorage: { setItem: localSetItem, getItem: vi.fn(), removeItem: vi.fn() },
      sessionStorage: { setItem: sessionSetItem, getItem: vi.fn(), removeItem: vi.fn() },
    });

    const calls: Array<{
      url: string;
      method: string;
      auth?: string;
      contentType?: string;
      body?: unknown;
    }> = [];
    const baseConn = makeConnection();
    const updatedConn = makeConnection({
      name: 'OpenAI Updated',
      revision: 2,
      defaultModel: 'gpt-4.1',
    });
    const disconnectedConn = makeConnection({
      connected: false,
      hasCredential: false,
      revision: 3,
    });

    const mockFetch: FetchLike = async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      const method = init?.method ?? 'GET';
      const parsedBody =
        typeof init?.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : undefined;
      calls.push({
        url,
        method,
        ...(headers['Authorization'] ? { auth: headers['Authorization'] } : {}),
        ...(headers['Content-Type'] ? { contentType: headers['Content-Type'] } : {}),
        ...(parsedBody !== undefined ? { body: parsedBody } : {}),
      });

      if (url === '/api/providers/catalog' && method === 'GET') {
        return jsonResponse({ services: PROVIDER_SERVICES });
      }
      if (url === '/api/providers/access' && method === 'GET') {
        return jsonResponse({
          canManage: true,
          requiresToken: true,
          credentialBackend: SAMPLE_BACKEND,
        });
      }
      if (url === '/api/providers' && method === 'GET') {
        const listRes: ProviderListResponse = {
          defaultConnectionId: baseConn.connectionId,
          connections: [baseConn],
          envFallbackActive: false,
          credentialBackend: SAMPLE_BACKEND,
        };
        return jsonResponse(listRes);
      }
      if (url === '/api/providers' && method === 'POST') {
        return jsonResponse({ connection: baseConn }, 201);
      }
      if (url === '/api/providers/conn_openai_1' && method === 'GET') {
        return jsonResponse({ connection: baseConn });
      }
      if (url === '/api/providers/conn_openai_1/status' && method === 'GET') {
        return jsonResponse({
          connection: baseConn,
          hasCredential: true,
          readable: true,
        });
      }
      if (url === '/api/providers/conn_openai_1' && method === 'PUT') {
        return jsonResponse({ connection: updatedConn });
      }
      if (url === '/api/providers/conn_openai_1/disconnect' && method === 'POST') {
        return jsonResponse({ connection: disconnectedConn });
      }
      if (url === '/api/providers/conn_openai_1/connect' && method === 'POST') {
        return jsonResponse({ connection: updatedConn });
      }
      if (url === '/api/providers/conn_openai_1/default' && method === 'POST') {
        return jsonResponse({
          defaultConnectionId: updatedConn.connectionId,
          connection: updatedConn,
        });
      }
      if (url === '/api/providers/default' && method === 'DELETE') {
        return jsonResponse({ defaultConnectionId: null });
      }
      if (url === '/api/providers/conn_openai_1/verify' && method === 'POST') {
        return jsonResponse({
          ok: true,
          model: 'gpt-4.1',
          latencyMs: 142,
          connection: updatedConn,
        });
      }
      if (url === '/api/providers/conn_openai_1/refresh' && method === 'POST') {
        return jsonResponse({
          ok: true,
          models: [{ id: 'gpt-4.1' }, { id: 'gpt-4.1-mini' }],
          connection: updatedConn,
        });
      }
      if (url === '/api/providers/conn_openai_1?expectedRevision=2' && method === 'DELETE') {
        return jsonResponse({
          deleted: true,
          connectionId: 'conn_openai_1',
          defaultConnectionId: null,
        });
      }
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
    };

    const opts = {
      fetchImpl: mockFetch,
      adminToken: 'admin_ram_only_secret_token_999',
    };

    const catalog = await fetchProviderCatalog(opts);
    expect(catalog.length).toBe(PROVIDER_SERVICES.length);

    const access = await fetchProviderAccess(opts);
    expect(access.canManage).toBe(true);
    expect(access.requiresToken).toBe(true);

    const listed = await listServerProviders(opts);
    expect(listed.connections).toHaveLength(1);
    expect(listed.defaultConnectionId).toBe('conn_openai_1');

    const created = await createServerProvider(
      {
        presetId: 'openai-api',
        serviceId: 'openai',
        name: 'OpenAI Primary',
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        apiKey: 'sk-super-secret-live-key-12345',
      },
      opts,
    );
    expect(created.connectionId).toBe('conn_openai_1');

    const fetched = await getServerProvider('conn_openai_1', opts);
    expect(fetched.revision).toBe(1);

    const status = await getServerProviderStatus('conn_openai_1', opts);
    expect(status.hasCredential).toBe(true);
    expect(status.readable).toBe(true);

    const updated = await updateServerProvider(
      'conn_openai_1',
      {
        expectedRevision: 1,
        name: 'OpenAI Updated',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1',
        credential: { action: 'replace', apiKey: 'sk-rotated-secret-key-67890' },
      },
      opts,
    );
    expect(updated.revision).toBe(2);

    const disconnected = await disconnectServerProvider(
      'conn_openai_1',
      { expectedRevision: 2 },
      opts,
    );
    expect(disconnected.connected).toBe(false);

    const reconnected = await connectServerProvider(
      'conn_openai_1',
      { expectedRevision: 3, apiKey: 'sk-reconnected-key-111' },
      opts,
    );
    expect(reconnected.connected).toBe(true);

    const setDef = await setDefaultServerProvider('conn_openai_1', { expectedRevision: 2 }, opts);
    expect(setDef.defaultConnectionId).toBe('conn_openai_1');

    const cleared = await clearDefaultServerProvider(opts);
    expect(cleared.defaultConnectionId).toBeNull();

    const verified = await verifyServerProvider('conn_openai_1', { model: 'gpt-4.1' }, opts);
    expect(verified.ok).toBe(true);
    expect(verified.latencyMs).toBe(142);

    const refreshed = await refreshServerProviderModels('conn_openai_1', opts);
    expect(refreshed.ok).toBe(true);
    expect(refreshed.models).toHaveLength(2);

    const deleted = await deleteServerProvider('conn_openai_1', 2, opts);
    expect(deleted.deleted).toBe(true);
    expect(deleted.defaultConnectionId).toBeNull();

    // Every admin-guarded call carried the RAM-only Bearer adminToken (catalog did not need it)
    const adminCalls = calls.filter((c) => c.url !== '/api/providers/catalog');
    expect(adminCalls.every((c) => c.auth === 'Bearer admin_ram_only_secret_token_999')).toBe(true);

    // Every POST and PUT request sends Content-Type: application/json (SEC-01 CSRF parity)
    const jsonMutationCalls = calls.filter((c) => c.method === 'POST' || c.method === 'PUT');
    expect(jsonMutationCalls.length).toBeGreaterThanOrEqual(7);
    expect(jsonMutationCalls.every((c) => c.contentType === 'application/json')).toBe(true);

    // Strictly ZERO writes to localStorage or sessionStorage!
    expect(localSetItem).not.toHaveBeenCalled();
    expect(sessionSetItem).not.toHaveBeenCalled();
  });

  it('surfaces typed ApiClientError codes (409 CONFLICT, BASE_URL_KEY_REENTRY_REQUIRED) and rejects sk-ant-oat* client-side', async () => {
    const conflictFetch: FetchLike = async () =>
      jsonResponse(
        { error: { code: 'CONFLICT', message: 'Revision mismatch (expected 1, current 2).' } },
        409,
      );

    await expect(
      updateServerProvider(
        'conn_1',
        {
          expectedRevision: 1,
          name: 'Test',
          baseUrl: 'https://api.openai.com/v1',
          defaultModel: 'gpt-4.1-mini',
          credential: { action: 'keep' },
        },
        { fetchImpl: conflictFetch },
      ),
    ).rejects.toSatisfy((err: unknown) => {
      return err instanceof ApiClientError && err.status === 409 && err.code === 'CONFLICT';
    });

    const baseUrlGuardFetch: FetchLike = async () =>
      jsonResponse(
        {
          error: {
            code: 'BASE_URL_KEY_REENTRY_REQUIRED',
            message: 'Re-enter API key when changing baseUrl.',
          },
        },
        400,
      );

    await expect(
      updateServerProvider(
        'conn_1',
        {
          expectedRevision: 1,
          name: 'Test',
          baseUrl: 'https://api.deepseek.com/v1',
          defaultModel: 'deepseek-chat',
          credential: { action: 'keep' },
        },
        { fetchImpl: baseUrlGuardFetch },
      ),
    ).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ApiClientError &&
        err.status === 400 &&
        err.code === 'BASE_URL_KEY_REENTRY_REQUIRED'
      );
    });

    // Anthropic OAuth subscription token rejected by shared schema BEFORE network call
    const neverCalledFetch = vi.fn<FetchLike>();
    await expect(
      createServerProvider(
        {
          presetId: 'anthropic-api',
          name: 'Claude',
          protocol: 'anthropic',
          authType: 'api_key',
          baseUrl: 'https://api.anthropic.com',
          defaultModel: 'claude-haiku-4-5',
          apiKey: 'sk-ant-oat01-forbidden-subscription-token',
        },
        { fetchImpl: neverCalledFetch },
      ),
    ).rejects.toThrow(ANTHROPIC_OAUTH_TOKEN_ERROR);
    expect(neverCalledFetch).not.toHaveBeenCalled();
  });

  it('verifies and refreshes host BYOK config via GameTransport helpers without writing browser storage', async () => {
    const localSetItem = vi.fn();
    const sessionSetItem = vi.fn();
    vi.stubGlobal('window', {
      localStorage: { setItem: localSetItem, getItem: vi.fn(), removeItem: vi.fn() },
      sessionStorage: { setItem: sessionSetItem, getItem: vi.fn(), removeItem: vi.fn() },
    });

    const seen: Array<{
      url: string;
      method: string;
      auth?: string;
      contentType?: string;
      body: unknown;
    }> = [];
    const mockFetch: FetchLike = async (url, init) => {
      const headers = (init?.headers ?? {}) as Record<string, string>;
      seen.push({
        url,
        method: init?.method ?? 'GET',
        ...(headers['Authorization'] ? { auth: headers['Authorization'] } : {}),
        ...(headers['Content-Type'] ? { contentType: headers['Content-Type'] } : {}),
        body: JSON.parse(String(init?.body ?? '{}')),
      });
      if (url.endsWith('/llm-config/verify')) {
        return jsonResponse({ ok: true, model: 'claude-haiku-4-5', latencyMs: 88 });
      }
      if (url.endsWith('/llm-config/refresh')) {
        return jsonResponse({
          ok: true,
          models: [{ id: 'claude-haiku-4-5' }, { id: 'claude-sonnet-4-5' }],
        });
      }
      return jsonResponse({ error: { code: 'NOT_FOUND', message: 'Not found' } }, 404);
    };

    // Test active room key via useActiveRoomKey: true (no raw key transmitted)
    const verifyRes = await verifyHostLlmConfig(
      'ROOM42',
      'tok_host_reconnect',
      { provider: 'anthropic', presetId: 'anthropic-api', useActiveRoomKey: true },
      { fetchImpl: mockFetch },
    );
    expect(verifyRes.ok).toBe(true);
    expect(verifyRes.model).toBe('claude-haiku-4-5');
    expect(seen[0]?.url).toBe('/api/rooms/ROOM42/llm-config/verify');
    expect(seen[0]?.auth).toBe('Bearer tok_host_reconnect');
    expect(seen[0]?.contentType).toBe('application/json');

    // Test keyless local loopback refresh
    const refreshRes = await refreshHostLlmModels(
      'ROOM42',
      'tok_host_reconnect',
      {
        provider: 'openai_compat',
        presetId: 'ollama',
        baseUrl: 'http://localhost:11434/v1',
      },
      { fetchImpl: mockFetch },
    );
    expect(refreshRes.ok).toBe(true);
    expect(refreshRes.models).toHaveLength(2);
    expect(seen[1]?.url).toBe('/api/rooms/ROOM42/llm-config/refresh');
    expect(seen[1]?.contentType).toBe('application/json');

    // Test GameTransport bound instance methods verifyHostLlmConfig / refreshHostLlmModels
    const transport = new GameTransport(
      {},
      { apiBaseUrl: 'http://127.0.0.1:3001', fetchImpl: mockFetch },
    );
    const boundVerify = await transport.verifyHostLlmConfig('ROOM42', 'tok_host_reconnect', {
      provider: 'anthropic',
      presetId: 'anthropic-api',
      useActiveRoomKey: true,
    });
    expect(boundVerify.ok).toBe(true);
    expect(seen[2]?.url).toBe('http://127.0.0.1:3001/api/rooms/ROOM42/llm-config/verify');
    expect(seen[2]?.contentType).toBe('application/json');

    const boundRefresh = await transport.refreshHostLlmModels('ROOM42', 'tok_host_reconnect', {
      provider: 'openai_compat',
      presetId: 'ollama',
      baseUrl: 'http://localhost:11434/v1',
    });
    expect(boundRefresh.ok).toBe(true);
    expect(seen[3]?.url).toBe('http://127.0.0.1:3001/api/rooms/ROOM42/llm-config/refresh');
    expect(seen[3]?.contentType).toBe('application/json');

    // Reject sk-ant-oat* on BYOK verify before hitting fetch
    await expect(
      verifyHostLlmConfig(
        'ROOM42',
        'tok_host_reconnect',
        {
          provider: 'anthropic',
          apiKey: 'sk-ant-oat01-bad-token',
        },
        { fetchImpl: mockFetch },
      ),
    ).rejects.toThrow(ANTHROPIC_OAUTH_TOKEN_ERROR);

    expect(localSetItem).not.toHaveBeenCalled();
    expect(sessionSetItem).not.toHaveBeenCalled();
  });

  it('throws structured INVALID_RESPONSE ApiClientError on malformed JSON or schema mismatch across all REST helpers (F28)', async () => {
    const isInvalidResponse = (err: unknown): boolean =>
      err instanceof ApiClientError && err.code === 'INVALID_RESPONSE';

    const badJsonFetch: FetchLike = async () => new Response('{broken-json', { status: 200 });
    const badSchemaFetch: FetchLike = async () => jsonResponse({ unexpected: true }, 200);

    const invocations: Array<(fetchImpl: FetchLike) => Promise<unknown>> = [
      (fetchImpl) => fetchProviderCatalog({ fetchImpl }),
      (fetchImpl) => fetchProviderAccess({ fetchImpl }),
      (fetchImpl) => listServerProviders({ fetchImpl }),
      (fetchImpl) => getServerProvider('conn_1', { fetchImpl }),
      (fetchImpl) => getServerProviderStatus('conn_1', { fetchImpl }),
      (fetchImpl) =>
        createServerProvider(
          {
            presetId: 'openai-api',
            name: 'OpenAI',
            protocol: 'openai_compat',
            authType: 'api_key',
            baseUrl: 'https://api.openai.com/v1',
            defaultModel: 'gpt-4.1-mini',
            apiKey: 'sk-test-key',
          },
          { fetchImpl },
        ),
      (fetchImpl) =>
        updateServerProvider(
          'conn_1',
          {
            expectedRevision: 1,
            name: 'OpenAI',
            baseUrl: 'https://api.openai.com/v1',
            defaultModel: 'gpt-4.1-mini',
            credential: { action: 'keep' },
          },
          { fetchImpl },
        ),
      (fetchImpl) =>
        connectServerProvider('conn_1', { expectedRevision: 1, apiKey: 'sk-test' }, { fetchImpl }),
      (fetchImpl) => disconnectServerProvider('conn_1', { expectedRevision: 1 }, { fetchImpl }),
      (fetchImpl) => setDefaultServerProvider('conn_1', { expectedRevision: 1 }, { fetchImpl }),
      (fetchImpl) => clearDefaultServerProvider({ fetchImpl }),
      (fetchImpl) => deleteServerProvider('conn_1', 1, { fetchImpl }),
      (fetchImpl) => verifyServerProvider('conn_1', { model: 'gpt-4.1' }, { fetchImpl }),
      (fetchImpl) => refreshServerProviderModels('conn_1', { fetchImpl }),
      (fetchImpl) =>
        setHostLlmConfig(
          'ROOM42',
          'tok_1',
          { provider: 'gemini', apiKey: 'AIzaSy_test' },
          { fetchImpl },
        ),
      (fetchImpl) => deleteHostLlmConfig('ROOM42', 'tok_1', { fetchImpl }),
      (fetchImpl) =>
        verifyHostLlmConfig(
          'ROOM42',
          'tok_1',
          { provider: 'gemini', useActiveRoomKey: true },
          { fetchImpl },
        ),
      (fetchImpl) =>
        refreshHostLlmModels(
          'ROOM42',
          'tok_1',
          { provider: 'openai_compat', baseUrl: 'http://localhost:11434/v1' },
          { fetchImpl },
        ),
    ];

    // Every REST endpoint must reject malformed JSON with ApiClientError('INVALID_RESPONSE')
    for (const invoke of invocations) {
      await expect(invoke(badJsonFetch)).rejects.toSatisfy(isInvalidResponse);
    }

    // All schema-validated endpoints (everything except fetchProviderCatalog's intentional fallback)
    // must reject schema mismatches with ApiClientError('INVALID_RESPONSE') rather than raw ZodError
    for (const invoke of invocations.slice(1)) {
      await expect(invoke(badSchemaFetch)).rejects.toSatisfy(isInvalidResponse);
    }

    // Status endpoint with malformed credentialIssue must also wrap as INVALID_RESPONSE
    const badIssueFetch: FetchLike = async () =>
      jsonResponse(
        {
          connection: makeConnection(),
          hasCredential: true,
          readable: false,
          credentialIssue: { code: 'NOT_A_REAL_CODE' },
        },
        200,
      );
    await expect(getServerProviderStatus('conn_1', { fetchImpl: badIssueFetch })).rejects.toSatisfy(
      isInvalidResponse,
    );
  });
});
