import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { PassThrough } from 'node:stream';
import { MatchMachine, buildServerSnapshot } from '@monkeys-law/engine';
import {
  MAX_CATCHUP_STEPS as SHARED_MAX_CATCHUP_STEPS,
  type ServerMessage,
} from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { WebSocket } from 'ws';
import { DEFAULT_STATIC_ROOT_CACHE_TTL_MS, createStaticSpaHandler } from '../net/ws/staticSpa.js';
import {
  RoomClientRegistry,
  SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES,
} from '../rooms/instance/clientRegistry.js';
import { MAX_CATCHUP_STEPS, RoomScheduler } from '../rooms/instance/tickLoop.js';
import { STEP_NS, WS_OPEN } from '../rooms/instance/types.js';
import { removeTempDir } from './testHelpers.js';

interface FakeWsSocket {
  readyState: number;
  bufferedAmount: number;
  readonly sent: string[];
  send: (payload: string) => void;
  close: () => void;
}

function createFakeSocket(bufferedAmount = 0): FakeWsSocket {
  const sent: string[] = [];
  return {
    readyState: WS_OPEN,
    bufferedAmount,
    sent,
    send(payload: string) {
      sent.push(payload);
    },
    close() {
      this.readyState = 3;
    },
  };
}

class FakeServerResponse extends PassThrough {
  statusCode = 0;
  headers: Record<string, string | number | readonly string[]> = {};
  headersSent = false;

  writeHead(
    statusCode: number,
    headers?: Record<string, string | number | readonly string[]>,
  ): this {
    this.statusCode = statusCode;
    if (headers) {
      this.headers = { ...headers };
    }
    this.headersSent = true;
    return this;
  }
}

describe('Server Performance, Backpressure, TickLoop & Async Static SPA', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    while (tempDirs.length > 0) {
      removeTempDir(tempDirs.pop()!);
    }
  });

  describe('RoomClientRegistry WS broadcast backpressure', () => {
    it('skips lossy SNAPSHOT frames for stalled clients while preserving healthy clients and all control messages', () => {
      const registry = new RoomClientRegistry();
      const healthyWs = createFakeSocket(0);
      const stalledWs = createFakeSocket(SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES);

      registry.registerNewClient(
        'p1',
        'tok_healthy',
        healthyWs as unknown as WebSocket,
        '127.0.0.1',
        true,
      );
      registry.registerNewClient(
        'p2',
        'tok_stalled',
        stalledWs as unknown as WebSocket,
        '127.0.0.2',
        false,
      );

      const machine = new MatchMachine({ roomId: 'r_bp', roomCode: 'BP001', matchSeed: 7 });
      const snapshotMsg: ServerMessage = {
        type: 'SNAPSHOT',
        snapshot: buildServerSnapshot(machine.world),
      };
      const roomStateMsg: ServerMessage = {
        type: 'ROOM_STATE',
        state: machine.getRoomStatePayload({ llmMode: 'fallback_only', hasHostKey: false }),
      };
      const errorMsg: ServerMessage = {
        type: 'ERROR',
        code: 'INVALID_PHASE',
        message: 'Must deliver reliable errors even under snapshot backpressure.',
      };
      const llmStatusMsg: ServerMessage = {
        type: 'LLM_STATUS',
        llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
      };

      // 1. Broadcast SNAPSHOT -> healthy receives it, stalled skips it
      registry.broadcast(snapshotMsg, false);
      expect(healthyWs.sent).toHaveLength(1);
      expect(stalledWs.sent).toHaveLength(0);
      expect(registry.getDroppedSnapshotCount()).toBe(1);

      // 2. Reliable control/lifecycle messages MUST NEVER be dropped even while stalled
      registry.broadcast(roomStateMsg, false);
      registry.broadcast(errorMsg, false);
      registry.broadcast(llmStatusMsg, false);

      expect(healthyWs.sent).toHaveLength(4);
      expect(stalledWs.sent).toHaveLength(3);
      expect(stalledWs.sent.map((raw) => (JSON.parse(raw) as ServerMessage).type)).toEqual([
        'ROOM_STATE',
        'ERROR',
        'LLM_STATUS',
      ]);
      expect(registry.getDroppedSnapshotCount()).toBe(1);

      // 3. Once stalled client drains below high-water mark, SNAPSHOT delivery resumes
      stalledWs.bufferedAmount = SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES - 1;
      registry.broadcast(snapshotMsg, false);
      expect(healthyWs.sent).toHaveLength(5);
      expect(stalledWs.sent).toHaveLength(4);
      expect((JSON.parse(stalledWs.sent[3]!) as ServerMessage).type).toBe('SNAPSHOT');
      expect(registry.getDroppedSnapshotCount()).toBe(1);
    });

    it('skips serializing SNAPSHOT when all connected clients are backpressured', () => {
      const registry = new RoomClientRegistry({ snapshotBackpressureHighWaterBytes: 1024 });
      const stalledA = createFakeSocket(2048);
      const stalledB = createFakeSocket(4096);

      registry.registerNewClient('p1', 'tok_a', stalledA as unknown as WebSocket, null, true);
      registry.registerNewClient('p2', 'tok_b', stalledB as unknown as WebSocket, null, false);

      const machine = new MatchMachine({ roomId: 'r_bp2', roomCode: 'BP002', matchSeed: 9 });
      const stringifySpy = vi.spyOn(JSON, 'stringify');

      registry.broadcast({ type: 'SNAPSHOT', snapshot: buildServerSnapshot(machine.world) }, false);

      expect(stalledA.sent).toHaveLength(0);
      expect(stalledB.sent).toHaveLength(0);
      expect(registry.getDroppedSnapshotCount()).toBe(2);
      expect(stringifySpy).not.toHaveBeenCalled();
    });
  });

  describe('RoomScheduler precision, bounded catchup, and cleanup', () => {
    it('absorbs small OS timer spikes up to MAX_CATCHUP_STEPS and clamps severe stalls', () => {
      expect(MAX_CATCHUP_STEPS).toBe(SHARED_MAX_CATCHUP_STEPS);
      vi.useFakeTimers();
      let nowNs = 1_000_000_000n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      expect(scheduler.isLoopRunning()).toBe(true);

      // 1. Normal single tick wake (34ms >= 33.33ms STEP_NS -> 1 step, 0.67ms remainder)
      nowNs += 34_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps).toBe(1);

      // 2. Small OS timer spike (~73ms = 2.2 steps) -> executes 2 catchup steps cleanly
      nowNs += 73_000_000n;
      vi.advanceTimersByTime(33);
      expect(steps).toBe(3);

      // 3. Severe stall (500ms = 15 steps) -> strictly capped at MAX_CATCHUP_STEPS (3)
      const beforeStall = steps;
      nowNs += 500_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps - beforeStall).toBe(MAX_CATCHUP_STEPS);

      // 4. Subsequent normal wake executes exactly 1 step (excess lag was clamped cleanly)
      nowNs += STEP_NS;
      vi.advanceTimersByTime(34);
      expect(steps - beforeStall).toBe(MAX_CATCHUP_STEPS + 1);

      // 5. stopAll cancels loop & idle timers with zero leaked timers
      let idleExpired = false;
      scheduler.scheduleIdleEviction(100, () => {
        idleExpired = true;
      });
      scheduler.stopAll();
      expect(scheduler.isLoopRunning()).toBe(false);

      nowNs += 1_000_000_000n;
      vi.advanceTimersByTime(1000);
      expect(steps).toBe(beforeStall + MAX_CATCHUP_STEPS + 1);
      expect(idleExpired).toBe(false);
    });

    it('stops immediately mid-catchup if onTickStep calls stopLoop()', () => {
      vi.useFakeTimers();
      let nowNs = 0n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
          scheduler.stopLoop();
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      nowNs += STEP_NS * 3n;
      vi.advanceTimersByTime(34);

      expect(steps).toBe(1);
      expect(scheduler.isLoopRunning()).toBe(false);
      expect(vi.getTimerCount()).toBe(0);
    });

    it('never leaks or duplicates timers when onTickStep synchronously calls stopLoop() then startLoop()', () => {
      vi.useFakeTimers();
      let nowNs = 0n;
      let steps = 0;

      const scheduler = new RoomScheduler(
        () => {
          steps += 1;
          if (steps === 1) {
            scheduler.stopLoop();
            scheduler.startLoop();
          }
        },
        () => false,
        { nowNs: () => nowNs },
      );

      scheduler.startLoop();
      expect(vi.getTimerCount()).toBe(1);

      // Large delta (3 steps worth) wakes generation 1; step 1 synchronously restarts the loop
      nowNs += STEP_NS * 3n;
      vi.advanceTimersByTime(34);

      // Generation 1 must abort cleanly: only 1 step executed, and strictly 1 active timer (no duplicate loop!)
      expect(steps).toBe(1);
      expect(scheduler.isLoopRunning()).toBe(true);
      expect(vi.getTimerCount()).toBe(1);

      // Next normal tick runs strictly 1 step (total 2), confirming no concurrent duplicate loop
      nowNs += 34_000_000n;
      vi.advanceTimersByTime(34);
      expect(steps).toBe(2);
      expect(vi.getTimerCount()).toBe(1);

      // Stopping clears the single active timer cleanly (zero leaked handles)
      scheduler.stopLoop();
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  describe('Async staticSpa asset serving, traversal security, and stream cleanup', () => {
    it('serves assets & SPA routes asynchronously without sync fs calls and caches realRootDir per handler', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-async-spa-'));
      tempDirs.push(staticDir);
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html><title>Async</title>');
      fs.writeFileSync(path.join(staticDir, 'bundle.js'), 'export const ok = 1;');

      const realpathSyncSpy = vi.spyOn(fs, 'realpathSync');
      const statSyncSpy = vi.spyOn(fs, 'statSync');
      const realpathAsyncSpy = vi.spyOn(fs.promises, 'realpath');

      const serveStaticSpa = createStaticSpaHandler(staticDir);
      const req = { method: 'GET' } as IncomingMessage;
      const res1 = new FakeServerResponse();
      const body1Chunks: Buffer[] = [];
      res1.on('data', (c: Buffer) => body1Chunks.push(c));
      const end1 = new Promise<void>((resolve) => res1.once('finish', () => resolve()));

      const handled1 = await serveStaticSpa(req, res1 as unknown as ServerResponse, '/bundle.js');
      await end1;

      expect(handled1).toBe(true);
      expect(res1.statusCode).toBe(200);
      expect(res1.headers['content-type']).toBe('application/javascript; charset=utf-8');
      expect(Buffer.concat(body1Chunks).toString('utf8')).toBe('export const ok = 1;');

      // Second request reuses cached realRootDir & realIndexFile (only 1 realpath call for candidate!)
      const callsAfterFirst = realpathAsyncSpy.mock.calls.length;
      const res2 = new FakeServerResponse();
      const body2Chunks: Buffer[] = [];
      res2.on('data', (c: Buffer) => body2Chunks.push(c));
      const end2 = new Promise<void>((resolve) => res2.once('finish', () => resolve()));

      const handled2 = await serveStaticSpa(req, res2 as unknown as ServerResponse, '/room/XYZ99');
      await end2;

      expect(handled2).toBe(true);
      expect(res2.statusCode).toBe(200);
      expect(Buffer.concat(body2Chunks).toString('utf8')).toContain('<title>Async</title>');
      expect(realpathAsyncSpy.mock.calls.length - callsAfterFirst).toBe(1);

      // Zero synchronous FS syscalls executed on the event loop!
      expect(realpathSyncSpy).not.toHaveBeenCalled();
      expect(statSyncSpy).not.toHaveBeenCalled();
    });

    it('rejects null bytes, .. traversal, malformed percent-encoding, and escaping symlinks', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-sec-spa-'));
      const secretDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-sec-out-'));
      tempDirs.push(staticDir, secretDir);

      const secretFile = path.join(secretDir, 'secret.txt');
      fs.writeFileSync(secretFile, 'SUPER_SECRET_PAYLOAD');
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html>');
      fs.symlinkSync(secretFile, path.join(staticDir, 'link.txt'));

      const serveStaticSpa = createStaticSpaHandler(staticDir);
      const req = { method: 'GET' } as IncomingMessage;

      const cases: ReadonlyArray<readonly [string, number]> = [
        ['/%00index.html', 400],
        ['/%E0%A4%A', 400],
        ['/%2e%2e/secret.txt', 403],
        ['/link.txt', 403],
      ];

      for (const [pathname, expectedStatus] of cases) {
        const res = new FakeServerResponse();
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        const handled = await serveStaticSpa(req, res as unknown as ServerResponse, pathname);
        expect(handled).toBe(true);
        expect(res.statusCode).toBe(expectedStatus);
        expect(Buffer.concat(chunks).toString('utf8')).not.toContain('SUPER_SECRET_PAYLOAD');
      }

      // Missing staticWebDir -> handler returns false so httpRoutes.ts falls through to 404
      const missingHandler = createStaticSpaHandler(path.join(staticDir, 'does-not-exist'));
      const missingRes = new FakeServerResponse();
      expect(
        await missingHandler(req, missingRes as unknown as ServerResponse, '/missing.js'),
      ).toBe(false);
      expect(missingRes.headersSent).toBe(false);
    });

    it('defers writeHead until stream open, destroys stream on abort, and handles pre-open and mid-stream errors cleanly', async () => {
      const staticDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-abort-spa-'));
      tempDirs.push(staticDir);
      fs.writeFileSync(path.join(staticDir, 'index.html'), '<!doctype html>');
      fs.writeFileSync(path.join(staticDir, 'big.bin'), Buffer.alloc(64 * 1024, 0x41));

      const req = { method: 'GET' } as IncomingMessage;

      // 1. Aborted download after open (res emits 'close') -> destroys underlying ReadStream immediately
      const fakeStream = new PassThrough();
      const destroySpy = vi.spyOn(fakeStream, 'destroy');
      const resAbort = new FakeServerResponse();
      const abortHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() => fakeStream.emit('open', 42));
          return fakeStream as unknown as fs.ReadStream;
        },
      });

      const handledAbort = await abortHandler(
        req,
        resAbort as unknown as ServerResponse,
        '/big.bin',
      );
      expect(handledAbort).toBe(true);
      expect(resAbort.statusCode).toBe(200);
      expect(fakeStream.destroyed).toBe(false);

      resAbort.emit('close');
      expect(destroySpy).toHaveBeenCalledTimes(1);
      expect(fakeStream.destroyed).toBe(true);

      // 2. Pre-open stream error -> returns clean 500 without immutable cache headers
      const preOpenErrStream = new EventEmitter() as EventEmitter & {
        destroyed: boolean;
        destroy: () => void;
        pipe: () => void;
      };
      preOpenErrStream.destroyed = false;
      preOpenErrStream.destroy = () => {
        preOpenErrStream.destroyed = true;
      };
      preOpenErrStream.pipe = () => {};

      const resPreErr = new FakeServerResponse();
      const preErrHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() =>
            preOpenErrStream.emit('error', Object.assign(new Error('EACCES'), { code: 'EACCES' })),
          );
          return preOpenErrStream as unknown as fs.ReadStream;
        },
      });
      expect(await preErrHandler(req, resPreErr as unknown as ServerResponse, '/big.bin')).toBe(
        true,
      );
      expect(resPreErr.statusCode).toBe(500);
      expect(resPreErr.headers['cache-control']).not.toContain('immutable');

      // 3. Mid-stream read error after open -> terminates response cleanly without uncaught exception
      const errorStream = new EventEmitter() as EventEmitter & {
        destroyed: boolean;
        destroy: () => void;
        pipe: () => void;
      };
      errorStream.destroyed = false;
      errorStream.destroy = () => {
        errorStream.destroyed = true;
      };
      errorStream.pipe = () => {};

      const resErr = new FakeServerResponse();
      const resDestroySpy = vi.spyOn(resErr, 'destroy');
      const midErrHandler = createStaticSpaHandler(staticDir, {
        createReadStream: () => {
          queueMicrotask(() => errorStream.emit('open', 43));
          return errorStream as unknown as fs.ReadStream;
        },
      });
      await midErrHandler(req, resErr as unknown as ServerResponse, '/big.bin');
      expect(resErr.statusCode).toBe(200);
      errorStream.emit('error', new Error('EIO simulated read failure'));
      expect(resDestroySpy).toHaveBeenCalledTimes(1);
    });

    it('refreshes cached symlink root on blue/green swaps when rel1 stays on disk and never returns HTML for missing assets', async () => {
      const parentDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-swap-spa-'));
      const outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'monkeys-law-swap-out-'));
      tempDirs.push(parentDir, outsideDir);

      const outsideSecret = path.join(outsideDir, 'secret.txt');
      fs.writeFileSync(outsideSecret, 'SWAP_SECRET_DO_NOT_LEAK');

      const rel1 = path.join(parentDir, 'release-1');
      const rel2 = path.join(parentDir, 'release-2');
      const rel3 = path.join(parentDir, 'release-3');
      fs.mkdirSync(path.join(rel1, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(rel2, 'assets'), { recursive: true });
      fs.mkdirSync(path.join(rel3, 'assets'), { recursive: true });

      fs.writeFileSync(path.join(rel1, 'index.html'), '<title>R1</title>');
      fs.writeFileSync(path.join(rel1, 'app.js'), 'export const ver = 1;');
      fs.writeFileSync(path.join(rel1, 'assets', 'index-rel1.js'), 'export const chunk = "rel1";');
      fs.writeFileSync(path.join(rel2, 'index.html'), '<title>R2</title>');
      fs.writeFileSync(path.join(rel2, 'app.js'), 'export const ver = 2;');
      fs.writeFileSync(path.join(rel2, 'assets', 'index-rel2.js'), 'export const chunk = "rel2";');
      fs.writeFileSync(path.join(rel3, 'index.html'), '<title>R3</title>');
      fs.writeFileSync(path.join(rel3, 'app.js'), 'export const ver = 3;');
      fs.symlinkSync(outsideSecret, path.join(rel3, 'escape.txt'));

      const currentLink = path.join(parentDir, 'current');
      fs.symlinkSync(rel1, currentLink);

      let fakeNowMs = 10_000;
      const serveStaticSpa = createStaticSpaHandler(currentLink, { nowMs: () => fakeNowMs });
      const req = { method: 'GET' } as IncomingMessage;

      const fetchViaSpa = async (
        pathname: string,
      ): Promise<{ status: number; contentType: string | undefined; body: string }> => {
        const res = new FakeServerResponse();
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        const done = new Promise<void>((resolve) => res.once('finish', () => resolve()));
        const handled = await serveStaticSpa(req, res as unknown as ServerResponse, pathname);
        if (handled) {
          await done;
        }
        return {
          status: handled ? res.statusCode : 404,
          contentType: res.headers['content-type'] as string | undefined,
          body: Buffer.concat(chunks).toString('utf8'),
        };
      };

      // 1. Prime cache against release-1
      const r1 = await fetchViaSpa('/app.js');
      expect(r1.status).toBe(200);
      expect(r1.body).toBe('export const ver = 1;');

      // 2. Blue/green atomic symlink swap to release-2 while release-1 REMAINS on disk (within 5s TTL!)
      const tmpLink = path.join(parentDir, 'current.tmp');
      fs.symlinkSync(rel2, tmpLink);
      fs.renameSync(tmpLink, currentLink);

      // Requesting a new hashed rel2 asset immediately refreshes the cached root and serves JS (never stale rel1/index.html!)
      const r2Chunk = await fetchViaSpa('/assets/index-rel2.js');
      expect(r2Chunk.status).toBe(200);
      expect(r2Chunk.contentType).toBe('application/javascript; charset=utf-8');
      expect(r2Chunk.body).toBe('export const chunk = "rel2";');

      // A truly missing asset path returns 404 (handled === false), never 200 text/html
      const missingChunk = await fetchViaSpa('/assets/does-not-exist.js');
      expect(missingChunk.status).toBe(404);
      expect(missingChunk.contentType).toBeUndefined();

      // 3. Delete release-1 and confirm SPA route serves release-2 cleanly
      fs.rmSync(rel1, { recursive: true, force: true });
      const r2Spa = await fetchViaSpa('/room/SWAPPED');
      expect(r2Spa.status).toBe(200);
      expect(r2Spa.body).toContain('<title>R2</title>');

      // 4. Repoint symlink to release-3 while release-2 REMAINS on disk -> refreshes cleanly after TTL
      const tmpLink2 = path.join(parentDir, 'current.tmp2');
      fs.symlinkSync(rel3, tmpLink2);
      fs.renameSync(tmpLink2, currentLink);

      fakeNowMs += DEFAULT_STATIC_ROOT_CACHE_TTL_MS + 1;
      const r3Asset = await fetchViaSpa('/app.js');
      expect(r3Asset.status).toBe(200);
      expect(r3Asset.body).toBe('export const ver = 3;');

      // Path containment still blocks escaping symlink in the newly resolved release-3 root
      const r3Escape = await fetchViaSpa('/escape.txt');
      expect(r3Escape.status).toBe(403);
      expect(r3Escape.body).not.toContain('SWAP_SECRET_DO_NOT_LEAK');
    });
  });
});
