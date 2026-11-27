import {
  ENTITY_BOUNCINESS_MAX,
  ENTITY_BOUNCINESS_MIN,
  ENTITY_DEFAULT_TTL_SEC,
  ENTITY_INITIAL_SPEED_MAX,
  ENTITY_RADIUS_MAX,
  ENTITY_RADIUS_MIN,
  ENTITY_TTL_MAX_SEC,
  ENTITY_TTL_MIN_SEC,
  PVE_LOOT_KINDS,
  TERMINAL_SPEED,
  clamp,
  isFiniteNumber,
  sanitizeHexColor,
  sanitizeText,
} from '@monkeys-law/shared';
import type { EntityVisualKind, MapPickupKind, PveLootKind } from '@monkeys-law/shared';
import { createStageItemEntity } from '../maps.js';
import { spawnPveLootEntity } from '../pve/lootAndMounts.js';
import { findEntityIndex, getWorldClampBounds } from '../world.js';
import type { CommandApplyContext, CommandOutcome } from './types.js';
import {
  VALID_ENTITY_VISUAL_KIND_SET,
  VALID_MAP_PICKUP_KIND_SET,
  clampEntityVelocity,
  isNonEmptyString,
  isPlainObject,
  parseVisualMeta,
  sanitizeOptionalEmoji,
} from './validation.js';

const ENTITY_VISUAL_BOUNDS = {
  validVisualKinds: VALID_ENTITY_VISUAL_KIND_SET,
  wMin: 8,
  wMax: 3600,
  hMin: 8,
  hMax: 2400,
} as const;

export function applySpawnEntity(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker } = ctx;
  const id = cmd['id'];
  const opts = cmd['opts'];
  if (!isNonEmptyString(id) || id.length > 96 || !isPlainObject(opts)) {
    return 'violation';
  }
  if (!isNonEmptyString(opts['kind']) || !isFiniteNumber(opts['x']) || !isFiniteNumber(opts['y'])) {
    return 'violation';
  }
  if (
    (opts['vx'] !== undefined && !isFiniteNumber(opts['vx'])) ||
    (opts['vy'] !== undefined && !isFiniteNumber(opts['vy'])) ||
    (opts['radius'] !== undefined && !isFiniteNumber(opts['radius'])) ||
    (opts['bounciness'] !== undefined && !isFiniteNumber(opts['bounciness'])) ||
    (opts['ttl'] !== undefined && !isFiniteNumber(opts['ttl'])) ||
    (opts['solid'] !== undefined && typeof opts['solid'] !== 'boolean')
  ) {
    return 'violation';
  }
  const visualMeta = parseVisualMeta<EntityVisualKind>(opts, ENTITY_VISUAL_BOUNDS);
  if (!visualMeta.ok) {
    return 'violation';
  }

  const existingIdx = findEntityIndex(world, id);
  if (existingIdx !== -1) {
    const existing = world.entities[existingIdx];
    return existing && existing.ownerModId !== modId ? 'violation' : 'benign_drop';
  }

  if (!quotaTracker.canSpawnEntity(world, modId)) {
    return 'quota_capped';
  }

  const emojiCheck = sanitizeOptionalEmoji(opts['emoji']);
  const vel = clampEntityVelocity(
    (opts['vx'] as number | undefined) ?? 0,
    (opts['vy'] as number | undefined) ?? 0,
    ENTITY_INITIAL_SPEED_MAX,
  );
  const kind = sanitizeText(opts['kind'], 32) || 'prop';
  const tag = typeof opts['tag'] === 'string' ? sanitizeText(opts['tag'], 32) || null : null;

  const bounds = getWorldClampBounds(world);
  world.entities.push({
    id,
    ownerModId: modId,
    kind,
    x: clamp(opts['x'], bounds.left, bounds.right),
    y: clamp(opts['y'], bounds.top, bounds.bottom),
    vx: vel.vx,
    vy: vel.vy,
    radius: clamp(
      (opts['radius'] as number | undefined) ?? 18,
      ENTITY_RADIUS_MIN,
      ENTITY_RADIUS_MAX,
    ),
    solid: (opts['solid'] as boolean | undefined) ?? true,
    bounciness: clamp(
      (opts['bounciness'] as number | undefined) ?? 0.8,
      ENTITY_BOUNCINESS_MIN,
      ENTITY_BOUNCINESS_MAX,
    ),
    color: sanitizeHexColor(opts['color'], '#94A3B8') ?? '#94A3B8',
    emoji: emojiCheck.ok ? emojiCheck.value : null,
    ttl: clamp(
      (opts['ttl'] as number | undefined) ?? ENTITY_DEFAULT_TTL_SEC,
      ENTITY_TTL_MIN_SEC,
      ENTITY_TTL_MAX_SEC,
    ),
    tag,
    ...visualMeta.fields,
  });
  return 'applied';
}

export function applySpawnItem(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const id = cmd['id'];
  const kind = cmd['kind'];
  const x = cmd['x'];
  const y = cmd['y'];
  if (
    !isNonEmptyString(id) ||
    id.length > 96 ||
    typeof kind !== 'string' ||
    !VALID_MAP_PICKUP_KIND_SET.has(kind) ||
    !isFiniteNumber(x) ||
    !isFiniteNumber(y)
  ) {
    return 'violation';
  }

  const existingIdx = findEntityIndex(world, id);
  if (existingIdx !== -1) {
    const existing = world.entities[existingIdx];
    return existing && existing.ownerModId !== modId ? 'violation' : 'benign_drop';
  }

  if (!quotaTracker.canSpawnEntity(world, modId)) {
    return 'quota_capped';
  }
  if (!quotaTracker.tryConsumeSpawnItem(modId, matchTick)) {
    return 'rate_limited';
  }

  const itemBounds = getWorldClampBounds(world);
  const item = createStageItemEntity(
    world,
    kind as MapPickupKind,
    clamp(x, itemBounds.left, itemBounds.right),
    clamp(y, itemBounds.top, itemBounds.bottom),
    modId,
    id,
  );
  world.entities.push(item);
  return 'applied';
}

export function applyUpdateEntity(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId } = ctx;
  const entityId = cmd['entityId'];
  const patch = cmd['patch'];
  if (!isNonEmptyString(entityId) || !isPlainObject(patch)) {
    return 'violation';
  }
  const idx = findEntityIndex(world, entityId);
  if (idx === -1) {
    return 'benign_drop';
  }
  const entity = world.entities[idx];
  if (!entity) {
    return 'benign_drop';
  }
  if (entity.ownerModId !== modId) {
    return 'violation';
  }

  if (
    (patch['x'] !== undefined && !isFiniteNumber(patch['x'])) ||
    (patch['y'] !== undefined && !isFiniteNumber(patch['y'])) ||
    (patch['vx'] !== undefined && !isFiniteNumber(patch['vx'])) ||
    (patch['vy'] !== undefined && !isFiniteNumber(patch['vy'])) ||
    (patch['radius'] !== undefined && !isFiniteNumber(patch['radius'])) ||
    (patch['bounciness'] !== undefined && !isFiniteNumber(patch['bounciness'])) ||
    (patch['ttl'] !== undefined && !isFiniteNumber(patch['ttl'])) ||
    (patch['solid'] !== undefined && typeof patch['solid'] !== 'boolean')
  ) {
    return 'violation';
  }
  const visualMeta = parseVisualMeta<EntityVisualKind>(patch, ENTITY_VISUAL_BOUNDS);
  if (!visualMeta.ok) {
    return 'violation';
  }

  const updBounds = getWorldClampBounds(world);
  if (patch['x'] !== undefined) {
    entity.x = clamp(patch['x'] as number, updBounds.left, updBounds.right);
  }
  if (patch['y'] !== undefined) {
    entity.y = clamp(patch['y'] as number, updBounds.top, updBounds.bottom);
  }
  if (patch['vx'] !== undefined || patch['vy'] !== undefined) {
    const nextVx = (patch['vx'] as number | undefined) ?? entity.vx;
    const nextVy = (patch['vy'] as number | undefined) ?? entity.vy;
    const clampedVel = clampEntityVelocity(nextVx, nextVy, TERMINAL_SPEED);
    entity.vx = clampedVel.vx;
    entity.vy = clampedVel.vy;
  }
  if (patch['radius'] !== undefined) {
    entity.radius = clamp(patch['radius'] as number, ENTITY_RADIUS_MIN, ENTITY_RADIUS_MAX);
  }
  if (patch['solid'] !== undefined) {
    entity.solid = patch['solid'] as boolean;
  }
  if (patch['bounciness'] !== undefined) {
    entity.bounciness = clamp(
      patch['bounciness'] as number,
      ENTITY_BOUNCINESS_MIN,
      ENTITY_BOUNCINESS_MAX,
    );
  }
  if (patch['color'] !== undefined) {
    const validColor = sanitizeHexColor(patch['color']);
    if (validColor) {
      entity.color = validColor;
    }
  }
  if (patch['emoji'] !== undefined) {
    const emojiCheck = sanitizeOptionalEmoji(patch['emoji']);
    if (emojiCheck.ok) {
      entity.emoji = emojiCheck.value;
    }
  }
  if (patch['ttl'] !== undefined) {
    entity.ttl = clamp(patch['ttl'] as number, ENTITY_TTL_MIN_SEC, ENTITY_TTL_MAX_SEC);
  }
  if (patch['tag'] !== undefined) {
    entity.tag = typeof patch['tag'] === 'string' ? sanitizeText(patch['tag'], 32) || null : null;
  }

  Object.assign(entity, visualMeta.fields);
  if (visualMeta.clearLabel) {
    delete entity.label;
  }
  if (visualMeta.clearLabelZh) {
    delete entity.labelZh;
  }
  return 'applied';
}

const VALID_PVE_LOOT_KIND_SET: ReadonlySet<string> = new Set(PVE_LOOT_KINDS);

export function applySpawnLoot(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId, quotaTracker, matchTick } = ctx;
  const lootKind = cmd['lootKind'];
  const x = cmd['x'];
  const y = cmd['y'];
  const z = cmd['z'];
  if (
    typeof lootKind !== 'string' ||
    !VALID_PVE_LOOT_KIND_SET.has(lootKind) ||
    !isFiniteNumber(x) ||
    !isFiniteNumber(y) ||
    (z !== undefined && !isFiniteNumber(z))
  ) {
    return 'violation';
  }
  if (!quotaTracker.canSpawnEntity(world, modId)) {
    return 'quota_capped';
  }
  if (!quotaTracker.tryConsumeSpawnItem(modId, matchTick)) {
    return 'rate_limited';
  }
  const ent = spawnPveLootEntity(
    world,
    lootKind as PveLootKind,
    x,
    y,
    (z as number | undefined) ?? 0,
    {
      ownerModId: modId,
    },
  );
  return ent ? 'applied' : 'quota_capped';
}

export function applyDestroyEntity(
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
): CommandOutcome {
  const { world, modId } = ctx;
  const entityId = cmd['entityId'];
  if (!isNonEmptyString(entityId)) {
    return 'violation';
  }
  const idx = findEntityIndex(world, entityId);
  if (idx === -1) {
    const sepIdx = entityId.indexOf(':e:');
    return sepIdx > 0 && entityId.slice(0, sepIdx) !== modId ? 'violation' : 'benign_drop';
  }
  const entity = world.entities[idx];
  if (!entity || entity.ownerModId !== modId) {
    return 'violation';
  }
  world.entities.splice(idx, 1);
  return 'applied';
}
