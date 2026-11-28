import { describe, expect, it } from 'vitest';
import {
  ARENA_EVENT_BY_ID,
  ARENA_EVENT_CATALOG,
  ARENA_EVENT_KINDS,
  ArenaEventKindSchema,
  ENTITY_VISUAL_KINDS,
  EntityVisualKindSchema,
  MAX_ACTIVE_ARENA_EVENTS,
  PackedArenaEventSchema,
  VISUAL_PHASES,
  VISUAL_SHAPES,
  VisualPhaseSchema,
  VisualShapeSchema,
  ZONE_VISUAL_KINDS,
  ZoneVisualKindSchema,
  getArenaEventDef,
} from '../index.js';

describe('Semantic Visual Kinds & Arena Random Event Catalog', () => {
  it('defines exact visual shape, phase, entity visual (21), and zone visual (10) enums', () => {
    expect(VISUAL_SHAPES).toEqual(['circle', 'rect', 'beam', 'cone', 'column', 'polygon']);
    expect(VISUAL_PHASES).toEqual(['telegraph', 'active', 'decay']);
    expect(ENTITY_VISUAL_KINDS).toHaveLength(21);
    expect(new Set(ENTITY_VISUAL_KINDS).size).toBe(21);
    expect(ZONE_VISUAL_KINDS).toHaveLength(10);
    expect(new Set(ZONE_VISUAL_KINDS).size).toBe(10);

    for (const s of VISUAL_SHAPES) {
      expect(VisualShapeSchema.safeParse(s).success).toBe(true);
    }
    for (const p of VISUAL_PHASES) {
      expect(VisualPhaseSchema.safeParse(p).success).toBe(true);
    }
    for (const ek of ENTITY_VISUAL_KINDS) {
      expect(EntityVisualKindSchema.safeParse(ek).success).toBe(true);
    }
    for (const zk of ZONE_VISUAL_KINDS) {
      expect(ZoneVisualKindSchema.safeParse(zk).success).toBe(true);
    }
  });

  it('defines all 6 arena events with bilingual copy, art paths, timings, and strict snapshot schema', () => {
    expect(ARENA_EVENT_KINDS).toEqual([
      'meteor_shower',
      'lightning_storm',
      'supply_airlift',
      'hurricane_gale',
      'magma_geyser',
      'overdrive_surge',
    ]);
    expect(MAX_ACTIVE_ARENA_EVENTS).toBe(3);
    expect(ARENA_EVENT_CATALOG).toHaveLength(6);

    for (const def of ARENA_EVENT_CATALOG) {
      expect(ArenaEventKindSchema.safeParse(def.id).success).toBe(true);
      expect(ARENA_EVENT_BY_ID[def.id]).toEqual(def);
      expect(getArenaEventDef(def.id)).toEqual(def);
      expect(def.artPath).toBe(`/art/events/${def.id}.webp`);
      expect(def.name.en.trim().length).toBeGreaterThan(0);
      expect(def.name['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(def.subtitle.en.trim().length).toBeGreaterThan(0);
      expect(def.subtitle['zh-CN'].trim().length).toBeGreaterThan(0);
      expect(def.telegraphSec).toBeGreaterThan(0);
      expect(def.activeSec).toBeGreaterThan(0);
    }

    expect(
      PackedArenaEventSchema.safeParse({
        id: 'evt_1',
        kind: 'hurricane_gale',
        phase: 'active',
        progress: 0.75,
        timeLeftSec: 2.1,
        focusX: 0,
        focusY: -100,
        dirX: -1,
      }).success,
    ).toBe(true);

    // Rejects extra fields and out-of-range progress/dirX
    expect(
      PackedArenaEventSchema.safeParse({
        id: 'evt_bad',
        kind: 'hurricane_gale',
        phase: 'active',
        progress: 1.5,
        timeLeftSec: 2.1,
      }).success,
    ).toBe(false);
    expect(
      PackedArenaEventSchema.safeParse({
        id: 'evt_bad2',
        kind: 'meteor_shower',
        phase: 'telegraph',
        progress: 0.5,
        timeLeftSec: 1.0,
        extra: true,
      }).success,
    ).toBe(false);
  });
});
