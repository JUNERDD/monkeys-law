import type { IncomingMessage, ServerResponse } from 'node:http';
import { AgentGatewayError, type AgentGatewayService } from './agentRoutes.js';

export function isAllowedMcpOrigin(
  req: IncomingMessage,
  isCrossSite: (r: IncomingMessage) => boolean,
): boolean {
  if (isCrossSite(req)) {
    return false;
  }
  const rawOrigin = Array.isArray(req.headers['origin'])
    ? req.headers['origin'][0]
    : req.headers['origin'];
  if (rawOrigin === undefined) {
    return true;
  }
  const trimmed = rawOrigin.trim();
  if (trimmed.length === 0 || trimmed.toLowerCase() === 'null') {
    return false;
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return false;
  }
  const hostNoBrackets = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    hostNoBrackets === 'localhost' ||
    hostNoBrackets === '127.0.0.1' ||
    hostNoBrackets === '::1'
  ) {
    return true;
  }
  const reqHost = req.headers.host?.trim().toLowerCase();
  return Boolean(reqHost && parsed.host.toLowerCase() === reqHost);
}

function normalizeMatchModeAlias(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const lower = raw.trim().toLowerCase();
  if (lower === 'pvp') return 'standard';
  if (lower === 'pve') return 'pve_campaign';
  return raw;
}

export async function dispatchInProcessToolCall(
  req: IncomingMessage,
  res: ServerResponse,
  service: AgentGatewayService,
  toolName: string,
  args: Record<string, unknown>,
  token: string | null,
): Promise<{ readonly aborted: true } | { readonly aborted: false; readonly result: unknown }> {
  if (toolName === 'arena_join') {
    if (args['roomCode'] !== undefined) {
      if (typeof args['roomCode'] !== 'string') {
        throw new AgentGatewayError(
          400,
          'INVALID_REQUEST',
          'Parameter "roomCode" must be a string.',
        );
      }
      const joinPayload: Record<string, unknown> = {};
      for (const k of ['side', 'fighterId', 'controlMode', 'playerName', 'autoStart'] as const) {
        if (args[k] !== undefined) joinPayload[k] = args[k];
      }
      return { aborted: false, result: await service.joinRoom(req, args['roomCode'], joinPayload) };
    }
    const createPayload: Record<string, unknown> = { autoJoin: true };
    if (args['matchMode'] !== undefined) {
      createPayload['matchMode'] = normalizeMatchModeAlias(args['matchMode']);
    }
    for (const k of [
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
      if (args[k] !== undefined) createPayload[k] = args[k];
    }
    return { aborted: false, result: await service.createRoom(req, createPayload) };
  }

  const rawCode = args['roomCode'];
  if (typeof rawCode !== 'string' || rawCode.trim().length === 0) {
    throw new AgentGatewayError(400, 'INVALID_REQUEST', 'Missing required "roomCode" parameter.');
  }

  switch (toolName) {
    case 'arena_wait': {
      const waitPayload: Record<string, unknown> = {
        ...(args['timeoutMs'] !== undefined ? { timeoutMs: args['timeoutMs'] } : {}),
        ...(args['afterTick'] !== undefined ? { afterTick: args['afterTick'] } : {}),
      };
      const waited = await service.waitTurn(req, res, rawCode, token, waitPayload);
      if (waited === null) return { aborted: true };
      return { aborted: false, result: waited };
    }
    case 'arena_act': {
      const actPayload: Record<string, unknown> = {};
      for (const k of [
        'directive',
        'maneuver',
        'maneuverTargetSlot',
        'callout',
        'sketch',
      ] as const) {
        if (args[k] !== undefined) actPayload[k] = args[k];
      }
      return { aborted: false, result: service.submitAct(rawCode, token, actPayload) };
    }
    case 'arena_wish': {
      const wishPayload: Record<string, unknown> = {};
      for (const k of ['wishText', 'wishEpoch', 'voteEvictRuleId'] as const) {
        if (args[k] !== undefined) wishPayload[k] = args[k];
      }
      return { aborted: false, result: service.submitWish(rawCode, token, wishPayload) };
    }
    case 'arena_pve':
      return {
        aborted: false,
        result: service.submitPve(rawCode, token, { action: args['action'] }),
      };
    case 'arena_status':
      return { aborted: false, result: service.getStatus(rawCode, token) };
    default:
      throw new AgentGatewayError(404, 'UNKNOWN_TOOL', `Unknown MCP tool "${toolName}".`);
  }
}
