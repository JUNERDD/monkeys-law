import {
  BELT_MELEE_Z_TOLERANCE,
  getPveScrollStage,
  type PackedProp,
  type ServerSnapshot,
  type PveScrollStageSpec,
  type PveScrollPropPlacement,
} from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import type { WorldBounds } from '../arena/types.js';
import { isOutsideViewport } from '../canvasRenderUtils.js';
import { sortBackToFront } from '../depthOrder.js';
import { drawPropSurfaceDetails } from './destructiblePropDraw.js';
import {
  AUTHORED_GATE_SIZE,
  CASTLE_GATE_SIDE_REACH,
  drawCastleGatePart,
  type GatePart,
} from './castleGateSprite.js';
import { quantizePropDamageBucket } from './propSpriteCache.js';

const gateSites = new WeakMap<PveScrollStageSpec, readonly PveScrollPropPlacement[]>();
function authoredGates(stage: PveScrollStageSpec): readonly PveScrollPropPlacement[] {
  let gates = gateSites.get(stage);
  if (!gates) {
    gates = stage.zones.flatMap((zone) => zone.props.filter((p) => p.kind === 'castle_gate'));
    gateSites.set(stage, gates);
  }
  return gates;
}
interface GateSlice {
  part: GatePart;
  z: number;
  x: number;
  y: number;
  rear: number;
  prop: PackedProp | null;
}
const ROAD_LAYER = -Number.MAX_VALUE;
const pool: GateSlice[] = [];
const pending: GateSlice[] = [];
const pass = {
  ctx: null as CanvasRenderingContext2D | null,
  biome: 'keep',
  maxScale: undefined as number | undefined,
  time: 0,
  next: 0,
};

function addSlice(
  part: GatePart,
  z: number,
  x: number,
  y: number,
  rear: number,
  prop: PackedProp | null,
): void {
  const i = pending.length;
  const slice = pool[i] ?? (pool[i] = { part, z, x, y, rear, prop });
  slice.part = part;
  slice.z = z;
  slice.x = x;
  slice.y = y;
  slice.rear = rear;
  slice.prop = prop;
  pending.push(slice);
}

function drawSlice(slice: GateSlice): void {
  const ctx = pass.ctx!;
  const prop = slice.prop,
    size = prop ?? AUTHORED_GATE_SIZE;
  const damage =
    slice.part === 'leaves' && prop
      ? quantizePropDamageBucket(prop, 1 - prop.hp / Math.max(1, prop.maxHp))
      : 0;
  ctx.save();
  ctx.translate(slice.x, slice.y);
  drawCastleGatePart(ctx, slice.part, size, pass.biome, slice.rear, damage, pass.maxScale);
  if (slice.part === 'leaves' && prop) drawPropSurfaceDetails(ctx, prop, pass.time, -size.h * 0.27);
  ctx.restore();
  slice.prop = null;
}

function drawThroughDepth(z: number): void {
  while (pass.next < pending.length && pending[pass.next]!.z <= z) drawSlice(pending[pass.next++]!);
  if (pass.next === pending.length) pass.ctx = null;
}

function addGate(
  x: number,
  z: number,
  groundY: number,
  minZ: number,
  maxZ: number,
  prop: PackedProp | null,
  closeRoad: boolean,
  viewport: WorldBounds,
): void {
  const size = prop ?? AUTHORED_GATE_SIZE;
  const centerY = (prop?.y ?? groundY - size.h * 0.5) + z;
  const rear = minZ - z;
  if (
    isOutsideViewport(
      viewport,
      x,
      centerY,
      size.w * CASTLE_GATE_SIDE_REACH,
      Math.max(size.h * 0.79, size.h * 0.5 + maxZ - z, -rear + 64),
    )
  )
    return;
  addSlice(closeRoad ? 'closed_approach' : 'approach', ROAD_LAYER, x, centerY, rear, prop);
  addSlice('masonry', z - BELT_MELEE_Z_TOLERANCE, x, centerY, rear, prop);
  addSlice(prop ? 'leaves' : 'splinters', z, x, centerY, rear, prop);
  addSlice('near', z + BELT_MELEE_Z_TOLERANCE, x, centerY, rear, prop);
  if (closeRoad) addSlice('front_wall', maxZ, x, centerY, maxZ - z, prop);
}

/** Rebuild only visible planes. The catalog still locates the masonry in a first snapshot after breach. */
export function prepareCastleGatePass(
  ctx: CanvasRenderingContext2D,
  frame: ServerSnapshot,
  theme: MapVisualTheme,
  viewport: WorldBounds,
  nowMs: number,
  maxScale?: number,
): ((z: number) => void) | undefined {
  const belt = frame.arena.beltPlane;
  const props = frame.arena.props;
  if (!belt || !props) return undefined;
  pending.length = 0;
  pass.next = 0;
  pass.biome = belt.biomeTheme ?? theme.themeStyle;
  pass.time = nowMs * 0.001;
  pass.maxScale = maxScale;
  const pve = frame.pveState;
  const stage =
    pve &&
    (pve.stageStyle === 'belt_scroll' || (pve.stageStyle === undefined && !pve.currentTownId))
      ? getPveScrollStage(pve.missionId)
      : undefined;
  for (const p of props) {
    if (p.kind === 'castle_gate') {
      addGate(p.x, p.z ?? 0, belt.groundY, belt.minZ, belt.maxZ, p, Boolean(stage), viewport);
    }
  }
  if (stage) {
    for (const site of authoredGates(stage)) {
      if (
        site.x + AUTHORED_GATE_SIZE.w * CASTLE_GATE_SIDE_REACH < viewport.left ||
        site.x - AUTHORED_GATE_SIZE.w * CASTLE_GATE_SIDE_REACH > viewport.right
      )
        continue;
      let closed = false;
      for (const slice of pending) {
        const prop = slice.prop;
        if (
          slice.part === 'leaves' &&
          prop &&
          Math.abs(prop.x - site.x) <= 1 &&
          Math.abs((prop.z ?? 0) - site.z) <= 1
        ) {
          closed = true;
          break;
        }
      }
      if (!closed)
        addGate(site.x, site.z, belt.groundY, belt.minZ, belt.maxZ, null, false, viewport);
    }
  }
  if (!pending.length) return undefined;
  pass.ctx = ctx;
  if (pending.length > 4) sortBackToFront(pending);
  drawThroughDepth(ROAD_LAYER);
  return drawThroughDepth;
}
