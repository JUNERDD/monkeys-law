import {
  getEventColumnEmissionOffset,
  METEOR_IMPACT_GEOMETRY,
  WEAPON_BY_ID,
} from '@monkeys-law/shared';
import type { MapPickupKind, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import { overdriveLampScale, magmaVentSurfaceY, hasWorldBox } from '../events/eventFootprint.js';
import { isMeteorGroundWarning } from '../events/entityMeteorDraw.js';
import { inferZoneVisualKind } from '../events/eventVisualInference.js';
import {
  getHoldoutSupportY,
  hasLivingBeacon,
  holdoutEmitterY,
  isHoldoutBeacon,
  overdriveLampOffset,
} from '../events/holdoutBeaconSurface.js';

export interface WorldToUvTransform {
  originX: number;
  originY: number;
  scale: number;
  cssWidth: number;
  cssHeight: number;
}

export interface DynamicLightCollector {
  hasLightCapacity(): boolean;
  addLight(
    wx: number,
    wy: number,
    worldRad: number,
    r: number,
    g: number,
    b: number,
    intensity: number,
    transform: WorldToUvTransform,
  ): void;
}

const EMISSIVE_VISUAL_KINDS = new Set([
  'rail_beam',
  'solar_beam',
  'lightning_bolt',
  'meteor',
  'magma_geyser',
  'tesla_pylon',
  'frost_lance',
  'petal_bomb',
  'citrus_mortar',
]);

const EMISSIVE_KIND_RE = /beam|laser|explos|proj|fire|bolt|orb|bomb|plasma|meteor/i;

/** Zero-GC lookup of the active local alive player without `Array.prototype.find` closure allocation. */
export function findAliveLocalPlayer(
  players: readonly PackedPlayer[],
  localPlayerId: string | null,
): PackedPlayer | undefined {
  if (!localPlayerId) return undefined;
  for (let i = 0; i < players.length; i++) {
    const p = players[i]!;
    if (p.id === localPlayerId && p.lifecycle === 'ALIVE') return p;
  }
  return undefined;
}

function hexNib(code: number): number {
  if (code >= 48 && code <= 57) return code - 48;
  if (code >= 65 && code <= 70) return code - 55;
  if (code >= 97 && code <= 102) return code - 87;
  return -1;
}

/** Zero-GC CSS `#RGB` / `#RRGGBB` / `rgb(...)` parser writing normalized RGB into `out[0..2]`. */
export function parseCssColorInto(
  color: string | null | undefined,
  out: Float32Array,
  fbR = 1,
  fbG = 0.78,
  fbB = 0.25,
): void {
  out[0] = fbR;
  out[1] = fbG;
  out[2] = fbB;
  if (!color || color.length < 4) return;
  if (color.charCodeAt(0) === 35) {
    if (color.length === 4) {
      const r = hexNib(color.charCodeAt(1));
      const g = hexNib(color.charCodeAt(2));
      const b = hexNib(color.charCodeAt(3));
      if ((r | g | b) >= 0) {
        out[0] = (r * 17) / 255;
        out[1] = (g * 17) / 255;
        out[2] = (b * 17) / 255;
      }
      return;
    }
    if (color.length >= 7) {
      const r0 = hexNib(color.charCodeAt(1));
      const r1 = hexNib(color.charCodeAt(2));
      const g0 = hexNib(color.charCodeAt(3));
      const g1 = hexNib(color.charCodeAt(4));
      const b0 = hexNib(color.charCodeAt(5));
      const b1 = hexNib(color.charCodeAt(6));
      if ((r0 | r1 | g0 | g1 | b0 | b1) >= 0) {
        out[0] = (r0 * 16 + r1) / 255;
        out[1] = (g0 * 16 + g1) / 255;
        out[2] = (b0 * 16 + b1) / 255;
      }
    }
    return;
  }
  const open = color.indexOf('(');
  const c1 = open >= 3 ? color.indexOf(',', open + 1) : -1;
  const c2 = c1 > 0 ? color.indexOf(',', c1 + 1) : -1;
  if (c2 > 0) {
    const r = Number.parseFloat(color.slice(open + 1, c1));
    const g = Number.parseFloat(color.slice(c1 + 1, c2));
    const b = Number.parseFloat(color.slice(c2 + 1));
    if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
      out[0] = Math.max(0, Math.min(1, r / 255));
      out[1] = Math.max(0, Math.min(1, g / 255));
      out[2] = Math.max(0, Math.min(1, b / 255));
    }
  }
}

function resolveEpicPickupKind(kind: string, tag?: string | null): MapPickupKind | null {
  if (tag && tag in WEAPON_BY_ID) {
    const key = tag as MapPickupKind;
    if (WEAPON_BY_ID[key]?.rarity === 'epic') return key;
  }
  if (kind in WEAPON_BY_ID) {
    const key = kind as MapPickupKind;
    if (WEAPON_BY_ID[key]?.rarity === 'epic') return key;
  }
  return null;
}

/**
 * Extracts crisp, cel-safe dynamic 2D point lights from the live snapshot in priority order
 * within the existing `MAX_DYNAMIC_LIGHTS = 24` budget (zero extra GL draw calls).
 */
export function extractSnapshotLights(
  frame: ServerSnapshot,
  t: WorldToUvTransform,
  nowMs: number,
  colorScratch: Float32Array,
  out: DynamicLightCollector,
): void {
  const pulse = 0.92 + 0.08 * Math.sin(nowMs * 0.008);
  const { arena, players, entities, zones } = frame;
  const belt = arena.beltPlane;

  for (let i = 0; i < players.length && out.hasLightCapacity(); i++) {
    const p = players[i]!;
    if (p.lifecycle !== 'ALIVE') continue;
    const z = belt && typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
    if ((p.ultimateActiveTicks ?? 0) > 0) {
      parseCssColorInto(p.color, colorScratch, 1, 0.84, 0.25);
      const r = (colorScratch[0] ?? 1) * 0.55 + 0.45;
      const g = (colorScratch[1] ?? 0.8) * 0.55 + 0.38;
      const b = (colorScratch[2] ?? 0.25) * 0.55 + 0.1;
      out.addLight(p.x, p.y + z, 150 * pulse, r, g, b, 0.58, t);
    } else if (p.bossEnraged === true) {
      out.addLight(p.x, p.y + z, 165 * pulse, 1, 0.26, 0.18, 0.54, t);
    }
  }

  for (let i = 0; i < arena.props.length && out.hasLightCapacity(); i++) {
    const prop = arena.props[i]!;
    const z = belt && typeof prop.z === 'number' && Number.isFinite(prop.z) ? prop.z : 0;
    if (prop.kind === 'crystal') {
      const r = prop.corrupted ? 0.78 : 0.32;
      const g = prop.corrupted ? 0.48 : 0.88;
      out.addLight(
        prop.x - prop.w * 0.08,
        prop.y + z - prop.h * 0.12,
        74 * pulse,
        r,
        g,
        1,
        0.44,
        t,
      );
    } else if (prop.kind === 'barrel' && prop.state === 'ignited') {
      const fl = 0.82 + 0.18 * Math.sin(nowMs * 0.03 + prop.x);
      out.addLight(prop.x, prop.y + z - prop.h * 0.34, 87 * fl, 1, 0.42, 0.12, 0.58 * fl, t);
    } else if (
      prop.kind === 'treasure_chest' &&
      (prop.state === 'cracked' || prop.hp < prop.maxHp)
    ) {
      out.addLight(prop.x, prop.y + z - prop.h * 0.16, 68 * pulse, 1, 0.84, 0.28, 0.42 * pulse, t);
    }
  }

  for (let i = 0; i < entities.length && out.hasLightCapacity(); i++) {
    const ent = entities[i]!;
    const z = belt && typeof ent.z === 'number' && Number.isFinite(ent.z) ? ent.z : 0;

    if (ent.lootKind === 'titan_tonic') {
      out.addLight(ent.x, ent.y + z, 54 * pulse, 0.34, 0.96, 0.62, 0.42, t);
      continue;
    }
    const epicKind = resolveEpicPickupKind(ent.pickupKind ?? ent.kind, ent.tag);
    if (epicKind !== null) {
      if (epicKind === 'ult_core') {
        out.addLight(ent.x, ent.y + z, 70 * pulse, 0.98, 0.86, 0.34, 0.46, t);
      } else {
        parseCssColorInto(WEAPON_BY_ID[epicKind].color, colorScratch, 0.94, 0.78, 0.3);
        out.addLight(
          ent.x,
          ent.y + z,
          58 * pulse,
          colorScratch[0] ?? 0.94,
          colorScratch[1] ?? 0.78,
          colorScratch[2] ?? 0.3,
          0.38,
          t,
        );
      }
      continue;
    }

    const emissive =
      ent.shape === 'beam' ||
      ent.shape === 'column' ||
      (ent.visualKind !== undefined && EMISSIVE_VISUAL_KINDS.has(ent.visualKind)) ||
      EMISSIVE_KIND_RE.test(ent.kind);
    if (!emissive) continue;
    parseCssColorInto(ent.color, colorScratch, 1, 0.65, 0.25);
    const rad = Math.max(28, Math.min(105, Math.max(ent.radius * 1.85, (ent.w ?? 0) * 0.27)));
    let sourceY = ent.y + z;
    if (isMeteorGroundWarning(ent)) {
      if (ent.phase !== 'telegraph') continue;
      sourceY -= METEOR_IMPACT_GEOMETRY.markerOffsetY;
    } else if (ent.shape === 'column') {
      sourceY += getEventColumnEmissionOffset(ent, belt?.groundY, arena, frame.arenaEvents, zones);
    }
    const phase =
      ent.phase === 'telegraph'
        ? 0.14 + (ent.telegraphProgress ?? 0.5) * 0.16
        : ent.phase === 'decay'
          ? Math.min(1, ent.ttl)
          : 1;
    const inten = (ent.shape === 'beam' ? 0.58 : 0.46) * phase;
    out.addLight(
      ent.x,
      sourceY,
      rad,
      colorScratch[0] ?? 1,
      colorScratch[1] ?? 0.65,
      colorScratch[2] ?? 0.25,
      inten,
      t,
    );
  }

  for (let i = 0; i < zones.length && out.hasLightCapacity(); i++) {
    const zone = zones[i]!;
    if (isHoldoutBeacon(zone)) {
      const floor = getHoldoutSupportY(zone, arena, belt?.groundY);
      const living = hasLivingBeacon(arena);
      out.addLight(
        zone.x,
        holdoutEmitterY(zone, floor),
        62,
        living ? 0.52 : 1,
        0.82,
        living ? 0.55 : 0.42,
        0.45,
        t,
      );
      continue;
    }
    const kind = inferZoneVisualKind(zone);
    if (kind !== 'overdrive_beacon' && kind !== 'magma_vent' && kind !== 'gravity_vortex') continue;
    const hh = hasWorldBox(zone) ? zone.h! * 0.5 : zone.radius;
    let sourceY = zone.y;
    if (kind === 'overdrive_beacon') {
      const hw = hasWorldBox(zone) ? zone.w! * 0.5 : zone.radius;
      const charge = zone.phase === 'telegraph' ? (zone.telegraphProgress ?? 0.5) : 1;
      const scale = overdriveLampScale(hw, hh, charge);
      sourceY += overdriveLampOffset(zone, hh, scale, arena, belt?.groundY);
    }
    if (kind === 'magma_vent')
      sourceY += magmaVentSurfaceY(zone, hh, belt ? belt.groundY - zone.y : undefined);
    const charge = zone.phase === 'telegraph' ? 0.16 + 0.2 * (zone.telegraphProgress ?? 0.5) : 0.42;
    const intensity = zone.phase === 'decay' ? charge * Math.min(1, zone.ttl) : charge;
    if (kind === 'overdrive_beacon') {
      out.addLight(zone.x, sourceY, 66, 0.37, 0.84, 0.71, intensity, t);
    } else {
      parseCssColorInto(zone.color, colorScratch, 1, 0.64, 0.26);
      out.addLight(
        zone.x,
        sourceY,
        Math.min(86, Math.max(32, hh * 0.63)),
        colorScratch[0]!,
        colorScratch[1]!,
        colorScratch[2]!,
        intensity,
        t,
      );
    }
  }
}
