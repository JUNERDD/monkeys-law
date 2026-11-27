import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {
  DEFAULT_GEMINI_MODEL,
  GEMINI_API_REVISION,
  type TransportFetchFn,
} from '@monkeys-law/compiler';
import type {
  LlmStatusMessage,
  ProviderAccessResponse,
  ProviderListResponse,
  ProviderRefreshResponse,
  ProviderVerifyResponse,
  ServerProviderConnection,
  WelcomeMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  EncryptedFileCredentialBackend,
  KeyringCredentialBackend,
  MemoryCredentialBackend,
  RoomLlmKeyVault,
  __setKeyringModuleForTests,
  createMonkeysLawServer,
  decodeBoundCredential,
  encodeBoundCredential,
  loadServerConfig,
  providerCredentialAccount,
  type CredentialBackend,
  type KeyringModuleLike,
  type MonkeysLawServerInstance,
} from '../index.js';
import {
  TestWsClient,
  createTempDbPath,
  makeValidModCandidate,
  readAllSqliteFilesAsText,
  removeTempDir,
} from './testHelpers.js';

// ---------------------------------------------------------------------------
// Server Multi-Provider Management, Credential Storage, Access Control & BYOK Ops
// ---------------------------------------------------------------------------

function makeMockJsonFetch(
  handler: (url: string, init: Record<string, unknown>) => { status: number; body: unknown },
): TransportFetchFn {
  return (async (url, init) => {
    const res = handler(url, init as Record<string, unknown>);
    return new Response(JSON.stringify(res.body), {
      status: res.status,
      headers: { 'content-type': 'application/json' },
    }) as never;
  }) as TransportFetchFn;
}

describe('Server Multi-Provider Management, Credentials, Access Control & BYOK Verify/Refresh', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    __setKeyringModuleForTests(undefined);
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  it('parses new server config env vars including anthropic provider and rejects sk-ant-oat env keys', () => {
    const cfg = loadServerConfig({
      LLM_PROVIDER: 'anthropic',
      LLM_MODEL: 'claude-haiku-4-5',
      LLM_API_KEY: 'sk-ant-api03-valid-env-key',
      ALLOW_LOCAL_LLM_PROVIDERS: 'true',
      PROVIDERS_DATA_DIR: '/tmp/va-providers',
      PROVIDER_ADMIN_TOKEN: 'admin-secret-token',
      VIBE_ARENA_CREDENTIAL_BACKEND: 'encrypted-file',
      PROVIDER_MASTER_KEY: 'my-test-passphrase',
    });
    expect(cfg.llmProvider).toBe('anthropic');
    expect(cfg.llmModel).toBe('claude-haiku-4-5');
    expect(cfg.llmApiKey).toBe('sk-ant-api03-valid-env-key');
    expect(cfg.allowLocalLlmProviders).toBe(true);
    expect(cfg.providersDataDir).toBe('/tmp/va-providers');
    expect(cfg.providerAdminToken).toBe('admin-secret-token');
    expect(cfg.credentialBackendMode).toBe('encrypted-file');
    expect(cfg.providerMasterKey).toBe('my-test-passphrase');

    // Anthropic OAuth subscription token in env is rejected
    const badCfg = loadServerConfig({
      LLM_PROVIDER: 'anthropic',
      LLM_API_KEY: 'sk-ant-oat01-forbidden-token',
    });
    expect(badCfg.llmApiKey).toBeUndefined();
  });

  it('persists secret-free connections.json (0600) + AES-256-GCM .credentials.enc, survives restart, and detects unreadable master key', async () => {
    const temp = createTempDbPath('prov-persist');
    tempDirs.push(temp.dir);
    const providersDir = path.join(temp.dir, 'providers');
    const SECRET_API_KEY = 'sk-ant-api03-super-secret-never-plaintext-998877';
    const MASTER_KEY = '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';

    const server1 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        credentialBackendMode: 'encrypted-file',
        providerMasterKey: MASTER_KEY,
        trustProxyHops: 0,
      },
    });
    activeServers.push(server1);
    const bound1 = await server1.listen(0);

    // Create & set default Anthropic connection
    const createRes = await fetch(`${bound1.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'anthropic-api',
        name: 'Studio Claude',
        protocol: 'anthropic',
        authType: 'api_key',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-haiku-4-5',
        apiKey: SECRET_API_KEY,
      }),
    });
    expect(createRes.status).toBe(201);
    expect(createRes.headers.get('cache-control')).toBe('no-store');
    const { connection } = (await createRes.json()) as { connection: ServerProviderConnection };
    expect(connection.connected).toBe(true);
    expect(connection.hasCredential).toBe(true);
    expect(JSON.stringify(connection)).not.toContain(SECRET_API_KEY);

    const setDefRes = await fetch(
      `${bound1.baseUrl}/api/providers/${encodeURIComponent(connection.connectionId)}/default`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: connection.revision }),
      },
    );
    expect(setDefRes.status).toBe(200);

    // Inspect disk files: connections.json & .credentials.enc have 0600 permissions and ZERO plaintext secret
    const connectionsPath = path.join(providersDir, 'connections.json');
    const credentialsPath = path.join(providersDir, '.credentials.enc');
    expect(fs.existsSync(connectionsPath)).toBe(true);
    expect(fs.existsSync(credentialsPath)).toBe(true);
    expect(fs.statSync(connectionsPath).mode & 0o777).toBe(0o600);
    expect(fs.statSync(credentialsPath).mode & 0o777).toBe(0o600);

    const connectionsRaw = fs.readFileSync(connectionsPath, 'utf8');
    const credentialsRaw = fs.readFileSync(credentialsPath, 'utf8');
    const sqliteRaw = readAllSqliteFilesAsText(temp.dbPath);
    expect(connectionsRaw).not.toContain(SECRET_API_KEY);
    expect(credentialsRaw).not.toContain(SECRET_API_KEY);
    expect(sqliteRaw).not.toContain(SECRET_API_KEY);

    // Close server1 -> active in-memory snapshot is wiped!
    await server1.close();
    activeServers.pop();
    expect(server1.providerService.getActivePlatformProvider()).toBeNull();

    // Restart server2 with the same directory & master key -> synchronous hydration immediately active!
    const server2 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        credentialBackendMode: 'encrypted-file',
        providerMasterKey: MASTER_KEY,
        trustProxyHops: 0,
      },
    });
    activeServers.push(server2);
    const activeAfterRestart = server2.providerService.getActivePlatformProvider();
    expect(activeAfterRestart).not.toBeNull();
    expect(activeAfterRestart?.connectionId).toBe(connection.connectionId);
    expect(activeAfterRestart?.provider).toBe('anthropic');
    expect(activeAfterRestart?.model).toBe('claude-haiku-4-5');
    expect(activeAfterRestart?.apiKey).toBe(SECRET_API_KEY);
    await server2.close();
    activeServers.pop();

    // Restart server3 with WRONG master key -> reports unreadable (503 CREDENTIAL_UNREADABLE on verify, readable: false on status)
    const server3 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        credentialBackendMode: 'encrypted-file',
        providerMasterKey: 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server3);
    const bound3 = await server3.listen(0);
    expect(server3.providerService.getActivePlatformProvider()).toBeNull();

    const statusRes = await fetch(
      `${bound3.baseUrl}/api/providers/${encodeURIComponent(connection.connectionId)}/status`,
    );
    expect(statusRes.status).toBe(200);
    const statusJson = (await statusRes.json()) as {
      readable: boolean;
      credentialIssue?: string;
    };
    expect(statusJson.readable).toBe(false);
    expect(statusJson.credentialIssue).toBe('unreadable');

    const verifyUnreadable = await fetch(
      `${bound3.baseUrl}/api/providers/${encodeURIComponent(connection.connectionId)}/verify`,
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
    );
    expect(verifyUnreadable.status).toBe(503);
    const errJson = (await verifyUnreadable.json()) as { error: { code: string } };
    expect(errJson.error.code).toBe('CREDENTIAL_UNREADABLE');

    // Direct EncryptedFileCredentialBackend uses random IVs per write
    const encBackend = new EncryptedFileCredentialBackend({
      dataDir: providersDir,
      masterKey: MASTER_KEY,
    });
    await encBackend.set('provider:iv_test', 'sk-secret-value');
    const firstFile = fs.readFileSync(credentialsPath, 'utf8');
    await encBackend.set('provider:iv_test', 'sk-secret-value');
    const secondFile = fs.readFileSync(credentialsPath, 'utf8');
    expect(firstFile).not.toBe(secondFile);
    expect(await encBackend.get('provider:iv_test')).toBe('sk-secret-value');
    encBackend.dispose();
  });

  it('supports mocked KeyringCredentialBackend (Linux secret-service pinning) and refuses plaintext fallback in keyring mode', async () => {
    const store = new Map<string, string>();
    const capturedTargets: Array<Record<string, unknown> | undefined> = [];

    const mockKeyring: KeyringModuleLike = {
      AsyncEntry: class MockAsyncEntry {
        private readonly key: string;
        constructor(service: string, username: string, target?: Record<string, unknown>) {
          this.key = `${service}::${username}`;
          capturedTargets.push(target);
        }
        async getPassword(): Promise<string | null> {
          return store.get(this.key) ?? null;
        }
        async setPassword(password: string): Promise<void> {
          store.set(this.key, password);
        }
        async deletePassword(): Promise<boolean> {
          return store.delete(this.key);
        }
      },
    };
    __setKeyringModuleForTests(mockKeyring);

    const linuxKeyring = new KeyringCredentialBackend({ platform: 'linux' });
    const probed = await linuxKeyring.probe();
    expect(probed.available).toBe(true);
    expect(probed.backend).toBe('secret-service');
    expect(capturedTargets[0]).toEqual({ linux: { store: 'secret-service' } });

    const account = providerCredentialAccount('conn_mock_1');
    await linuxKeyring.set(account, 'sk-keyring-secret-123');
    expect(await linuxKeyring.get(account)).toBe('sk-keyring-secret-123');
    expect(await linuxKeyring.delete(account)).toBe(true);
    expect(await linuxKeyring.get(account)).toBeNull();

    // Unavailable keyring in explicit `keyring` mode MUST report unavailable & return 503 (never downgrade)
    __setKeyringModuleForTests(null);
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        credentialBackendMode: 'keyring',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const listRes = await fetch(`${bound.baseUrl}/api/providers`);
    expect(listRes.status).toBe(200);
    const listJson = (await listRes.json()) as ProviderListResponse;
    expect(listJson.credentialBackend.available).toBe(false);
    expect(listJson.credentialBackend.backend).toBe('unavailable');

    const failCreate = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'openai-api',
        name: 'No Downgrade',
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        apiKey: 'sk-should-not-downgrade',
      }),
    });
    expect(failCreate.status).toBe(503);
    const failJson = (await failCreate.json()) as { error: { code: string } };
    expect(failJson.error.code).toBe('CREDENTIAL_BACKEND_UNAVAILABLE');
  });

  it('enforces full CRUD, revision 409 conflict, baseUrl key re-entry, sk-ant-oat block, verify/refresh, and 10/min rate limit', async () => {
    let fakeNowMs = Date.parse('2026-11-25T15:00:00Z');
    let failRefresh = false;
    const seenAuthHeaders: string[] = [];

    const mockFetch = makeMockJsonFetch((url, init) => {
      const headers = (init['headers'] ?? {}) as Record<string, string>;
      if (headers['authorization']) {
        seenAuthHeaders.push(headers['authorization']);
      }
      if (url.endsWith('/models')) {
        if (failRefresh) {
          return { status: 502, body: { error: { message: 'Upstream down Bearer sk-leak-test' } } };
        }
        return {
          status: 200,
          body: {
            data: [{ id: 'gpt-4.1-mini' }, { id: 'gpt-4.1' }, { id: '../bad-model' }],
          },
        };
      }
      return {
        status: 200,
        body: { choices: [{ message: { content: 'OK' } }] },
      };
    });

    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      nowMs: () => fakeNowMs,
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Public catalog
    const catRes = await fetch(`${bound.baseUrl}/api/providers/catalog`);
    expect(catRes.status).toBe(200);
    const catJson = (await catRes.json()) as { services: Array<{ category: string }> };
    expect(catJson.services.length).toBeGreaterThanOrEqual(27);
    expect(catJson.services.every((s) => s.category === 'api' || s.category === 'local')).toBe(
      true,
    );

    // 2. Reject sk-ant-oat* on Anthropic create
    const oauthCreate = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'anthropic-api',
        name: 'Bad Claude',
        protocol: 'anthropic',
        authType: 'api_key',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-haiku-4-5',
        apiKey: 'sk-ant-oat01-blocked-token',
      }),
    });
    expect(oauthCreate.status).toBe(400);
    expect(((await oauthCreate.json()) as { error: { code: string } }).error.code).toBe(
      'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
    );

    // 3. Create OpenAI connection
    const createRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'openai-api',
        name: 'Primary OpenAI',
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        apiKey: 'sk-openai-initial-1111',
      }),
    });
    expect(createRes.status).toBe(201);
    let conn = ((await createRes.json()) as { connection: ServerProviderConnection }).connection;
    expect(conn.revision).toBe(1);

    // 4. GET /api/providers/:id & /status
    const getRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}`);
    expect(getRes.status).toBe(200);
    const statusRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/status`);
    expect(statusRes.status).toBe(200);
    expect(((await statusRes.json()) as { readable: boolean }).readable).toBe(true);

    // 5. Verify updates verifiedModel & increments revision
    const verifyRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: 'gpt-4.1-mini' }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as ProviderVerifyResponse;
    expect(verifyJson.ok).toBe(true);
    expect(verifyJson.model).toBe('gpt-4.1-mini');
    expect(verifyJson.connection?.verifiedModel).toBe('gpt-4.1-mini');
    conn = verifyJson.connection!;
    expect(conn.revision).toBe(2);

    // 6. Refresh discovers valid models and filters out invalid `../bad-model`
    const refreshRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/refresh`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(refreshRes.status).toBe(200);
    const refreshJson = (await refreshRes.json()) as ProviderRefreshResponse;
    expect(refreshJson.ok).toBe(true);
    expect(refreshJson.models.map((m) => m.id)).toEqual(['gpt-4.1-mini', 'gpt-4.1']);
    conn = refreshJson.connection!;
    expect(conn.revision).toBe(3);

    // 7. Refresh failure keeps prior discoveredModels and saves sanitized catalogError
    failRefresh = true;
    const refreshFailRes = await fetch(
      `${bound.baseUrl}/api/providers/${conn.connectionId}/refresh`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(refreshFailRes.status).toBe(200);
    const refreshFailJson = (await refreshFailRes.json()) as ProviderRefreshResponse;
    expect(refreshFailJson.ok).toBe(false);
    expect(refreshFailJson.models.map((m) => m.id)).toEqual(['gpt-4.1-mini', 'gpt-4.1']);
    expect(refreshFailJson.connection?.discoveredModels.map((m) => m.id)).toEqual([
      'gpt-4.1-mini',
      'gpt-4.1',
    ]);
    expect(refreshFailJson.connection?.catalogError).toBeTruthy();
    expect(refreshFailJson.connection?.catalogError).not.toContain('sk-leak-test');
    conn = refreshFailJson.connection!;
    expect(conn.revision).toBe(4);
    failRefresh = false;

    // 8. Stale expectedRevision -> 409 CONFLICT
    const conflictRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        expectedRevision: 1,
        name: 'Stale Rename',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        credential: { action: 'keep' },
      }),
    });
    expect(conflictRes.status).toBe(409);
    expect(((await conflictRes.json()) as { error: { code: string } }).error.code).toBe('CONFLICT');

    // 9. Changing baseUrl with action: 'keep' -> 400 BASE_URL_KEY_REENTRY_REQUIRED
    const reentryRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        expectedRevision: conn.revision,
        name: 'Moved Endpoint',
        baseUrl: 'https://api.deepseek.com/v1',
        defaultModel: 'deepseek-chat',
        credential: { action: 'keep' },
      }),
    });
    expect(reentryRes.status).toBe(400);
    expect(((await reentryRes.json()) as { error: { code: string } }).error.code).toBe(
      'BASE_URL_KEY_REENTRY_REQUIRED',
    );

    // 10. Changing baseUrl with action: 'replace' succeeds and resets verifiedModel & discoveredModels
    const updateOk = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        expectedRevision: conn.revision,
        name: 'DeepSeek Server',
        baseUrl: 'https://api.deepseek.com/v1',
        defaultModel: 'deepseek-chat',
        credential: { action: 'replace', apiKey: 'sk-deepseek-new-2222' },
      }),
    });
    expect(updateOk.status).toBe(200);
    conn = ((await updateOk.json()) as { connection: ServerProviderConnection }).connection;
    expect(conn.verifiedModel).toBeNull();
    expect(conn.discoveredModels).toEqual([]);

    // 11. Disconnect -> cannot set default (400 PROVIDER_NOT_CONNECTED) -> reconnect with key
    const discRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/disconnect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: conn.revision }),
    });
    expect(discRes.status).toBe(200);
    conn = ((await discRes.json()) as { connection: ServerProviderConnection }).connection;
    expect(conn.connected).toBe(false);
    expect(conn.hasCredential).toBe(false);

    const badDefault = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/default`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: conn.revision }),
    });
    expect(badDefault.status).toBe(400);
    expect(((await badDefault.json()) as { error: { code: string } }).error.code).toBe(
      'PROVIDER_NOT_CONNECTED',
    );

    const reconnRes = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/connect`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ expectedRevision: conn.revision, apiKey: 'sk-deepseek-reconnected' }),
    });
    expect(reconnRes.status).toBe(200);
    conn = ((await reconnRes.json()) as { connection: ServerProviderConnection }).connection;
    expect(conn.connected).toBe(true);

    // 12. Rate limit <= 10/min on verify/refresh (already used 3 ops above -> 7 more succeed, 11th returns 429)
    for (let i = 0; i < 7; i++) {
      const r = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/verify`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      expect(r.status).toBe(200);
      const j = (await r.json()) as ProviderVerifyResponse;
      if (j.connection) {
        conn = j.connection;
      }
    }
    const rateLimited = await fetch(`${bound.baseUrl}/api/providers/${conn.connectionId}/verify`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{}',
    });
    expect(rateLimited.status).toBe(429);
    expect(((await rateLimited.json()) as { error: { code: string } }).error.code).toBe(
      'RATE_LIMITED',
    );

    // 13. Advance > 1 min -> window resets; DELETE connection with expectedRevision
    fakeNowMs += 61_000;
    const delRes = await fetch(
      `${bound.baseUrl}/api/providers/${conn.connectionId}?expectedRevision=${conn.revision}`,
      { method: 'DELETE' },
    );
    expect(delRes.status).toBe(200);
    const delJson = (await delRes.json()) as {
      deleted: boolean;
      connectionId: string;
      defaultConnectionId: string | null;
    };
    expect(delJson).toEqual({
      deleted: true,
      connectionId: conn.connectionId,
      defaultConnectionId: null,
    });
    expect(seenAuthHeaders.length).toBeGreaterThan(0);
  });

  it('enforces priority (BYOK > Saved Default > .env fallback > fallback_only) and broadcasts LLM_STATUS to all rooms', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        llmProvider: 'gemini',
        llmModel: DEFAULT_GEMINI_MODEL,
        llmApiKey: 'AIzaSyEnvFallbackKey1234567890',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'ArenaHost' });
    const welcome = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const initialStatus = await hostWs.waitFor<LlmStatusMessage>((m) => m.type === 'LLM_STATUS');

    // Legacy .env fallback active -> omits presetId & connectionName!
    expect(initialStatus.llmStatus.llmMode).toBe('platform_free');
    expect(initialStatus.llmStatus.provider).toBe('gemini');
    expect(initialStatus.llmStatus.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(initialStatus.llmStatus.presetId).toBeUndefined();
    expect(initialStatus.llmStatus.connectionName).toBeUndefined();

    // Create & activate Saved Default Server Connection (Anthropic) -> broadcasts to live room!
    const createRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'anthropic-api',
        name: 'Team Claude',
        protocol: 'anthropic',
        authType: 'api_key',
        baseUrl: 'https://api.anthropic.com',
        defaultModel: 'claude-haiku-4-5',
        apiKey: 'sk-ant-api03-saved-default-key',
      }),
    });
    const { connection } = (await createRes.json()) as { connection: ServerProviderConnection };

    const msgIdx1 = hostWs.messages.length;
    const defRes = await fetch(
      `${bound.baseUrl}/api/providers/${connection.connectionId}/default`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: connection.revision }),
      },
    );
    expect(defRes.status).toBe(200);

    const savedBroadcast = await hostWs.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.provider === 'anthropic',
      { fromIndex: msgIdx1 },
    );
    expect(savedBroadcast.llmStatus.llmMode).toBe('platform_free');
    expect(savedBroadcast.llmStatus.presetId).toBe('anthropic-api');
    expect(savedBroadcast.llmStatus.connectionName).toBe('Team Claude');
    expect(savedBroadcast.llmStatus.model).toBe('claude-haiku-4-5');

    // Host BYOK still overrides Saved Default Server Connection!
    const byokRes = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(welcome.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${welcome.reconnectToken}`,
        },
        body: JSON.stringify({
          provider: 'openai_compat',
          presetId: 'deepseek-api',
          baseUrl: 'https://api.deepseek.com/v1',
          model: 'deepseek-chat',
          apiKey: 'sk-host-byok-override',
        }),
      },
    );
    expect(byokRes.status).toBe(200);
    const byokJson = (await byokRes.json()) as {
      llmStatus: { llmMode: string; provider: string; presetId?: string };
    };
    expect(byokJson.llmStatus.llmMode).toBe('byok');
    expect(byokJson.llmStatus.provider).toBe('openai_compat');
    expect(byokJson.llmStatus.presetId).toBe('deepseek-api');

    // Delete BYOK -> drops back to Saved Default Server Connection (anthropic)
    const delByok = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(welcome.roomCode)}/llm-config`,
      {
        method: 'DELETE',
        headers: { authorization: `Bearer ${welcome.reconnectToken}` },
      },
    );
    expect(delByok.status).toBe(200);
    const afterByokDel = (await delByok.json()) as {
      llmStatus: { llmMode: string; provider: string; connectionName?: string };
    };
    expect(afterByokDel.llmStatus.llmMode).toBe('platform_free');
    expect(afterByokDel.llmStatus.provider).toBe('anthropic');
    expect(afterByokDel.llmStatus.connectionName).toBe('Team Claude');

    // Clear Saved Default -> broadcasts fallback back to .env (gemini)
    const msgIdx2 = hostWs.messages.length;
    const clearDef = await fetch(`${bound.baseUrl}/api/providers/default`, { method: 'DELETE' });
    expect(clearDef.status).toBe(200);
    const envBroadcast = await hostWs.waitFor<LlmStatusMessage>(
      (m) => m.type === 'LLM_STATUS' && m.llmStatus.provider === 'gemini',
      { fromIndex: msgIdx2 },
    );
    expect(envBroadcast.llmStatus.llmMode).toBe('platform_free');
    expect(envBroadcast.llmStatus.presetId).toBeUndefined();
    expect(envBroadcast.llmStatus.connectionName).toBeUndefined();
  });

  it('enforces admin access control for TRUST_PROXY>=1 (403 without token, HTTPS+Bearer with PROVIDER_ADMIN_TOKEN)', async () => {
    // Case A: TRUST_PROXY=1 without PROVIDER_ADMIN_TOKEN -> remote/proxy always 403 FORBIDDEN
    const serverNoToken = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 1 },
    });
    activeServers.push(serverNoToken);
    const boundA = await serverNoToken.listen(0);

    const accessA = (await (
      await fetch(`${boundA.baseUrl}/api/providers/access`, {
        headers: { 'x-forwarded-for': '203.0.113.10', 'x-forwarded-proto': 'https' },
      })
    ).json()) as ProviderAccessResponse;
    expect(accessA).toEqual({ canManage: false, requiresToken: false });

    const listBlocked = await fetch(`${boundA.baseUrl}/api/providers`, {
      headers: { 'x-forwarded-for': '203.0.113.10', 'x-forwarded-proto': 'https' },
    });
    expect(listBlocked.status).toBe(403);
    expect(((await listBlocked.json()) as { error: { code: string } }).error.code).toBe(
      'FORBIDDEN',
    );

    // Case B: TRUST_PROXY=1 WITH PROVIDER_ADMIN_TOKEN
    const ADMIN_TOKEN = 'va-super-admin-token-987654';
    const serverWithToken = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
        providerAdminToken: ADMIN_TOKEN,
      },
    });
    activeServers.push(serverWithToken);
    const boundB = await serverWithToken.listen(0);

    // Unauthenticated /access reports requiresToken: true, canManage: false
    const accessUnauth = (await (
      await fetch(`${boundB.baseUrl}/api/providers/access`, {
        headers: { 'x-forwarded-for': '203.0.113.10', 'x-forwarded-proto': 'https' },
      })
    ).json()) as ProviderAccessResponse;
    expect(accessUnauth).toEqual({ canManage: false, requiresToken: true });

    // Plaintext HTTP rejected with 403 INSECURE_TRANSPORT even with valid token!
    const insecureRes = await fetch(`${boundB.baseUrl}/api/providers`, {
      headers: {
        authorization: `Bearer ${ADMIN_TOKEN}`,
        'x-forwarded-for': '203.0.113.10',
        'x-forwarded-proto': 'http',
      },
    });
    expect(insecureRes.status).toBe(403);
    expect(((await insecureRes.json()) as { error: { code: string } }).error.code).toBe(
      'INSECURE_TRANSPORT',
    );

    // HTTPS missing token -> 401 UNAUTHORIZED
    const missingToken = await fetch(`${boundB.baseUrl}/api/providers`, {
      headers: { 'x-forwarded-for': '203.0.113.10', 'x-forwarded-proto': 'https' },
    });
    expect(missingToken.status).toBe(401);

    // HTTPS wrong token -> 403 FORBIDDEN
    const wrongToken = await fetch(`${boundB.baseUrl}/api/providers`, {
      headers: {
        authorization: 'Bearer wrong-token',
        'x-forwarded-for': '203.0.113.10',
        'x-forwarded-proto': 'https',
      },
    });
    expect(wrongToken.status).toBe(403);

    // HTTPS valid token -> /access returns canManage: true + credentialBackend, and /api/providers returns 200
    const accessOk = (await (
      await fetch(`${boundB.baseUrl}/api/providers/access`, {
        headers: {
          authorization: `Bearer ${ADMIN_TOKEN}`,
          'x-forwarded-for': '203.0.113.10',
          'x-forwarded-proto': 'https',
        },
      })
    ).json()) as ProviderAccessResponse;
    expect(accessOk.canManage).toBe(true);
    expect(accessOk.requiresToken).toBe(true);
    expect(accessOk.credentialBackend).toBeDefined();

    const listOk = await fetch(`${boundB.baseUrl}/api/providers`, {
      headers: {
        authorization: `Bearer ${ADMIN_TOKEN}`,
        'x-forwarded-for': '203.0.113.10',
        'x-forwarded-proto': 'https',
      },
    });
    expect(listOk.status).toBe(200);
  });

  it('guards Host BYOK verify/refresh (auth, 4KB cap, 10/min rate limit, SSRF blocks, useActiveRoomKey, zero disk persistence)', async () => {
    const temp = createTempDbPath('byok-ops');
    tempDirs.push(temp.dir);
    const providersDir = path.join(temp.dir, 'providers');
    let fetchCalls = 0;

    const mockFetch = makeMockJsonFetch((url) => {
      fetchCalls += 1;
      if (url.endsWith('/v1/models')) {
        return { status: 200, body: { data: [{ id: 'claude-haiku-4-5' }] } };
      }
      return { status: 200, body: { content: [{ type: 'text', text: 'OK' }] } };
    });

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        allowLocalLlmProviders: true,
        trustProxyHops: 0,
      },
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    const guestWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs, guestWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'ByokHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    guestWs.send({ type: 'JOIN_ROOM', playerName: 'ByokGuest', roomCode: hostW.roomCode });
    const guestW = await guestWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    const baseRoomUrl = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;
    const BYOK_SECRET = 'sk-ant-api03-ephemeral-byok-ram-only-777';

    // 1. Guest rejected on verify/refresh (403)
    const guestVerify = await fetch(`${baseRoomUrl}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${guestW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', apiKey: BYOK_SECRET }),
    });
    expect(guestVerify.status).toBe(403);

    // 2. Host BYOK rejects sk-ant-oat* with ANTHROPIC_OAUTH_TOKEN_FORBIDDEN
    const oauthByok = await fetch(baseRoomUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', apiKey: 'sk-ant-oat01-nope' }),
    });
    expect(oauthByok.status).toBe(400);
    expect(((await oauthByok.json()) as { error: { code: string } }).error.code).toBe(
      'ANTHROPIC_OAUTH_TOKEN_FORBIDDEN',
    );

    // 3. Host saves Anthropic BYOK in RAM + local keyless Ollama works when allowLocalLlmProviders=true
    const saveLocal = await fetch(baseRoomUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'openai_compat',
        baseUrl: 'http://localhost:11434/v1',
        model: 'qwen2.5:7b',
        presetId: 'ollama',
      }),
    });
    expect(saveLocal.status).toBe(200);

    const saveAnthropic = await fetch(baseRoomUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'anthropic',
        apiKey: BYOK_SECRET,
        model: 'claude-haiku-4-5',
        presetId: 'anthropic-api',
      }),
    });
    expect(saveAnthropic.status).toBe(200);

    // 4. Verify & Refresh using `useActiveRoomKey: true` (without re-sending API key!)
    const verifyActive = await fetch(`${baseRoomUrl}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', useActiveRoomKey: true }),
    });
    expect(verifyActive.status).toBe(200);
    const verifyJson = (await verifyActive.json()) as ProviderVerifyResponse;
    expect(verifyJson.ok).toBe(true);
    expect(verifyJson.model).toBe('claude-haiku-4-5');

    const refreshActive = await fetch(`${baseRoomUrl}/refresh`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', useActiveRoomKey: true }),
    });
    expect(refreshActive.status).toBe(200);
    const refreshJson = (await refreshActive.json()) as ProviderRefreshResponse;
    expect(refreshJson.ok).toBe(true);
    expect(refreshJson.models.map((m) => m.id)).toEqual(['claude-haiku-4-5']);

    // 5. useActiveRoomKey rejects baseUrl/provider mismatch (prevents exfiltrating active room key!)
    const exfilAttempt = await fetch(`${baseRoomUrl}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'anthropic',
        baseUrl: 'https://api.minimax.io/anthropic',
        useActiveRoomKey: true,
      }),
    });
    expect(exfilAttempt.status).toBe(400);
    expect(((await exfilAttempt.json()) as { error: { code: string } }).error.code).toBe(
      'BASE_URL_KEY_REENTRY_REQUIRED',
    );

    // 6. SSRF block on BYOK verify makes ZERO outbound fetch calls
    const callsBeforeSsrf = fetchCalls;
    const ssrfVerify = await fetch(`${baseRoomUrl}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'openai_compat',
        baseUrl: 'https://evil.unlisted.example.com/v1',
        apiKey: 'sk-test-ssrf',
      }),
    });
    expect(ssrfVerify.status).toBe(200);
    const ssrfJson = (await ssrfVerify.json()) as ProviderVerifyResponse;
    expect(ssrfJson.ok).toBe(false);
    expect(ssrfJson.errorCode).toBe('SSRF_BLOCKED');
    expect(fetchCalls).toBe(callsBeforeSsrf);

    // 7. Streaming > 4 KB body cap on BYOK verify -> 413 BODY_TOO_LARGE
    const oversizeRes = await new Promise<{ status: number; body: string }>((resolve, reject) => {
      const req = http.request(
        {
          hostname: bound.host,
          port: bound.port,
          path: `/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config/verify`,
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            authorization: `Bearer ${hostW.reconnectToken}`,
            'transfer-encoding': 'chunked',
          },
        },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c: Buffer) => chunks.push(c));
          res.on('end', () =>
            resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }),
          );
        },
      );
      req.on('error', reject);
      req.write('{"provider":"anthropic","apiKey":"');
      req.write('x'.repeat(5000));
      req.end('"}');
    });
    expect(oversizeRes.status).toBe(413);
    expect(JSON.parse(oversizeRes.body).error.code).toBe('BODY_TOO_LARGE');

    // 8. Per-room rate limit <= 10/min (already consumed 5 ops above -> 5 more pass, 11th is 429 RATE_LIMITED)
    for (let i = 0; i < 5; i++) {
      const r = await fetch(`${baseRoomUrl}/verify`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${hostW.reconnectToken}`,
        },
        body: JSON.stringify({ provider: 'anthropic', useActiveRoomKey: true }),
      });
      expect(r.status).toBe(200);
    }
    const overLimit = await fetch(`${baseRoomUrl}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', useActiveRoomKey: true }),
    });
    expect(overLimit.status).toBe(429);
    expect(((await overLimit.json()) as { error: { code: string } }).error.code).toBe(
      'RATE_LIMITED',
    );

    // 9. ZERO disk/keyring persistence of BYOK keys!
    expect(fs.existsSync(path.join(providersDir, 'connections.json'))).toBe(false);
    expect(fs.existsSync(path.join(providersDir, '.credentials.enc'))).toBe(false);
    expect(readAllSqliteFilesAsText(temp.dbPath)).not.toContain(BYOK_SECRET);
  });

  it('[SEC-01] defeats localhost drive-by CSRF (Content-Type, Origin, Sec-Fetch-Site) while allowing local dev origins', async () => {
    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const payload = JSON.stringify({
      presetId: 'openai-api',
      name: 'CSRF Probe',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-csrf-test-key',
    });

    // 1. text/plain POST without preflight -> 415 INVALID_REQUEST
    const textPlainRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'text/plain' },
      body: payload,
    });
    expect(textPlainRes.status).toBe(415);
    expect(((await textPlainRes.json()) as { error: { code: string } }).error.code).toBe(
      'INVALID_REQUEST',
    );
    expect(textPlainRes.headers.get('access-control-allow-origin')).toBeNull();

    // 2. Missing Content-Type on POST -> 415 INVALID_REQUEST
    const missingCtRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      body: payload,
    });
    expect(missingCtRes.status).toBe(415);

    // 3. Cross-origin Origin: https://evil.example -> 403 FORBIDDEN on POST and GET
    const evilOriginPost = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: 'https://evil.example',
      },
      body: payload,
    });
    expect(evilOriginPost.status).toBe(403);
    expect(((await evilOriginPost.json()) as { error: { code: string } }).error.code).toBe(
      'FORBIDDEN',
    );

    const evilOriginGet = await fetch(`${bound.baseUrl}/api/providers`, {
      headers: { origin: 'https://evil.example' },
    });
    expect(evilOriginGet.status).toBe(403);

    const evilAccess = (await (
      await fetch(`${bound.baseUrl}/api/providers/access`, {
        headers: { origin: 'https://evil.example' },
      })
    ).json()) as ProviderAccessResponse;
    expect(evilAccess.canManage).toBe(false);

    // 4. Sec-Fetch-Site: cross-site -> 403 FORBIDDEN even without Origin
    const crossSiteRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'sec-fetch-site': 'cross-site',
      },
      body: payload,
    });
    expect(crossSiteRes.status).toBe(403);

    // 5. Local Vite dev Origin (http://localhost:5173) + application/json; charset=utf-8 -> 201 Created!
    const devOriginRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        origin: 'http://localhost:5173',
        'sec-fetch-site': 'same-site',
      },
      body: payload,
    });
    expect(devOriginRes.status).toBe(201);
    expect(devOriginRes.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('[SEC-02] blocks orphaned credential resurrection, enforces 503 on unavailable delete, and verifies configurationId binding', async () => {
    const keyringMap = new Map<string, string>();
    const mockKeyring: KeyringModuleLike = {
      AsyncEntry: class {
        private readonly key: string;
        constructor(service: string, username: string) {
          this.key = `${service}::${username}`;
        }
        async getPassword(): Promise<string | null> {
          return keyringMap.get(this.key) ?? null;
        }
        async setPassword(password: string): Promise<void> {
          keyringMap.set(this.key, password);
        }
        async deletePassword(): Promise<boolean> {
          return keyringMap.delete(this.key);
        }
      },
    };
    __setKeyringModuleForTests(mockKeyring);

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        credentialBackendMode: 'keyring',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Create OpenAI connection with stored key in mocked keyring
    const created = await server.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Keyring OpenAI',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-bound-openai-secret',
    });

    // Simulate OS Keyring locking / becoming unavailable mid-session
    __setKeyringModuleForTests(null);

    // 1. disconnectConnection MUST fail with 503 CREDENTIAL_BACKEND_UNAVAILABLE (never orphan secret)
    const discUnavailable = await fetch(
      `${bound.baseUrl}/api/providers/${created.connectionId}/disconnect`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: created.revision }),
      },
    );
    expect(discUnavailable.status).toBe(503);
    expect(((await discUnavailable.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_BACKEND_UNAVAILABLE',
    );

    // 2. updateConnection(action: 'remove') MUST also fail with 503 CREDENTIAL_BACKEND_UNAVAILABLE
    const removeUnavailable = await fetch(
      `${bound.baseUrl}/api/providers/${created.connectionId}`,
      {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedRevision: created.revision,
          name: 'Keyring OpenAI',
          baseUrl: 'https://api.openai.com/v1',
          defaultModel: 'gpt-4.1-mini',
          credential: { action: 'remove' },
        }),
      },
    );
    expect(removeUnavailable.status).toBe(503);
    expect(((await removeUnavailable.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_BACKEND_UNAVAILABLE',
    );

    // 3. Re-enable keyring, create a connection with NO key (`hasCredential: false`), plant an orphaned secret directly in keyring
    __setKeyringModuleForTests(mockKeyring);
    const noKeyConn = await server.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Unconnected OpenAI',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
    });
    expect(noKeyConn.hasCredential).toBe(false);
    await server.providerService.credentialBackend.set(
      providerCredentialAccount(noKeyConn.connectionId),
      encodeBoundCredential('sk-orphaned-key', noKeyConn.configurationId),
    );

    // Calling connect WITHOUT apiKey MUST reject with 400 CREDENTIAL_MISSING (never resurrect!)
    const resurrectRes = await fetch(
      `${bound.baseUrl}/api/providers/${noKeyConn.connectionId}/connect`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: noKeyConn.revision }),
      },
    );
    expect(resurrectRes.status).toBe(400);
    expect(((await resurrectRes.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_MISSING',
    );

    // 4. Plant mismatched configurationId on `created` -> status reports unreadable & verify returns 503 CREDENTIAL_UNREADABLE
    await server.providerService.credentialBackend.set(
      providerCredentialAccount(created.connectionId),
      encodeBoundCredential('sk-bound-openai-secret', 'different-config-id-0000'),
    );
    const statusMismatch = await server.providerService.getConnectionStatus(created.connectionId);
    expect(statusMismatch.readable).toBe(false);
    expect(statusMismatch.credentialIssue).toBe('unreadable');

    const verifyMismatch = await fetch(
      `${bound.baseUrl}/api/providers/${created.connectionId}/verify`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(verifyMismatch.status).toBe(503);
    expect(((await verifyMismatch.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_UNREADABLE',
    );
  });

  it('[SEC-03] rolls back credential mutations on connections.json disk write failure (replace, remove, disconnect, delete)', async () => {
    const temp = createTempDbPath('sec03-rollback');
    tempDirs.push(temp.dir);
    const providersDir = path.join(temp.dir, 'providers');
    const memCreds = new MemoryCredentialBackend();

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        trustProxyHops: 0,
      },
      credentialBackend: memCreds,
    });
    activeServers.push(server);

    const conn = await server.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Rollback Target',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-original-endpoint-a',
    });
    const account = providerCredentialAccount(conn.connectionId);
    const originalRaw = await memCreds.get(account);
    expect(originalRaw).not.toBeNull();
    expect(decodeBoundCredential(originalRaw!, conn.configurationId)).toEqual({
      ok: true,
      apiKey: 'sk-original-endpoint-a',
    });

    // Verify dedicated providers/ directory has 0o700 permissions (SEC-04)
    expect(fs.statSync(providersDir).mode & 0o777).toBe(0o700);

    // Simulate atomic rename failure (ENOSPC) on connections.json persistence
    const renameSpy = vi.spyOn(fsp, 'rename');
    try {
      const enospc = () =>
        Object.assign(new Error('ENOSPC: no space left on device'), { code: 'ENOSPC' });

      // 1. updateConnection(action: 'replace') with new baseUrl + key -> fails write -> restores sk-original-endpoint-a!
      renameSpy.mockRejectedValueOnce(enospc());
      await expect(
        server.providerService.updateConnection(conn.connectionId, {
          expectedRevision: conn.revision,
          name: 'Endpoint B',
          baseUrl: 'https://api.deepseek.com/v1',
          defaultModel: 'deepseek-chat',
          credential: { action: 'replace', apiKey: 'sk-new-endpoint-b' },
        }),
      ).rejects.toThrow(/ENOSPC/);
      expect(await memCreds.get(account)).toBe(originalRaw);

      // 2. updateConnection(action: 'remove') -> fails write -> restores sk-original-endpoint-a!
      renameSpy.mockRejectedValueOnce(enospc());
      await expect(
        server.providerService.updateConnection(conn.connectionId, {
          expectedRevision: conn.revision,
          name: 'Remove Key',
          baseUrl: 'https://api.openai.com/v1',
          defaultModel: 'gpt-4.1-mini',
          credential: { action: 'remove' },
        }),
      ).rejects.toThrow(/ENOSPC/);
      expect(await memCreds.get(account)).toBe(originalRaw);

      // 3. disconnectConnection -> fails write -> restores sk-original-endpoint-a!
      renameSpy.mockRejectedValueOnce(enospc());
      await expect(
        server.providerService.disconnectConnection(conn.connectionId, {
          expectedRevision: conn.revision,
        }),
      ).rejects.toThrow(/ENOSPC/);
      expect(await memCreds.get(account)).toBe(originalRaw);

      // 4. deleteConnection -> fails write -> restores sk-original-endpoint-a!
      renameSpy.mockRejectedValueOnce(enospc());
      await expect(
        server.providerService.deleteConnection(conn.connectionId, conn.revision),
      ).rejects.toThrow(/ENOSPC/);
      expect(await memCreds.get(account)).toBe(originalRaw);

      // 5. connectConnection with new key -> fails write -> restores sk-original-endpoint-a!
      renameSpy.mockRejectedValueOnce(enospc());
      await expect(
        server.providerService.connectConnection(conn.connectionId, {
          expectedRevision: conn.revision,
          apiKey: 'sk-rotate-failed-write',
        }),
      ).rejects.toThrow(/ENOSPC/);
      expect(await memCreds.get(account)).toBe(originalRaw);
    } finally {
      renameSpy.mockRestore();
    }
  });

  it('[CONC-01] serializes active snapshot updates against concurrent clearDefault and prevents post-dispose key resurrection', async () => {
    const secrets = new Map<string, string>();
    let releaseSlowGet: (() => void) | null = null;
    let slowGetStarted: (() => void) | null = null;
    let delayNextGet = false;

    const slowBackend: CredentialBackend = {
      status: () => ({
        available: true,
        backend: 'memory',
        persistent: false,
        detail: 'Slow controllable test backend',
      }),
      async get(account: string): Promise<string | null> {
        if (delayNextGet) {
          delayNextGet = false;
          slowGetStarted?.();
          await new Promise<void>((resolve) => {
            releaseSlowGet = resolve;
          });
        }
        return secrets.get(account) ?? null;
      },
      async set(account: string, secret: string): Promise<void> {
        secrets.set(account, secret);
      },
      async delete(account: string): Promise<boolean> {
        return secrets.delete(account);
      },
    };

    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      credentialBackend: slowBackend,
    });
    activeServers.push(server);

    const connA = await server.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Conn A',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-conc-a',
    });

    // Race 1: hydrate() awaits slow credentialBackend.get() while clearDefaultConnection() runs concurrently
    await server.providerService.setDefaultConnection(connA.connectionId, {
      expectedRevision: connA.revision,
    });
    expect(server.providerService.getActivePlatformProvider()?.connectionId).toBe(
      connA.connectionId,
    );

    const started1 = new Promise<void>((resolve) => {
      slowGetStarted = resolve;
    });
    delayNextGet = true;
    const hydratePromise = server.providerService.hydrate();
    await started1;
    const clearPromise = server.providerService.clearDefaultConnection();
    releaseSlowGet!();
    await Promise.all([hydratePromise, clearPromise]);
    // Must strictly settle at null (cleared), NEVER overwritten by stale slow hydrate!
    expect(server.providerService.getActivePlatformProvider()).toBeNull();

    // Race 2: dispose() called while hydrate() is awaiting slow credentialBackend.get() -> NEVER resurrects key!
    await server.providerService.setDefaultConnection(connA.connectionId, {
      expectedRevision: connA.revision,
    });
    const started2 = new Promise<void>((resolve) => {
      slowGetStarted = resolve;
    });
    delayNextGet = true;
    const slowHydrate = server.providerService.hydrate();
    await started2;
    server.providerService.dispose();
    expect(server.providerService.getActivePlatformProvider()).toBeNull();
    releaseSlowGet!();
    await slowHydrate;
    expect(server.providerService.getActivePlatformProvider()).toBeNull();
  });

  it('[CONC-02] probes OS keyring before pre-listen writes in auto mode instead of pinning encrypted-file', async () => {
    const temp = createTempDbPath('conc02-auto');
    tempDirs.push(temp.dir);
    const providersDir = path.join(temp.dir, 'providers');
    const keyringMap = new Map<string, string>();

    __setKeyringModuleForTests({
      AsyncEntry: class {
        private readonly key: string;
        constructor(service: string, username: string) {
          this.key = `${service}::${username}`;
        }
        async getPassword(): Promise<string | null> {
          return keyringMap.get(this.key) ?? null;
        }
        async setPassword(password: string): Promise<void> {
          keyringMap.set(this.key, password);
        }
        async deletePassword(): Promise<boolean> {
          return keyringMap.delete(this.key);
        }
      },
    });

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        providersDataDir: providersDir,
        credentialBackendMode: 'auto',
        trustProxyHops: 0,
      },
    });
    activeServers.push(server);

    // Write BEFORE server.listen() -> AutoCredentialBackend must probe keyring first!
    const conn = await server.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Pre-Listen Keyring',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-pre-listen-keyring',
    });
    expect(fs.existsSync(path.join(providersDir, '.credentials.enc'))).toBe(false);
    expect(keyringMap.size).toBe(1);

    await server.listen(0);
    const status = server.providerService.getCredentialBackendStatus();
    expect(status.available).toBe(true);
    expect(status.backend).not.toBe('encrypted-file');
    expect((await server.providerService.getConnectionStatus(conn.connectionId)).readable).toBe(
      true,
    );
  });

  it('[XLayer-04] compiles with saved local connection on local direct server and avoids burning SQLite quota on invalid .env URL', async () => {
    const mockFetch = makeMockJsonFetch(() => ({
      status: 200,
      body: { choices: [{ message: { content: '{"ok":true}' } }] },
    }));

    // Local direct server (127.0.0.1, TRUST_PROXY=0) with default allowLocalLlmProviders: false
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        host: '127.0.0.1',
        decksDbPath: ':memory:',
        trustProxyHops: 0,
        allowLocalOllama: false,
        allowLocalLlmProviders: false,
        allowCustomLlmBaseUrl: false,
        // Misconfigured .env fallback: un-allowlisted baseUrl with allowCustomLlmBaseUrl=false
        llmProvider: 'openai_compat',
        llmApiKey: 'sk-env-misconfigured',
        llmBaseUrl: 'https://unlisted.invalid.example/v1',
        llmModel: 'gpt-4.1-mini',
      },
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);
    const vault = new RoomLlmKeyVault();

    // 1. Misconfigured .env fallback MUST NOT burn daily SQLite quota on beforeAttempt(1)!
    const beforeUsage = server.quotaManager.getDailyUsage('203.0.113.42');
    expect(beforeUsage.ipUsed).toBe(0);
    const badEnvAuth = server.quotaManager.createCompileAuthorizer({
      roomId: 'room_env_bad',
      matchId: 'match_1',
      getHostIp: () => '203.0.113.42',
      vault,
    });
    const badAttempt = badEnvAuth.beforeAttempt!(1);
    expect(badAttempt.ok).toBe(false);
    expect(server.quotaManager.getDailyUsage('203.0.113.42').ipUsed).toBe(0);

    // 2. Saved local LM Studio keyless connection (`authType: 'none'`) compiles cleanly via real createLlmProviderAdapter!
    const createLocalRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'lm-studio',
        name: 'Local LM Studio',
        protocol: 'openai_compat',
        authType: 'none',
        baseUrl: 'http://localhost:1234/v1',
        defaultModel: 'local-llama-3',
      }),
    });
    expect(createLocalRes.status).toBe(201);
    const { connection: localConn } = (await createLocalRes.json()) as {
      connection: ServerProviderConnection;
    };
    expect(localConn.connected).toBe(true);
    expect(localConn.hasCredential).toBe(false);

    const setDefRes = await fetch(
      `${bound.baseUrl}/api/providers/${localConn.connectionId}/default`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: localConn.revision }),
      },
    );
    expect(setDefRes.status).toBe(200);

    const savedAuth = server.quotaManager.createCompileAuthorizer({
      roomId: 'room_local_saved',
      matchId: 'match_1',
      getHostIp: () => '203.0.113.42',
      vault,
    });
    const attempt1 = savedAuth.beforeAttempt!(1);
    expect(attempt1.ok).toBe(true);
    if (attempt1.ok) {
      expect(attempt1.provider).toBeDefined();
      expect(attempt1.provider?.provider).toBe('openai_compat');
      expect(attempt1.provider?.model).toBe('local-llama-3');
    }
    expect(server.quotaManager.getDailyUsage('203.0.113.42').ipUsed).toBe(1);

    // 3. Meanwhile Host BYOK on the SAME server still enforces strict allowLocalLlmProviders: false!
    const ws = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(ws);
    ws.send({ type: 'JOIN_ROOM', playerName: 'StrictByokHost' });
    const w = await ws.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const byokBlockedLocal = await fetch(
      `${bound.baseUrl}/api/rooms/${encodeURIComponent(w.roomCode)}/llm-config`,
      {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${w.reconnectToken}`,
        },
        body: JSON.stringify({
          provider: 'openai_compat',
          baseUrl: 'http://localhost:1234/v1',
          model: 'local-llama-3',
        }),
      },
    );
    expect(byokBlockedLocal.status).toBe(400);
  });

  it('[XLayer-01 & Edge Coverage] handles canonical BYOK default baseUrl reuse, edit remove/clear-default, 404/400/413/429 paths', async () => {
    const mockFetch = makeMockJsonFetch((url) => {
      if (url.endsWith('/v1/models')) {
        return { status: 200, body: { data: [{ id: 'claude-haiku-4-5' }] } };
      }
      return { status: 200, body: { content: [{ type: 'text', text: 'OK' }] } };
    });

    const server = createMonkeysLawServer({
      config: { port: 0, decksDbPath: ':memory:', trustProxyHops: 0 },
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Admin malformed JSON (400), >32KB body (413 BODY_TOO_LARGE), 404 NOT_FOUND, DELETE missing expectedRevision (400)
    const malformedRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{not-valid-json',
    });
    expect(malformedRes.status).toBe(400);

    const oversizeAdmin = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ pad: 'a'.repeat(35 * 1024) }),
    });
    expect(oversizeAdmin.status).toBe(413);
    expect(((await oversizeAdmin.json()) as { error: { code: string } }).error.code).toBe(
      'BODY_TOO_LARGE',
    );

    const notFoundRes = await fetch(`${bound.baseUrl}/api/providers/conn_missing`);
    expect(notFoundRes.status).toBe(404);
    expect(((await notFoundRes.json()) as { error: { code: string } }).error.code).toBe(
      'NOT_FOUND',
    );

    const missingRevDel = await fetch(`${bound.baseUrl}/api/providers/conn_missing`, {
      method: 'DELETE',
    });
    expect(missingRevDel.status).toBe(400);

    // 2. Create -> setDefault -> update(action: 'remove') clears default -> verify/refresh return 400 PROVIDER_NOT_CONNECTED
    const created = await server.providerService.createConnection({
      presetId: 'anthropic-api',
      name: 'Edge Claude',
      protocol: 'anthropic',
      authType: 'api_key',
      baseUrl: 'https://api.anthropic.com',
      defaultModel: 'claude-haiku-4-5',
      apiKey: 'sk-ant-api03-edge-key',
    });
    await server.providerService.setDefaultConnection(created.connectionId, {
      expectedRevision: created.revision,
    });
    expect(server.providerService.listConnections().defaultConnectionId).toBe(created.connectionId);

    const removedKey = await server.providerService.updateConnection(created.connectionId, {
      expectedRevision: created.revision,
      name: 'Edge Claude',
      baseUrl: 'https://api.anthropic.com',
      defaultModel: 'claude-haiku-4-5',
      credential: { action: 'remove' },
    });
    expect(removedKey.connected).toBe(false);
    expect(removedKey.hasCredential).toBe(false);
    expect(server.providerService.listConnections().defaultConnectionId).toBeNull();

    const verifyDisc = await fetch(
      `${bound.baseUrl}/api/providers/${created.connectionId}/verify`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(verifyDisc.status).toBe(400);
    expect(((await verifyDisc.json()) as { error: { code: string } }).error.code).toBe(
      'PROVIDER_NOT_CONNECTED',
    );

    const refreshDisc = await fetch(
      `${bound.baseUrl}/api/providers/${created.connectionId}/refresh`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(refreshDisc.status).toBe(400);
    expect(((await refreshDisc.json()) as { error: { code: string } }).error.code).toBe(
      'PROVIDER_NOT_CONNECTED',
    );

    // 3. Host BYOK useActiveRoomKey: missing key -> CREDENTIAL_MISSING; saved with omitted baseUrl -> matches canonical default!
    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'CanonicalHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const byokBase = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;

    const missingActiveKey = await fetch(`${byokBase}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({ provider: 'anthropic', useActiveRoomKey: true }),
    });
    expect(missingActiveKey.status).toBe(400);
    expect(((await missingActiveKey.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_MISSING',
    );

    // Save Anthropic BYOK OMITTING baseUrl
    const saveOmittedBase = await fetch(byokBase, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'anthropic',
        apiKey: 'sk-ant-api03-canonical-match',
        model: 'claude-haiku-4-5',
      }),
    });
    expect(saveOmittedBase.status).toBe(200);

    // Verify with explicit canonical default `https://api.anthropic.com/` + useActiveRoomKey: true -> 200 OK!
    const verifyCanonical = await fetch(`${byokBase}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'anthropic',
        baseUrl: 'https://api.anthropic.com/',
        useActiveRoomKey: true,
      }),
    });
    expect(verifyCanonical.status).toBe(200);
    expect(((await verifyCanonical.json()) as ProviderVerifyResponse).ok).toBe(true);

    // Verify with mismatched provider (`openai_compat`) -> 400 BASE_URL_KEY_REENTRY_REQUIRED
    const mismatchProvider = await fetch(`${byokBase}/verify`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${hostW.reconnectToken}`,
      },
      body: JSON.stringify({
        provider: 'openai_compat',
        baseUrl: 'https://api.openai.com/v1',
        useActiveRoomKey: true,
      }),
    });
    expect(mismatchProvider.status).toBe(400);
    expect(((await mismatchProvider.json()) as { error: { code: string } }).error.code).toBe(
      'BASE_URL_KEY_REENTRY_REQUIRED',
    );
  });

  it('[REC-01] automatically recovers from transient OS keyring lockout without restart in both keyring and auto modes (never downgrades auto)', async () => {
    const mockFetch = makeMockJsonFetch(() => ({
      status: 200,
      body: { choices: [{ message: { content: 'OK' } }] },
    }));

    for (const mode of ['keyring', 'auto'] as const) {
      const temp = createTempDbPath(`rec01-${mode}`);
      tempDirs.push(temp.dir);
      const providersDir = path.join(temp.dir, 'providers');
      const keyringMap = new Map<string, string>();
      let locked = false;

      __setKeyringModuleForTests({
        AsyncEntry: class {
          private readonly key: string;
          constructor(service: string, username: string) {
            this.key = `${service}::${username}`;
          }
          async getPassword(): Promise<string | null> {
            if (locked) {
              throw new Error('Keychain is locked');
            }
            return keyringMap.get(this.key) ?? null;
          }
          async setPassword(password: string): Promise<void> {
            if (locked) {
              throw new Error('Keychain is locked');
            }
            keyringMap.set(this.key, password);
          }
          async deletePassword(): Promise<boolean> {
            if (locked) {
              throw new Error('Keychain is locked');
            }
            return keyringMap.delete(this.key);
          }
        },
      });

      const server = createMonkeysLawServer({
        config: {
          port: 0,
          decksDbPath: temp.dbPath,
          providersDataDir: providersDir,
          credentialBackendMode: mode,
          trustProxyHops: 0,
        },
        fetchImpl: mockFetch,
      });
      activeServers.push(server);
      const bound = await server.listen(0);

      const initialBackend = server.providerService.getCredentialBackendStatus();
      expect(initialBackend.available).toBe(true);
      expect(initialBackend.backend).not.toBe('encrypted-file');

      const conn = await server.providerService.createConnection({
        presetId: 'openai-api',
        name: `Transient Lock (${mode})`,
        protocol: 'openai_compat',
        authType: 'api_key',
        baseUrl: 'https://api.openai.com/v1',
        defaultModel: 'gpt-4.1-mini',
        apiKey: 'sk-rec01-secret',
      });

      // 1. Lock OS keyring -> verify flips available=false and returns 503 CREDENTIAL_BACKEND_UNAVAILABLE
      locked = true;
      const lockedVerify = await fetch(
        `${bound.baseUrl}/api/providers/${conn.connectionId}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        },
      );
      expect(lockedVerify.status).toBe(503);
      expect(((await lockedVerify.json()) as { error: { code: string } }).error.code).toBe(
        'CREDENTIAL_BACKEND_UNAVAILABLE',
      );
      expect(server.providerService.getCredentialBackendStatus().available).toBe(false);

      // While still locked, a subsequent request in auto mode MUST NOT downgrade to encrypted-file!
      const stillLockedList = await fetch(`${bound.baseUrl}/api/providers`);
      expect(stillLockedList.status).toBe(200);
      const lockedListJson = (await stillLockedList.json()) as ProviderListResponse;
      expect(lockedListJson.credentialBackend.available).toBe(false);
      expect(lockedListJson.credentialBackend.backend).toBe('unavailable');
      expect(fs.existsSync(path.join(providersDir, '.credentials.enc'))).toBe(false);

      // 2. Unlock OS keyring -> next request automatically re-probes, restores available=true, and succeeds with 200 (zero restart!)
      locked = false;
      const recoveredStatus = await fetch(
        `${bound.baseUrl}/api/providers/${conn.connectionId}/status`,
      );
      expect(recoveredStatus.status).toBe(200);
      expect(((await recoveredStatus.json()) as { readable: boolean }).readable).toBe(true);
      expect(server.providerService.getCredentialBackendStatus().available).toBe(true);
      expect(server.providerService.getCredentialBackendStatus().backend).toBe(
        initialBackend.backend,
      );

      const recoveredVerify = await fetch(
        `${bound.baseUrl}/api/providers/${conn.connectionId}/verify`,
        {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: '{}',
        },
      );
      expect(recoveredVerify.status).toBe(200);
      expect(((await recoveredVerify.json()) as ProviderVerifyResponse).ok).toBe(true);
      expect(fs.existsSync(path.join(providersDir, '.credentials.enc'))).toBe(false);

      await server.close();
      activeServers.pop();
    }
  });

  it('[REC-02] unblocks recovery on corrupt .credentials.enc, corrupt on-disk .master.key, and per-item keyring ACL errors', async () => {
    // Part A: Malformed `.credentials.enc` recovers cleanly via disconnect, update(replace), and delete
    const tempA = createTempDbPath('rec02-enc');
    tempDirs.push(tempA.dir);
    const providersDirA = path.join(tempA.dir, 'providers');

    const serverA = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: tempA.dbPath,
        providersDataDir: providersDirA,
        credentialBackendMode: 'encrypted-file',
        trustProxyHops: 0,
      },
    });
    activeServers.push(serverA);

    const connA1 = await serverA.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Corrupt Enc Target 1',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-before-corrupt-1',
    });
    const connA2 = await serverA.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Corrupt Enc Target 2',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-before-corrupt-2',
    });

    // Corrupt `.credentials.enc` on disk
    const credPathA = path.join(providersDirA, '.credentials.enc');
    fs.writeFileSync(credPathA, '{corrupt-json!!!', { mode: 0o600 });

    // Status honestly reports unreadable
    const stCorrupt = await serverA.providerService.getConnectionStatus(connA1.connectionId);
    expect(stCorrupt.readable).toBe(false);
    expect(stCorrupt.credentialIssue).toBe('unreadable');

    // Disconnect quarantines corrupt `.credentials.enc` and succeeds cleanly
    const discOk = await serverA.providerService.disconnectConnection(connA1.connectionId, {
      expectedRevision: connA1.revision,
    });
    expect(discOk.connected).toBe(false);
    expect(discOk.hasCredential).toBe(false);
    expect(fs.existsSync(`${credPathA}.corrupt`)).toBe(true);
    expect(fs.existsSync(credPathA)).toBe(false);

    // Corrupt `.credentials.enc` again -> updateConnection(replace) quarantines and writes clean entry!
    fs.writeFileSync(credPathA, '{"version":999,"entries":"bad"}', { mode: 0o600 });
    const replacedOk = await serverA.providerService.updateConnection(connA2.connectionId, {
      expectedRevision: connA2.revision,
      name: 'Recovered Target 2',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      credential: { action: 'replace', apiKey: 'sk-recovered-clean-key' },
    });
    expect(replacedOk.connected).toBe(true);
    expect(replacedOk.hasCredential).toBe(true);
    expect((await serverA.providerService.getConnectionStatus(connA2.connectionId)).readable).toBe(
      true,
    );

    // Corrupt `.credentials.enc` once more -> deleteConnection quarantines and deletes cleanly!
    fs.writeFileSync(credPathA, 'not-json', { mode: 0o600 });
    const deletedOk = await serverA.providerService.deleteConnection(
      connA2.connectionId,
      replacedOk.revision,
    );
    expect(deletedOk.deleted).toBe(true);
    await serverA.close();
    activeServers.pop();

    // Part B: Malformed on-disk `.master.key` recovers cleanly on update(replace) & createConnection (when env PROVIDER_MASTER_KEY is unset)
    const tempB = createTempDbPath('rec02-mkey');
    tempDirs.push(tempB.dir);
    const providersDirB = path.join(tempB.dir, 'providers');

    const serverB1 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: tempB.dbPath,
        providersDataDir: providersDirB,
        credentialBackendMode: 'encrypted-file',
        trustProxyHops: 0,
      },
    });
    activeServers.push(serverB1);
    const connB = await serverB1.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Master Key Victim',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-old-master-key-secret',
    });
    await serverB1.close();
    activeServers.pop();

    // Corrupt `.master.key` on disk and restart serverB2
    const masterKeyPathB = path.join(providersDirB, '.master.key');
    fs.writeFileSync(masterKeyPathB, 'not-a-64-hex-key\n', { mode: 0o600 });

    const serverB2 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: tempB.dbPath,
        providersDataDir: providersDirB,
        credentialBackendMode: 'encrypted-file',
        trustProxyHops: 0,
      },
    });
    activeServers.push(serverB2);

    // Status honestly reports unreadable
    expect((await serverB2.providerService.getConnectionStatus(connB.connectionId)).readable).toBe(
      false,
    );

    // updateConnection(replace) quarantines malformed `.master.key`, regenerates 0600 key, and succeeds!
    const healedConn = await serverB2.providerService.updateConnection(connB.connectionId, {
      expectedRevision: connB.revision,
      name: 'Healed Connection',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      credential: { action: 'replace', apiKey: 'sk-brand-new-master-key-secret' },
    });
    expect(healedConn.connected).toBe(true);
    expect(fs.existsSync(`${masterKeyPathB}.corrupt`)).toBe(true);
    expect(fs.statSync(masterKeyPathB).mode & 0o777).toBe(0o600);
    expect(
      (await serverB2.providerService.getConnectionStatus(healedConn.connectionId)).readable,
    ).toBe(true);

    // Corrupt `.master.key` again on fresh serverB3 -> createConnection also recovers cleanly!
    await serverB2.close();
    activeServers.pop();
    fs.writeFileSync(masterKeyPathB, 'corrupt-again', { mode: 0o600 });
    const serverB3 = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: tempB.dbPath,
        providersDataDir: providersDirB,
        credentialBackendMode: 'encrypted-file',
        trustProxyHops: 0,
      },
    });
    activeServers.push(serverB3);
    const createdFresh = await serverB3.providerService.createConnection({
      presetId: 'openai-api',
      name: 'Fresh After Corrupt Master Key',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-fresh-created-key',
    });
    expect(
      (await serverB3.providerService.getConnectionStatus(createdFresh.connectionId)).readable,
    ).toBe(true);
    await serverB3.close();
    activeServers.pop();

    // Part C: Keyring per-item ACL error on deletePassword allows permanent deleteConnection,
    // while locked/unavailable keyring STILL returns 503 CREDENTIAL_BACKEND_UNAVAILABLE;
    // and KeyringCredentialBackend.set() retries via delete+set across Linux/Windows too!
    const aclStore = new Map<string, string>();
    let failDeleteMode: 'none' | 'acl' | 'locked' = 'none';
    let failFirstSetOnce = false;

    __setKeyringModuleForTests({
      AsyncEntry: class {
        private readonly key: string;
        constructor(service: string, username: string) {
          this.key = `${service}::${username}`;
        }
        async getPassword(): Promise<string | null> {
          if (failDeleteMode === 'locked') {
            throw new Error('Keychain is locked');
          }
          return aclStore.get(this.key) ?? null;
        }
        async setPassword(password: string): Promise<void> {
          if (failFirstSetOnce) {
            failFirstSetOnce = false;
            throw new Error('ACL mismatch on existing item');
          }
          aclStore.set(this.key, password);
        }
        async deletePassword(): Promise<boolean> {
          if (failDeleteMode === 'acl') {
            throw new Error('Per-item ACL denied deletion');
          }
          if (failDeleteMode === 'locked') {
            throw new Error('Keychain is locked');
          }
          return aclStore.delete(this.key);
        }
      },
    });

    // Linux set() delete-and-retry recovery on per-entry ACL error
    const linuxBackend = new KeyringCredentialBackend({ platform: 'linux' });
    await linuxBackend.probe();
    failFirstSetOnce = true;
    await linuxBackend.set(providerCredentialAccount('conn_linux_acl'), 'sk-retried-ok');
    expect(await linuxBackend.get(providerCredentialAccount('conn_linux_acl'))).toBe(
      'sk-retried-ok',
    );

    const serverC = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        credentialBackendMode: 'keyring',
        trustProxyHops: 0,
      },
    });
    activeServers.push(serverC);
    const boundC = await serverC.listen(0);

    const connC1 = await serverC.providerService.createConnection({
      presetId: 'openai-api',
      name: 'ACL Locked Delete',
      protocol: 'openai_compat',
      authType: 'api_key',
      baseUrl: 'https://api.openai.com/v1',
      defaultModel: 'gpt-4.1-mini',
      apiKey: 'sk-acl-delete-test',
    });

    // Locked keyring MUST still return 503 CREDENTIAL_BACKEND_UNAVAILABLE on delete
    failDeleteMode = 'locked';
    const delLocked = await fetch(
      `${boundC.baseUrl}/api/providers/${connC1.connectionId}?expectedRevision=${connC1.revision}`,
      { method: 'DELETE' },
    );
    expect(delLocked.status).toBe(503);
    expect(((await delLocked.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_BACKEND_UNAVAILABLE',
    );

    // Per-item ACL error (backend available, only item delete fails with CREDENTIAL_UNREADABLE)
    // MUST still block disconnectConnection (503) but allow permanent deleteConnection (200)!
    failDeleteMode = 'acl';
    const discAcl = await fetch(
      `${boundC.baseUrl}/api/providers/${connC1.connectionId}/disconnect`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ expectedRevision: connC1.revision }),
      },
    );
    expect(discAcl.status).toBe(503);
    expect(((await discAcl.json()) as { error: { code: string } }).error.code).toBe(
      'CREDENTIAL_UNREADABLE',
    );

    const delAcl = await fetch(
      `${boundC.baseUrl}/api/providers/${connC1.connectionId}?expectedRevision=${connC1.revision}`,
      { method: 'DELETE' },
    );
    expect(delAcl.status).toBe(200);
    expect(((await delAcl.json()) as { deleted: boolean }).deleted).toBe(true);
    expect(serverC.providerService.listConnections().connections).toHaveLength(0);
  });

  it('routes Gemini 4 server verify, model refresh, and room compile through GA Interactions API envelopes', async () => {
    const seenRequests: Array<{
      readonly url: string;
      readonly method: string;
      readonly headers: Record<string, string>;
      readonly body: unknown;
    }> = [];

    const mockFetch: TransportFetchFn = async (url, init) => {
      const headers = (init.headers as Record<string, string> | undefined) ?? {};
      const parsedBody =
        typeof init.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : null;
      seenRequests.push({
        url,
        method: init.method ?? 'GET',
        headers,
        body: parsedBody,
      });

      if (url.endsWith('/v1/interactions')) {
        const isCompile =
          parsedBody &&
          typeof parsedBody === 'object' &&
          'response_format' in (parsedBody as Record<string, unknown>);
        const textPayload = isCompile ? JSON.stringify(makeValidModCandidate('gemini4')) : 'OK';
        return new Response(
          JSON.stringify({
            id: 'int_gemini4_test',
            status: 'completed',
            steps: [
              { type: 'thought', content: [{ type: 'text', text: 'internal reasoning' }] },
              { type: 'model_output', content: [{ type: 'text', text: textPayload }] },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ) as never;
      }

      if (url.includes('/v1beta/models')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-4-hydrogen',
                displayName: 'Gemini 4 Hydrogen',
                supportedGenerationMethods: ['createInteraction'],
              },
              {
                name: 'models/gemini-4-neon',
                displayName: 'Gemini 4 Neon',
                supportedGenerationMethods: ['createInteraction'],
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ) as never;
      }

      return new Response(JSON.stringify({ error: { message: 'unexpected URL' } }), {
        status: 404,
      }) as never;
    };

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 0,
      },
      credentialBackend: new MemoryCredentialBackend(),
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Create a Gemini 4 server connection
    const createRes = await fetch(`${bound.baseUrl}/api/providers`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        presetId: 'google-gemini',
        name: 'Gemini 4 Arena Pool',
        protocol: 'gemini',
        authType: 'api_key',
        baseUrl: '',
        defaultModel: DEFAULT_GEMINI_MODEL,
        apiKey: 'AIzaSyGemini4InteractionsKey',
      }),
    });
    expect(createRes.status).toBe(201);
    const { connection } = (await createRes.json()) as { connection: ServerProviderConnection };

    // 2. Verify connection -> calls POST /v1/interactions with Api-Revision & x-goog-api-key
    const verifyRes = await fetch(
      `${bound.baseUrl}/api/providers/${connection.connectionId}/verify`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(verifyRes.status).toBe(200);
    const verifyJson = (await verifyRes.json()) as ProviderVerifyResponse;
    expect(verifyJson.ok).toBe(true);
    expect(verifyJson.model).toBe(DEFAULT_GEMINI_MODEL);

    const verifyReq = seenRequests.find((r) => r.url.endsWith('/v1/interactions'));
    expect(verifyReq).toBeDefined();
    expect(verifyReq!.headers['x-goog-api-key']).toBe('AIzaSyGemini4InteractionsKey');
    expect(verifyReq!.headers['Api-Revision']).toBe(GEMINI_API_REVISION);
    expect(verifyReq!.url).not.toContain('?key=');
    expect(verifyReq!.url).not.toContain(':generateContent');

    // 3. Refresh models -> includes Gemini 4 Hydrogen
    const refreshRes = await fetch(
      `${bound.baseUrl}/api/providers/${connection.connectionId}/refresh`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      },
    );
    expect(refreshRes.status).toBe(200);
    const refreshJson = (await refreshRes.json()) as ProviderRefreshResponse;
    expect(refreshJson.ok).toBe(true);
    expect(refreshJson.models.some((m) => m.id === 'gemini-4-hydrogen')).toBe(true);

    // 4. Activate as default & run a real room wish compile via Interactions API steps[] envelope
    const defRes = await fetch(
      `${bound.baseUrl}/api/providers/${connection.connectionId}/default`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          expectedRevision: server.providerService.getConnection(connection.connectionId)!.revision,
        }),
      },
    );
    expect(defRes.status).toBe(200);

    const auth = server.quotaManager.createCompileAuthorizer({
      roomId: 'room_g4',
      matchId: 'm_g4',
      getHostIp: () => '127.0.0.1',
      vault: new RoomLlmKeyVault(),
    });
    const compiled = await server.compileQueue.enqueueWishCompile({
      roomId: 'room_g4',
      matchId: 'm_g4',
      round: 1,
      wishEpoch: 'm_g4:1',
      playerId: 'p_g4',
      wishText: 'everyone bounces extra far on hit',
      fallbackOnly: auth.fallbackOnly,
      beforeAttempt: auth.beforeAttempt,
    });
    expect(compiled.result.status).toBe('compiled');
    expect(compiled.result.mod.title).toContain('Bounce Fiesta gemini4');

    const compileReq = seenRequests.find(
      (r) =>
        r.url.endsWith('/v1/interactions') &&
        r.body &&
        typeof r.body === 'object' &&
        'response_format' in (r.body as Record<string, unknown>),
    );
    expect(compileReq).toBeDefined();
    expect((compileReq!.body as { model: string; store: boolean }).model).toBe('gemini-4-hydrogen');
    expect((compileReq!.body as { store: boolean }).store).toBe(false);
  });

  it('supports Room Host BYOK Gemini 4 flow (POST llm-config, /verify, /refresh, wish compile via /v1/interactions) with zero key leak', async () => {
    const temp = createTempDbPath('gemini4-byok');
    tempDirs.push(temp.dir);
    const GEMINI_BYOK_SECRET = 'AIzaSyHostByokGemini4SecretZeroLeak99';

    const seenRequests: Array<{
      readonly url: string;
      readonly headers: Record<string, string>;
      readonly body: unknown;
    }> = [];

    const mockFetch: TransportFetchFn = async (url, init) => {
      const headers = (init.headers as Record<string, string> | undefined) ?? {};
      const parsedBody =
        typeof init.body === 'string' && init.body.length > 0 ? JSON.parse(init.body) : null;
      seenRequests.push({ url, headers, body: parsedBody });

      if (url.endsWith('/v1/interactions')) {
        const isCompile =
          parsedBody &&
          typeof parsedBody === 'object' &&
          'response_format' in (parsedBody as Record<string, unknown>);
        const textPayload = isCompile ? JSON.stringify(makeValidModCandidate('byok_g4')) : 'OK';
        return new Response(
          JSON.stringify({
            id: 'int_byok_gemini4',
            status: 'completed',
            steps: [
              { type: 'thought', content: [{ type: 'text', text: 'planning mod' }] },
              { type: 'model_output', content: [{ type: 'text', text: textPayload }] },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ) as never;
      }

      if (url.includes('/v1beta/models')) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: 'models/gemini-4-hydrogen',
                displayName: 'Gemini 4 Hydrogen',
                supportedGenerationMethods: ['createInteraction'],
              },
              {
                name: 'models/gemini-4-neon',
                displayName: 'Gemini 4 Neon',
                supportedGenerationMethods: ['createInteraction'],
              },
            ],
          }),
          {
            status: 200,
            headers: { 'content-type': 'application/json' },
          },
        ) as never;
      }

      return new Response(JSON.stringify({ error: { message: 'unexpected URL' } }), {
        status: 404,
      }) as never;
    };

    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: temp.dbPath,
        trustProxyHops: 0,
      },
      fetchImpl: mockFetch,
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    const hostWs = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(hostWs);
    hostWs.send({ type: 'JOIN_ROOM', playerName: 'GeminiByokHost' });
    const hostW = await hostWs.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');
    const room = server.roomManager.getRoomByCode(hostW.roomCode)!;
    room.stopLoop();

    const baseLlmUrl = `${bound.baseUrl}/api/rooms/${encodeURIComponent(hostW.roomCode)}/llm-config`;
    const authHeaders = {
      'content-type': 'application/json',
      authorization: `Bearer ${hostW.reconnectToken}`,
    };

    // 1. POST /api/rooms/:code/llm-config with Gemini 4 BYOK key
    const setRes = await fetch(baseLlmUrl, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'gemini',
        model: DEFAULT_GEMINI_MODEL,
        apiKey: GEMINI_BYOK_SECRET,
      }),
    });
    expect(setRes.status).toBe(200);
    const setText = await setRes.text();
    expect(setText).not.toContain(GEMINI_BYOK_SECRET);
    const setJson = JSON.parse(setText) as {
      ok: boolean;
      llmStatus: { llmMode: string; provider: string; model: string; hasHostKey: boolean };
    };
    expect(setJson.ok).toBe(true);
    expect(setJson.llmStatus.llmMode).toBe('byok');
    expect(setJson.llmStatus.provider).toBe('gemini');
    expect(setJson.llmStatus.model).toBe(DEFAULT_GEMINI_MODEL);
    expect(setJson.llmStatus.hasHostKey).toBe(true);

    // 2. POST /api/rooms/:code/llm-config/verify using active room key -> hits GA /v1/interactions
    const verifyRes = await fetch(`${baseLlmUrl}/verify`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'gemini',
        useActiveRoomKey: true,
      }),
    });
    expect(verifyRes.status).toBe(200);
    const verifyText = await verifyRes.text();
    expect(verifyText).not.toContain(GEMINI_BYOK_SECRET);
    const verifyJson = JSON.parse(verifyText) as ProviderVerifyResponse;
    expect(verifyJson.ok).toBe(true);
    expect(verifyJson.model).toBe(DEFAULT_GEMINI_MODEL);

    const verifyReq = seenRequests.find((r) => r.url.endsWith('/v1/interactions'));
    expect(verifyReq).toBeDefined();
    expect(verifyReq!.headers['x-goog-api-key']).toBe(GEMINI_BYOK_SECRET);
    expect(verifyReq!.headers['Api-Revision']).toBe(GEMINI_API_REVISION);
    expect(verifyReq!.url).not.toContain('?key=');
    expect(verifyReq!.url).not.toContain(':generateContent');

    // 3. POST /api/rooms/:code/llm-config/refresh using active room key
    const refreshRes = await fetch(`${baseLlmUrl}/refresh`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        provider: 'gemini',
        useActiveRoomKey: true,
      }),
    });
    expect(refreshRes.status).toBe(200);
    const refreshText = await refreshRes.text();
    expect(refreshText).not.toContain(GEMINI_BYOK_SECRET);
    const refreshJson = JSON.parse(refreshText) as ProviderRefreshResponse;
    expect(refreshJson.ok).toBe(true);
    expect(refreshJson.models.some((m) => m.id === DEFAULT_GEMINI_MODEL)).toBe(true);

    // 4. Real room wish compile via BYOK vault -> hits GA /v1/interactions with steps[] envelope
    const auth = server.quotaManager.createCompileAuthorizer({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      getHostIp: () => room.getHostIp(),
      vault: room.llmKeyVault,
    });
    expect(auth.tier).toBe('byok');
    const compiled = await server.compileQueue.enqueueWishCompile({
      roomId: room.roomId,
      matchId: room.machine.getMatchId(),
      round: 1,
      wishEpoch: `${room.machine.getMatchId()}:1`,
      playerId: hostW.playerId,
      wishText: 'turn every smash into turbo bounce',
      fallbackOnly: auth.fallbackOnly,
      beforeAttempt: auth.beforeAttempt,
      byokSignal: auth.byokSignal,
    });
    expect(compiled.result.status).toBe('compiled');
    expect(compiled.result.mod.title).toContain('Bounce Fiesta byok_g4');

    const compileReq = seenRequests.find(
      (r) =>
        r.url.endsWith('/v1/interactions') &&
        r.body &&
        typeof r.body === 'object' &&
        'response_format' in (r.body as Record<string, unknown>),
    );
    expect(compileReq).toBeDefined();
    expect(compileReq!.headers['x-goog-api-key']).toBe(GEMINI_BYOK_SECRET);
    expect(compileReq!.headers['Api-Revision']).toBe(GEMINI_API_REVISION);
    expect((compileReq!.body as { model: string; store: boolean }).model).toBe(
      DEFAULT_GEMINI_MODEL,
    );
    expect((compileReq!.body as { store: boolean }).store).toBe(false);

    // 5. Exhaustive zero-leak check across WS frames and SQLite files
    expect(hostWs.rawFrames.join('\n')).not.toContain(GEMINI_BYOK_SECRET);
    expect(readAllSqliteFilesAsText(temp.dbPath)).not.toContain(GEMINI_BYOK_SECRET);
  });
});
