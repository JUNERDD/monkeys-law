import {
  AgentActRequestSchema,
  AgentCreateRoomRequestSchema,
  AgentJoinRequestSchema,
  AgentPveActionRequestSchema,
  AgentWaitRequestSchema,
  AgentWishRequestSchema,
  redactSecrets,
  type AgentJoinResponse,
} from '@monkeys-law/shared';
import { DEFAULT_ARENA_SERVER_URL } from './cliArgs.js';
import { createArenaHttpClient } from './httpClient.js';
import { normalizeArenaServerUrl } from './serverUrl.js';
import {
  normalizeAndValidateRoomCode,
  readSession,
  writeSession,
  type StoredArenaSession,
} from './sessionStore.js';

export interface McpDispatchContext {
  readonly defaultServerUrl?: string;
  readonly sessionBaseDir?: string;
  readonly fetchImpl?: typeof fetch;
  readonly now?: () => Date;
}

function normalizeMatchModeAlias(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const lower = raw.trim().toLowerCase();
  if (lower === 'pvp') return 'standard';
  if (lower === 'pve') return 'pve_campaign';
  return raw;
}

async function loadSession(
  args: Record<string, unknown>,
  baseDir: string | undefined,
): Promise<StoredArenaSession> {
  if (typeof args['roomCode'] !== 'string') {
    throw new Error('Missing required string parameter "roomCode"');
  }
  const roomCode = normalizeAndValidateRoomCode(args['roomCode']);
  const session = await readSession(roomCode, baseDir ? { baseDir } : undefined);
  if (!session) {
    throw new Error(`No stored session for room ${roomCode}. Call arena_join first.`);
  }
  return session;
}

async function executeArenaJoin(
  args: Record<string, unknown>,
  ctx: McpDispatchContext,
): Promise<Record<string, unknown>> {
  const rawServerUrl =
    typeof args['serverUrl'] === 'string'
      ? args['serverUrl']
      : (ctx.defaultServerUrl ?? DEFAULT_ARENA_SERVER_URL);
  const serverUrl = normalizeArenaServerUrl(rawServerUrl);
  const client = createArenaHttpClient({
    serverUrl,
    ...(ctx.fetchImpl ? { fetchImpl: ctx.fetchImpl } : {}),
  });

  const joinCandidate: Record<string, unknown> = {};
  for (const key of ['side', 'fighterId', 'controlMode', 'playerName', 'autoStart'] as const) {
    if (args[key] !== undefined) joinCandidate[key] = args[key];
  }
  const joinParsed = AgentJoinRequestSchema.safeParse(joinCandidate);
  if (!joinParsed.success) {
    throw new Error(`Invalid arena_join arguments: ${joinParsed.error.message}`);
  }

  let joined: AgentJoinResponse;
  if (args['roomCode'] !== undefined) {
    if (typeof args['roomCode'] !== 'string') {
      throw new Error('Parameter "roomCode" must be a string');
    }
    const code = normalizeAndValidateRoomCode(args['roomCode']);
    joined = await client.joinRoom(code, joinParsed.data);
  } else {
    const createCandidate: Record<string, unknown> = { autoJoin: true };
    if (args['matchMode'] !== undefined) {
      createCandidate['matchMode'] = normalizeMatchModeAlias(args['matchMode']);
    }
    for (const key of [
      'mapId',
      'stocks',
      'totalRounds',
      'difficulty',
      'campaignMissionId',
      'duelSingleChapter',
      'side',
      'fighterId',
      'controlMode',
      'playerName',
    ] as const) {
      if (args[key] !== undefined) createCandidate[key] = args[key];
    }
    const createParsed = AgentCreateRoomRequestSchema.safeParse(createCandidate);
    if (!createParsed.success) {
      throw new Error(`Invalid arena_join create arguments: ${createParsed.error.message}`);
    }
    const created = await client.createRoom(createParsed.data);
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
      joined = await client.joinRoom(created.roomCode, joinParsed.data);
    }
  }

  const now = ctx.now ?? (() => new Date());
  await writeSession(
    {
      serverUrl: client.serverUrl,
      roomCode: joined.roomCode,
      sessionToken: joined.sessionToken,
      role: joined.role,
      slot: joined.slot,
      updatedAt: now().toISOString(),
    },
    ctx.sessionBaseDir ? { baseDir: ctx.sessionBaseDir } : undefined,
  );

  // Never echo sessionToken in MCP tool output.
  return {
    roomCode: joined.roomCode,
    roomId: joined.roomId,
    role: joined.role,
    slot: joined.slot,
    controlMode: joined.controlMode,
    turnsRemaining: joined.turnsRemaining,
    spectatorUrl: joined.spectatorUrl,
    desktopSpectatorUrl: joined.spectatorUrl.desktop,
    observation: joined.observation,
  };
}

export async function dispatchArenaMcpTool(
  name: string,
  args: Record<string, unknown>,
  ctx: McpDispatchContext,
): Promise<unknown> {
  if (name === 'arena_join') {
    return executeArenaJoin(args, ctx);
  }

  const session = await loadSession(args, ctx.sessionBaseDir);
  const secrets = [session.sessionToken];
  try {
    const client = createArenaHttpClient({
      serverUrl: session.serverUrl,
      ...(ctx.fetchImpl ? { fetchImpl: ctx.fetchImpl } : {}),
    });

    switch (name) {
      case 'arena_wait': {
        const parsed = AgentWaitRequestSchema.safeParse({
          ...(args['timeoutMs'] !== undefined ? { timeoutMs: args['timeoutMs'] } : {}),
          ...(args['afterTick'] !== undefined ? { afterTick: args['afterTick'] } : {}),
        });
        if (!parsed.success)
          throw new Error(`Invalid arena_wait arguments: ${parsed.error.message}`);
        return await client.waitNextTurn(session.roomCode, session.sessionToken, parsed.data);
      }
      case 'arena_act': {
        const parsed = AgentActRequestSchema.safeParse({
          ...(args['directive'] !== undefined ? { directive: args['directive'] } : {}),
          ...(args['maneuver'] !== undefined ? { maneuver: args['maneuver'] } : {}),
          ...(args['maneuverTargetSlot'] !== undefined
            ? { maneuverTargetSlot: args['maneuverTargetSlot'] }
            : {}),
          ...(args['callout'] !== undefined ? { callout: args['callout'] } : {}),
          ...(args['sketch'] !== undefined ? { sketch: args['sketch'] } : {}),
        });
        if (!parsed.success)
          throw new Error(`Invalid arena_act arguments: ${parsed.error.message}`);
        return await client.submitAction(session.roomCode, session.sessionToken, parsed.data);
      }
      case 'arena_wish': {
        const parsed = AgentWishRequestSchema.safeParse({
          ...(args['wishText'] !== undefined ? { wishText: args['wishText'] } : {}),
          ...(args['wishEpoch'] !== undefined ? { wishEpoch: args['wishEpoch'] } : {}),
          ...(args['voteEvictRuleId'] !== undefined
            ? { voteEvictRuleId: args['voteEvictRuleId'] }
            : {}),
        });
        if (!parsed.success)
          throw new Error(`Invalid arena_wish arguments: ${parsed.error.message}`);
        return await client.submitWish(session.roomCode, session.sessionToken, parsed.data);
      }
      case 'arena_pve': {
        const parsed = AgentPveActionRequestSchema.safeParse({ action: args['action'] });
        if (!parsed.success)
          throw new Error(`Invalid arena_pve arguments: ${parsed.error.message}`);
        return await client.submitPveAction(session.roomCode, session.sessionToken, parsed.data);
      }
      case 'arena_status':
        return await client.getStatus(session.roomCode, session.sessionToken);
      default:
        throw new Error(`Unknown MCP tool "${name}"`);
    }
  } catch (err: unknown) {
    const rawMsg = err instanceof Error ? err.message : String(err);
    throw new Error(redactSecrets(rawMsg, secrets));
  }
}
