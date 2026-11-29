import { clamp } from '@monkeys-law/shared';
import type {
  ConservedEpochState,
  PackedPlayer,
  TownCycleLayer,
  TownInteractivePropDef,
  TownInteractivePropKind,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CEL_INK } from '../arenaTheme.js';
import { prefersReducedMotion } from '../attractMode.js';
import { isOutsideViewport, measureCachedTextWidth } from '../canvasRenderUtils.js';
import { CEL_GROUND_SHADOW } from '../mascot/celArtStyle.js';
import { drawTownPropShape, isTownAlcoveSealRadiating } from './townPropPainters.js';

export { isTownAlcoveSealRadiating };

export interface TownWorldRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

const PROMPT_PILL_H = 24;
const PROMPT_KEYCAP_W = 28;
const PROMPT_BADGE_TEXT = '[E]';

function townPropTime(nowMs: number): number {
  return prefersReducedMotion() ? 0 : nowMs * 0.001;
}

function getPropShadowRadii(kind: TownInteractivePropKind): readonly [number, number] {
  if (kind === 'curio_cart' || kind === 'rift_gate') return [38, 9];
  if (kind === 'bounty_board' || kind === 'ink_wall' || kind === 'secret_alcove') return [33, 8];
  return [27, 7.5];
}

export function isTownPropVisibleInCycle(
  prop: TownInteractivePropDef,
  cycleLayer: TownCycleLayer,
): boolean {
  if (!prop.cycleMask || prop.cycleMask.length === 0) return true;
  return prop.cycleMask.includes(cycleLayer);
}

export function resolveTownPropWorldY(
  town: WalkableTownStageDef,
  prop: TownInteractivePropDef,
): number {
  const tierOffset = prop.elevationTier === 0 ? 22 : -(prop.elevationTier - 1) * 58;
  return town.groundY + prop.z + tierOffset;
}

export function findNearestInteractableTownProp(
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  localPlayer: PackedPlayer | null,
): TownInteractivePropDef | null {
  if (!localPlayer) return null;
  let best: TownInteractivePropDef | null = null;
  let bestDist = Infinity;
  const pz = localPlayer.z ?? 0;

  for (let i = 0; i < town.props.length; i++) {
    const prop = town.props[i]!;
    if (!isTownPropVisibleInCycle(prop, cycleLayer)) continue;
    const dist = Math.hypot(localPlayer.x - prop.x, pz - prop.z);
    if (dist <= prop.interactRadius && dist < bestDist) {
      best = prop;
      bestDist = dist;
    }
  }
  return best;
}

function resolvePromptLayout(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  prop: TownInteractivePropDef,
  viewport: WorldBounds | undefined,
  time: number,
  locale: 'en' | 'zh-CN',
): { label: string; worldX: number; worldTop: number; pillW: number } {
  const label = locale === 'zh-CN' ? prop.labelZh : prop.label;
  const labelW = measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, label);
  const pillW = Math.max(92, PROMPT_KEYCAP_W + labelW + 22);
  const wy = resolveTownPropWorldY(town, prop);
  const bob = Math.sin(time * 5.5) * 2.2;
  const rawX = prop.x;
  const worldX = viewport
    ? clamp(rawX, viewport.left + pillW * 0.5 + 8, viewport.right - pillW * 0.5 - 8)
    : rawX;
  const rawTop = wy - 102 + bob;
  const worldTop = viewport ? Math.max(viewport.top + 52, rawTop) : rawTop;
  return { label, worldX, worldTop, pillW };
}

/**
 * Computes the active `[E]` world interaction prompt AABB so NPC bark repulsion never
 * collides with or buries the player's interaction prompt.
 */
export function computeActiveTownPropPromptRect(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  localPlayer: PackedPlayer | null,
  viewport: WorldBounds | undefined,
  nowMs: number,
  locale: 'en' | 'zh-CN',
): TownWorldRect | null {
  const nearest = findNearestInteractableTownProp(town, cycleLayer, localPlayer);
  if (!nearest) return null;
  const wy = resolveTownPropWorldY(town, nearest);
  if (isOutsideViewport(viewport, nearest.x, wy - 36, 90, 120)) return null;
  const { worldX, worldTop, pillW } = resolvePromptLayout(
    ctx,
    town,
    nearest,
    viewport,
    townPropTime(nowMs),
    locale,
  );
  return {
    left: worldX - pillW * 0.5,
    top: worldTop,
    right: worldX + pillW * 0.5,
    bottom: worldTop + PROMPT_PILL_H,
  };
}

/**
 * Draws all visible interactive town props (all 11 `TOWN_INTERACTIVE_PROP_KINDS`) with soft
 * cel ground shadows, warm brass focus ring, and parchment/obsidian `[E]` prompt pill.
 */
export function drawWalkableTownProps(
  ctx: CanvasRenderingContext2D,
  town: WalkableTownStageDef,
  cycleLayer: TownCycleLayer,
  epochState: ConservedEpochState | undefined,
  localPlayer: PackedPlayer | null,
  viewport: WorldBounds | undefined,
  nowMs: number,
  locale: 'en' | 'zh-CN',
): TownInteractivePropDef | null {
  const time = townPropTime(nowMs);
  const plantedSealsCount = epochState?.plantedSeals.length ?? 0;
  const nearest = findNearestInteractableTownProp(town, cycleLayer, localPlayer);

  for (let i = 0; i < town.props.length; i++) {
    const prop = town.props[i]!;
    if (!isTownPropVisibleInCycle(prop, cycleLayer)) continue;
    const wy = resolveTownPropWorldY(town, prop);
    if (isOutsideViewport(viewport, prop.x, wy - 36, 90, 120)) continue;

    const [srx, sry] = getPropShadowRadii(prop.kind);
    ctx.save();
    ctx.translate(prop.x, wy);

    ctx.fillStyle = CEL_GROUND_SHADOW;
    ctx.beginPath();
    ctx.ellipse(0, 3, srx, sry, 0, 0, Math.PI * 2);
    ctx.fill();

    const isFocused = nearest?.propId === prop.propId;
    if (isFocused) {
      ctx.save();
      ctx.strokeStyle = '#E6B84C';
      ctx.globalAlpha = 0.85;
      ctx.lineWidth = 2.8;
      ctx.beginPath();
      ctx.ellipse(0, 3, srx + 8, sry + 3.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    drawTownPropShape(ctx, prop.kind, time, cycleLayer, plantedSealsCount);

    if (isFocused) {
      const { label, worldX, worldTop, pillW } = resolvePromptLayout(
        ctx,
        town,
        prop,
        viewport,
        time,
        locale,
      );
      const localX = worldX - prop.x;
      const localTop = worldTop - wy;
      const left = localX - pillW * 0.5;

      // Drop shadow + warm parchment pill with obsidian cel trim
      ctx.fillStyle = 'rgba(24, 20, 18, 0.28)';
      ctx.beginPath();
      ctx.roundRect(left + 2, localTop + 3, pillW, PROMPT_PILL_H, 8);
      ctx.fill();

      ctx.fillStyle = '#F5EDE0';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(left, localTop, pillW, PROMPT_PILL_H, 8);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#D4C2A3';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(left + 2.5, localTop + 2.5, pillW - 5, PROMPT_PILL_H - 5, 6);
      ctx.stroke();

      // Obsidian keycap badge containing `[E]`
      ctx.fillStyle = '#231F1D';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(left + 4, localTop + 3.5, PROMPT_KEYCAP_W, PROMPT_PILL_H - 7, 5);
      ctx.fill();
      ctx.stroke();

      ctx.font = CANVAS_FONT_BADGE;
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#F5D68A';
      ctx.fillText(
        PROMPT_BADGE_TEXT,
        left + 4 + PROMPT_KEYCAP_W * 0.5,
        localTop + PROMPT_PILL_H * 0.5 + 0.5,
      );

      ctx.fillStyle = CEL_INK;
      ctx.textAlign = 'left';
      ctx.fillText(label, left + PROMPT_KEYCAP_W + 10, localTop + PROMPT_PILL_H * 0.5 + 0.5);
    }

    ctx.restore();
  }
  return nearest;
}
