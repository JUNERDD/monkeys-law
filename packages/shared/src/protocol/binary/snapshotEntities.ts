import { PVE_LOOT_KINDS } from '../../campaign/lootDrops.js';
import {
  ARENA_EVENT_KINDS,
  ENTITY_VISUAL_KINDS,
  VISUAL_PHASES,
  VISUAL_SHAPES,
  ZONE_VISUAL_KINDS,
  type PackedArenaEvent,
  type VisualPhase,
  type VisualShape,
} from '../../events.js';
import {
  MAP_PICKUP_KINDS,
  MAP_PROP_KINDS,
  PLATFORM_KINDS,
  PLATFORM_MATERIALS,
  PLATFORM_STATES,
  PLATFORM_STYLE_TAGS,
  PROP_STATES,
  type PackedPlatform,
  type PackedProp,
} from '../../maps/types.js';
import { ZONE_EFFECTS } from '../../mod-api/worldView.js';
import type { PackedEntity, PackedZone } from '../snapshot.js';
import { bitMask, getEnumIndexMap, optMask, type BinaryReader, type BinaryWriter } from './io.js';

const STYLE_TAG_CUSTOM = 0xff;

interface SharedVisualCarrier<TVisual extends string> {
  visualKind?: TVisual | undefined;
  shape?: VisualShape | undefined;
  w?: number | undefined;
  h?: number | undefined;
  rotation?: number | undefined;
  phase?: VisualPhase | undefined;
  telegraphProgress?: number | undefined;
  dirX?: number | undefined;
  dirY?: number | undefined;
  label?: string | undefined;
  labelZh?: string | undefined;
  tag?: string | null | undefined;
}

function writeVisualMeta<TVisual extends string>(
  w: BinaryWriter,
  s: SharedVisualCarrier<TVisual>,
  visKinds: readonly TVisual[],
): void {
  w.u16(
    optMask(
      s.visualKind,
      s.shape,
      s.w,
      s.h,
      s.rotation,
      s.phase,
      s.telegraphProgress,
      s.dirX,
      s.dirY,
      s.label,
      s.labelZh,
      s.tag,
    ) | (s.tag !== undefined && s.tag !== null ? 4096 : 0),
  );
  if (s.visualKind !== undefined) w.en(s.visualKind, visKinds);
  if (s.shape !== undefined) w.en(s.shape, VISUAL_SHAPES);
  if (s.w !== undefined) w.num(s.w);
  if (s.h !== undefined) w.num(s.h);
  if (s.rotation !== undefined) w.num(s.rotation);
  if (s.phase !== undefined) w.en(s.phase, VISUAL_PHASES);
  if (s.telegraphProgress !== undefined) w.ratio(s.telegraphProgress);
  if (s.dirX !== undefined) w.num(s.dirX);
  if (s.dirY !== undefined) w.num(s.dirY);
  if (s.label !== undefined) w.str(s.label);
  if (s.labelZh !== undefined) w.str(s.labelZh);
  if (s.tag !== undefined && s.tag !== null) w.str(s.tag);
}

function readVisualMeta<TVisual extends string>(
  r: BinaryReader,
  t: SharedVisualCarrier<TVisual>,
  visKinds: readonly TVisual[],
  minW: number,
  maxW: number,
  minH: number,
  maxH: number,
): void {
  const vf = r.u16();
  if (!r.check((vf & 0xe000) === 0 && ((vf & 2048) !== 0 || (vf & 4096) === 0))) return;
  if (vf & 1) t.visualKind = r.en(visKinds);
  if (vf & 2) t.shape = r.en(VISUAL_SHAPES);
  if (vf & 4) t.w = r.numIn(minW, maxW);
  if (vf & 8) t.h = r.numIn(minH, maxH);
  if (vf & 16) t.rotation = r.num();
  if (vf & 32) t.phase = r.en(VISUAL_PHASES);
  if (vf & 64) t.telegraphProgress = r.ratio();
  if (vf & 128) t.dirX = r.numIn(-1, 1);
  if (vf & 256) t.dirY = r.numIn(-1, 1);
  if (vf & 512) t.label = r.str(1, 32);
  if (vf & 1024) t.labelZh = r.str(1, 32);
  if (vf & 2048) t.tag = vf & 4096 ? r.str(0, 32) : null;
}

export function writePackedPlatform(w: BinaryWriter, p: PackedPlatform): void {
  w.str(p.id);
  w.en(p.kind, PLATFORM_KINDS);
  w.en(p.state, PLATFORM_STATES);
  w.u16(
    bitMask(
      p.passThrough,
      p.vx !== 0,
      p.vy !== 0,
      p.conveyorSpeed !== undefined,
      p.tilt !== undefined,
      p.hp !== undefined,
      p.maxHp !== undefined,
      p.destructible !== undefined,
      Boolean(p.destructible),
      p.material !== undefined,
      p.styleTag !== undefined,
    ),
  );
  w.nums(p.x, p.y, p.w, p.h);
  if (p.vx !== 0) w.num(p.vx);
  if (p.vy !== 0) w.num(p.vy);
  if (p.conveyorSpeed !== undefined) w.num(p.conveyorSpeed);
  if (p.tilt !== undefined) w.num(p.tilt);
  if (p.hp !== undefined) w.num(p.hp);
  if (p.maxHp !== undefined) w.num(p.maxHp);
  if (p.material !== undefined) w.en(p.material, PLATFORM_MATERIALS);
  if (p.styleTag !== undefined) {
    const idx = getEnumIndexMap(PLATFORM_STYLE_TAGS).get(p.styleTag);
    if (idx !== undefined) w.u8(idx);
    else {
      w.u8(STYLE_TAG_CUSTOM);
      w.str(p.styleTag);
    }
  }
}

export function readPackedPlatform(r: BinaryReader): PackedPlatform | null {
  const id = r.str(1, 64);
  const kind = r.en(PLATFORM_KINDS);
  const state = r.en(PLATFORM_STATES);
  const f = r.u16();
  if (!r.check((f & 0xf800) === 0 && ((f & 128) !== 0 || (f & 256) === 0))) return null;
  const plat: PackedPlatform = {
    id,
    x: r.num(),
    y: r.num(),
    w: r.numIn(0, Infinity, true),
    h: r.numIn(0, Infinity, true),
    kind,
    passThrough: (f & 1) !== 0,
    vx: f & 2 ? r.num() : 0,
    vy: f & 4 ? r.num() : 0,
    state,
  };
  if (f & 8) plat.conveyorSpeed = r.num();
  if (f & 16) plat.tilt = r.num();
  if (f & 32) plat.hp = r.numIn(0);
  if (f & 64) plat.maxHp = r.numIn(0, Infinity, true);
  if (f & 128) plat.destructible = (f & 256) !== 0;
  if (f & 512) plat.material = r.en(PLATFORM_MATERIALS);
  if (f & 1024) {
    const idx = r.u8();
    if (idx === STYLE_TAG_CUSTOM) plat.styleTag = r.str(1, 32);
    else if (r.check(idx < PLATFORM_STYLE_TAGS.length)) plat.styleTag = PLATFORM_STYLE_TAGS[idx]!;
  }
  return r.failed ? null : plat;
}

export function writePackedProp(w: BinaryWriter, p: PackedProp): void {
  w.str(p.id);
  w.en(p.kind, MAP_PROP_KINDS);
  w.en(p.state, PROP_STATES);
  w.u8(
    bitMask(
      p.vx !== 0,
      p.vy !== 0,
      p.fuseTicks !== undefined,
      p.anchorId !== undefined,
      p.corrupted !== undefined,
      Boolean(p.corrupted),
      p.z !== undefined,
    ),
  );
  w.nums(p.x, p.y, p.w, p.h, p.hp, p.maxHp);
  if (p.vx !== 0) w.num(p.vx);
  if (p.vy !== 0) w.num(p.vy);
  if (p.fuseTicks !== undefined) w.vu(p.fuseTicks);
  if (p.anchorId !== undefined) w.str(p.anchorId);
  if (p.z !== undefined) w.num(p.z);
}

export function readPackedProp(r: BinaryReader): PackedProp | null {
  const id = r.str(1, 64);
  const kind = r.en(MAP_PROP_KINDS);
  const state = r.en(PROP_STATES);
  const f = r.u8();
  if (!r.check((f & 0x80) === 0 && ((f & 16) !== 0 || (f & 32) === 0))) return null;
  const x = r.num();
  const y = r.num();
  const w = r.numIn(0, Infinity, true);
  const h = r.numIn(0, Infinity, true);
  const hp = r.numIn(0);
  const maxHp = r.numIn(0, Infinity, true);
  const prop: PackedProp = {
    id,
    kind,
    x,
    y,
    vx: f & 1 ? r.num() : 0,
    vy: f & 2 ? r.num() : 0,
    w,
    h,
    hp,
    maxHp,
    state,
  };
  if (f & 4) prop.fuseTicks = r.vu();
  if (f & 8) prop.anchorId = r.str(1, 64);
  if (f & 16) prop.corrupted = (f & 32) !== 0;
  if (f & 64) prop.z = r.num();
  return r.failed ? null : prop;
}

export function writePackedEntity(w: BinaryWriter, e: PackedEntity): void {
  w.str(e.id);
  w.str(e.ownerModId);
  w.str(e.kind);
  w.str(e.color);
  w.u16(
    bitMask(
      e.solid,
      e.emoji !== null,
      e.pickupKind !== undefined,
      e.hp !== undefined,
      e.maxHp !== undefined,
      e.static !== undefined,
      Boolean(e.static),
      e.z !== undefined,
      e.lootKind !== undefined,
    ),
  );
  w.nums(e.x, e.y, e.vx, e.vy, e.radius, e.ttl);
  if (e.emoji !== null) w.str(e.emoji);
  if (e.pickupKind !== undefined) w.en(e.pickupKind, MAP_PICKUP_KINDS);
  if (e.hp !== undefined) w.vu(e.hp);
  if (e.maxHp !== undefined) w.vu(e.maxHp);
  if (e.z !== undefined) w.num(e.z);
  if (e.lootKind !== undefined) w.en(e.lootKind, PVE_LOOT_KINDS);
  writeVisualMeta(w, e, ENTITY_VISUAL_KINDS);
}

export function readPackedEntity(r: BinaryReader): PackedEntity | null {
  const id = r.str(1, 96);
  const ownerModId = r.str(1, 64);
  const kind = r.str(1, 32);
  const color = r.str(4, 16);
  const f = r.u16();
  if (!r.check((f & 0xfe00) === 0 && ((f & 32) !== 0 || (f & 64) === 0))) return null;
  const ent: PackedEntity = {
    id,
    ownerModId,
    kind,
    x: r.num(),
    y: r.num(),
    vx: r.num(),
    vy: r.num(),
    radius: r.numIn(0, Infinity, true),
    solid: (f & 1) !== 0,
    color,
    ttl: r.numIn(0),
    emoji: f & 2 ? r.safeEmoji() : null,
  };
  if (f & 4) ent.pickupKind = r.en(MAP_PICKUP_KINDS);
  if (f & 8) ent.hp = r.vu();
  if (f & 16) ent.maxHp = r.vu(1);
  if (f & 32) ent.static = (f & 64) !== 0;
  if (f & 128) ent.z = r.num();
  if (f & 256) ent.lootKind = r.en(PVE_LOOT_KINDS);
  readVisualMeta(r, ent, ENTITY_VISUAL_KINDS, 8, 3600, 8, 2400);
  return r.failed ? null : ent;
}

export function writePackedZone(w: BinaryWriter, z: PackedZone): void {
  w.str(z.id);
  w.str(z.ownerModId);
  w.str(z.color);
  w.en(z.effect, ZONE_EFFECTS);
  w.nums(z.x, z.y, z.radius, z.strength, z.ttl);
  writeVisualMeta(w, z, ZONE_VISUAL_KINDS);
}

export function readPackedZone(r: BinaryReader): PackedZone | null {
  const id = r.str(1, 96);
  const ownerModId = r.str(1, 64);
  const color = r.str(4, 16);
  const effect = r.en(ZONE_EFFECTS);
  const zone: PackedZone = {
    id,
    ownerModId,
    x: r.num(),
    y: r.num(),
    radius: r.numIn(0, Infinity, true),
    effect,
    strength: r.num(),
    color,
    ttl: r.numIn(0),
  };
  readVisualMeta(r, zone, ZONE_VISUAL_KINDS, 20, 5600, 16, 2400);
  return r.failed ? null : zone;
}

export function writeArenaEvent(w: BinaryWriter, e: PackedArenaEvent): void {
  w.str(e.id);
  w.en(e.kind, ARENA_EVENT_KINDS);
  w.en(e.phase, VISUAL_PHASES);
  w.u8(optMask(e.focusX, e.focusY, e.dirX));
  w.ratio(e.progress);
  w.num(e.timeLeftSec);
  if (e.focusX !== undefined) w.num(e.focusX);
  if (e.focusY !== undefined) w.num(e.focusY);
  if (e.dirX !== undefined) w.num(e.dirX);
}

export function readArenaEvent(r: BinaryReader): PackedArenaEvent | null {
  const id = r.str(1, 64);
  const kind = r.en(ARENA_EVENT_KINDS);
  const phase = r.en(VISUAL_PHASES);
  const o = r.mask8(3);
  const e: PackedArenaEvent = { id, kind, phase, progress: r.ratio(), timeLeftSec: r.numIn(0) };
  if (o & 1) e.focusX = r.num();
  if (o & 2) e.focusY = r.num();
  if (o & 4) e.dirX = r.numIn(-1, 1);
  return r.failed ? null : e;
}
