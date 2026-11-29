import {
  OVERDRIVE_BEACON_LIFT,
  MAGMA_GEYSER_GEOMETRY,
  MAX_ENTITIES_PER_ROOM,
  MAX_ZONES_PER_ROOM,
  clamp,
} from '@monkeys-law/shared';
import { ENGINE_OWNER_MOD_ID } from '../world.js';
import type { ArenaEventHandler } from './types.js';

export const hurricaneGaleHandler: ArenaEventHandler = {
  usesDirection: true,
  getTargetCount: () => 1,
  onTelegraphStart(world, ev, def) {
    if (world.zones.length >= MAX_ZONES_PER_ROOM) {
      return;
    }
    const pb = world.arena.playableBounds;
    const zId = `eng_ev_wind_${world.nextEngineEntitySeq++}`;
    const galeW = clamp(Math.round((pb.right - pb.left) * 0.88), 2200, 5200);
    const galeH = clamp(Math.round((pb.bottom - pb.top) * 0.5), 460, 1100);
    world.zones.push({
      id: zId,
      ownerModId: ENGINE_OWNER_MOD_ID,
      x: world.arena.beltPlane ? (ev.focusX ?? 0) : 0,
      y: Math.round((pb.top + pb.bottom) * 0.15),
      radius: 260,
      effect: 'repel',
      strength: 340,
      color: def.color,
      ttl: def.telegraphSec + def.activeSec,
      tag: 'hurricane_gale',
      visualKind: 'wind_tunnel',
      shape: 'rect',
      w: galeW,
      h: galeH,
      dirX: ev.dirX ?? 1,
      dirY: 0,
      phase: 'telegraph',
      telegraphProgress: 0,
      label: def.name.en,
      labelZh: def.name['zh-CN'],
    });
    ev.spawnedIds.push(zId);
  },
  onActiveStart(world) {
    world.events.push({ k: 'sfx', id: 'whoosh', pitch: 0.7, vol: 0.9 });
  },
};

export const magmaGeyserHandler: ArenaEventHandler = {
  getTargetCount: () => 3,
  onTelegraphStart(world, ev, def) {
    for (let i = 0; i < ev.targetXs.length; i++) {
      if (world.zones.length >= MAX_ZONES_PER_ROOM) {
        break;
      }
      const vx = ev.targetXs[i]!;
      const vy = ev.targetYs[i]!;
      const zId = `eng_ev_vent_${world.nextEngineEntitySeq++}`;
      world.zones.push({
        id: zId,
        ownerModId: ENGINE_OWNER_MOD_ID,
        x: vx,
        y: vy + MAGMA_GEYSER_GEOMETRY.markerOffsetY,
        radius: 56,
        effect: 'custom',
        strength: 0,
        color: def.color,
        ttl: def.telegraphSec + def.activeSec,
        tag: 'magma_vent',
        visualKind: 'magma_vent',
        shape: 'rect',
        w: 110,
        h: 34,
        phase: 'telegraph',
        telegraphProgress: 0,
        label: 'MAGMA VENT',
        labelZh: '火山裂隙',
      });
      ev.spawnedIds.push(zId);
    }
  },
  onActiveStart(world, ev) {
    world.events.push({ k: 'sfx', id: 'lava_splash', vol: 0.9 });
    for (let vi = 0; vi < ev.targetXs.length; vi++) {
      if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
        break;
      }
      const gx = ev.targetXs[vi]!;
      const gy = ev.targetYs[vi]!;
      const gId = `eng_ev_geyser_${world.nextEngineEntitySeq++}`;
      world.entities.push({
        id: gId,
        ownerModId: ENGINE_OWNER_MOD_ID,
        kind: 'arena_geyser',
        projectileKind: 'arena_geyser',
        visualKind: 'magma_geyser',
        shape: 'column',
        w: MAGMA_GEYSER_GEOMETRY.width,
        h: MAGMA_GEYSER_GEOMETRY.height,
        x: gx,
        y: gy + MAGMA_GEYSER_GEOMETRY.columnOffsetY,
        vx: 0,
        vy: 0,
        radius: 48,
        solid: false,
        static: true,
        bounciness: 0,
        color: '#EA580C',
        emoji: '🌋',
        ttl: ev.activeSec,
        tag: 'magma_geyser',
        phase: 'active',
        damage: 16,
        baseKb: 560,
        kbScaling: 440,
        angleDeg: -88,
        pulseTimer: 0.65,
        hitTargetIds: new Set<string>(),
        label: 'MAGMA GEYSER',
        labelZh: '熔岩喷泉',
      });
      ev.spawnedIds.push(gId);
      world.events.push({
        k: 'fx',
        preset: 'flame',
        x: gx,
        y: gy - 20,
        color: '#EA580C',
        count: 16,
      });
    }
  },
};

export const overdriveSurgeHandler: ArenaEventHandler = {
  getTargetCount: () => 1,
  onTelegraphStart(world, ev, def) {
    if (world.zones.length >= MAX_ZONES_PER_ROOM) {
      return;
    }
    const zId = `eng_ev_beacon_${world.nextEngineEntitySeq++}`;
    world.zones.push({
      id: zId,
      ownerModId: ENGINE_OWNER_MOD_ID,
      x: ev.focusX ?? 0,
      y: (ev.focusY ?? 180) - OVERDRIVE_BEACON_LIFT,
      radius: 175,
      effect: 'speed',
      strength: 120,
      color: def.color,
      ttl: def.telegraphSec + def.activeSec,
      tag: 'overdrive_beacon',
      visualKind: 'overdrive_beacon',
      shape: 'circle',
      phase: 'telegraph',
      telegraphProgress: 0,
      ultChargePerSec: 14,
      label: def.name.en,
      labelZh: def.name['zh-CN'],
    });
    ev.spawnedIds.push(zId);
  },
  onActiveStart(world, ev) {
    world.events.push(
      { k: 'sfx', id: 'fanfare', x: ev.focusX ?? 0, y: ev.focusY ?? 180, vol: 0.75 },
      {
        k: 'fx',
        preset: 'ultimate_aura',
        x: ev.focusX ?? 0,
        y: (ev.focusY ?? 180) - OVERDRIVE_BEACON_LIFT,
        color: '#F4C430',
        count: 16,
      },
    );
  },
};
