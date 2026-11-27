import {
  ZONE_DEFAULT_TTL_SEC,
  ZONE_RADIUS_MAX,
  ZONE_RADIUS_MIN,
  ZONE_STRENGTH_MAX,
  ZONE_STRENGTH_MIN,
  ZONE_TTL_MAX_SEC,
  ZONE_TTL_MIN_SEC,
  clamp,
  isFiniteNumber,
  sanitizeHexColor,
  sanitizeText,
} from '@monkeys-law/shared';
import type { ZoneEffect, ZoneVisualKind } from '@monkeys-law/shared';
import { findZoneIndex, getWorldClampBounds } from '../world.js';
import type { CommandApplyContext, CommandOutcome } from './types.js';
import {
  VALID_ZONE_EFFECT_SET,
  VALID_ZONE_VISUAL_KIND_SET,
  defaultZoneColor,
  isNonEmptyString,
  isPlainObject,
  parseVisualMeta,
} from './validation.js';

const ZONE_VISUAL_BOUNDS = {
  validVisualKinds: VALID_ZONE_VISUAL_KIND_SET,
  wMin: 20,
  wMax: 5600,
  hMin: 16,
  hMax: 2400,
} as const;

export function applySpawnZone(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker } = ctx;
  const id = cmd['id'];
  const opts = cmd['opts'];
  if (!isNonEmptyString(id) || id.length > 96 || !isPlainObject(opts)) {
    return 'violation';
  }
  if (
    !isFiniteNumber(opts['x']) ||
    !isFiniteNumber(opts['y']) ||
    !isFiniteNumber(opts['radius']) ||
    typeof opts['effect'] !== 'string' ||
    !VALID_ZONE_EFFECT_SET.has(opts['effect'])
  ) {
    return 'violation';
  }
  if (
    (opts['strength'] !== undefined && !isFiniteNumber(opts['strength'])) ||
    (opts['ttl'] !== undefined && !isFiniteNumber(opts['ttl']))
  ) {
    return 'violation';
  }
  const visualMeta = parseVisualMeta<ZoneVisualKind>(opts, ZONE_VISUAL_BOUNDS);
  if (!visualMeta.ok) {
    return 'violation';
  }

  const existingIdx = findZoneIndex(world, id);
  if (existingIdx !== -1) {
    const existing = world.zones[existingIdx];
    return existing && existing.ownerModId !== modId ? 'violation' : 'benign_drop';
  }

  if (!quotaTracker.canSpawnZone(world, modId)) {
    return 'quota_capped';
  }

  const effect = opts['effect'] as ZoneEffect;
  const tag = typeof opts['tag'] === 'string' ? sanitizeText(opts['tag'], 32) || null : null;
  const zoneBounds = getWorldClampBounds(world);
  world.zones.push({
    id,
    ownerModId: modId,
    x: clamp(opts['x'], zoneBounds.left, zoneBounds.right),
    y: clamp(opts['y'], zoneBounds.top, zoneBounds.bottom),
    radius: clamp(opts['radius'], ZONE_RADIUS_MIN, ZONE_RADIUS_MAX),
    effect,
    strength: clamp(
      (opts['strength'] as number | undefined) ?? 250,
      ZONE_STRENGTH_MIN,
      ZONE_STRENGTH_MAX,
    ),
    color: sanitizeHexColor(opts['color'], defaultZoneColor(effect)) ?? '#94A3B8',
    ttl: clamp(
      (opts['ttl'] as number | undefined) ?? ZONE_DEFAULT_TTL_SEC,
      ZONE_TTL_MIN_SEC,
      ZONE_TTL_MAX_SEC,
    ),
    tag,
    ...visualMeta.fields,
  });
  return 'applied';
}

export function applyDestroyZone(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId } = ctx;
  const zoneId = cmd['zoneId'];
  if (!isNonEmptyString(zoneId)) {
    return 'violation';
  }
  const idx = findZoneIndex(world, zoneId);
  if (idx === -1) {
    const sepIdx = zoneId.indexOf(':z:');
    return sepIdx > 0 && zoneId.slice(0, sepIdx) !== modId ? 'violation' : 'benign_drop';
  }
  const zone = world.zones[idx];
  if (!zone || zone.ownerModId !== modId) {
    return 'violation';
  }
  world.zones.splice(idx, 1);
  return 'applied';
}
