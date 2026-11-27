import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_GEMINI_MODEL,
  type LlmProviderAdapter,
  type LlmProviderResponse,
} from '@monkeys-law/compiler';
import type { ClientMessage, GamePhase, ServerMessage } from '@monkeys-law/shared';
import WebSocket from 'ws';
import type { RoomInstance } from '../rooms/roomInstance.js';

// ---------------------------------------------------------------------------
// Shared Test Fixtures & Helpers
// ---------------------------------------------------------------------------

export const VALID_MOD_CODE = [
  'exports.onRoundStart = function (world, api) {',
  "  api.setGlobalPlayerMod('bounciness', 1.6);",
  "  api.announce('Turbo Bounce Activated!', 'hype');",
  "  api.playSfx('boing');",
  '};',
  'exports.onPlayerHit = function (ev, world, api) {',
  "  api.spawnParticles(ev.x, ev.y, 'stars', { count: 8, color: '#FFCA3A' });",
  "  api.playSfx('whoosh', { x: ev.x, y: ev.y });",
  '};',
].join('\n');

export function makeValidModCandidate(suffix = '1') {
  return {
    title: `Bounce Fiesta ${suffix}`,
    monkeyPawNote: 'Every hit leaves sparks and everyone bounces extra far!',
    category: 'physics' as const,
    iconEmoji: '🎈',
    fairnessMode: 'symmetric' as const,
    code: VALID_MOD_CODE,
  };
}

export function makeInvalidModCandidate() {
  return {
    title: 'Broken Syntax Mod',
    monkeyPawNote: 'This mod deliberately violates staticGate to trigger Attempt 2.',
    category: 'chaos' as const,
    iconEmoji: '💥',
    fairnessMode: 'monkey_paw_twist' as const,
    code: 'export function onTick() { return eval("1+1"); }',
  };
}

export function createMockProvider(
  handler: (
    callIndex: number,
    signal?: AbortSignal,
  ) => Promise<LlmProviderResponse> | LlmProviderResponse,
  provider: 'gemini' | 'openai_compat' = 'gemini',
  model = DEFAULT_GEMINI_MODEL,
): LlmProviderAdapter & { readonly calls: number } {
  let calls = 0;
  return {
    provider,
    model,
    get calls() {
      return calls;
    },
    async generateJson(request) {
      calls += 1;
      const idx = calls;
      return await handler(idx, request.signal);
    },
  };
}

export function createTempDbPath(prefix: string): {
  readonly dir: string;
  readonly dbPath: string;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `monkeys-law-${prefix}-`));
  return { dir, dbPath: path.join(dir, 'decks.sqlite') };
}

export function removeTempDir(dir: string): void {
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Ignore best-effort cleanup errors
  }
}

export function readAllSqliteFilesAsText(dbPath: string): string {
  const candidates = [dbPath, `${dbPath}-wal`, `${dbPath}-shm`];
  const parts: string[] = [];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      parts.push(fs.readFileSync(file).toString('latin1'));
    }
  }
  return parts.join('\n');
}

// ---------------------------------------------------------------------------
// Real WebSocket Test Client Wrapper
// ---------------------------------------------------------------------------

export class TestWsClient {
  readonly ws: WebSocket;
  readonly messages: ServerMessage[] = [];
  readonly rawFrames: string[] = [];

  private readonly waiters: Array<{
    readonly predicate: (msg: ServerMessage) => boolean;
    readonly resolve: (msg: ServerMessage) => void;
    readonly reject: (err: Error) => void;
    readonly timer: ReturnType<typeof setTimeout>;
  }> = [];

  private closed = false;

  private constructor(ws: WebSocket) {
    this.ws = ws;
    ws.on('message', (data) => {
      const raw = typeof data === 'string' ? data : data.toString('utf8');
      this.rawFrames.push(raw);
      const parsed = JSON.parse(raw) as ServerMessage;
      this.messages.push(parsed);

      for (let i = this.waiters.length - 1; i >= 0; i--) {
        const waiter = this.waiters[i]!;
        if (waiter.predicate(parsed)) {
          this.waiters.splice(i, 1);
          clearTimeout(waiter.timer);
          waiter.resolve(parsed);
        }
      }
    });

    ws.on('close', () => {
      this.closed = true;
    });
  }

  static async connect(wsUrl: string, headers?: Record<string, string>): Promise<TestWsClient> {
    const ws = new WebSocket(wsUrl, headers ? { headers } : undefined);
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('WS connect timeout')), 5000);
      ws.once('open', () => {
        clearTimeout(timer);
        resolve();
      });
      ws.once('error', (err) => {
        clearTimeout(timer);
        reject(err);
      });
    });
    return new TestWsClient(ws);
  }

  send(msg: ClientMessage): void {
    this.ws.send(JSON.stringify(msg));
  }

  waitFor<T extends ServerMessage = ServerMessage>(
    predicate: (msg: ServerMessage) => boolean,
    options: { readonly timeoutMs?: number; readonly fromIndex?: number } = {},
  ): Promise<T> {
    const startIdx = options.fromIndex ?? 0;
    for (let i = startIdx; i < this.messages.length; i++) {
      const existing = this.messages[i]!;
      if (predicate(existing)) {
        return Promise.resolve(existing as T);
      }
    }

    const timeoutMs = options.timeoutMs ?? 5000;
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        const idx = this.waiters.findIndex((w) => w.timer === timer);
        if (idx !== -1) {
          this.waiters.splice(idx, 1);
        }
        reject(new Error(`Timed out after ${timeoutMs}ms waiting for ServerMessage`));
      }, timeoutMs);

      this.waiters.push({
        predicate,
        resolve: resolve as (msg: ServerMessage) => void,
        reject,
        timer,
      });
    });
  }

  async close(): Promise<void> {
    if (this.closed || this.ws.readyState === WebSocket.CLOSED) {
      return;
    }
    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => resolve(), 1000);
      this.ws.once('close', () => {
        clearTimeout(timer);
        resolve();
      });
      this.ws.close();
    });
  }
}

export function advanceUntilPhase(
  room: RoomInstance,
  targetPhase: GamePhase,
  maxTicks = 4500,
): void {
  for (let i = 0; i < maxTicks && room.machine.getPhase() !== targetPhase; i++) {
    room.stepOneTick();
  }
}

export async function waitUntil(
  predicate: () => boolean,
  timeoutMs = 5000,
  intervalMs = 15,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`waitUntil timed out after ${timeoutMs}ms`);
}
