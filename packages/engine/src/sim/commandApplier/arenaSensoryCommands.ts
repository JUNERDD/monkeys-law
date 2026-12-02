import {
  ANNOUNCE_MAX_LEN,
  ARENA_RULE_CLAMPS,
  MOD_RADIUS_FLOOR,
  PARTICLES_COUNT_MAX,
  PARTICLES_COUNT_MIN,
  PULSE_ARENA_SHRINK_MAX,
  PULSE_ARENA_SHRINK_MIN,
  SCREEN_SHAKE_INTENSITY_MAX,
  SCREEN_SHAKE_INTENSITY_MIN,
  SCREEN_SHAKE_MAX_MS,
  SCREEN_SHAKE_MIN_MS,
  clamp,
  isFiniteNumber,
  sanitizeHexColor,
  sanitizeText,
} from '@monkeys-law/shared';
import type { ModAnnounceTone, ModSfxId, ParticlePreset } from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat.js';
import {
  getWorldClampBounds,
  recomputeArenaRules,
  trackModInRegistry,
  type ModArenaRuleEntry,
  type WorldState,
} from '../world.js';
import type { CommandApplyContext, CommandOutcome } from './types.js';
import {
  VALID_ANNOUNCE_TONE_SET,
  VALID_MOD_SFX_SET,
  VALID_PARTICLE_PRESET_SET,
  isPlainObject,
  sanitizeOptionalEmoji,
} from './validation.js';

const NUMERIC_ARENA_RULE_FIELDS = [
  'frictionMult',
  'shrinkRateMult',
  'gravityX',
  'gravityY',
] as const;

/**
 * Syncs `arena.blastZone` proportionally when `pulseArenaShrink` tightens `arena.radius`
 * (keeping `left < right && top < bottom` and preserving main-deck playability).
 */
export function syncBlastZoneFromRadius(world: WorldState): void {
  if (world.arena.suddenDeath || world.arena.collapseBounds !== null) {
    return;
  }
  const base = world.arena.baseBlastZone;
  const pb = world.arena.playableBounds;
  const minLeft = Math.min(-900, pb.left * 0.72);
  const minRight = Math.max(900, pb.right * 0.72);
  const minTop = Math.min(-620, pb.top * 0.78);
  const minBottom = Math.max(580, pb.bottom * 0.82);
  const ratio = clamp(world.arena.radius / Math.max(1, world.arena.baseRadius), 0.72, 1.0);
  world.arena.blastZone = {
    left: Math.min(minLeft, base.left * ratio),
    right: Math.max(minRight, base.right * ratio),
    top: Math.min(minTop, base.top * ratio),
    bottom: Math.max(minBottom, base.bottom * ratio),
  };
}

export function applySetArenaRule(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId } = ctx;
  const patch = cmd['patch'];
  if (!isPlainObject(patch)) {
    return 'violation';
  }

  let fieldCount = 0;
  let invalid = false;
  const nextFields: Partial<ModArenaRuleEntry> = {};

  for (const field of NUMERIC_ARENA_RULE_FIELDS) {
    const raw = patch[field];
    if (raw !== undefined) {
      if (!isFiniteNumber(raw)) {
        invalid = true;
      } else {
        const range = ARENA_RULE_CLAMPS[field].perMod;
        nextFields[field] = clamp(raw, range.min, range.max);
        fieldCount++;
      }
    }
  }
  if (patch['bumpBorder'] !== undefined) {
    if (typeof patch['bumpBorder'] !== 'boolean') {
      invalid = true;
    } else {
      nextFields.bumpBorder = patch['bumpBorder'];
      fieldCount++;
    }
  }
  if (patch['themeTint'] !== undefined) {
    if (patch['themeTint'] === null) {
      nextFields.themeTint = null;
      fieldCount++;
    } else {
      const hex = sanitizeHexColor(patch['themeTint']);
      if (!hex) {
        invalid = true;
      } else {
        nextFields.themeTint = hex;
        fieldCount++;
      }
    }
  }

  if (invalid || fieldCount === 0) {
    return 'violation';
  }

  trackModInRegistry(world.modifiers, modId);
  const existing = world.modifiers.arenaRules.get(modId) ?? { modId };
  world.modifiers.arenaRules.set(modId, { ...existing, ...nextFields, modId });
  recomputeArenaRules(world);
  return 'applied';
}

export function applyPulseArenaShrink(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const deltaRadius = cmd['deltaRadius'];
  if (!isFiniteNumber(deltaRadius)) {
    return 'violation';
  }
  if (world.arena.beltPlane) return 'benign_drop';
  if (!quotaTracker.tryConsumePulseShrink(modId, matchTick)) {
    return 'rate_limited';
  }

  const clampedDelta = clamp(deltaRadius, PULSE_ARENA_SHRINK_MIN, PULSE_ARENA_SHRINK_MAX);
  if (clampedDelta < 0) {
    const requestedShrink = -clampedDelta;
    const remainingBudget = quotaTracker.getRemainingRoundShrinkBudget();
    const maxFloorShrink = Math.max(0, world.arena.radius - MOD_RADIUS_FLOOR);
    const actualShrink = Math.min(requestedShrink, remainingBudget, maxFloorShrink);
    if (actualShrink <= 0) {
      return 'quota_capped';
    }
    world.arena.radius = Math.max(MOD_RADIUS_FLOOR, world.arena.radius - actualShrink);
    quotaTracker.recordRoundShrink(actualShrink);
    syncBlastZoneFromRadius(world);
    return 'applied';
  }
  if (clampedDelta > 0) {
    world.arena.radius = Math.min(world.arena.baseRadius, world.arena.radius + clampedDelta);
    syncBlastZoneFromRadius(world);
    return 'applied';
  }
  return 'benign_drop';
}

export function applyPlaySfx(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const sfxId = cmd['sfxId'];
  const opts = cmd['opts'];
  if (
    typeof sfxId !== 'string' ||
    !VALID_MOD_SFX_SET.has(sfxId) ||
    (opts !== undefined && !isPlainObject(opts))
  ) {
    return 'violation';
  }
  if (
    isPlainObject(opts) &&
    ((opts['x'] !== undefined && !isFiniteNumber(opts['x'])) ||
      (opts['y'] !== undefined && !isFiniteNumber(opts['y'])) ||
      (opts['vol'] !== undefined && !isFiniteNumber(opts['vol'])) ||
      (opts['pitch'] !== undefined && !isFiniteNumber(opts['pitch'])))
  ) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeSfx(modId, matchTick)) {
    return 'rate_limited';
  }

  const sfxBounds = getWorldClampBounds(world);
  world.events.push({
    k: 'sfx',
    id: sfxId as ModSfxId,
    ...(isPlainObject(opts) && isFiniteNumber(opts['x'])
      ? { x: clamp(opts['x'], sfxBounds.left, sfxBounds.right) }
      : {}),
    ...(isPlainObject(opts) && isFiniteNumber(opts['y'])
      ? { y: clamp(opts['y'], sfxBounds.top, sfxBounds.bottom) }
      : {}),
    ...(isPlainObject(opts) && isFiniteNumber(opts['vol'])
      ? { vol: clamp(opts['vol'], 0, 1) }
      : {}),
    ...(isPlainObject(opts) && isFiniteNumber(opts['pitch'])
      ? { pitch: clamp(opts['pitch'], 0.5, 2.0) }
      : {}),
  });
  return 'applied';
}

export function applySpawnParticles(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const x = cmd['x'];
  const y = cmd['y'];
  const preset = cmd['preset'];
  const opts = cmd['opts'];
  if (
    !isFiniteNumber(x) ||
    !isFiniteNumber(y) ||
    typeof preset !== 'string' ||
    !VALID_PARTICLE_PRESET_SET.has(preset) ||
    (opts !== undefined && !isPlainObject(opts))
  ) {
    return 'violation';
  }
  if (isPlainObject(opts) && opts['count'] !== undefined && !isFiniteNumber(opts['count'])) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeParticles(modId, matchTick)) {
    return 'rate_limited';
  }

  const count = Math.round(
    clamp(
      isPlainObject(opts) && isFiniteNumber(opts['count']) ? opts['count'] : 8,
      PARTICLES_COUNT_MIN,
      PARTICLES_COUNT_MAX,
    ),
  );
  const color = isPlainObject(opts) ? sanitizeHexColor(opts['color']) : undefined;
  const emojiCheck = isPlainObject(opts)
    ? sanitizeOptionalEmoji(opts['emoji'])
    : { ok: true, value: null };

  const fxBounds = getWorldClampBounds(world);
  world.events.push({
    k: 'fx',
    preset: preset as ParticlePreset,
    x: clamp(x, fxBounds.left, fxBounds.right),
    y: clamp(y, fxBounds.top, fxBounds.bottom),
    count,
    ...(color !== undefined ? { color } : {}),
    ...(emojiCheck.ok && emojiCheck.value !== null ? { emoji: emojiCheck.value } : {}),
  });
  return 'applied';
}

export function applyScreenShake(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const intensity = cmd['intensity'];
  const durationSec = cmd['durationSec'];
  if (!isFiniteNumber(intensity) || (durationSec !== undefined && !isFiniteNumber(durationSec))) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeScreenShake(modId, matchTick)) {
    return 'rate_limited';
  }

  const clampedIntensity = clamp(intensity, SCREEN_SHAKE_INTENSITY_MIN, SCREEN_SHAKE_INTENSITY_MAX);
  const ms = clamp(
    ((durationSec as number | undefined) ?? 0.25) * 1000,
    SCREEN_SHAKE_MIN_MS,
    SCREEN_SHAKE_MAX_MS,
  );

  pushCoalescedShake(world, clampedIntensity, ms);
  return 'applied';
}

export function applyAnnounce(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const text = cmd['text'];
  const tone = cmd['tone'];
  const textZhRaw = cmd['textZh'];
  if (
    typeof text !== 'string' ||
    (tone !== undefined && (typeof tone !== 'string' || !VALID_ANNOUNCE_TONE_SET.has(tone))) ||
    (textZhRaw !== undefined && typeof textZhRaw !== 'string')
  ) {
    return 'violation';
  }
  const cleanText = sanitizeText(text, ANNOUNCE_MAX_LEN);
  if (cleanText.length === 0) {
    return 'violation';
  }
  if (!quotaTracker.tryConsumeAnnounce(modId, matchTick)) {
    return 'rate_limited';
  }
  const cleanTextZh =
    typeof textZhRaw === 'string' ? sanitizeText(textZhRaw, ANNOUNCE_MAX_LEN) : '';

  world.events.push({
    k: 'announce',
    text: cleanText,
    ...(cleanTextZh.length > 0 ? { textZh: cleanTextZh } : {}),
    tone: (tone as ModAnnounceTone | undefined) ?? 'referee',
  });
  return 'applied';
}
