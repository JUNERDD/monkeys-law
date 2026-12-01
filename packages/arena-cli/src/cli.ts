import { redactSecrets, type AgentJoinResponse } from '@monkeys-law/shared';
import type WebSocket from 'ws';
import { formatCliHelp, parseCliArgs, type ParsedCliCommand } from './cliArgs.js';
import { createArenaHttpClient } from './httpClient.js';
import { readSession, writeSession, type StoredArenaSession } from './sessionStore.js';
import { runWsStream } from './wsStream.js';

export interface CliRuntimeOptions {
  readonly sessionBaseDir?: string;
  readonly fetchImpl?: typeof fetch;
  readonly stdin?: NodeJS.ReadableStream;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
  readonly webSocketFactory?: (url: string) => WebSocket;
  readonly registerSignals?: boolean;
  readonly now?: () => Date;
}

function writeJsonLine(stream: NodeJS.WritableStream, value: unknown): void {
  stream.write(`${JSON.stringify(value)}\n`);
}

async function requireStoredSession(
  roomCode: string,
  baseDir: string | undefined,
): Promise<StoredArenaSession> {
  const session = await readSession(roomCode, baseDir ? { baseDir } : undefined);
  if (!session) {
    throw new Error(
      `No stored session for room ${roomCode}. Run "ml-arena join ${roomCode}" first.`,
    );
  }
  return session;
}

async function executeJoin(
  cmd: Extract<ParsedCliCommand, { kind: 'join' }>,
  options: CliRuntimeOptions,
): Promise<{ readonly output: Record<string, unknown>; readonly token: string }> {
  const client = createArenaHttpClient({
    serverUrl: cmd.serverUrl,
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
  });

  let joined: AgentJoinResponse;
  if (cmd.roomCode === undefined) {
    const created = await client.createRoom({ ...cmd.createReq, autoJoin: true });
    if (
      created.sessionToken !== undefined &&
      created.playerId !== undefined &&
      created.slot !== undefined &&
      created.role !== undefined &&
      created.controlMode !== undefined &&
      created.turnsRemaining !== undefined &&
      created.observation !== undefined
    ) {
      joined = {
        roomCode: created.roomCode,
        roomId: created.roomId,
        sessionToken: created.sessionToken,
        playerId: created.playerId,
        slot: created.slot,
        role: created.role,
        controlMode: created.controlMode,
        turnsRemaining: created.turnsRemaining,
        spectatorUrl: created.spectatorUrl,
        observation: created.observation,
      };
    } else {
      joined = await client.joinRoom(created.roomCode, cmd.joinReq);
    }
  } else {
    joined = await client.joinRoom(cmd.roomCode, cmd.joinReq);
  }

  const now = options.now ?? (() => new Date());
  await writeSession(
    {
      serverUrl: client.serverUrl,
      roomCode: joined.roomCode,
      sessionToken: joined.sessionToken,
      role: joined.role,
      slot: joined.slot,
      updatedAt: now().toISOString(),
    },
    options.sessionBaseDir ? { baseDir: options.sessionBaseDir } : undefined,
  );

  // Never echo sessionToken to stdout (prevents token leakage into harness logs).
  return {
    token: joined.sessionToken,
    output: {
      roomCode: joined.roomCode,
      roomId: joined.roomId,
      role: joined.role,
      slot: joined.slot,
      controlMode: joined.controlMode,
      turnsRemaining: joined.turnsRemaining,
      spectatorUrl: joined.spectatorUrl.web,
      desktopSpectatorUrl: joined.spectatorUrl.desktop,
      observation: joined.observation,
    },
  };
}

export async function runCli(
  argv: readonly string[],
  options: CliRuntimeOptions = {},
): Promise<number> {
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  let activeSecret: string | undefined;

  try {
    const cmd = parseCliArgs(argv);
    if (cmd.kind === 'help') {
      stdout.write(`${formatCliHelp()}\n`);
      return 0;
    }

    if (cmd.kind === 'ws-stream') {
      return await runWsStream({
        roomCode: cmd.roomCode,
        ...(options.sessionBaseDir ? { sessionBaseDir: options.sessionBaseDir } : {}),
        ...(options.stdin ? { stdin: options.stdin } : {}),
        stdout,
        stderr,
        ...(options.webSocketFactory ? { webSocketFactory: options.webSocketFactory } : {}),
        ...(options.registerSignals !== undefined
          ? { registerSignals: options.registerSignals }
          : {}),
      });
    }

    if (cmd.kind === 'join') {
      const { output, token } = await executeJoin(cmd, options);
      activeSecret = token;
      writeJsonLine(stdout, output);
      return 0;
    }

    const session = await requireStoredSession(cmd.roomCode, options.sessionBaseDir);
    activeSecret = session.sessionToken;
    const client = createArenaHttpClient({
      serverUrl: session.serverUrl,
      ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    });

    switch (cmd.kind) {
      case 'wait': {
        const res = await client.waitNextTurn(session.roomCode, session.sessionToken, cmd.req);
        writeJsonLine(stdout, res);
        return 0;
      }
      case 'act': {
        const res = await client.submitAction(session.roomCode, session.sessionToken, cmd.req);
        writeJsonLine(stdout, res);
        return 0;
      }
      case 'wish': {
        const res = await client.submitWish(session.roomCode, session.sessionToken, cmd.req);
        writeJsonLine(stdout, res);
        return 0;
      }
      case 'pve': {
        const res = await client.submitPveAction(session.roomCode, session.sessionToken, cmd.req);
        writeJsonLine(stdout, res);
        return 0;
      }
      case 'status': {
        const res = await client.getStatus(session.roomCode, session.sessionToken);
        writeJsonLine(stdout, res);
        return 0;
      }
    }
  } catch (err: unknown) {
    const raw = err instanceof Error ? err.message : String(err);
    const redacted = redactSecrets(raw, activeSecret ? [activeSecret] : undefined);
    stderr.write(`${redacted}\n`);
    return 1;
  }
}
