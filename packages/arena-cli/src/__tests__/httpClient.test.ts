import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ArenaHttpError,
  createArenaHttpClient,
  deriveArenaWsUrl,
  normalizeArenaServerUrl,
} from '../httpClient.js';
import {
  makeMockActResponse,
  makeMockJoinResponse,
  makeMockPveResponse,
  makeMockStatusResponse,
  makeMockWaitResponse,
  makeMockWishResponse,
} from './testFixtures.js';

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk: Buffer) => chunks.push(chunk));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

describe('httpClient', () => {
  let server: http.Server | null = null;

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve) => server?.close(() => resolve()));
      server = null;
    }
  });

  async function startMockServer(
    handler: (req: IncomingMessage, res: ServerResponse, body: string) => void | Promise<void>,
  ): Promise<string> {
    server = http.createServer((req, res) => {
      void readBody(req).then((body) => handler(req, res, body));
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    return `http://127.0.0.1:${addr.port}`;
  }

  it('enforces https:// or explicit loopback http:// and rejects unsafe URLs', () => {
    expect(normalizeArenaServerUrl('https://arena.example.com/')).toBe('https://arena.example.com');
    expect(normalizeArenaServerUrl('http://localhost:3001')).toBe('http://localhost:3001');
    expect(normalizeArenaServerUrl('http://127.0.0.1:8787/')).toBe('http://127.0.0.1:8787');
    expect(normalizeArenaServerUrl('http://[::1]:3001')).toBe('http://[::1]:3001');

    expect(deriveArenaWsUrl('https://arena.example.com')).toBe('wss://arena.example.com/ws');
    expect(deriveArenaWsUrl('http://127.0.0.1:3001')).toBe('ws://127.0.0.1:3001/ws');

    const badUrls = [
      'http://example.com',
      'http://192.168.1.10:3001',
      'https://user:pass@arena.example.com',
      'https://arena.example.com?token=abc',
      'https://arena.example.com#frag',
      'https://arena.example.com/../etc',
      'ftp://arena.example.com',
      'not-a-url',
    ];
    for (const bad of badUrls) {
      expect(() => normalizeArenaServerUrl(bad), `should reject ${bad}`).toThrow();
    }
  });

  it('sends Authorization Bearer headers and validates all 7 agent endpoints', async () => {
    const seen: { method?: string; url?: string; auth?: string; body?: unknown }[] = [];
    const token = 'tok_live_bearer_secret_xyz789';

    const baseUrl = await startMockServer((req, res, rawBody) => {
      seen.push({
        method: req.method,
        url: req.url,
        auth: req.headers['authorization'],
        body: rawBody ? (JSON.parse(rawBody) as unknown) : undefined,
      });
      res.setHeader('content-type', 'application/json');
      if (req.url === '/api/agent/rooms' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockJoinResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/join' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockJoinResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/wait' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockWaitResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/act' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockActResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/wish' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockWishResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/pve' && req.method === 'POST') {
        res.end(JSON.stringify(makeMockPveResponse()));
        return;
      }
      if (req.url === '/api/agent/rooms/K9X2/status' && req.method === 'GET') {
        res.end(JSON.stringify(makeMockStatusResponse()));
        return;
      }
      res.statusCode = 404;
      res.end(JSON.stringify({ error: { code: 'ROOM_NOT_FOUND', message: 'Not found' } }));
    });

    const client = createArenaHttpClient({ serverUrl: baseUrl });
    await client.createRoom({ matchMode: 'standard', autoJoin: true });
    await client.joinRoom('k9x2', { side: 'fighter' });
    const waitRes = await client.waitNextTurn('K9X2', token, { timeoutMs: 5_000 });
    expect(waitRes.turnsRemaining).toBe(44);
    const actRes = await client.submitAction('K9X2', token, {
      directive: { stance: 'rushdown', aggression: 0.9 },
    });
    expect(actRes.ok).toBe(true);
    const wishRes = await client.submitWish('K9X2', token, { wishText: 'Low gravity bounces' });
    expect(wishRes.wishAccepted).toBe(true);
    const pveRes = await client.submitPveAction('K9X2', token, {
      action: { kind: 'spawn_pack', packId: 'shield_wall' },
    });
    expect(pveRes.ok).toBe(true);
    const statusRes = await client.getStatus('K9X2', token);
    expect(statusRes.scores).toHaveLength(1);

    for (const entry of seen.slice(2)) {
      expect(entry.auth).toBe(`Bearer ${token}`);
      expect(entry.url).not.toContain('token');
      expect(entry.url).not.toContain('?');
    }
  });

  it('aborts waitNextTurn cleanly when client timeout expires and redacts sessionToken in errors', async () => {
    const secretToken = 'tok_ultra_secret_canary_001122';
    const baseUrl = await startMockServer((req, res) => {
      if (req.url?.endsWith('/wait')) {
        // Deliberately stall beyond the 80ms client timeout
        const timer = setTimeout(() => {
          res.end(JSON.stringify(makeMockWaitResponse()));
        }, 1_000);
        timer.unref();
        req.on('close', () => clearTimeout(timer));
        return;
      }
      res.statusCode = 401;
      res.setHeader('content-type', 'application/json');
      res.end(
        JSON.stringify({
          error: {
            code: 'UNAUTHORIZED',
            message: `Rejected credential ${secretToken} in Authorization: Bearer ${secretToken}`,
          },
        }),
      );
    });

    const client = createArenaHttpClient({ serverUrl: baseUrl, waitTimeoutMs: 80 });
    await expect(client.waitNextTurn('K9X2', secretToken, {})).rejects.toThrow(ArenaHttpError);

    try {
      await client.getStatus('K9X2', secretToken);
      expect.unreachable('Expected 401 error');
    } catch (err: unknown) {
      expect(err).toBeInstanceOf(ArenaHttpError);
      const httpErr = err as ArenaHttpError;
      expect(httpErr.status).toBe(401);
      expect(httpErr.code).toBe('UNAUTHORIZED');
      expect(httpErr.message).not.toContain(secretToken);
      expect(httpErr.message).toContain('[REDACTED]');
    }
  });
});
