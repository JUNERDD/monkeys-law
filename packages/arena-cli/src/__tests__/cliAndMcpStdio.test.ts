import http, { type IncomingMessage, type ServerResponse } from 'node:http';
import { mkdtemp, rm } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { runCli } from '../cli.js';
import { parseCliArgs } from '../cliArgs.js';
import { runMcpStdio } from '../mcpStdio.js';
import { readSession } from '../sessionStore.js';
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

function createMemoryStream(): { readonly stream: PassThrough; readAll: () => string } {
  const chunks: Buffer[] = [];
  const stream = new PassThrough();
  stream.on('data', (chunk: Buffer) => chunks.push(Buffer.from(chunk)));
  return {
    stream,
    readAll: () => Buffer.concat(chunks).toString('utf8'),
  };
}

describe('ml-arena CLI and ml-arena-mcp stdio', () => {
  let tmpRoot: string;
  let baseDir: string;
  let server: http.Server | null = null;
  let baseUrl: string;
  const secretToken = 'tok_never_leak_to_stdout_998877';

  beforeEach(async () => {
    tmpRoot = await mkdtemp(path.join(os.tmpdir(), 'ml-arena-cli-test-'));
    baseDir = path.join(tmpRoot, '.monkeys-law');

    server = http.createServer((req: IncomingMessage, res: ServerResponse) => {
      void readBody(req).then((raw) => {
        res.setHeader('content-type', 'application/json');
        if (req.url === '/api/agent/rooms' && req.method === 'POST') {
          res.end(
            JSON.stringify(makeMockJoinResponse({ roomCode: 'NEW1', sessionToken: secretToken })),
          );
          return;
        }
        if (req.url === '/api/agent/rooms/K9X2/join' && req.method === 'POST') {
          res.end(
            JSON.stringify(makeMockJoinResponse({ roomCode: 'K9X2', sessionToken: secretToken })),
          );
          return;
        }
        if (req.headers['authorization'] !== `Bearer ${secretToken}`) {
          res.statusCode = 401;
          res.end(
            JSON.stringify({
              error: { code: 'UNAUTHORIZED', message: `Bad bearer ${secretToken}` },
            }),
          );
          return;
        }
        if (req.url?.endsWith('/wait')) {
          res.end(JSON.stringify(makeMockWaitResponse()));
          return;
        }
        if (req.url?.endsWith('/act')) {
          res.end(JSON.stringify(makeMockActResponse()));
          return;
        }
        if (req.url?.endsWith('/wish')) {
          res.end(JSON.stringify(makeMockWishResponse()));
          return;
        }
        if (req.url?.endsWith('/pve')) {
          const parsed = JSON.parse(raw) as { action: { kind: string } };
          res.end(JSON.stringify(makeMockPveResponse({ actionKind: parsed.action.kind })));
          return;
        }
        if (req.url?.endsWith('/status')) {
          res.end(JSON.stringify(makeMockStatusResponse()));
          return;
        }
        res.statusCode = 404;
        res.end(JSON.stringify({ error: { code: 'ROOM_NOT_FOUND', message: 'Not found' } }));
      });
    });

    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve) => server?.close(() => resolve()));
      server = null;
    }
    await rm(tmpRoot, { recursive: true, force: true });
  });

  it('parses all 7 CLI subcommands and rejects invalid flags cleanly', () => {
    expect(
      parseCliArgs(['join', '--mode', 'pve', '--side', 'pve_dm', '--server', baseUrl]).kind,
    ).toBe('join');
    expect(parseCliArgs(['wait', 'k9x2', '--timeout-ms', '12000']).kind).toBe('wait');
    expect(
      parseCliArgs([
        'act',
        'K9X2',
        '--stance',
        'edgeguard',
        '--focus',
        'P2',
        '--range',
        '140',
        '--aggression',
        '0.8',
        '--reserve-ultimate',
        'true',
        '--maneuver',
        'trigger_ultimate',
        '--callout',
        'ult_ready',
        '--emoji',
        '🔥',
        '--sketch-preset',
        'platform',
      ]).kind,
    ).toBe('act');
    expect(parseCliArgs(['wish', 'K9X2', '--text', 'Bouncy walls', '--evict', 'rule-1']).kind).toBe(
      'wish',
    );
    expect(
      parseCliArgs(['pve', 'K9X2', '--action', 'spawn_pack', '--pack', 'shield_wall']).kind,
    ).toBe('pve');
    expect(parseCliArgs(['status', 'K9X2']).kind).toBe('status');
    expect(parseCliArgs(['ws-stream', 'K9X2']).kind).toBe('ws-stream');
    expect(() => parseCliArgs(['unknown-cmd'])).toThrow(/Unknown command/);
    expect(() => parseCliArgs(['act', 'K9X2', '--emoji', '🔥'])).toThrow(/requires --callout/);
  });

  it('runs join/wait/act/wish/pve/status via CLI without ever echoing sessionToken to stdout', async () => {
    const exec = async (argv: string[]) => {
      const out = createMemoryStream();
      const err = createMemoryStream();
      const code = await runCli(argv, {
        sessionBaseDir: baseDir,
        stdout: out.stream,
        stderr: err.stream,
      });
      return { code, stdout: out.readAll(), stderr: err.readAll() };
    };

    const joinRes = await exec(['join', 'K9X2', '--server', baseUrl, '--side', 'fighter']);
    expect(joinRes.code).toBe(0);
    expect(joinRes.stdout).not.toContain(secretToken);
    expect(joinRes.stdout).not.toContain('sessionToken');
    const joinJson = JSON.parse(joinRes.stdout) as Record<string, unknown>;
    expect(joinJson['roomCode']).toBe('K9X2');
    expect(joinJson['spectatorUrl']).toContain('/room/K9X2?spectate=1');
    expect(joinJson['desktopSpectatorUrl']).toContain('monkeyslaw://game/room/K9X2?spectate=1');

    const stored = await readSession('K9X2', { baseDir });
    expect(stored?.sessionToken).toBe(secretToken);

    const waitRes = await exec(['wait', 'K9X2', '--timeout-ms', '5000']);
    expect(waitRes.code).toBe(0);
    expect(JSON.parse(waitRes.stdout)).toMatchObject({ turnsRemaining: 44, matchEnded: false });

    const actRes = await exec([
      'act',
      'K9X2',
      '--stance',
      'rushdown',
      '--maneuver',
      'trigger_ultimate',
      '--callout',
      'rush_in',
    ]);
    expect(actRes.code).toBe(0);
    expect(JSON.parse(actRes.stdout)).toMatchObject({ ok: true });

    const wishRes = await exec(['wish', 'K9X2', '--text', 'Low gravity', '--evict', 'r1']);
    expect(wishRes.code).toBe(0);
    expect(JSON.parse(wishRes.stdout)).toMatchObject({ ok: true, wishAccepted: true });

    const pveRes = await exec([
      'pve',
      'K9X2',
      '--action',
      'boss_directive',
      '--focus',
      'P1',
      '--aggression',
      'relentless',
    ]);
    expect(pveRes.code).toBe(0);
    expect(JSON.parse(pveRes.stdout)).toMatchObject({ ok: true, actionKind: 'boss_directive' });

    const statusRes = await exec(['status', 'K9X2']);
    expect(statusRes.code).toBe(0);
    expect(JSON.parse(statusRes.stdout)).toMatchObject({ turnsRemaining: 44 });
  });

  it('serves JSON-RPC 2.0 handshake, tools/list (6 tools), tools/call, error handling, and EOF exit', async () => {
    const stdin = new PassThrough();
    const out = createMemoryStream();
    const err = createMemoryStream();

    const serverPromise = runMcpStdio({
      defaultServerUrl: baseUrl,
      sessionBaseDir: baseDir,
      stdin,
      stdout: out.stream,
      stderr: err.stream,
    });

    const requests = [
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
      JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
      JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'ping' }),
      JSON.stringify({ jsonrpc: '2.0', id: 3, method: 'tools/list' }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 4,
        method: 'tools/call',
        params: { name: 'arena_join', arguments: { matchMode: 'pvp' } },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 5,
        method: 'tools/call',
        params: { name: 'arena_status', arguments: { roomCode: 'NEW1' } },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 6,
        method: 'tools/call',
        params: { name: 'arena_act', arguments: { roomCode: 'NEW1' } },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 7,
        method: 'tools/call',
        params: { name: 'arena_wait', arguments: { roomCode: 'NEW1', timeoutMs: 5000 } },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 8,
        method: 'tools/call',
        params: {
          name: 'arena_act',
          arguments: { roomCode: 'NEW1', directive: { stance: 'rushdown', aggression: 0.9 } },
        },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 9,
        method: 'tools/call',
        params: { name: 'arena_wish', arguments: { roomCode: 'NEW1', wishText: 'Low gravity' } },
      }),
      JSON.stringify({
        jsonrpc: '2.0',
        id: 10,
        method: 'tools/call',
        params: {
          name: 'arena_pve',
          arguments: { roomCode: 'NEW1', action: { kind: 'spawn_pack', packId: 'shield_wall' } },
        },
      }),
      'not-valid-json',
    ];

    for (const line of requests) {
      stdin.write(`${line}\n`);
    }
    stdin.end();
    await serverPromise;

    const stdoutText = out.readAll();
    expect(stdoutText).not.toContain(secretToken);

    const responses = stdoutText
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as Record<string, unknown>);

    // 11 responses (notifications/initialized must NOT emit a response)
    expect(responses).toHaveLength(11);

    const byId = new Map<unknown, Record<string, unknown>>(responses.map((r) => [r['id'], r]));

    expect(byId.get(1)?.['result']).toMatchObject({
      capabilities: { tools: {} },
      serverInfo: { name: 'monkeys-law-arena-mcp' },
    });
    expect(byId.get(2)?.['result']).toEqual({});

    const toolsListResult = byId.get(3)?.['result'] as { tools: { name: string }[] } | undefined;
    expect(toolsListResult?.tools.map((t) => t.name)).toEqual([
      'arena_join',
      'arena_wait',
      'arena_act',
      'arena_wish',
      'arena_pve',
      'arena_status',
    ]);

    const joinCall = byId.get(4)?.['result'] as {
      isError: boolean;
      structuredContent: Record<string, unknown>;
    };
    expect(joinCall.isError).toBe(false);
    expect(joinCall.structuredContent['roomCode']).toBe('NEW1');
    expect(JSON.stringify(joinCall)).not.toContain('sessionToken');
    expect(JSON.stringify(joinCall)).not.toContain(secretToken);

    const statusCall = byId.get(5)?.['result'] as { isError: boolean };
    expect(statusCall.isError).toBe(false);

    // Invalid arena_act (empty directive/maneuver/callout/sketch) returns isError: true without crashing
    const badActCall = byId.get(6)?.['result'] as { isError: boolean };
    expect(badActCall.isError).toBe(true);

    for (const id of [7, 8, 9, 10]) {
      const res = byId.get(id)?.['result'] as { isError: boolean } | undefined;
      expect(res?.isError).toBe(false);
    }

    // Parse error for malformed JSON
    expect(byId.get(null)?.['error']).toMatchObject({ code: -32700 });
  });
});
