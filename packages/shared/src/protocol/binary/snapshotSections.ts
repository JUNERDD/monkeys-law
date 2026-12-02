import { COMBATANT_ROLES, ENEMY_ARCHETYPE_IDS } from '../../campaign/types.js';
import * as C from '../../constants/modLimits.js';
import { ARENA_EVENT_KINDS } from '../../events.js';
import { FIGHTER_IDS } from '../../fighters.js';
import { MAP_IDS, type BlastZone } from '../../maps/types.js';
import { ANNOUNCER_VOICE_IDS, SFX_IDS } from '../../sensory/audioCatalog.js';
import * as Sens from '../../sensory/events.js';
import type { PackedArena } from '../snapshot.js';
import * as IO from './io.js';

const writeBZ = (w: IO.BinaryWriter, b: BlastZone): void =>
  w.nums(b.left, b.right, b.top, b.bottom);

const readBZ = (r: IO.BinaryReader): BlastZone => {
  const b = { left: r.num(), right: r.num(), top: r.num(), bottom: r.num() };
  r.check(b.left < b.right && b.top < b.bottom);
  return b;
};

const ARENA_HEADER_RESERVED_MASK = 0xfc00;

/** Writes all `PackedArena` fields except `platforms` and `props`. */
export function writeArenaHeader(w: IO.BinaryWriter, a: PackedArena): void {
  w.en(a.mapId, MAP_IDS);
  w.u16(
    IO.bitMask(
      a.suddenDeath,
      a.shrinkWarning,
      a.bumpBorder,
      a.lavaY !== null,
      a.themeTint !== null,
      Boolean(a.playableBounds),
      Boolean(a.worldBounds),
      Boolean(a.beltPlane),
      Boolean(a.collapseBounds),
      a.collapseProgress !== undefined,
    ),
  );
  writeBZ(w, a.blastZone);
  if (a.playableBounds) writeBZ(w, a.playableBounds);
  if (a.worldBounds) writeBZ(w, a.worldBounds);
  if (a.beltPlane) {
    w.u8(a.beltPlane.biomeTheme !== undefined ? 1 : 0);
    w.nums(a.beltPlane.minZ, a.beltPlane.maxZ, a.beltPlane.groundY);
    if (a.beltPlane.biomeTheme !== undefined) w.str(a.beltPlane.biomeTheme);
  }
  if (a.lavaY !== null) w.num(a.lavaY);
  w.nums(a.radius, a.baseRadius, a.minRadius, a.gravityX, a.gravityY, a.frictionMult);
  if (a.themeTint !== null) w.str(a.themeTint);
  if (a.collapseBounds) writeBZ(w, a.collapseBounds);
  if (a.collapseProgress !== undefined) w.ratio(a.collapseProgress);
}

/** Reads all `PackedArena` header fields with empty `platforms` and `props`. */
export function readArenaHeader(r: IO.BinaryReader): PackedArena | null {
  const mapId = r.en(MAP_IDS);
  const f = r.u16();
  if (!r.check((f & ARENA_HEADER_RESERVED_MASK) === 0)) return null;
  const blastZone = readBZ(r);
  const playableBounds = f & 32 ? readBZ(r) : undefined;
  const worldBounds = f & 64 ? readBZ(r) : undefined;
  let beltPlane: PackedArena['beltPlane'];
  if (f & 128) {
    const bpF = r.u8(0, 1);
    beltPlane = { minZ: r.num(), maxZ: r.num(), groundY: r.num() };
    r.check(beltPlane.minZ < beltPlane.maxZ);
    if (bpF === 1) beltPlane.biomeTheme = r.str(1, 32);
  }
  const lavaY = f & 8 ? r.num() : null;
  const arena: PackedArena = {
    mapId,
    blastZone,
    platforms: [],
    props: [],
    lavaY,
    suddenDeath: (f & 1) !== 0,
    radius: r.numIn(0, Infinity, true),
    baseRadius: r.numIn(0, Infinity, true),
    minRadius: r.numIn(0, Infinity, true),
    shrinkWarning: (f & 2) !== 0,
    bumpBorder: (f & 4) !== 0,
    gravityX: r.num(),
    gravityY: r.num(),
    frictionMult: r.numIn(0, Infinity, true),
    themeTint: f & 16 ? r.str(4, 16) : null,
  };
  if (playableBounds) arena.playableBounds = playableBounds;
  if (worldBounds) arena.worldBounds = worldBounds;
  if (beltPlane) arena.beltPlane = beltPlane;
  if (f & 256) arena.collapseBounds = readBZ(r);
  if (f & 512) arena.collapseProgress = r.ratio();
  return r.failed ? null : arena;
}

export function writeSensoryEvent(w: IO.BinaryWriter, e: Sens.SensoryEvent): void {
  if (e.k === 'sfx') {
    w.u8(0);
    w.en(e.id, SFX_IDS);
    w.u8(IO.optMask(e.x, e.y, e.vol, e.pitch));
    if (e.x !== undefined) w.num(e.x);
    if (e.y !== undefined) w.num(e.y);
    if (e.vol !== undefined) w.ratio(e.vol);
    if (e.pitch !== undefined) w.num(e.pitch);
  } else if (e.k === 'voice') {
    w.u8(1);
    w.en(e.id, ANNOUNCER_VOICE_IDS);
    w.u8(e.vol !== undefined ? 1 : 0);
    if (e.vol !== undefined) w.ratio(e.vol);
  } else if (e.k === 'fx') {
    w.u8(2);
    w.en(e.preset, Sens.PARTICLE_PRESETS);
    w.u8(IO.optMask(e.color, e.count, e.emoji));
    w.nums(e.x, e.y);
    if (e.color !== undefined) w.str(e.color);
    if (e.count !== undefined) w.u8(e.count);
    if (e.emoji !== undefined) w.str(e.emoji);
  } else if (e.k === 'shake') {
    w.u8(3);
    w.nums(e.intensity, e.ms);
  } else if (e.k === 'hitstop') {
    w.u8(4);
    w.num(e.ms);
  } else if (e.k === 'announce') {
    w.u8(5);
    w.en(e.tone, Sens.ENGINE_ANNOUNCE_TONES);
    w.u8(IO.optMask(e.textZh, e.icon, e.ms, e.voiceId, e.eventKind));
    w.str(e.text);
    if (e.textZh !== undefined) w.str(e.textZh);
    if (e.icon !== undefined) w.str(e.icon);
    if (e.ms !== undefined) w.num(e.ms);
    if (e.voiceId !== undefined) w.en(e.voiceId, ANNOUNCER_VOICE_IDS);
    if (e.eventKind !== undefined) w.en(e.eventKind, ARENA_EVENT_KINDS);
  } else if (e.k === 'float') {
    w.u8(6);
    w.u8(IO.optMask(e.textZh, e.color));
    w.str(e.text);
    if (e.textZh !== undefined) w.str(e.textZh);
    w.nums(e.x, e.y);
    if (e.color !== undefined) w.str(e.color);
  } else if (e.k === 'ko_burst') {
    w.u8(7);
    w.en(e.role, COMBATANT_ROLES);
    w.en(e.deathStyle, Sens.KO_BURST_DEATH_STYLES);
    w.u8(IO.optMask(e.fighterId, e.enemyKind));
    w.nums(e.x, e.y, e.vx, e.vy, e.radius);
    w.str(e.color);
    if (e.fighterId !== undefined) w.en(e.fighterId, FIGHTER_IDS);
    if (e.enemyKind !== undefined) w.en(e.enemyKind, ENEMY_ARCHETYPE_IDS);
  } else {
    w.u8(8);
    w.en(e.tone, Sens.SPEECH_BUBBLE_TONES);
    w.str(e.speakerId);
    w.str(e.text);
    w.str(e.textZh);
    w.num(e.durationMs);
  }
}

function readSensoryBody(r: IO.BinaryReader): Sens.SensoryEvent | null {
  const tag = r.u8();
  if (tag === 0) {
    const id = r.en(SFX_IDS);
    const o = r.mask8(4);
    const ev: Sens.SfxSensoryEvent = { k: 'sfx', id };
    if (o & 1) ev.x = r.num();
    if (o & 2) ev.y = r.num();
    if (o & 4) ev.vol = r.ratio();
    if (o & 8) ev.pitch = r.numIn(0.5, 2.0);
    return ev;
  }
  if (tag === 1) {
    const id = r.en(ANNOUNCER_VOICE_IDS);
    return r.u8(0, 1) === 1 ? { k: 'voice', id, vol: r.ratio() } : { k: 'voice', id };
  }
  if (tag === 2) {
    const preset = r.en(Sens.PARTICLE_PRESETS);
    const o = r.mask8(3);
    const ev: Sens.FxSensoryEvent = { k: 'fx', preset, x: r.num(), y: r.num() };
    if (o & 1) ev.color = r.str(0, 16);
    if (o & 2) ev.count = r.u8(C.PARTICLES_COUNT_MIN, C.PARTICLES_COUNT_MAX);
    if (o & 4) ev.emoji = r.str(0, 32);
    return ev;
  }
  if (tag === 3) {
    const intensity = r.numIn(C.SCREEN_SHAKE_INTENSITY_MIN, C.SCREEN_SHAKE_INTENSITY_MAX);
    return { k: 'shake', intensity, ms: r.numIn(C.SCREEN_SHAKE_MIN_MS, C.SCREEN_SHAKE_MAX_MS) };
  }
  if (tag === 4) return { k: 'hitstop', ms: r.numIn(C.HITSTOP_MIN_MS, C.HITSTOP_MAX_MS) };
  if (tag === 5) {
    const tone = r.en(Sens.ENGINE_ANNOUNCE_TONES);
    const o = r.mask8(5);
    const ev: Sens.AnnounceSensoryEvent = {
      k: 'announce',
      text: r.str(1, C.ANNOUNCE_MAX_LEN),
      tone,
    };
    if (o & 1) ev.textZh = r.str(1, C.ANNOUNCE_MAX_LEN);
    if (o & 2) ev.icon = r.str(0, 32);
    if (o & 4) ev.ms = r.numIn(0, 10000, true);
    if (o & 8) ev.voiceId = r.en(ANNOUNCER_VOICE_IDS);
    if (o & 16) ev.eventKind = r.en(ARENA_EVENT_KINDS);
    return ev;
  }
  if (tag === 6) {
    const o = r.mask8(2);
    const text = r.str(1, 40);
    const textZh = o & 1 ? r.str(1, 40) : undefined;
    const ev: Sens.FloatTextSensoryEvent = { k: 'float', text, x: r.num(), y: r.num() };
    if (textZh !== undefined) ev.textZh = textZh;
    if (o & 2) ev.color = r.str(0, 16);
    return ev;
  }
  if (tag === 7) {
    const role = r.en(COMBATANT_ROLES);
    const deathStyle = r.en(Sens.KO_BURST_DEATH_STYLES);
    const o = r.mask8(2);
    const ev: Sens.KoBurstSensoryEvent = {
      k: 'ko_burst',
      x: r.num(),
      y: r.num(),
      vx: r.num(),
      vy: r.num(),
      radius: r.numIn(0, Infinity, true),
      color: r.str(4, 16),
      role,
      deathStyle,
    };
    if (o & 1) ev.fighterId = r.en(FIGHTER_IDS);
    if (o & 2) ev.enemyKind = r.en(ENEMY_ARCHETYPE_IDS);
    return ev;
  }
  if (tag === 8) {
    const tone = r.en(Sens.SPEECH_BUBBLE_TONES);
    const speakerId = r.str(1, 64);
    const text = r.str(1, 160);
    const textZh = r.str(1, 160);
    return {
      k: 'speech_bubble',
      speakerId,
      text,
      textZh,
      tone,
      durationMs: r.numIn(0, 10000, true),
    };
  }
  return (r.fail(), null);
}

export function readSensoryEvent(r: IO.BinaryReader): Sens.SensoryEvent | null {
  const ev = readSensoryBody(r);
  return r.failed ? null : ev;
}
