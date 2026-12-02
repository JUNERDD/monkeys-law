import { isPlainRecord, redactSecrets } from '@monkeys-law/shared';

function sanitizeSnapshotPlayer(raw: unknown): Record<string, unknown> | null {
  if (!isPlainRecord(raw)) return null;
  const armorHp =
    typeof raw['armorHp'] === 'number' && Number.isFinite(raw['armorHp']) ? raw['armorHp'] : null;
  const maxArmorHp =
    typeof raw['maxArmorHp'] === 'number' && Number.isFinite(raw['maxArmorHp'])
      ? raw['maxArmorHp']
      : null;
  const armorBroken = typeof raw['armorBroken'] === 'boolean' ? raw['armorBroken'] : false;
  // Strictly exclude free-text `name` to block cross-player prompt injection.
  return {
    id: raw['id'],
    fighterId: raw['fighterId'],
    team: raw['team'] ?? null,
    role: raw['role'] ?? null,
    isBot: raw['isBot'],
    connected: raw['connected'],
    lifecycle: raw['lifecycle'],
    x: raw['x'],
    y: raw['y'],
    vx: raw['vx'],
    vy: raw['vy'],
    facing: raw['facing'],
    grounded: raw['grounded'],
    stocks: raw['stocks'],
    damagePct: raw['damagePct'],
    hp: raw['hp'] ?? null,
    maxHp: raw['maxHp'] ?? null,
    armorHp,
    maxArmorHp,
    armorBroken,
    actionState: raw['actionState'],
    shieldHp: raw['shieldHp'],
    hitstunTicks: raw['hitstunTicks'],
    invulnTicks: raw['invulnTicks'],
    heldItem: raw['heldItem'],
    ultimateCharge: raw['ultimateCharge'] ?? null,
    lastAckSeq: raw['lastAckSeq'] ?? null,
  };
}

function sanitizeSnapshotMessage(snap: Record<string, unknown>): Record<string, unknown> {
  const arena = isPlainRecord(snap['arena']) ? snap['arena'] : null;
  const players = Array.isArray(snap['players'])
    ? snap['players']
        .map(sanitizeSnapshotPlayer)
        .filter((p): p is Record<string, unknown> => p !== null)
    : [];
  // Strictly exclude free-text `kind`/`label`/`labelZh`/`tag` to block cross-player prompt injection.
  const entities = Array.isArray(snap['entities'])
    ? snap['entities'].filter(isPlainRecord).map((e) => ({
        id: e['id'],
        visualKind: e['visualKind'] ?? null,
        shape: e['shape'] ?? null,
        x: e['x'],
        y: e['y'],
        vx: e['vx'],
        vy: e['vy'],
        radius: e['radius'],
        pickupKind: e['pickupKind'] ?? null,
        lootKind: e['lootKind'] ?? null,
        ttl: e['ttl'],
      }))
    : [];
  const zones = Array.isArray(snap['zones'])
    ? snap['zones'].filter(isPlainRecord).map((z) => ({
        id: z['id'],
        effect: z['effect'],
        x: z['x'],
        y: z['y'],
        radius: z['radius'],
        strength: z['strength'],
        visualKind: z['visualKind'] ?? null,
        ttl: z['ttl'],
      }))
    : [];
  const pveState = isPlainRecord(snap['pveState']) ? snap['pveState'] : null;
  const dmState = pveState && isPlainRecord(pveState['dmState']) ? pveState['dmState'] : null;

  return {
    type: 'SNAPSHOT',
    tick: snap['tick'],
    roundTick: snap['roundTick'],
    phase: snap['phase'],
    phaseTimeLeftSec: snap['phaseTimeLeftSec'],
    round: snap['round'],
    totalRounds: snap['totalRounds'],
    arena: arena
      ? {
          mapId: arena['mapId'],
          gravityX: arena['gravityX'],
          gravityY: arena['gravityY'],
          frictionMult: arena['frictionMult'],
          bumpBorder: arena['bumpBorder'],
          suddenDeath: arena['suddenDeath'],
          collapseProgress:
            typeof arena['collapseProgress'] === 'number' &&
            Number.isFinite(arena['collapseProgress'])
              ? arena['collapseProgress']
              : 0,
          lavaY: arena['lavaY'],
          radius: arena['radius'],
        }
      : null,
    players,
    entities,
    zones,
    ...(dmState ? { dmState } : {}),
  };
}

function sanitizeRoomStateMessage(state: Record<string, unknown>): Record<string, unknown> {
  const config = isPlainRecord(state['config']) ? state['config'] : null;
  const players = Array.isArray(state['players'])
    ? state['players'].filter(isPlainRecord).map((p) => ({
        id: p['id'],
        slotLabel: p['slotLabel'] ?? null,
        fighterId: p['fighterId'],
        isBot: p['isBot'],
        isAgent: p['isAgent'] ?? false,
        connected: p['connected'],
        score: p['score'],
        lifecycle: p['lifecycle'],
        participantRole: p['participantRole'] ?? 'combatant',
        controlMode: p['controlMode'] ?? null,
        currentStance: p['currentStance'] ?? null,
      }))
    : [];
  const activeRules = Array.isArray(state['activeRules'])
    ? state['activeRules'].filter(isPlainRecord).map((slot) => {
        const rule = isPlainRecord(slot['rule']) ? slot['rule'] : null;
        return {
          ruleId: rule?.['id'] ?? null,
          slotIndex: slot['slotIndex'],
          status: slot['status'],
          category: rule?.['category'] ?? null,
          evictVotes: slot['evictVotes'],
        };
      })
    : [];
  return {
    type: 'ROOM_STATE',
    roomCode: state['roomCode'],
    phase: state['phase'],
    phaseTimeLeftSec: state['phaseTimeLeftSec'],
    round: state['round'],
    totalRounds: state['totalRounds'],
    matchMode: config?.['matchMode'] ?? null,
    mapId: config?.['mapId'] ?? null,
    players,
    activeRules,
    spectatorCount: Array.isArray(state['spectators']) ? state['spectators'].length : 0,
    hasDmSeat: state['dmSeat'] != null,
  };
}

/**
 * Projects a raw server WebSocket JSON message to a strictly zero-free-text JSONL record.
 * Strips player names, wishText, monkeyPawNote, rule titles, labels, and reconnect tokens.
 */
export function sanitizeWsServerMessage(
  raw: unknown,
  secrets?: readonly string[],
): Record<string, unknown> | null {
  if (!isPlainRecord(raw) || typeof raw['type'] !== 'string') return null;
  switch (raw['type']) {
    case 'SNAPSHOT':
      return isPlainRecord(raw['snapshot']) ? sanitizeSnapshotMessage(raw['snapshot']) : null;
    case 'ROOM_STATE':
      return isPlainRecord(raw['state']) ? sanitizeRoomStateMessage(raw['state']) : null;
    case 'PHASE_CHANGE':
      return {
        type: 'PHASE_CHANGE',
        phase: raw['phase'] ?? raw['to'] ?? null,
        ...(raw['from'] !== undefined ? { from: raw['from'] } : {}),
        ...(typeof raw['tick'] === 'number' ? { tick: raw['tick'] } : {}),
        ...(typeof raw['round'] === 'number' ? { round: raw['round'] } : {}),
        ...(typeof raw['phaseTimeLeftSec'] === 'number'
          ? { phaseTimeLeftSec: raw['phaseTimeLeftSec'] }
          : {}),
        ...(typeof raw['matchEnded'] === 'boolean' ? { matchEnded: raw['matchEnded'] } : {}),
      };
    case 'WELCOME':
      return {
        type: 'WELCOME',
        roomCode: raw['roomCode'],
        playerId: raw['playerId'],
        isHost: raw['isHost'],
        wireEncoding: raw['wireEncoding'] ?? 'json',
      };
    case 'ERROR':
      return {
        type: 'ERROR',
        code: raw['code'],
        message: redactSecrets(typeof raw['message'] === 'string' ? raw['message'] : '', secrets),
      };
    default:
      return null;
  }
}
