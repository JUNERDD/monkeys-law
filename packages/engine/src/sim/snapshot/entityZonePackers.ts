import { SNAPSHOT_QUANT_SCALE, clamp, quantize } from '@monkeys-law/shared';
import type { PackedEntity, PackedZone, WorldEntityView, WorldZoneView } from '@monkeys-law/shared';
import type { EntityState, ZoneState } from '../world.js';

export const RATIO_QUANT_SCALE = 100;

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

interface VisualMetaFields<TVisualKind> {
  visualKind?: TVisualKind;
  shape?: EntityState['shape'];
  w?: number;
  h?: number;
  rotation?: number;
  phase?: EntityState['phase'];
  telegraphProgress?: number;
  dirX?: number;
  dirY?: number;
  label?: string;
  labelZh?: string;
}

function assignVisualMeta<TVisualKind>(
  target: VisualMetaFields<TVisualKind>,
  item: Pick<
    EntityState | ZoneState,
    | 'shape'
    | 'w'
    | 'h'
    | 'rotation'
    | 'phase'
    | 'telegraphProgress'
    | 'dirX'
    | 'dirY'
    | 'label'
    | 'labelZh'
  > & { readonly visualKind?: TVisualKind | undefined },
  minW: number,
  maxW: number,
  minH: number,
  maxH: number,
): void {
  if (item.visualKind !== undefined) target.visualKind = item.visualKind;
  if (item.shape !== undefined) target.shape = item.shape;
  if (item.w !== undefined) target.w = clamp(quantize(item.w, SNAPSHOT_QUANT_SCALE), minW, maxW);
  if (item.h !== undefined) target.h = clamp(quantize(item.h, SNAPSHOT_QUANT_SCALE), minH, maxH);
  if (item.rotation !== undefined) target.rotation = quantize(item.rotation, RATIO_QUANT_SCALE);
  if (item.phase !== undefined) target.phase = item.phase;
  if (item.telegraphProgress !== undefined) {
    target.telegraphProgress = clamp(quantize(item.telegraphProgress, RATIO_QUANT_SCALE), 0, 1);
  }
  if (item.dirX !== undefined) {
    target.dirX = clamp(quantize(item.dirX, RATIO_QUANT_SCALE), -1, 1);
  }
  if (item.dirY !== undefined) {
    target.dirY = clamp(quantize(item.dirY, RATIO_QUANT_SCALE), -1, 1);
  }
  if (item.label !== undefined && item.label.length > 0) target.label = item.label.slice(0, 32);
  if (item.labelZh !== undefined && item.labelZh.length > 0) {
    target.labelZh = item.labelZh.slice(0, 32);
  }
}

export function packWorldEntities(
  entities: readonly EntityState[],
  includeZ = true,
): WorldEntityView[] {
  const result: WorldEntityView[] = [];
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e) {
      continue;
    }
    const packed: Mutable<WorldEntityView> = {
      id: e.id,
      ownerModId: e.ownerModId,
      kind: e.kind,
      x: quantize(e.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(e.y, SNAPSHOT_QUANT_SCALE),
      vx: quantize(e.vx, SNAPSHOT_QUANT_SCALE),
      vy: quantize(e.vy, SNAPSHOT_QUANT_SCALE),
      solid: e.solid,
      color: e.color,
      emoji: e.emoji,
      radius: quantize(e.radius, SNAPSHOT_QUANT_SCALE),
      bounciness: quantize(e.bounciness, RATIO_QUANT_SCALE),
      ttl: quantize(Math.max(0, e.ttl), SNAPSHOT_QUANT_SCALE),
      tag: e.tag,
    };
    if (e.pickupKind !== undefined) packed.pickupKind = e.pickupKind;
    if (e.hp !== undefined) packed.hp = Math.max(0, Math.trunc(e.hp));
    if (e.maxHp !== undefined) packed.maxHp = Math.max(1, Math.trunc(e.maxHp));
    if (includeZ && e.z !== undefined) packed.z = quantize(e.z, SNAPSHOT_QUANT_SCALE);
    assignVisualMeta(packed, e, 8, 3600, 8, 2400);
    result.push(packed);
  }
  return result;
}

export function packSnapshotEntities(
  entities: readonly EntityState[],
  includeZ = true,
): PackedEntity[] {
  const result: PackedEntity[] = [];
  for (let i = 0; i < entities.length; i++) {
    const e = entities[i];
    if (!e) {
      continue;
    }
    const packed: PackedEntity = {
      id: e.id,
      ownerModId: e.ownerModId,
      kind: e.kind,
      x: quantize(e.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(e.y, SNAPSHOT_QUANT_SCALE),
      vx: quantize(e.vx, SNAPSHOT_QUANT_SCALE),
      vy: quantize(e.vy, SNAPSHOT_QUANT_SCALE),
      solid: e.solid,
      color: e.color,
      emoji: e.emoji,
      radius: Math.max(0.1, quantize(e.radius, SNAPSHOT_QUANT_SCALE)),
      ttl: Math.max(0, quantize(e.ttl, SNAPSHOT_QUANT_SCALE)),
      tag: e.tag !== null ? e.tag.slice(0, 32) : null,
    };
    if (e.pickupKind !== undefined) packed.pickupKind = e.pickupKind;
    if (e.hp !== undefined) packed.hp = Math.max(0, Math.trunc(e.hp));
    if (e.maxHp !== undefined) packed.maxHp = Math.max(1, Math.trunc(e.maxHp));
    if (e.static !== undefined) packed.static = e.static;
    if (includeZ && e.z !== undefined) packed.z = quantize(e.z, SNAPSHOT_QUANT_SCALE);
    if (e.lootKind !== undefined) packed.lootKind = e.lootKind;
    assignVisualMeta(packed, e, 8, 3600, 8, 2400);
    result.push(packed);
  }
  return result;
}

export function packWorldZones(zones: readonly ZoneState[]): WorldZoneView[] {
  const result: WorldZoneView[] = [];
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z) {
      continue;
    }
    const packed: Mutable<WorldZoneView> = {
      id: z.id,
      ownerModId: z.ownerModId,
      x: quantize(z.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(z.y, SNAPSHOT_QUANT_SCALE),
      effect: z.effect,
      strength: quantize(z.strength, SNAPSHOT_QUANT_SCALE),
      color: z.color,
      radius: quantize(z.radius, SNAPSHOT_QUANT_SCALE),
      ttl: quantize(Math.max(0, z.ttl), SNAPSHOT_QUANT_SCALE),
      tag: z.tag,
    };
    assignVisualMeta(packed, z, 20, 5600, 16, 2400);
    result.push(packed);
  }
  return result;
}

export function packSnapshotZones(zones: readonly ZoneState[]): PackedZone[] {
  const result: PackedZone[] = [];
  for (let i = 0; i < zones.length; i++) {
    const z = zones[i];
    if (!z) {
      continue;
    }
    const packed: PackedZone = {
      id: z.id,
      ownerModId: z.ownerModId,
      x: quantize(z.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(z.y, SNAPSHOT_QUANT_SCALE),
      effect: z.effect,
      strength: quantize(z.strength, SNAPSHOT_QUANT_SCALE),
      color: z.color,
      radius: Math.max(0.1, quantize(z.radius, SNAPSHOT_QUANT_SCALE)),
      ttl: Math.max(0, quantize(z.ttl, SNAPSHOT_QUANT_SCALE)),
      tag: z.tag !== null ? z.tag.slice(0, 32) : null,
    };
    assignVisualMeta(packed, z, 20, 5600, 16, 2400);
    result.push(packed);
  }
  return result;
}
