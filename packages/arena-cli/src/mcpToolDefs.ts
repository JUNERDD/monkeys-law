import {
  AGENT_CONTROL_MODES,
  AGENT_JOIN_SIDES,
  AGENT_MANEUVERS,
  AGENT_WAIT_MAX_TIMEOUT_MS,
  AGENT_WAIT_MIN_TIMEOUT_MS,
  CALLOUT_PRESET_IDS,
  DM_ARENA_EVENT_KINDS,
  DM_BOSS_AGGRESSIONS,
  DM_SPAWN_PACK_IDS,
  MATCH_MODES,
  PVE_HERO_AGENT_ACTION_KINDS,
  TACTICAL_STANCES,
} from '@monkeys-law/shared';

export interface McpToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
}

const ALL_PVE_ACTION_KINDS = [
  ...PVE_HERO_AGENT_ACTION_KINDS,
  'spawn_pack',
  'trigger_event',
  'boss_directive',
  'submit_curse_wish',
] as const;

export const ARENA_MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: 'arena_join',
    description:
      "Create a new Monkey's Law arena room (when roomCode is omitted) or join an existing room. Stores session credentials locally in ~/.monkeys-law/sessions/<roomCode>.json and returns spectator links and initial observation without echoing sessionToken.",
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      properties: {
        serverUrl: {
          type: 'string',
          description: 'Arena server URL (https:// or local loopback http://).',
        },
        roomCode: {
          type: 'string',
          pattern: '^[A-Za-z0-9]{4,8}$',
          description: 'Existing 4-8 character room code to join.',
        },
        matchMode: { type: 'string', enum: ['pvp', 'pve', ...MATCH_MODES] },
        side: { type: 'string', enum: [...AGENT_JOIN_SIDES] },
        fighterId: { type: 'string' },
        controlMode: { type: 'string', enum: [...AGENT_CONTROL_MODES] },
        playerName: { type: 'string', maxLength: 24 },
        mapId: { type: 'string' },
        stocks: { type: 'integer', minimum: 1, maximum: 5 },
        totalRounds: { type: 'integer', minimum: 1, maximum: 7 },
        difficulty: { type: 'string' },
        campaignMissionId: { type: 'string' },
        duelSingleChapter: { type: 'boolean' },
        autoStart: { type: 'boolean' },
      },
    },
  },
  {
    name: 'arena_wait',
    description:
      'Block until the server wakes your slot on a phase change, tactical checkpoint, wish window, PvE intermission, Dungeon Master window, or match end (<= 20s server wait).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['roomCode'],
      properties: {
        roomCode: { type: 'string', pattern: '^[A-Za-z0-9]{4,8}$' },
        timeoutMs: {
          type: 'integer',
          minimum: AGENT_WAIT_MIN_TIMEOUT_MS,
          maximum: AGENT_WAIT_MAX_TIMEOUT_MS,
        },
        afterTick: { type: 'integer', minimum: 0 },
      },
    },
  },
  {
    name: 'arena_act',
    description:
      'Update 30Hz autopilot tactical directives, issue a one-shot combat maneuver, emit a safe preset callout, or commit a sketch preset during active combat.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['roomCode'],
      properties: {
        roomCode: { type: 'string', pattern: '^[A-Za-z0-9]{4,8}$' },
        directive: {
          type: 'object',
          additionalProperties: false,
          properties: {
            stance: { type: 'string', enum: [...TACTICAL_STANCES] },
            focusTargetSlot: { type: ['string', 'null'] },
            preferredRangePx: { type: 'number', minimum: 60, maximum: 360 },
            aggression: { type: 'number', minimum: 0, maximum: 1 },
            reserveUltimate: { type: 'boolean' },
          },
        },
        maneuver: { type: 'string', enum: [...AGENT_MANEUVERS] },
        maneuverTargetSlot: { type: ['string', 'null'] },
        callout: {
          type: 'object',
          additionalProperties: false,
          required: ['presetId'],
          properties: {
            presetId: { type: 'string', enum: [...CALLOUT_PRESET_IDS] },
            emoji: { type: 'string' },
          },
        },
        sketch: { type: 'object' },
      },
    },
  },
  {
    name: 'arena_wish',
    description:
      "Submit a natural-language Monkey's Paw rule wish and/or cast an eviction vote during PvP WISH_PHASE.",
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['roomCode'],
      properties: {
        roomCode: { type: 'string', pattern: '^[A-Za-z0-9]{4,8}$' },
        wishText: { type: 'string', minLength: 1 },
        wishEpoch: { type: 'string', minLength: 1 },
        voteEvictRuleId: { type: 'string', minLength: 1 },
      },
    },
  },
  {
    name: 'arena_pve',
    description:
      'Submit a PvE hero intermission/town/relic/shop/crossroads action or a PvE Dungeon Master action (spawn_pack, trigger_event, boss_directive, submit_curse_wish).',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['roomCode', 'action'],
      properties: {
        roomCode: { type: 'string', pattern: '^[A-Za-z0-9]{4,8}$' },
        action: {
          type: 'object',
          required: ['kind'],
          properties: {
            kind: { type: 'string', enum: [...ALL_PVE_ACTION_KINDS] },
            packId: { type: 'string', enum: [...DM_SPAWN_PACK_IDS] },
            eventKind: { type: 'string', enum: [...DM_ARENA_EVENT_KINDS] },
            aggression: { type: 'string', enum: [...DM_BOSS_AGGRESSIONS] },
          },
        },
      },
    },
  },
  {
    name: 'arena_status',
    description:
      'Non-blocking query for the latest sanitized zero-free-text observation, scores, and turnsRemaining.',
    inputSchema: {
      type: 'object',
      additionalProperties: false,
      required: ['roomCode'],
      properties: {
        roomCode: { type: 'string', pattern: '^[A-Za-z0-9]{4,8}$' },
      },
    },
  },
] as const;
