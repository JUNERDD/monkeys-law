import {
  ARMOR_MAX_CAP_HP,
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  SNAPSHOT_QUANT_SCALE,
  clamp,
  quantize,
} from '@monkeys-law/shared';
import type {
  BlastZone,
  PackedPlatform,
  PackedProp,
  WorldPlatformView,
  WorldPropView,
} from '@monkeys-law/shared';
import type { PlatformState, PropState } from '../world.js';

export {
  RATIO_QUANT_SCALE,
  packSnapshotEntities,
  packSnapshotZones,
  packWorldEntities,
  packWorldZones,
} from './entityZonePackers.js';

export const TILT_QUANT_SCALE = 1000;

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const packedPlatformCache = new WeakMap<PlatformState, PackedPlatform>();
const packedPropCache = new WeakMap<PropState, PackedProp & WorldPropView>();

export function quantizeBlastZone(zone: BlastZone): BlastZone {
  const left = quantize(zone.left, SNAPSHOT_QUANT_SCALE);
  const right = Math.max(left + 1, quantize(zone.right, SNAPSHOT_QUANT_SCALE));
  const top = quantize(zone.top, SNAPSHOT_QUANT_SCALE);
  const bottom = Math.max(top + 1, quantize(zone.bottom, SNAPSHOT_QUANT_SCALE));
  return { left, right, top, bottom };
}

export function quantizeArmorHp(armorHp: number, armorBroken: boolean): number {
  if (armorBroken || !(armorHp > 0)) return 0;
  return Math.max(0.1, clamp(quantize(armorHp, SNAPSHOT_QUANT_SCALE), 0, ARMOR_MAX_CAP_HP));
}

export function packWorldPlatforms(platforms: readonly PlatformState[]): WorldPlatformView[] {
  const count = Math.min(platforms.length, MAX_STAGE_PLATFORMS);
  const result: WorldPlatformView[] = [];
  for (let i = 0; i < count; i++) {
    const plat = platforms[i];
    if (!plat) {
      continue;
    }
    const packed: Mutable<WorldPlatformView> = {
      id: plat.id,
      x: quantize(plat.x, SNAPSHOT_QUANT_SCALE),
      y: quantize(plat.y, SNAPSHOT_QUANT_SCALE),
      w: Math.max(0.1, quantize(plat.w, SNAPSHOT_QUANT_SCALE)),
      h: Math.max(0.1, quantize(plat.h, SNAPSHOT_QUANT_SCALE)),
      kind: plat.kind,
      passThrough: plat.passThrough,
      state: plat.state,
      moving: plat.kind === 'moving' || Math.hypot(plat.vx, plat.vy) > 0.1,
    };
    if (plat.destructible !== undefined) packed.destructible = plat.destructible;
    if (plat.hp !== undefined) packed.hp = Math.max(0, quantize(plat.hp, SNAPSHOT_QUANT_SCALE));
    if (plat.maxHp !== undefined) {
      packed.maxHp = Math.max(0.1, quantize(plat.maxHp, SNAPSHOT_QUANT_SCALE));
    }
    if (plat.material !== undefined) packed.material = plat.material;
    result.push(packed);
  }
  return result;
}

export function packSnapshotPlatforms(platforms: readonly PlatformState[]): PackedPlatform[] {
  const count = Math.min(platforms.length, MAX_STAGE_PLATFORMS);
  const result: PackedPlatform[] = [];
  for (let i = 0; i < count; i++) {
    const plat = platforms[i];
    if (!plat) {
      continue;
    }
    const qx = quantize(plat.x, SNAPSHOT_QUANT_SCALE);
    const qy = quantize(plat.y, SNAPSHOT_QUANT_SCALE);
    const qw = Math.max(0.1, quantize(plat.w, SNAPSHOT_QUANT_SCALE));
    const qh = Math.max(0.1, quantize(plat.h, SNAPSHOT_QUANT_SCALE));
    const qvx = quantize(plat.vx, SNAPSHOT_QUANT_SCALE);
    const qvy = quantize(plat.vy, SNAPSHOT_QUANT_SCALE);
    const qhp =
      plat.hp !== undefined ? Math.max(0, quantize(plat.hp, SNAPSHOT_QUANT_SCALE)) : undefined;
    const qmaxHp =
      plat.maxHp !== undefined
        ? Math.max(0.1, quantize(plat.maxHp, SNAPSHOT_QUANT_SCALE))
        : undefined;
    const qconv =
      plat.conveyorSpeed !== undefined
        ? quantize(plat.conveyorSpeed, SNAPSHOT_QUANT_SCALE)
        : undefined;
    const qtilt = plat.tilt !== undefined ? quantize(plat.tilt, TILT_QUANT_SCALE) : undefined;

    const cached = packedPlatformCache.get(plat);
    if (
      cached &&
      cached.id === plat.id &&
      cached.x === qx &&
      cached.y === qy &&
      cached.w === qw &&
      cached.h === qh &&
      cached.vx === qvx &&
      cached.vy === qvy &&
      cached.kind === plat.kind &&
      cached.passThrough === plat.passThrough &&
      cached.state === plat.state &&
      cached.destructible === plat.destructible &&
      cached.hp === qhp &&
      cached.maxHp === qmaxHp &&
      cached.material === plat.material &&
      cached.conveyorSpeed === qconv &&
      cached.tilt === qtilt &&
      cached.styleTag === plat.styleTag
    ) {
      result.push(cached);
      continue;
    }

    const packed: PackedPlatform = {
      id: plat.id,
      x: qx,
      y: qy,
      w: qw,
      h: qh,
      kind: plat.kind,
      passThrough: plat.passThrough,
      state: plat.state,
      vx: qvx,
      vy: qvy,
    };
    if (plat.destructible !== undefined) packed.destructible = plat.destructible;
    if (qhp !== undefined) packed.hp = qhp;
    if (qmaxHp !== undefined) packed.maxHp = qmaxHp;
    if (plat.material !== undefined) packed.material = plat.material;
    if (qconv !== undefined) packed.conveyorSpeed = qconv;
    if (qtilt !== undefined) packed.tilt = qtilt;
    if (plat.styleTag !== undefined) packed.styleTag = plat.styleTag;
    packedPlatformCache.set(plat, packed);
    result.push(packed);
  }
  return result;
}

/**
 * Shared quantized prop packing used identically by both `WorldView` and `ServerSnapshot`.
 */
export function packProps(
  props: readonly PropState[],
  includeZ = true,
): Array<PackedProp & WorldPropView> {
  const count = Math.min(props.length, MAX_STAGE_PROPS);
  const result: Array<PackedProp & WorldPropView> = [];
  for (let i = 0; i < count; i++) {
    const prop = props[i];
    if (!prop) {
      continue;
    }
    const qx = quantize(prop.x, SNAPSHOT_QUANT_SCALE);
    const qy = quantize(prop.y, SNAPSHOT_QUANT_SCALE);
    const qvx = quantize(prop.vx, SNAPSHOT_QUANT_SCALE);
    const qvy = quantize(prop.vy, SNAPSHOT_QUANT_SCALE);
    const qw = Math.max(0.1, quantize(prop.w, SNAPSHOT_QUANT_SCALE));
    const qh = Math.max(0.1, quantize(prop.h, SNAPSHOT_QUANT_SCALE));
    const qhp = Math.max(0, quantize(prop.hp, SNAPSHOT_QUANT_SCALE));
    const qmaxHp = Math.max(0.1, quantize(prop.maxHp, SNAPSHOT_QUANT_SCALE));
    const fuseTicks =
      prop.state === 'ignited' || prop.fuseTicks > 0
        ? Math.max(0, Math.trunc(prop.fuseTicks))
        : undefined;
    const anchorId = prop.anchorId !== null ? prop.anchorId : undefined;
    const corrupted = prop.corrupted ? true : undefined;
    const qz =
      includeZ && prop.z !== undefined ? quantize(prop.z, SNAPSHOT_QUANT_SCALE) : undefined;

    const cached = packedPropCache.get(prop);
    if (
      cached &&
      cached.id === prop.id &&
      cached.kind === prop.kind &&
      cached.x === qx &&
      cached.y === qy &&
      cached.vx === qvx &&
      cached.vy === qvy &&
      cached.w === qw &&
      cached.h === qh &&
      cached.hp === qhp &&
      cached.maxHp === qmaxHp &&
      cached.state === prop.state &&
      cached.fuseTicks === fuseTicks &&
      cached.anchorId === anchorId &&
      cached.corrupted === corrupted &&
      cached.z === qz
    ) {
      result.push(cached);
      continue;
    }

    const packed: Mutable<PackedProp & WorldPropView> = {
      id: prop.id,
      kind: prop.kind,
      x: qx,
      y: qy,
      vx: qvx,
      vy: qvy,
      w: qw,
      h: qh,
      hp: qhp,
      maxHp: qmaxHp,
      state: prop.state,
    };
    if (fuseTicks !== undefined) packed.fuseTicks = fuseTicks;
    if (anchorId !== undefined) packed.anchorId = anchorId;
    if (corrupted !== undefined) packed.corrupted = corrupted;
    if (qz !== undefined) packed.z = qz;
    packedPropCache.set(prop, packed);
    result.push(packed);
  }
  return result;
}
