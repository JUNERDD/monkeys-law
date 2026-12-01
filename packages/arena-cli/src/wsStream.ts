import { createInterface, type Interface } from 'node:readline';
import {
  isFastValidInputMessage,
  isFastValidMacroBurstMessage,
  isPlainRecord,
  redactSecrets,
  type JoinRoomMessage,
} from '@monkeys-law/shared';
import WebSocket, { type RawData } from 'ws';
import { deriveArenaWsUrl } from './serverUrl.js';
import { normalizeAndValidateRoomCode, readSession } from './sessionStore.js';
import { sanitizeWsServerMessage } from './wsSanitizer.js';

export { sanitizeWsServerMessage };

const DEFAULT_CONNECT_TIMEOUT_MS = 10_000;
const TERMINAL_PHASES = new Set<string>([
  'MATCH_AWARDS',
  'CHAPTER_COMPLETE',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
]);

export interface WsStreamOptions {
  readonly roomCode: string;
  readonly sessionBaseDir?: string;
  readonly stdin?: NodeJS.ReadableStream;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
  readonly webSocketFactory?: (url: string) => WebSocket;
  readonly connectTimeoutMs?: number;
  readonly registerSignals?: boolean;
}

function rawDataToUtf8(data: RawData, isBinary: boolean): string | null {
  if (isBinary) return null;
  if (typeof data === 'string') return data;
  if (Buffer.isBuffer(data)) return data.toString('utf8');
  if (Array.isArray(data)) return Buffer.concat(data).toString('utf8');
  return Buffer.from(data).toString('utf8');
}

export async function runWsStream(options: WsStreamOptions): Promise<number> {
  const stdin = options.stdin ?? process.stdin;
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const registerSignals = options.registerSignals ?? true;

  let secretToken: string | undefined;
  try {
    const roomCode = normalizeAndValidateRoomCode(options.roomCode);
    const session = await readSession(
      roomCode,
      options.sessionBaseDir ? { baseDir: options.sessionBaseDir } : undefined,
    );
    if (!session) {
      stderr.write(
        `No stored session for room ${roomCode}. Run "ml-arena join ${roomCode}" first.\n`,
      );
      return 1;
    }
    secretToken = session.sessionToken;
    const secrets = [session.sessionToken];
    const wsUrl = deriveArenaWsUrl(session.serverUrl);
    const ws = (options.webSocketFactory ?? ((url: string) => new WebSocket(url)))(wsUrl);

    return await new Promise<number>((resolve) => {
      let settled = false;
      let opened = false;
      let stdinClosed = false;
      let lastPhase: string | null = null;
      const pendingFrames: string[] = [];
      let rl: Interface | null = null;

      const onSignal = (): void => {
        finish(0);
      };

      const connectTimer = setTimeout(() => {
        stderr.write('WebSocket connection timed out\n');
        finish(1);
      }, options.connectTimeoutMs ?? DEFAULT_CONNECT_TIMEOUT_MS);
      connectTimer.unref();

      const finish = (code: number): void => {
        if (settled) return;
        settled = true;
        clearTimeout(connectTimer);
        if (registerSignals) {
          process.off('SIGINT', onSignal);
          process.off('SIGTERM', onSignal);
        }
        if (rl) {
          rl.close();
          rl = null;
        }
        if (ws.readyState === WebSocket.OPEN) {
          ws.close(1000, 'client_eof');
        } else if (ws.readyState === WebSocket.CONNECTING) {
          ws.terminate();
        }
        resolve(code);
      };

      if (registerSignals) {
        process.on('SIGINT', onSignal);
        process.on('SIGTERM', onSignal);
      }

      const sendValidatedFrame = (serialized: string): void => {
        if (ws.readyState === WebSocket.OPEN) {
          ws.send(serialized);
        } else if (!opened) {
          pendingFrames.push(serialized);
        }
      };

      rl = createInterface({ input: stdin, crlfDelay: Infinity });
      rl.on('line', (line) => {
        const trimmed = line.trim();
        if (trimmed.length === 0 || settled) return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(trimmed) as unknown;
        } catch {
          stderr.write('Rejected malformed JSONL input line\n');
          return;
        }
        if (!isFastValidInputMessage(parsed) && !isFastValidMacroBurstMessage(parsed)) {
          stderr.write(
            'Rejected invalid ws-stream frame (only valid INPUT or MACRO_BURST <= 30 ticks allowed)\n',
          );
          return;
        }
        sendValidatedFrame(JSON.stringify(parsed));
      });
      rl.on('close', () => {
        stdinClosed = true;
        if (opened) finish(0);
      });

      ws.on('open', () => {
        if (settled) return;
        opened = true;
        clearTimeout(connectTimer);
        const joinMsg: JoinRoomMessage = {
          type: 'JOIN_ROOM',
          playerName: session.slot,
          roomCode: session.roomCode,
          reconnectToken: session.sessionToken,
          wireEncoding: 'json',
          participantRole: session.role,
        };
        ws.send(JSON.stringify(joinMsg));
        for (const frame of pendingFrames) ws.send(frame);
        pendingFrames.length = 0;
        if (stdinClosed) finish(0);
      });

      ws.on('message', (data, isBinary) => {
        if (settled) return;
        const text = rawDataToUtf8(data, isBinary);
        if (!text) return;
        let parsed: unknown;
        try {
          parsed = JSON.parse(text) as unknown;
        } catch {
          return;
        }
        const sanitized = sanitizeWsServerMessage(parsed, secrets);
        if (!sanitized) return;

        const nextPhase = typeof sanitized['phase'] === 'string' ? sanitized['phase'] : null;
        if (sanitized['type'] === 'SNAPSHOT' && nextPhase !== null) {
          if (lastPhase !== null && lastPhase !== nextPhase) {
            stdout.write(
              `${JSON.stringify({
                type: 'PHASE_CHANGE',
                from: lastPhase,
                to: nextPhase,
                phase: nextPhase,
                tick: sanitized['tick'],
                round: sanitized['round'],
                phaseTimeLeftSec: sanitized['phaseTimeLeftSec'],
              })}\n`,
            );
          }
          lastPhase = nextPhase;
        }
        stdout.write(`${JSON.stringify(sanitized)}\n`);

        const endedByFlag = isPlainRecord(parsed) && parsed['matchEnded'] === true;
        const endedByPhase = nextPhase !== null && TERMINAL_PHASES.has(nextPhase);
        if (endedByFlag || endedByPhase) finish(0);
      });

      ws.on('close', () => finish(0));
      ws.on('error', (err) => {
        const msg = err instanceof Error ? err.message : String(err);
        stderr.write(`${redactSecrets(`WebSocket error: ${msg}`, secrets)}\n`);
        finish(opened ? 0 : 1);
      });
    });
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    stderr.write(`${redactSecrets(raw, secretToken ? [secretToken] : undefined)}\n`);
    return 1;
  }
}
