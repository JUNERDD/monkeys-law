import {
  CALLOUT_COOLDOWN_TICKS,
  CalloutPresetIdSchema,
  SafeEmojiSchema,
  getCalloutPreset,
} from '@monkeys-law/shared';
import type { CalloutPresetId, SafeEmoji, SensoryEvent } from '@monkeys-law/shared';
import { findPlayer, type WorldState } from '../sim/world.js';
import type { EmitCalloutResult } from './agentStateTypes.js';
import { isRoomMember } from './rosterQueries.js';
import type { RoomRosterManager } from './roomRoster.js';

const CALLOUT_BUBBLE_DURATION_MS = 2800;

/**
 * Validates participant identity, enforces deterministic per-actor callout cooldown
 * (`>= 60` ticks = `2.0s` @ 30Hz), and emits a standard bilingual `SpeechBubbleSensoryEvent`.
 */
export function executePresetCallout(
  world: WorldState,
  roster: RoomRosterManager,
  pendingSensoryEvents: SensoryEvent[],
  lastCalloutTickByActor: Map<string, number>,
  actorId: string,
  presetId: CalloutPresetId,
  emoji?: SafeEmoji,
): EmitCalloutResult {
  const player = findPlayer(world, actorId);
  const seat = player === undefined ? roster.getSeat(actorId) : undefined;
  if (player !== undefined) {
    if (player.isBot || !isRoomMember(player)) {
      return { ok: false, reason: 'INVALID_ROLE' };
    }
  } else if (seat !== undefined) {
    if (seat.role !== 'pve_dm') {
      return { ok: false, reason: 'INVALID_ROLE' };
    }
  } else {
    return { ok: false, reason: 'UNKNOWN_PARTICIPANT' };
  }

  if (!CalloutPresetIdSchema.safeParse(presetId).success) {
    return { ok: false, reason: 'INVALID_CALLOUT' };
  }
  if (emoji !== undefined && !SafeEmojiSchema.safeParse(emoji).success) {
    return { ok: false, reason: 'INVALID_CALLOUT' };
  }

  const lastTick = lastCalloutTickByActor.get(actorId);
  if (lastTick !== undefined && world.matchTick - lastTick < CALLOUT_COOLDOWN_TICKS) {
    return { ok: false, reason: 'RATE_LIMITED' };
  }
  lastCalloutTickByActor.set(actorId, world.matchTick);

  const preset = getCalloutPreset(presetId);
  pendingSensoryEvents.push({
    k: 'speech_bubble',
    speakerId: actorId,
    text: preset.en,
    textZh: preset.zhCN,
    tone: preset.tone,
    durationMs: CALLOUT_BUBBLE_DURATION_MS,
  });

  if (emoji !== undefined && player !== undefined && player.lifecycle === 'ALIVE') {
    pendingSensoryEvents.push({
      k: 'fx',
      preset: 'emoji',
      x: player.x,
      y: player.y - player.radius - 12,
      count: 1,
      emoji,
    });
  }

  return { ok: true };
}
