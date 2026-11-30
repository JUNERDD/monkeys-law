import { getBeltPlatformHalfDepth, type PackedPlatform } from '@monkeys-law/shared';
import type { MapVisualTheme } from '../arenaTheme.js';
import { drawPlatformsLayer } from '../props/platformDraw.js';
import type { BeltPlaneSpec, WorldBounds } from './types.js';

const catwalks: PackedPlatform[] = [];
const pass = {
  ctx: null as CanvasRenderingContext2D | null,
  theme: null as MapVisualTheme | null,
  viewport: undefined as WorldBounds | undefined,
  beltPlane: null as BeltPlaneSpec | null,
  nowMs: 0,
  pixelScale: 1,
  maxScale: 1,
  liveOverlays: false,
  gate: undefined as ((depth: number) => void) | undefined,
};

function drawThroughDepth(depth: number): void {
  const first = catwalks[0];
  if (first && -getBeltPlatformHalfDepth(first) <= depth) {
    pass.gate?.(-getBeltPlatformHalfDepth(first));
    drawPlatformsLayer(
      pass.ctx!,
      catwalks,
      pass.theme!,
      pass.nowMs,
      pass.viewport,
      pass.pixelScale,
      pass.maxScale,
      pass.liveOverlays,
      pass.beltPlane,
    );
    catwalks.length = 0;
  }
  pass.gate?.(depth);
  if (depth === Infinity) {
    pass.ctx = null;
    pass.theme = null;
    pass.viewport = undefined;
    pass.beltPlane = null;
    pass.gate = undefined;
  }
}

/** Draw an elevated deck over actors behind its far edge, then draw the riders in front. */
export function prepareBeltCatwalkPass(
  ctx: CanvasRenderingContext2D,
  platforms: readonly PackedPlatform[],
  theme: MapVisualTheme,
  viewport: WorldBounds,
  beltPlane: BeltPlaneSpec | null,
  nowMs: number,
  pixelScale: number,
  maxScale: number,
  liveOverlays: boolean,
  gate: ((depth: number) => void) | undefined,
): ((depth: number) => void) | undefined {
  if (!beltPlane) return gate;
  catwalks.length = 0;
  for (const platform of platforms) {
    if (Number.isFinite(getBeltPlatformHalfDepth(platform))) catwalks.push(platform);
  }
  if (catwalks.length === 0) return gate;
  pass.ctx = ctx;
  pass.theme = theme;
  pass.viewport = viewport;
  pass.beltPlane = beltPlane;
  pass.nowMs = nowMs;
  pass.pixelScale = pixelScale;
  pass.maxScale = maxScale;
  pass.liveOverlays = liveOverlays;
  pass.gate = gate;
  return drawThroughDepth;
}
