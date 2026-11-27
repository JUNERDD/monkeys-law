import type { ServerSnapshot } from '@monkeys-law/shared';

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

/** Extracts dynamic 2D point lights from the live snapshot in priority order. */
export function extractSnapshotLights(
  frame: ServerSnapshot,
  t: WorldToUvTransform,
  nowMs: number,
  colorScratch: Float32Array,
  out: DynamicLightCollector,
): void {
  const pulse = 0.92 + 0.08 * Math.sin(nowMs * 0.008);
  const { arena, players, entities, zones } = frame;

  for (let i = 0; i < players.length && out.hasLightCapacity(); i++) {
    const p = players[i]!;
    if (p.lifecycle !== 'ALIVE') continue;
    const z = typeof p.z === 'number' && Number.isFinite(p.z) ? p.z : 0;
    if ((p.ultimateActiveTicks ?? 0) > 0) {
      parseCssColorInto(p.color, colorScratch, 1, 0.84, 0.25);
      const r = (colorScratch[0] ?? 1) * 0.55 + 0.45;
      const g = (colorScratch[1] ?? 0.8) * 0.55 + 0.38;
      const b = (colorScratch[2] ?? 0.25) * 0.55 + 0.1;
      out.addLight(p.x, p.y + z, 175 * pulse, r, g, b, 0.78, t);
    } else if (p.bossEnraged === true) {
      out.addLight(p.x, p.y + z, 195 * pulse, 1, 0.26, 0.18, 0.72, t);
    }
  }

  if (arena.lavaY !== null && out.hasLightCapacity()) {
    const invScale = 1 / Math.max(0.05, t.scale);
    const visLeft = Math.max(arena.blastZone.left, -t.originX * invScale);
    const visRight = Math.min(arena.blastZone.right, (t.cssWidth - t.originX) * invScale);
    if (visRight > visLeft) {
      const span = visRight - visLeft;
      for (let i = 0; i < 4 && out.hasLightCapacity(); i++) {
        const wave = 0.88 + 0.12 * Math.sin(nowMs * 0.006 + i * 1.7);
        out.addLight(
          visLeft + span * ((i + 0.5) / 4),
          arena.lavaY - 12,
          220 * wave,
          1,
          0.44,
          0.12,
          0.58 * wave,
          t,
        );
      }
    }
  }

  for (let i = 0; i < arena.props.length && out.hasLightCapacity(); i++) {
    const prop = arena.props[i]!;
    const z = typeof prop.z === 'number' && Number.isFinite(prop.z) ? prop.z : 0;
    if (prop.kind === 'crystal') {
      const r = prop.corrupted ? 0.78 : 0.32;
      const g = prop.corrupted ? 0.48 : 0.88;
      out.addLight(prop.x, prop.y + z, 125 * pulse, r, g, 1, 0.52, t);
    } else if (prop.kind === 'barrel' && prop.state === 'ignited') {
      const fl = 0.82 + 0.18 * Math.sin(nowMs * 0.03 + prop.x);
      out.addLight(prop.x, prop.y + z, 145 * fl, 1, 0.42, 0.12, 0.74 * fl, t);
    }
  }

  for (let i = 0; i < entities.length && out.hasLightCapacity(); i++) {
    const ent = entities[i]!;
    const emissive =
      ent.shape === 'beam' ||
      ent.shape === 'column' ||
      (ent.visualKind !== undefined && EMISSIVE_VISUAL_KINDS.has(ent.visualKind)) ||
      EMISSIVE_KIND_RE.test(ent.kind);
    if (!emissive) continue;
    const z = typeof ent.z === 'number' && Number.isFinite(ent.z) ? ent.z : 0;
    parseCssColorInto(ent.color, colorScratch, 1, 0.65, 0.25);
    const rad = Math.max(95, Math.min(240, Math.max(ent.radius * 3.2, (ent.w ?? 0) * 0.55)));
    const inten = ent.shape === 'beam' ? 0.72 : 0.58;
    out.addLight(
      ent.x,
      ent.y + z,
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
    parseCssColorInto(zone.color, colorScratch, 0.4, 0.85, 1);
    const rad = Math.max(100, Math.min(260, zone.radius * 1.45));
    const inten = zone.phase === 'telegraph' ? 0.34 : 0.5;
    out.addLight(
      zone.x,
      zone.y,
      rad,
      colorScratch[0] ?? 0.4,
      colorScratch[1] ?? 0.85,
      colorScratch[2] ?? 1,
      inten,
      t,
    );
  }
}
