import type {
  AnnouncerVoiceId,
  GamePhase,
  PackedPlayer,
  PackedPveState,
  ParticipantRole,
  RoomStatePayload,
  SensoryEvent,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { hasAnyCampaignProgress } from './campaignProgressStorage.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import { hasPackedPveStateChanged } from './roomSnapshotReconciler.js';

const REVEAL_BUFFER_PHASES: ReadonlySet<GamePhase> = new Set([
  'WISH_PHASE',
  'COMPILING',
  'CARD_REVEAL',
]);

const REVEAL_RESET_PHASES: ReadonlySet<GamePhase> = new Set([
  'LOBBY_WARMUP',
  'WORLD_MAP',
  'PVE_TOWN',
  'PVE_CROSSROADS',
  'STORY_BRIEFING',
  'CHAPTER_COMPLETE',
  'CAMPAIGN_VICTORY',
  'CAMPAIGN_DEFEAT',
]);

export function shouldBufferRevealCards(phase: GamePhase, isPve: boolean): boolean {
  return !isPve && REVEAL_BUFFER_PHASES.has(phase);
}

export function shouldClearRevealCards(phase: GamePhase): boolean {
  return REVEAL_RESET_PHASES.has(phase);
}

/**
 * Pure selector determining whether the local client occupies a permanent spectator seat
 * (either present in `roomState.spectators` or connected with `participantRole === 'spectator'`).
 */
export function deriveIsLocalSpectator(
  roomState: RoomStatePayload | null,
  localPlayerId: string | null,
  joinedParticipantRole?: ParticipantRole,
): boolean {
  if (!roomState) return false;
  if (localPlayerId && roomState.spectators?.some((seat) => seat.id === localPlayerId)) {
    return true;
  }
  if (
    localPlayerId &&
    roomState.players.some(
      (player) => player.id === localPlayerId && player.participantRole === 'spectator',
    )
  ) {
    return true;
  }
  return joinedParticipantRole === 'spectator';
}

/**
 * Hosts in `LOBBY_WARMUP` with non-empty saved progress sync full campaign state;
 * non-hosts with v2 `heroProgress` sync only their personal hero RPG progression.
 * Spectators never sync hero/campaign progress because they are not combatants in `world.players`.
 * Prevents mid-match reconnects and spectator joins from triggering server errors.
 */
export function shouldSyncCampaignProgressInPhase(
  isInRoom: boolean,
  isHost: boolean,
  phase: GamePhase,
  progress: LocalCampaignProgress,
  profileId?: string,
  isLocalSpectator = false,
): boolean {
  if (!isInRoom || isLocalSpectator || phase !== 'LOBBY_WARMUP') return false;
  if (isHost) {
    return (
      hasAnyCampaignProgress(progress) || (typeof profileId === 'string' && profileId.length > 0)
    );
  }
  return (
    (progress.schemaVersion === 2 ||
      progress.schemaVersion === 3 ||
      progress.schemaVersion === 4) &&
    progress.heroProgress !== undefined
  );
}

/**
 * Mirrors engine `isAuthorizedPveActor` / `migrateHost` disconnected-host grace delegation:
 * returns `true` for the room host, or for the first connected non-bot human
 * (including late-joining `SPECTATOR_QUEUED` humans) when the host is disconnected
 * (or absent) during the reconnect grace window.
 */
export function canControlPveIntermission(
  roomState: RoomStatePayload | null,
  localPlayerId: string | null,
): boolean {
  if (localPlayerId === null || roomState === null) {
    return false;
  }
  if (
    roomState.spectators?.some((seat) => seat.id === localPlayerId) ||
    roomState.dmSeat?.id === localPlayerId
  ) {
    return false;
  }
  if (roomState.hostPlayerId === localPlayerId) {
    return true;
  }
  const hostPlayer = roomState.hostPlayerId
    ? roomState.players.find((p) => p.id === roomState.hostPlayerId)
    : undefined;
  if (hostPlayer && hostPlayer.connected) {
    return false;
  }
  const actingLeader = roomState.players.find((p) => !p.isBot && p.connected);
  return actingLeader?.id === localPlayerId;
}

export function hasPveStateChanged(
  prev: PackedPveState | undefined,
  next: PackedPveState | undefined,
): boolean {
  return hasPackedPveStateChanged(prev, next);
}

export interface ParsedRoute {
  readonly roomCode: string | null;
  readonly deckId: string | null;
  readonly spectate: boolean;
}

export function parseRoute(href: string): ParsedRoute {
  try {
    const url = new URL(href, 'http://localhost');
    const roomMatch = /^\/room\/([A-Za-z0-9_-]{1,16})\/?$/.exec(url.pathname);
    const roomCode = roomMatch?.[1] ? roomMatch[1].toUpperCase() : null;
    const rawDeck = url.searchParams.get('deck');
    const deckId = rawDeck && rawDeck.trim().length > 0 ? rawDeck.trim() : null;
    const spectate = url.searchParams.get('spectate') === '1';
    return { roomCode, deckId, spectate };
  } catch {
    return { roomCode: null, deckId: null, spectate: false };
  }
}

export function parseCurrentRoute(): ParsedRoute {
  if (typeof window === 'undefined') {
    return { roomCode: null, deckId: null, spectate: false };
  }
  return parseRoute(window.location.href);
}

export function pickDefaultNicknameIndices(
  adjCount: number,
  nounCount: number,
): {
  readonly adjIdx: number;
  readonly nounIdx: number;
} {
  return {
    adjIdx: Math.floor(Math.random() * Math.max(1, adjCount)),
    nounIdx: Math.floor(Math.random() * Math.max(1, nounCount)),
  };
}

export interface DedupedVoiceDispatch {
  readonly id: AnnouncerVoiceId;
  readonly vol?: number;
}

/** Strip the old inter-wave ceremony while keeping combat, revival and authored story cues. */
export function getPveCombatEvents({ phase, pveState, events }: ServerSnapshot): SensoryEvent[] {
  const cleared = phase === 'WAVE_CLEAR';
  if (
    !pveState ||
    (!cleared && (pveState.waveIndex <= 1 || (phase !== 'ROUND_INTRO' && phase !== 'ROUND_ACTIVE')))
  ) {
    return events;
  }
  let kept: SensoryEvent[] | undefined;
  for (let i = 0; i < events.length; i++) {
    const ev = events[i]!;
    const next = events[i + 1];
    const voice = ev.k === 'voice' ? ev.id : ev.k === 'announce' ? ev.voiceId : undefined;
    if (
      voice === 'announce_ready' ||
      voice === 'announce_fight' ||
      voice === 'announce_wave_start' ||
      (ev.k === 'sfx' &&
        (ev.id === 'countdown_tick' ||
          ev.id === 'countdown_go' ||
          (cleared && ev.id === 'fanfare' && ev.x === undefined) ||
          (ev.id === 'event_alert' && next?.k === 'voice' && next.id === 'announce_wave_start')))
    ) {
      kept ??= events.slice(0, i);
    } else {
      kept?.push(ev);
    }
  }
  return kept ?? events;
}

/**
 * Deduplicates announcer voice dispatches within a single snapshot event batch so
 * paired `{ k: 'voice', id, vol }` and `{ k: 'announce', voiceId }` events never double-fire
 * and explicit `voice.vol` always takes precedence regardless of event order.
 */
export function collectDedupedSnapshotVoices(
  events: readonly SensoryEvent[],
): readonly DedupedVoiceDispatch[] {
  const voices = new Map<AnnouncerVoiceId, DedupedVoiceDispatch>();
  for (const ev of events) {
    if (ev.k === 'voice') {
      const existing = voices.get(ev.id);
      if (!existing || (existing.vol === undefined && ev.vol !== undefined)) {
        voices.set(ev.id, ev.vol !== undefined ? { id: ev.id, vol: ev.vol } : { id: ev.id });
      }
    }
  }
  for (const ev of events) {
    if (ev.k === 'announce' && ev.voiceId && !voices.has(ev.voiceId)) {
      voices.set(ev.voiceId, { id: ev.voiceId });
    }
  }
  return Array.from(voices.values());
}

export function resolveAimOriginPlayer(
  sampledLocal: PackedPlayer | null,
  latestLocal: PackedPlayer | null,
): PackedPlayer | null {
  return sampledLocal ?? latestLocal;
}
