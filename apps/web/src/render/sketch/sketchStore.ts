import type {
  SketchAttachment,
  SketchDisplayMode,
  SketchKind,
  SketchPoint,
  SketchRecognitionResult,
  SketchResolvedStats,
  SketchVectorDef,
} from '@monkeys-law/shared';

export const SKETCH_PEEL_DURATION_MS = 420;
const MAX_STORED_SKETCHES = 128;
const MAX_ACTIVE_PEEL_FX = 16;

export interface ActivePeelFx {
  readonly sketch: SketchVectorDef;
  readonly worldX: number;
  readonly worldY: number;
  readonly startedAtMs: number;
  readonly durationMs: number;
}

export interface ActiveFreehandSketchDraft {
  readonly mode: 'freehand';
  readonly strokes: readonly (readonly SketchPoint[])[];
  readonly color: string;
  readonly accentColor: string;
  readonly recognition: SketchRecognitionResult | null;
  readonly previewStats: SketchResolvedStats | null;
  readonly awaitingSecondStroke: boolean;
  readonly secondStrokeTimeLeftRatio: number;
  readonly canAfford: boolean;
}

export interface ActiveGamepadWheelDraft {
  readonly mode: 'wheel';
  readonly selectedIndex: number;
  readonly kind: SketchKind;
  readonly attachment: SketchAttachment;
  readonly sizeRatio: number;
  readonly angleRad: number;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly color: string;
  readonly accentColor: string;
  readonly chalkCost: number;
  readonly peeledFromWall: boolean;
  readonly canAfford: boolean;
  /** When `true`, skips drawing the world-space radial wheel while keeping the world construct ghost preview. */
  readonly hideWorldWheel?: boolean;
}

export type ActiveSketchDraft = ActiveFreehandSketchDraft | ActiveGamepadWheelDraft;
export type SketchDraftOverlayState = ActiveSketchDraft;

interface SketchRenderState {
  displayMode: SketchDisplayMode;
  readonly defs: Map<string, SketchVectorDef>;
  readonly platformDefs: Map<string, SketchVectorDef>;
  readonly peelEffects: ActivePeelFx[];
  activeDraft: ActiveSketchDraft | null;
}

const store: SketchRenderState = {
  displayMode: 'stylized',
  defs: new Map(),
  platformDefs: new Map(),
  peelEffects: [],
  activeDraft: null,
};

let nextDefRevision = 1;
const defRevisions = new WeakMap<SketchVectorDef, number>();
let cacheInvalidator: (() => void) | null = null;

export function setSketchCacheInvalidator(fn: (() => void) | null): void {
  cacheInvalidator = fn;
}

export function getSketchDefCacheRev(def: SketchVectorDef): number {
  return defRevisions.get(def) ?? 0;
}

function storeDef(def: SketchVectorDef): void {
  if (store.defs.has(def.id)) {
    store.defs.delete(def.id);
  }
  store.defs.set(def.id, def);
  store.platformDefs.set(`skp_${def.id}`, def);
  defRevisions.set(def, nextDefRevision++);
  while (store.defs.size > MAX_STORED_SKETCHES) {
    const oldestKey = store.defs.keys().next().value;
    if (!oldestKey) break;
    store.defs.delete(oldestKey);
    store.platformDefs.delete(`skp_${oldestKey}`);
  }
}

export function setSketchDisplayMode(mode: SketchDisplayMode | undefined): void {
  store.displayMode = mode === 'raw' ? 'raw' : 'stylized';
}

export function getSketchDisplayMode(): SketchDisplayMode {
  return store.displayMode;
}

export function syncRoomSketches(
  sketches: readonly SketchVectorDef[] | undefined,
  displayMode?: SketchDisplayMode,
): void {
  setSketchDisplayMode(displayMode ?? 'stylized');
  store.defs.clear();
  store.platformDefs.clear();
  cacheInvalidator?.();
  if (!sketches || sketches.length === 0) return;
  for (let i = 0; i < sketches.length; i++) {
    storeDef(sketches[i]!);
  }
}

export function registerDefinedSketch(
  sketch: SketchVectorDef,
  worldX: number,
  worldY: number,
  nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now(),
): void {
  storeDef(sketch);
  store.peelEffects.push({
    sketch,
    worldX,
    worldY,
    startedAtMs: nowMs,
    durationMs: SKETCH_PEEL_DURATION_MS,
  });
  if (store.peelEffects.length > MAX_ACTIVE_PEEL_FX) {
    store.peelEffects.splice(0, store.peelEffects.length - MAX_ACTIVE_PEEL_FX);
  }
}

export function getSketchDefById(id: string | undefined | null): SketchVectorDef | null {
  if (!id) return null;
  return store.defs.get(id) ?? null;
}

export function getSketchDefForPlatformId(platformId: string): SketchVectorDef | null {
  return store.platformDefs.get(platformId) ?? null;
}

export function setActiveSketchDraft(draft: ActiveSketchDraft | null): void {
  store.activeDraft = draft;
}

export function getActiveSketchDraft(): ActiveSketchDraft | null {
  return store.activeDraft;
}

export function pruneAndGetPeelEffects(nowMs: number): readonly ActivePeelFx[] {
  let writeIdx = 0;
  for (let i = 0; i < store.peelEffects.length; i++) {
    const fx = store.peelEffects[i]!;
    if (nowMs - fx.startedAtMs < fx.durationMs) {
      store.peelEffects[writeIdx++] = fx;
    }
  }
  store.peelEffects.length = writeIdx;
  return store.peelEffects;
}

export function clearSketchRenderStore(): void {
  store.displayMode = 'stylized';
  store.defs.clear();
  store.platformDefs.clear();
  store.peelEffects.length = 0;
  store.activeDraft = null;
  cacheInvalidator?.();
}
