import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  AgentActRequestSchema,
  AgentCreateRoomRequestSchema,
  AgentCreateRoomResponseSchema,
  AgentJoinRequestSchema,
  AgentJoinResponseSchema,
  AgentPveActionRequestSchema,
  AgentWaitRequestSchema,
  AgentWishRequestSchema,
  DEFAULT_ROOM_CONFIG,
  MIN_COMBATANTS,
  isPveMatchMode,
  type AgentActRequest,
  type AgentActResponse,
  type AgentCreateRoomRequest,
  type AgentCreateRoomResponse,
  type AgentJoinRequest,
  type AgentJoinResponse,
  type AgentPveActionRequest,
  type AgentPveActionResponse,
  type AgentStatusResponse,
  type AgentWaitRequest,
  type AgentWaitResponse,
  type AgentWishRequest,
  type AgentWishResponse,
  type SpectatorUrls,
} from '@monkeys-law/shared';
import { extractClientNetworkContext } from '../config.js';
import type { HttpWsServerDeps } from '../net/wsHandler.js';
import {
  ONE_MINUTE_MS,
  createKeyedSlidingWindowLimiter,
  safeDecodePathSegment,
} from '../net/ws/httpUtils.js';
import { AgentGatewayError } from './roomAgentBridge.js';
import { resolveRequestedAgentRole } from './roomAgentJoin.js';
import { attachHttpAbortHook } from './waitBroker.js';

const AGENT_JOIN_IP_LIMIT_PER_MIN = 60;
const HOST_HEADER_RE = /^(?:\[[0-9a-f:]+\]|[a-z0-9.-]+)(?::[0-9]{1,5})?$/i;

export function buildSpectatorUrls(
  req: IncomingMessage,
  roomCode: string,
  trustProxyHops: number,
  fallbackPort: number,
): SpectatorUrls {
  const rawHost = req.headers.host;
  const validHost =
    rawHost && HOST_HEADER_RE.test(rawHost) && URL.canParse(`https://${rawHost}`)
      ? rawHost
      : `127.0.0.1:${fallbackPort}`;
  let service = new URL(`https://${validHost}`);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(service.hostname);
  if (local) {
    const tls = 'encrypted' in req.socket && req.socket.encrypted === true;
    const proxyTls =
      trustProxyHops > 0 && extractClientNetworkContext(req, trustProxyHops).isSecureTransport;
    if (!tls && !proxyTls) {
      service = new URL(`http://${validHost}`);
    }
  }
  const origin = service.origin;
  const encodedCode = encodeURIComponent(roomCode);
  return {
    web: `${origin}/room/${encodedCode}?spectate=1`,
    desktop: `monkeyslaw://game/room/${encodedCode}?spectate=1&server=${encodeURIComponent(origin)}`,
  };
}

export interface AgentGatewayService {
  createRoom(req: IncomingMessage, rawPayload: unknown): Promise<AgentCreateRoomResponse>;
  joinRoom(
    req: IncomingMessage,
    rawRoomCode: string,
    rawPayload: unknown,
  ): Promise<AgentJoinResponse>;
  waitTurn(
    req: IncomingMessage,
    res: ServerResponse,
    rawRoomCode: string,
    bearerToken: string | null,
    rawPayload: unknown,
  ): Promise<AgentWaitResponse | null>;
  submitAct(rawRoomCode: string, bearerToken: string | null, rawPayload: unknown): AgentActResponse;
  submitWish(
    rawRoomCode: string,
    bearerToken: string | null,
    rawPayload: unknown,
  ): AgentWishResponse;
  submitPve(
    rawRoomCode: string,
    bearerToken: string | null,
    rawPayload: unknown,
  ): AgentPveActionResponse;
  getStatus(rawRoomCode: string, bearerToken: string | null): AgentStatusResponse;
}

function parseOrThrow<T>(
  schema: {
    safeParse(
      val: unknown,
    ):
      | { success: true; data: T }
      | { success: false; error: { issues: readonly { code?: string; message: string }[] } };
  },
  raw: unknown,
  fallbackMessage: string,
): T {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const custom = parsed.error.issues.find((i) => i.code === 'custom');
    throw new AgentGatewayError(
      400,
      'INVALID_REQUEST',
      custom?.message ?? parsed.error.issues[0]?.message ?? fallbackMessage,
    );
  }
  return parsed.data;
}

export function createAgentGatewayService(deps: HttpWsServerDeps): AgentGatewayService {
  const nowMs = deps.nowMs ?? (() => Date.now());
  const tryConsumeJoinPerIp = createKeyedSlidingWindowLimiter(
    AGENT_JOIN_IP_LIMIT_PER_MIN,
    ONE_MINUTE_MS,
    nowMs,
  );

  const resolveRoom = (rawCode: string) => {
    const code = safeDecodePathSegment(rawCode)?.trim().toUpperCase() ?? '';
    if (!code) {
      throw new AgentGatewayError(400, 'INVALID_REQUEST', 'Invalid room code.');
    }
    const room = deps.roomManager.getRoomByCode(code);
    if (!room) {
      throw new AgentGatewayError(404, 'ROOM_NOT_FOUND', `Room "${code}" not found.`);
    }
    return room;
  };

  return {
    async createRoom(req, rawPayload): Promise<AgentCreateRoomResponse> {
      const data: AgentCreateRoomRequest = parseOrThrow(
        AgentCreateRoomRequestSchema,
        rawPayload,
        'Invalid agent room creation payload.',
      );
      const shouldAutoJoin =
        data.autoJoin === true ||
        (data.autoJoin !== false &&
          (data.side !== undefined ||
            data.fighterId !== undefined ||
            data.controlMode !== undefined ||
            data.playerName !== undefined));
      if (shouldAutoJoin && data.side !== undefined) {
        resolveRequestedAgentRole(
          data.side,
          isPveMatchMode(data.matchMode ?? DEFAULT_ROOM_CONFIG.matchMode),
          0,
          false,
        );
      }

      const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
      const created = await deps.roomManager.createRoom({
        ...(data.deckId !== undefined ? { deckId: data.deckId } : {}),
        ...(data.mapId !== undefined ? { mapId: data.mapId } : {}),
        ...(data.stocks !== undefined ? { stocks: data.stocks } : {}),
        ...(data.difficulty !== undefined ? { difficulty: data.difficulty } : {}),
        ...(data.matchMode !== undefined ? { matchMode: data.matchMode } : {}),
        ...(data.campaignMissionId !== undefined
          ? { campaignMissionId: data.campaignMissionId }
          : {}),
        clientIp: netCtx.clientIp,
      });

      if (!created.ok) {
        const status =
          created.code === 'DECK_NOT_FOUND'
            ? 404
            : created.code === 'ROOM_LIMIT_REACHED'
              ? 503
              : created.code === 'RATE_LIMITED'
                ? 429
                : 400;
        throw new AgentGatewayError(status, created.code, created.message);
      }

      try {
        created.room.machine.updateConfig({
          autoFillBots: data.autoFillBots ?? false,
          ...(data.totalRounds !== undefined ? { totalRounds: data.totalRounds } : {}),
          ...(data.botFillCount !== undefined ? { botFillCount: data.botFillCount } : {}),
        });
        const bridge = created.room.getAgentBridge();
        bridge.configureRoom({
          targetCombatants: data.botFillCount ?? MIN_COMBATANTS,
          ...(data.duelSingleChapter !== undefined
            ? { duelSingleChapter: data.duelSingleChapter }
            : {}),
        });

        const spectatorUrl = buildSpectatorUrls(
          req,
          created.roomCode,
          deps.config.trustProxyHops,
          deps.config.port,
        );

        if (!shouldAutoJoin) {
          return AgentCreateRoomResponseSchema.parse({
            roomCode: created.roomCode,
            roomId: created.roomId,
            spectatorUrl,
          });
        }

        const joined = bridge.joinAgent(
          {
            ...(data.side !== undefined ? { side: data.side } : {}),
            ...(data.fighterId !== undefined ? { fighterId: data.fighterId } : {}),
            ...(data.controlMode !== undefined ? { controlMode: data.controlMode } : {}),
            ...(data.playerName !== undefined ? { playerName: data.playerName } : {}),
          },
          netCtx.clientIp,
        );

        return AgentCreateRoomResponseSchema.parse({
          roomCode: created.roomCode,
          roomId: created.roomId,
          spectatorUrl,
          sessionToken: joined.sessionToken,
          playerId: joined.playerId,
          slot: joined.slot,
          role: joined.role,
          controlMode: joined.controlMode,
          turnsRemaining: joined.turnsRemaining,
          observation: joined.observation,
        });
      } catch (err: unknown) {
        deps.roomManager.evictRoom(created.roomId, 'auto_join_failed');
        throw err;
      }
    },

    async joinRoom(req, rawRoomCode, rawPayload): Promise<AgentJoinResponse> {
      const netCtx = extractClientNetworkContext(req, deps.config.trustProxyHops);
      if (deps.config.trustProxyHops >= 1 && !netCtx.clientIp) {
        throw new AgentGatewayError(429, 'RATE_LIMITED', 'Unable to verify client IP.');
      }
      if (!tryConsumeJoinPerIp(netCtx.clientIp ?? '__local__')) {
        throw new AgentGatewayError(429, 'RATE_LIMITED', 'Too many agent join requests.');
      }
      const data: AgentJoinRequest = parseOrThrow(
        AgentJoinRequestSchema,
        rawPayload,
        'Invalid agent join payload.',
      );
      const room = resolveRoom(rawRoomCode);
      const joined = room.getAgentBridge().joinAgent(data, netCtx.clientIp);
      const spectatorUrl = buildSpectatorUrls(
        req,
        room.roomCode,
        deps.config.trustProxyHops,
        deps.config.port,
      );

      return AgentJoinResponseSchema.parse({
        roomCode: room.roomCode,
        roomId: room.roomId,
        sessionToken: joined.sessionToken,
        playerId: joined.playerId,
        slot: joined.slot,
        role: joined.role,
        controlMode: joined.controlMode,
        turnsRemaining: joined.turnsRemaining,
        spectatorUrl,
        observation: joined.observation,
      });
    },

    async waitTurn(
      req,
      res,
      rawRoomCode,
      bearerToken,
      rawPayload,
    ): Promise<AgentWaitResponse | null> {
      const data: AgentWaitRequest = parseOrThrow(
        AgentWaitRequestSchema,
        rawPayload,
        'Invalid wait payload.',
      );
      const room = resolveRoom(rawRoomCode);
      return await room
        .getAgentBridge()
        .waitTurn(bearerToken, data, (onAbort) => attachHttpAbortHook(req, res, onAbort));
    },

    submitAct(rawRoomCode, bearerToken, rawPayload): AgentActResponse {
      const data: AgentActRequest = parseOrThrow(
        AgentActRequestSchema,
        rawPayload,
        'Invalid act payload.',
      );
      return resolveRoom(rawRoomCode).getAgentBridge().submitAct(bearerToken, data);
    },

    submitWish(rawRoomCode, bearerToken, rawPayload): AgentWishResponse {
      const data: AgentWishRequest = parseOrThrow(
        AgentWishRequestSchema,
        rawPayload,
        'Invalid wish payload.',
      );
      return resolveRoom(rawRoomCode).getAgentBridge().submitWish(bearerToken, data);
    },

    submitPve(rawRoomCode, bearerToken, rawPayload): AgentPveActionResponse {
      const data: AgentPveActionRequest = parseOrThrow(
        AgentPveActionRequestSchema,
        rawPayload,
        'Invalid PvE action payload.',
      );
      return resolveRoom(rawRoomCode).getAgentBridge().submitPve(bearerToken, data);
    },

    getStatus(rawRoomCode, bearerToken): AgentStatusResponse {
      return resolveRoom(rawRoomCode).getAgentBridge().getStatus(bearerToken);
    },
  };
}
