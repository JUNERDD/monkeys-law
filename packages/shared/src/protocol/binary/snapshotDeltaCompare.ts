import type { PackedPlatform, PackedProp } from '../../maps/types.js';
import type { PackedPlayer } from '../snapshot.js';
import type { CachedPlayerStatic } from './snapshotDeltaTypes.js';

// ---------------------------------------------------------------------------
// Equality, Cloning & Baseline Isolation Helpers for `0x93` Delta Codec
// ---------------------------------------------------------------------------

export function clampNonNegSafeInt(value: number | undefined): number {
  if (value === undefined || Number.isNaN(value) || value <= 0) return 0;
  if (value >= Number.MAX_SAFE_INTEGER) return Number.MAX_SAFE_INTEGER;
  return Math.floor(value);
}

export function hasSamePlatformLayout(
  prev: readonly PackedPlatform[],
  next: readonly PackedPlatform[],
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    if (prev[i]!.id !== next[i]!.id) return false;
  }
  return true;
}

export function arePlatformsEqual(a: PackedPlatform, b: PackedPlatform): boolean {
  return (
    a.id === b.id &&
    a.x === b.x &&
    a.y === b.y &&
    a.w === b.w &&
    a.h === b.h &&
    a.kind === b.kind &&
    a.passThrough === b.passThrough &&
    a.vx === b.vx &&
    a.vy === b.vy &&
    a.state === b.state &&
    a.conveyorSpeed === b.conveyorSpeed &&
    a.tilt === b.tilt &&
    a.hp === b.hp &&
    a.maxHp === b.maxHp &&
    a.destructible === b.destructible &&
    a.material === b.material &&
    a.styleTag === b.styleTag
  );
}

export function clonePlatform(p: PackedPlatform): PackedPlatform {
  return { ...p };
}

export function hasSamePropLayout(
  prev: readonly PackedProp[],
  next: readonly PackedProp[],
): boolean {
  if (prev.length !== next.length) return false;
  for (let i = 0; i < prev.length; i++) {
    if (prev[i]!.id !== next[i]!.id) return false;
  }
  return true;
}

export function arePropsEqual(a: PackedProp, b: PackedProp): boolean {
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.x === b.x &&
    a.y === b.y &&
    a.vx === b.vx &&
    a.vy === b.vy &&
    a.w === b.w &&
    a.h === b.h &&
    a.hp === b.hp &&
    a.maxHp === b.maxHp &&
    a.state === b.state &&
    a.fuseTicks === b.fuseTicks &&
    a.anchorId === b.anchorId &&
    a.corrupted === b.corrupted &&
    a.z === b.z
  );
}

export function cloneProp(p: PackedProp): PackedProp {
  return { ...p };
}

export function extractPlayerStatic(p: PackedPlayer): CachedPlayerStatic {
  return {
    id: p.id,
    name: p.name,
    color: p.color,
    fighterId: p.fighterId,
    isBot: p.isBot,
    isHost: p.isHost,
    team: p.team,
    role: p.role,
    enemyKind: p.enemyKind,
    pveWeaponId: p.pveWeaponId,
    companionId: p.companionId,
  };
}

export function arePlayerStaticEqual(cached: CachedPlayerStatic, p: PackedPlayer): boolean {
  return (
    cached.id === p.id &&
    cached.name === p.name &&
    cached.color === p.color &&
    cached.fighterId === p.fighterId &&
    cached.isBot === p.isBot &&
    cached.isHost === p.isHost &&
    cached.team === p.team &&
    cached.role === p.role &&
    cached.enemyKind === p.enemyKind &&
    cached.pveWeaponId === p.pveWeaponId &&
    cached.companionId === p.companionId
  );
}

/** Pure-ES2023 deep clone for JSON-serializable payloads (e.g. `PackedPveState`). */
export function cloneJsonValue<T>(val: T): T {
  if (val === null || typeof val !== 'object') return val;
  if (Array.isArray(val)) return val.map((item) => cloneJsonValue(item)) as unknown as T;
  const out: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(val as Record<string, unknown>)) {
    if (entry !== undefined) out[key] = cloneJsonValue(entry);
  }
  return out as T;
}
