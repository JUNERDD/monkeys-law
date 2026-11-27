import type { GamePhase, SensoryEvent, SnapshotMessage } from '@monkeys-law/shared';
import type { WebSocket } from 'ws';
import { WS_OPEN, type RoomClientRecord } from './types.js';

// ---------------------------------------------------------------------------
// 4-Tier Adaptive Snapshot Pacing, Sensory Carry-Forward & Phase Cadence
// ---------------------------------------------------------------------------

/** Tier 1 smooth pacing threshold (bytes): throttle 30Hz -> 15Hz (stride 2). */
export const SNAPSHOT_PACING_TIER1_BYTES = 8 * 1024;

/** Tier 2 smooth pacing threshold (bytes): throttle 30Hz -> 10Hz (stride 3). */
export const SNAPSHOT_PACING_TIER2_BYTES = 24 * 1024;

/**
 * Tier 3 hard backpressure threshold (bytes) above which lossy `SNAPSHOT` frames
 * are dropped for a stalled/slow client to prevent bufferbloat and unbounded RAM
 * growth. Reliable control/lifecycle messages (`ROOM_STATE`, `ERROR`, `WELCOME`,
 * `LLM_STATUS`, etc.) are NEVER dropped.
 */
export const SNAPSHOT_BACKPRESSURE_HIGH_WATER_BYTES = 64 * 1024;

/** Maximum queued sensory events carried forward per client across paced/dropped ticks. */
export const MAX_PENDING_SENSORY_EVENTS = 24;

/** Background tab keepalive cadence stride (`30Hz / 30 = 1Hz`). */
export const HIDDEN_CLIENT_PACING_STRIDE = 30;

/** Steady UI/timer sync stride during non-combat modal/intermission phases (`30Hz / 6 = 5Hz`). */
export const MODAL_PHASE_SNAPSHOT_STRIDE = 6;

const FULL_RATE_SNAPSHOT_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'LOBBY_WARMUP',
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
]);

/**
 * Returns `true` for interactive/combat phases that require full `30Hz` snapshot
 * broadcasts, and `false` for modal/intermission phases that drop to `5Hz` steady sync
 * (while still flushing immediately on phase transitions, room-state changes, or events).
 */
export function isFullRateSnapshotPhase(phase: GamePhase): boolean {
  return FULL_RATE_SNAPSHOT_PHASES.has(phase);
}

/**
 * Appends `events` to a client's bounded carry-forward queue so SFX/VO/KO bursts
 * triggered on paced or backpressure-dropped ticks are not silently lost.
 */
export function bufferSensoryEvents(
  client: RoomClientRecord,
  events: readonly SensoryEvent[],
): void {
  if (events.length === 0) {
    return;
  }
  client.pendingSensoryEvents.push(...events);
  if (client.pendingSensoryEvents.length > MAX_PENDING_SENSORY_EVENTS) {
    client.pendingSensoryEvents.splice(
      0,
      client.pendingSensoryEvents.length - MAX_PENDING_SENSORY_EVENTS,
    );
  }
}

/**
 * Computes the smooth snapshot pacing stride for a client below hard backpressure:
 * - Hidden tab: `30` (`1Hz` keepalive)
 * - `>= 24 KB` queued: `3` (`10Hz`)
 * - `>= 8 KB` queued: `2` (`15Hz`)
 * - Healthy (`< 8 KB`): `1` (`30Hz` full rate)
 */
export function resolveSnapshotPacingStride(
  client: RoomClientRecord,
  bufferedAmount: number,
): number {
  if (client.isHidden) {
    return HIDDEN_CLIENT_PACING_STRIDE;
  }
  if (bufferedAmount >= SNAPSHOT_PACING_TIER2_BYTES) {
    return 3;
  }
  if (bufferedAmount >= SNAPSHOT_PACING_TIER1_BYTES) {
    return 2;
  }
  return 1;
}

export function buildEffectiveSnapshotMessage(
  message: SnapshotMessage,
  pendingEvents: readonly SensoryEvent[],
): SnapshotMessage {
  if (pendingEvents.length === 0) {
    return message;
  }
  return {
    type: 'SNAPSHOT',
    snapshot: {
      ...message.snapshot,
      events: [...pendingEvents, ...message.snapshot.events],
    },
  };
}

/**
 * Sends a single `SNAPSHOT` frame directly to a registered client (join, reconnect,
 * or foreground visibility recovery), using per-client stateful delta encoding for
 * `bin_v1` sockets and resetting pending drop/keyframe flags upon encoding.
 */
export function sendSnapshotToClient(
  client: RoomClientRecord,
  socket: WebSocket,
  message: SnapshotMessage,
): void {
  const hadPending = client.pendingSensoryEvents.length > 0;
  const effectiveMsg = hadPending
    ? buildEffectiveSnapshotMessage(message, client.pendingSensoryEvents)
    : message;

  if (client.wireEncoding === 'bin_v1') {
    const encoded = client.deltaEncoder.encode(effectiveMsg, {
      serverDropped: client.pendingDroppedSnapshots,
      forceKeyframe: client.forceNextKeyframe,
    });
    if (hadPending) {
      client.pendingSensoryEvents.length = 0;
    }
    client.pendingDroppedSnapshots = 0;
    client.forceNextKeyframe = false;
    socket.send(encoded);
    return;
  }

  const serialized = JSON.stringify(effectiveMsg);
  if (hadPending) {
    client.pendingSensoryEvents.length = 0;
  }
  client.pendingDroppedSnapshots = 0;
  client.forceNextKeyframe = false;
  socket.send(serialized);
}

/**
 * Broadcasts a lossy `SNAPSHOT` frame across all room clients with per-client
 * 4-tier adaptive pacing, hard backpressure dropping, sensory event carry-forward,
 * and lazy JSON / stateful `bin_v1` delta serialization.
 *
 * Returns the number of hard-backpressure dropped frames (smoothly paced ticks
 * are intentionally NOT counted as drops).
 */
export function broadcastSnapshotFrames(
  clients: Iterable<RoomClientRecord>,
  message: SnapshotMessage,
  snapshotHighWaterBytes: number,
): number {
  let droppedCount = 0;
  let sharedPlainJson: string | null = null;

  for (const client of clients) {
    const socket = client.socket;
    if (!socket || socket.readyState !== WS_OPEN) {
      continue;
    }

    const bufferedAmount = typeof socket.bufferedAmount === 'number' ? socket.bufferedAmount : 0;

    // Tier 3: hard backpressure drop (>= high-water ceiling)
    if (bufferedAmount >= snapshotHighWaterBytes) {
      droppedCount += 1;
      client.pendingDroppedSnapshots += 1;
      bufferSensoryEvents(client, message.snapshot.events);
      continue;
    }

    // Tiers 0-2 & hidden tab: smooth tick pacing (not counted as packet loss)
    const stride = resolveSnapshotPacingStride(client, bufferedAmount);
    client.pacingCounter += 1;
    if (stride > 1 && !client.forceNextKeyframe && client.pacingCounter % stride !== 0) {
      bufferSensoryEvents(client, message.snapshot.events);
      continue;
    }

    const hadPending = client.pendingSensoryEvents.length > 0;
    const effectiveMsg = hadPending
      ? buildEffectiveSnapshotMessage(message, client.pendingSensoryEvents)
      : message;

    if (client.wireEncoding === 'bin_v1') {
      const encoded = client.deltaEncoder.encode(effectiveMsg, {
        serverDropped: client.pendingDroppedSnapshots,
        forceKeyframe: client.forceNextKeyframe,
      });
      if (hadPending) {
        client.pendingSensoryEvents.length = 0;
      }
      client.pendingDroppedSnapshots = 0;
      client.forceNextKeyframe = false;
      try {
        socket.send(encoded);
      } catch {
        // Disconnect handler cleans up dead socket
      }
      continue;
    }

    let payload: string;
    if (hadPending) {
      payload = JSON.stringify(effectiveMsg);
      client.pendingSensoryEvents.length = 0;
    } else {
      if (sharedPlainJson === null) {
        sharedPlainJson = JSON.stringify(message);
      }
      payload = sharedPlainJson;
    }
    client.pendingDroppedSnapshots = 0;
    client.forceNextKeyframe = false;
    try {
      socket.send(payload);
    } catch {
      // Disconnect handler cleans up dead socket
    }
  }

  return droppedCount;
}
