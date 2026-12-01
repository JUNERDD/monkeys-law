import {
  AgentActRequestSchema,
  AgentCreateRoomRequestSchema,
  AgentJoinRequestSchema,
  AgentPveActionRequestSchema,
  AgentWaitRequestSchema,
  AgentWishRequestSchema,
  type AgentActRequest,
  type AgentCreateRoomRequest,
  type AgentJoinRequest,
  type AgentPveActionRequest,
  type AgentWaitRequest,
  type AgentWishRequest,
} from '@monkeys-law/shared';
import {
  assertAllowedFlags,
  buildPveActionFromFlags,
  parseBoolFlag,
  parseFiniteNumFlag,
  parseFlags,
  parseIntFlag,
  parseMatchModeFlag,
  parseNullableSlotFlag,
  parseSketchPresetFlag,
} from './cliFlagHelpers.js';
import { normalizeArenaServerUrl } from './serverUrl.js';
import { normalizeAndValidateRoomCode } from './sessionStore.js';

export const DEFAULT_ARENA_SERVER_URL = 'http://127.0.0.1:3001';

export type ParsedCliCommand =
  | { readonly kind: 'help' }
  | {
      readonly kind: 'join';
      readonly roomCode?: string;
      readonly serverUrl: string;
      readonly createReq: AgentCreateRoomRequest;
      readonly joinReq: AgentJoinRequest;
    }
  | { readonly kind: 'wait'; readonly roomCode: string; readonly req: AgentWaitRequest }
  | { readonly kind: 'act'; readonly roomCode: string; readonly req: AgentActRequest }
  | { readonly kind: 'wish'; readonly roomCode: string; readonly req: AgentWishRequest }
  | { readonly kind: 'pve'; readonly roomCode: string; readonly req: AgentPveActionRequest }
  | { readonly kind: 'status'; readonly roomCode: string }
  | { readonly kind: 'ws-stream'; readonly roomCode: string };

const JOIN_FLAGS = new Set([
  'mode',
  'side',
  'fighter',
  'control-mode',
  'name',
  'server',
  'map',
  'stocks',
  'rounds',
  'mission',
  'difficulty',
  'duel-single-chapter',
  'auto-start',
]);
const WAIT_FLAGS = new Set(['timeout-ms', 'after-tick']);
const ACT_FLAGS = new Set([
  'stance',
  'focus',
  'range',
  'aggression',
  'reserve-ultimate',
  'maneuver',
  'maneuver-target',
  'callout',
  'emoji',
  'sketch-preset',
]);
const WISH_FLAGS = new Set(['text', 'evict', 'epoch']);
const PVE_FLAGS = new Set([
  'action',
  'payload',
  'node',
  'npc',
  'buff',
  'bounty',
  'offer',
  'item-kind',
  'item-id',
  'stat',
  'weapon',
  'companion',
  'relic',
  'choice',
  'wish',
  'text',
  'epoch',
  'mission',
  'pack',
  'side',
  'event',
  'focus',
  'aggression',
]);

function requireRoomCode(positionals: readonly string[], cmd: string): string {
  const raw = positionals[0];
  if (!raw || positionals.length > 1) {
    throw new Error(`Command "${cmd}" requires exactly one <roomCode> positional argument`);
  }
  return normalizeAndValidateRoomCode(raw);
}

export function formatCliHelp(): string {
  return [
    'Usage: ml-arena <command> [args] [flags]',
    '',
    'Commands:',
    '  join [roomCode] [--mode pvp|pve] [--side auto|fighter|hero|pve_dm|spectator]',
    '                  [--fighter <id>] [--server <url>] [--map <id>] [--stocks <n>] [--mission <id>]',
    '  wait <roomCode> [--timeout-ms <ms>] [--after-tick <tick>]',
    '  act <roomCode> [--stance <stance>] [--focus <slot|none>] [--range <px>] [--aggression <0..1>]',
    '                 [--reserve-ultimate <true|false>] [--maneuver <id>] [--callout <presetId>]',
    '                 [--emoji <emoji>] [--sketch-preset <kind|json>]',
    '  wish <roomCode> [--text <wish>] [--evict <ruleId>] [--epoch <epoch>]',
    '  pve <roomCode> --action <kind> [--payload <json>] [convenience flags]',
    '  status <roomCode>',
    '  ws-stream <roomCode>',
  ].join('\n');
}

function parseJoinCommand(
  positionals: readonly string[],
  flags: Map<string, string>,
): ParsedCliCommand {
  assertAllowedFlags(flags, JOIN_FLAGS);
  if (positionals.length > 1) throw new Error('Command "join" accepts at most one [roomCode]');
  const roomCode =
    positionals[0] !== undefined ? normalizeAndValidateRoomCode(positionals[0]) : undefined;
  const serverUrl = normalizeArenaServerUrl(flags.get('server') ?? DEFAULT_ARENA_SERVER_URL);
  const shared: Record<string, unknown> = {
    ...(flags.has('side') ? { side: flags.get('side') } : {}),
    ...(flags.has('fighter') ? { fighterId: flags.get('fighter') } : {}),
    ...(flags.has('control-mode') ? { controlMode: flags.get('control-mode') } : {}),
    ...(flags.has('name') ? { playerName: flags.get('name') } : {}),
  };
  const joinParsed = AgentJoinRequestSchema.safeParse({
    ...shared,
    ...(flags.has('auto-start')
      ? { autoStart: parseBoolFlag(flags.get('auto-start') ?? '', 'auto-start') }
      : {}),
  });
  if (!joinParsed.success) throw new Error(`Invalid join arguments: ${joinParsed.error.message}`);
  const createParsed = AgentCreateRoomRequestSchema.safeParse({
    ...shared,
    ...(flags.has('mode') ? { matchMode: parseMatchModeFlag(flags.get('mode') ?? '') } : {}),
    ...(flags.has('map') ? { mapId: flags.get('map') } : {}),
    ...(flags.has('stocks') ? { stocks: parseIntFlag(flags.get('stocks') ?? '', 'stocks') } : {}),
    ...(flags.has('rounds')
      ? { totalRounds: parseIntFlag(flags.get('rounds') ?? '', 'rounds') }
      : {}),
    ...(flags.has('mission') ? { campaignMissionId: flags.get('mission') } : {}),
    ...(flags.has('difficulty') ? { difficulty: flags.get('difficulty') } : {}),
    ...(flags.has('duel-single-chapter')
      ? {
          duelSingleChapter: parseBoolFlag(
            flags.get('duel-single-chapter') ?? '',
            'duel-single-chapter',
          ),
        }
      : {}),
  });
  if (!createParsed.success) {
    throw new Error(`Invalid room creation arguments: ${createParsed.error.message}`);
  }
  return {
    kind: 'join',
    ...(roomCode !== undefined ? { roomCode } : {}),
    serverUrl,
    createReq: createParsed.data,
    joinReq: joinParsed.data,
  };
}

function parseActCommand(
  positionals: readonly string[],
  flags: Map<string, string>,
): ParsedCliCommand {
  assertAllowedFlags(flags, ACT_FLAGS);
  const roomCode = requireRoomCode(positionals, 'act');
  if (flags.has('emoji') && !flags.has('callout')) {
    throw new Error('Flag --emoji requires --callout <presetId>');
  }
  const directive: Record<string, unknown> = {
    ...(flags.has('stance') ? { stance: flags.get('stance') } : {}),
    ...(flags.has('focus')
      ? { focusTargetSlot: parseNullableSlotFlag(flags.get('focus') ?? '') }
      : {}),
    ...(flags.has('range')
      ? { preferredRangePx: parseFiniteNumFlag(flags.get('range') ?? '', 'range') }
      : {}),
    ...(flags.has('aggression')
      ? { aggression: parseFiniteNumFlag(flags.get('aggression') ?? '', 'aggression') }
      : {}),
    ...(flags.has('reserve-ultimate')
      ? { reserveUltimate: parseBoolFlag(flags.get('reserve-ultimate') ?? '', 'reserve-ultimate') }
      : {}),
  };
  const parsed = AgentActRequestSchema.safeParse({
    ...(Object.keys(directive).length > 0 ? { directive } : {}),
    ...(flags.has('maneuver') ? { maneuver: flags.get('maneuver') } : {}),
    ...(flags.has('maneuver-target')
      ? { maneuverTargetSlot: parseNullableSlotFlag(flags.get('maneuver-target') ?? '') }
      : {}),
    ...(flags.has('callout')
      ? {
          callout: {
            presetId: flags.get('callout'),
            ...(flags.has('emoji') ? { emoji: flags.get('emoji') } : {}),
          },
        }
      : {}),
    ...(flags.has('sketch-preset')
      ? { sketch: parseSketchPresetFlag(flags.get('sketch-preset') ?? '') }
      : {}),
  });
  if (!parsed.success) throw new Error(`Invalid act arguments: ${parsed.error.message}`);
  return { kind: 'act', roomCode, req: parsed.data };
}

export function parseCliArgs(argv: readonly string[]): ParsedCliCommand {
  const first = argv[0];
  if (!first || first === '-h' || first === '--help' || first === 'help') return { kind: 'help' };
  const { positionals, flags } = parseFlags(argv.slice(1));
  if (flags.has('help')) return { kind: 'help' };

  switch (first) {
    case 'join':
      return parseJoinCommand(positionals, flags);
    case 'wait': {
      assertAllowedFlags(flags, WAIT_FLAGS);
      const roomCode = requireRoomCode(positionals, 'wait');
      const parsed = AgentWaitRequestSchema.safeParse({
        ...(flags.has('timeout-ms')
          ? { timeoutMs: parseIntFlag(flags.get('timeout-ms') ?? '', 'timeout-ms') }
          : {}),
        ...(flags.has('after-tick')
          ? { afterTick: parseIntFlag(flags.get('after-tick') ?? '', 'after-tick') }
          : {}),
      });
      if (!parsed.success) throw new Error(`Invalid wait arguments: ${parsed.error.message}`);
      return { kind: 'wait', roomCode, req: parsed.data };
    }
    case 'act':
      return parseActCommand(positionals, flags);
    case 'wish': {
      assertAllowedFlags(flags, WISH_FLAGS);
      const roomCode = requireRoomCode(positionals, 'wish');
      const parsed = AgentWishRequestSchema.safeParse({
        ...(flags.has('text') ? { wishText: flags.get('text') } : {}),
        ...(flags.has('evict') ? { voteEvictRuleId: flags.get('evict') } : {}),
        ...(flags.has('epoch') ? { wishEpoch: flags.get('epoch') } : {}),
      });
      if (!parsed.success) throw new Error(`Invalid wish arguments: ${parsed.error.message}`);
      return { kind: 'wish', roomCode, req: parsed.data };
    }
    case 'pve': {
      assertAllowedFlags(flags, PVE_FLAGS);
      const roomCode = requireRoomCode(positionals, 'pve');
      const parsed = AgentPveActionRequestSchema.safeParse({
        action: buildPveActionFromFlags(flags),
      });
      if (!parsed.success) throw new Error(`Invalid pve arguments: ${parsed.error.message}`);
      return { kind: 'pve', roomCode, req: parsed.data };
    }
    case 'status': {
      assertAllowedFlags(flags, new Set());
      return { kind: 'status', roomCode: requireRoomCode(positionals, 'status') };
    }
    case 'ws-stream': {
      assertAllowedFlags(flags, new Set());
      return { kind: 'ws-stream', roomCode: requireRoomCode(positionals, 'ws-stream') };
    }
    default:
      throw new Error(`Unknown command "${first}". Run "ml-arena --help" for usage.`);
  }
}
