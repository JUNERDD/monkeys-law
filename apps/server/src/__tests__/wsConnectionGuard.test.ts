import http from 'node:http';
import type { PongMessage, WelcomeMessage } from '@monkeys-law/shared';
import { afterEach, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import {
  DEFAULT_WS_HEARTBEAT_INTERVAL_MS,
  DEFAULT_WS_MAX_CONNECTIONS,
  DEFAULT_WS_MAX_CONNECTIONS_PER_IP,
  DEFAULT_WS_UNJOINED_TIMEOUT_MS,
  loadServerConfig,
} from '../config.js';
import { createMonkeysLawServer, type MonkeysLawServerInstance } from '../index.js';
import { TestWsClient, waitUntil } from './testHelpers.js';

interface UpgradeAttemptResult {
  readonly ok: boolean;
  readonly client?: TestWsClient;
  readonly statusCode?: number;
  readonly retryAfter?: string | undefined;
}

function attemptWsUpgrade(
  wsUrl: string,
  headers?: Record<string, string>,
): Promise<UpgradeAttemptResult> {
  return new Promise<UpgradeAttemptResult>((resolve, reject) => {
    const ws = new WebSocket(wsUrl, headers ? { headers } : undefined);
    let settled = false;

    const finish = (result: UpgradeAttemptResult): void => {
      if (!settled) {
        settled = true;
        resolve(result);
      }
    };

    ws.once('open', () => {
      ws.close();
    });

    ws.once('unexpected-response', (_req, res) => {
      const statusCode = res.statusCode ?? 0;
      const retryAfter =
        typeof res.headers['retry-after'] === 'string' ? res.headers['retry-after'] : undefined;
      res.resume();
      finish({ ok: false, statusCode, retryAfter });
    });

    ws.once('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function connectOrCaptureStatus(
  wsUrl: string,
  headers?: Record<string, string>,
): Promise<
  | { readonly ok: true; readonly ws: WebSocket }
  | { readonly ok: false; readonly statusCode: number; readonly retryAfter?: string | undefined }
> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, headers ? { headers } : undefined);
    let settled = false;

    ws.once('open', () => {
      if (!settled) {
        settled = true;
        resolve({ ok: true, ws });
      }
    });

    ws.once('unexpected-response', (_req, res) => {
      const statusCode = res.statusCode ?? 0;
      const retryAfter =
        typeof res.headers['retry-after'] === 'string' ? res.headers['retry-after'] : undefined;
      res.resume();
      if (!settled) {
        settled = true;
        resolve({ ok: false, statusCode, retryAfter });
      }
    });

    ws.once('error', (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    });
  });
}

function closeRawSocket(ws: WebSocket): Promise<void> {
  if (ws.readyState === WebSocket.CLOSED) {
    return Promise.resolve();
  }
  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => resolve(), 1_000);
    ws.once('close', () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      ws.close();
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

describe('WebSocket Connection Guard, Unjoined Timeout & Heartbeat', () => {
  const activeServers: MonkeysLawServerInstance[] = [];
  const activeClients: TestWsClient[] = [];
  const activeRawSockets: WebSocket[] = [];

  afterEach(async () => {
    while (activeClients.length > 0) {
      await activeClients.pop()!.close();
    }
    while (activeRawSockets.length > 0) {
      await closeRawSocket(activeRawSockets.pop()!);
    }
    while (activeServers.length > 0) {
      await activeServers.pop()!.close();
    }
  });

  it('enforces per-IP (429) and global (503) /ws connection caps and releases slots cleanly on close', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
        wsMaxConnections: 4,
        wsMaxConnectionsPerIp: 2,
        wsUnjoinedTimeoutMs: 0,
        wsHeartbeatIntervalMs: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // IP A opens 2 sockets (hits per-IP cap of 2)
    const a1 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': '198.51.100.10' });
    const a2 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': '198.51.100.10' });
    activeClients.push(a1, a2);
    expect(server.getWsConnectionStats()).toEqual({
      total: 2,
      ipBuckets: 1,
      maxConnections: 4,
      maxConnectionsPerIp: 2,
    });

    // IP A 3rd socket is rejected pre-upgrade with HTTP 429 + Retry-After
    const a3 = await attemptWsUpgrade(bound.wsUrl, { 'x-forwarded-for': '198.51.100.10' });
    expect(a3.ok).toBe(false);
    expect(a3.statusCode).toBe(429);
    expect(a3.retryAfter).toBe('5');
    expect(server.getWsConnectionStats().total).toBe(2);

    // IP B opens 2 sockets (reaches global cap of 4)
    const b1 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': '203.0.113.20' });
    const b2 = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': '203.0.113.20' });
    activeClients.push(b1, b2);
    expect(server.getWsConnectionStats()).toEqual({
      total: 4,
      ipBuckets: 2,
      maxConnections: 4,
      maxConnectionsPerIp: 2,
    });

    // Fresh IP C is rejected with HTTP 503 because global cap (4) is full
    const cBlocked = await attemptWsUpgrade(bound.wsUrl, { 'x-forwarded-for': '203.0.113.30' });
    expect(cBlocked.ok).toBe(false);
    expect(cBlocked.statusCode).toBe(503);
    expect(cBlocked.retryAfter).toBe('5');

    // Closing one socket from IP A frees both global and IP A capacity
    await a1.close();
    await waitUntil(() => server.getWsConnectionStats().total === 3);

    const cAllowed = await TestWsClient.connect(bound.wsUrl, { 'x-forwarded-for': '203.0.113.30' });
    activeClients.push(cAllowed);
    expect(server.getWsConnectionStats().total).toBe(4);
    expect(server.getWsConnectionStats().ipBuckets).toBe(3);

    // Closing all sockets returns counters and IP buckets strictly to zero
    await Promise.all([a2.close(), b1.close(), b2.close(), cAllowed.close()]);
    await waitUntil(
      () =>
        server.getWsConnectionStats().total === 0 && server.getWsConnectionStats().ipBuckets === 0,
    );
  });

  it('bounds concurrent upgrade bursts, caps unverified-IP upgrades, and never leaks slots on malformed upgrades', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        trustProxyHops: 1,
        wsMaxConnections: 6,
        wsMaxConnectionsPerIp: 2,
        wsUnjoinedTimeoutMs: 0,
        wsHeartbeatIntervalMs: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Concurrent burst of 6 upgrades from a single IP -> strictly 2 succeed, 4 get 429
    const burst = await Promise.all(
      Array.from({ length: 6 }, () =>
        connectOrCaptureStatus(bound.wsUrl, { 'x-forwarded-for': '198.51.100.99' }),
      ),
    );
    const accepted = burst.filter((r): r is { readonly ok: true; readonly ws: WebSocket } => r.ok);
    const rejected = burst.filter(
      (r): r is { readonly ok: false; readonly statusCode: number; readonly retryAfter?: string } =>
        !r.ok,
    );
    for (const item of accepted) {
      activeRawSockets.push(item.ws);
    }
    expect(accepted).toHaveLength(2);
    expect(rejected).toHaveLength(4);
    expect(rejected.every((r) => r.statusCode === 429)).toBe(true);
    expect(server.getWsConnectionStats().total).toBe(2);

    // 2. Unverified IP (missing XFF under TRUST_PROXY=1) shares a bounded bucket without affecting verified IPs
    const unverifiedBurst = await Promise.all(
      Array.from({ length: 4 }, () => connectOrCaptureStatus(bound.wsUrl)),
    );
    const unverifiedAccepted = unverifiedBurst.filter(
      (r): r is { readonly ok: true; readonly ws: WebSocket } => r.ok,
    );
    const unverifiedRejected = unverifiedBurst.filter(
      (r): r is { readonly ok: false; readonly statusCode: number } => !r.ok,
    );
    for (const item of unverifiedAccepted) {
      activeRawSockets.push(item.ws);
    }
    expect(unverifiedAccepted).toHaveLength(2);
    expect(unverifiedRejected).toHaveLength(2);
    expect(unverifiedRejected.every((r) => r.statusCode === 429)).toBe(true);

    // Close all active sockets before malformed upgrade check
    while (activeRawSockets.length > 0) {
      await closeRawSocket(activeRawSockets.pop()!);
    }
    await waitUntil(() => server.getWsConnectionStats().total === 0);

    // 3. Malformed WebSocket upgrade (missing Sec-WebSocket-Key) returns 400 and leaks ZERO slots
    const parsedUrl = new URL(bound.baseUrl);
    const malformedStatus = await new Promise<number>((resolve, reject) => {
      const req = http.request({
        host: parsedUrl.hostname,
        port: Number(parsedUrl.port),
        path: '/ws',
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'x-forwarded-for': '203.0.113.77',
        },
      });
      req.once('response', (res) => {
        res.resume();
        resolve(res.statusCode ?? 0);
      });
      req.once('error', reject);
      req.end();
    });
    expect(malformedStatus).toBe(400);
    await waitUntil(
      () =>
        server.getWsConnectionStats().total === 0 && server.getWsConnectionStats().ipBuckets === 0,
    );

    // 4. Non-/ws upgrade path returns 404 cleanly
    const notFoundUpgrade = await attemptWsUpgrade(`${bound.baseUrl.replace('http', 'ws')}/other`, {
      'x-forwarded-for': '203.0.113.77',
    });
    expect(notFoundUpgrade.ok).toBe(false);
    expect(notFoundUpgrade.statusCode).toBe(404);
  });

  it('closes unjoined sockets after wsUnjoinedTimeoutMs (even if sending PING) while keeping joined sockets open', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        wsUnjoinedTimeoutMs: 140,
        wsHeartbeatIntervalMs: 0,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // 1. Silent unjoined socket is closed with 1008 join_timeout
    const idleClient = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(idleClient);
    const idleClosed = new Promise<{ code: number; reason: string }>((resolve) => {
      idleClient.ws.once('close', (code, reason) =>
        resolve({ code, reason: reason.toString('utf8') }),
      );
    });
    const idleResult = await idleClosed;
    expect(idleResult).toEqual({ code: 1008, reason: 'join_timeout' });

    // 2. Unjoined socket sending PING does NOT reset the join deadline
    const pingingClient = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(pingingClient);
    const pingClosed = new Promise<{ code: number; reason: string }>((resolve) => {
      pingingClient.ws.once('close', (code, reason) =>
        resolve({ code, reason: reason.toString('utf8') }),
      );
    });
    pingingClient.send({ type: 'PING', clientTimeMs: 1 });
    await pingingClient.waitFor<PongMessage>((m) => m.type === 'PONG');
    const pingResult = await pingClosed;
    expect(pingResult).toEqual({ code: 1008, reason: 'join_timeout' });

    // 3. Socket that joins a room cancels the unjoined timeout and stays open well past deadline
    const joinedClient = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(joinedClient);
    joinedClient.send({ type: 'JOIN_ROOM', playerName: 'JoinedPlayer' });
    await joinedClient.waitFor<WelcomeMessage>((m) => m.type === 'WELCOME');

    await new Promise((r) => setTimeout(r, 260));
    expect(joinedClient.ws.readyState).toBe(WebSocket.OPEN);
    expect(server.getWsConnectionStats().total).toBe(1);
  });

  it('terminates unresponsive half-open sockets via ping/pong heartbeat while preserving healthy clients', async () => {
    const server = createMonkeysLawServer({
      config: {
        port: 0,
        decksDbPath: ':memory:',
        wsUnjoinedTimeoutMs: 0,
        wsHeartbeatIntervalMs: 70,
      },
    });
    activeServers.push(server);
    const bound = await server.listen(0);

    // Healthy client (autoPong: true by default) stays connected across multiple heartbeat sweeps
    const healthy = await TestWsClient.connect(bound.wsUrl);
    activeClients.push(healthy);

    // Zombie client with autoPong disabled never answers server ping frames
    const zombie = new WebSocket(bound.wsUrl, { autoPong: false });
    activeRawSockets.push(zombie);
    await new Promise<void>((resolve, reject) => {
      zombie.once('open', () => resolve());
      zombie.once('error', reject);
    });
    expect(server.getWsConnectionStats().total).toBe(2);

    const zombieClosed = new Promise<void>((resolve) => {
      zombie.once('close', () => resolve());
    });
    await zombieClosed;

    // Zombie is reaped and its connection slot is freed; healthy client remains open and responsive
    await waitUntil(() => server.getWsConnectionStats().total === 1);
    expect(healthy.ws.readyState).toBe(WebSocket.OPEN);
    healthy.send({ type: 'PING', clientTimeMs: 42 });
    const pong = await healthy.waitFor<PongMessage>((m) => m.type === 'PONG');
    expect(pong.clientTimeMs).toBe(42);
  });

  it('parses WS limit/timeout/heartbeat environment variables with safe defaults and bounds', () => {
    const defaults = loadServerConfig({});
    expect(defaults.wsMaxConnections).toBe(DEFAULT_WS_MAX_CONNECTIONS);
    expect(defaults.wsMaxConnectionsPerIp).toBe(DEFAULT_WS_MAX_CONNECTIONS_PER_IP);
    expect(defaults.wsUnjoinedTimeoutMs).toBe(DEFAULT_WS_UNJOINED_TIMEOUT_MS);
    expect(defaults.wsHeartbeatIntervalMs).toBe(DEFAULT_WS_HEARTBEAT_INTERVAL_MS);

    const custom = loadServerConfig({
      WS_MAX_CONNECTIONS: '256',
      WS_MAX_CONNECTIONS_PER_IP: '24',
      WS_UNJOINED_TIMEOUT_MS: '0',
      WS_HEARTBEAT_INTERVAL_MS: '0',
    });
    expect(custom.wsMaxConnections).toBe(256);
    expect(custom.wsMaxConnectionsPerIp).toBe(24);
    expect(custom.wsUnjoinedTimeoutMs).toBe(0);
    expect(custom.wsHeartbeatIntervalMs).toBe(0);

    const invalid = loadServerConfig({
      WS_MAX_CONNECTIONS: '-5',
      WS_MAX_CONNECTIONS_PER_IP: 'abc',
      WS_UNJOINED_TIMEOUT_MS: '-1',
      WS_HEARTBEAT_INTERVAL_MS: 'NaN',
    });
    expect(invalid.wsMaxConnections).toBe(DEFAULT_WS_MAX_CONNECTIONS);
    expect(invalid.wsMaxConnectionsPerIp).toBe(DEFAULT_WS_MAX_CONNECTIONS_PER_IP);
    expect(invalid.wsUnjoinedTimeoutMs).toBe(DEFAULT_WS_UNJOINED_TIMEOUT_MS);
    expect(invalid.wsHeartbeatIntervalMs).toBe(DEFAULT_WS_HEARTBEAT_INTERVAL_MS);
  });
});
