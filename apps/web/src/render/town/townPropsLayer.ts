import type {
  ConservedEpochState,
  PackedPlayer,
  TownCycleLayer,
  TownInteractivePropDef,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import type { WorldBounds } from '../arena/types.js';
import { CANVAS_FONT_BADGE, CANVAS_GOLD, CEL_INK } from '../arenaTheme.js';
import { isOutsideViewport, measureCachedTextWidth } from '../canvasRenderUtils.js';
import { CEL_GROUND_SHADOW } from '../mascot/celArtStyle.js';
import { drawTownPropShape, isTownAlcoveSealRadiating } from './townPropPainters.js';

export { isTownAlcoveSealRadiating };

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

/**
 * Draws all visible interactive town props (all 11 `TOWN_INTERACTIVE_PROP_KINDS`) with soft
 * cel ground shadows, proximity highlight ring, and bilingual `[E]` prompt pill.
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
  const time = nowMs * 0.001;
  const plantedSealsCount = epochState?.plantedSeals.length ?? 0;
  const nearest = findNearestInteractableTownProp(town, cycleLayer, localPlayer);

  for (let i = 0; i < town.props.length; i++) {
    const prop = town.props[i]!;
    if (!isTownPropVisibleInCycle(prop, cycleLayer)) continue;
    const wy = resolveTownPropWorldY(town, prop);
    if (isOutsideViewport(viewport, prop.x, wy - 36, 90, 120)) continue;

    ctx.save();
    ctx.translate(prop.x, wy);

    ctx.fillStyle = CEL_GROUND_SHADOW;
    ctx.beginPath();
    ctx.ellipse(0, 3, 28, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const isFocused = nearest?.propId === prop.propId;
    if (isFocused) {
      ctx.strokeStyle = CANVAS_GOLD;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 3, 36, 11, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    drawTownPropShape(ctx, prop.kind, time, cycleLayer, plantedSealsCount);

    if (isFocused) {
      const label = locale === 'zh-CN' ? prop.labelZh : prop.label;
      const promptText = `[E] ${label}`;
      ctx.font = CANVAS_FONT_BADGE;
      const pillW = Math.max(82, measureCachedTextWidth(ctx, CANVAS_FONT_BADGE, promptText) + 20);
      const pillY = -98 + Math.sin(time * 6) * 2.5;
      ctx.fillStyle = '#FFFDF5';
      ctx.strokeStyle = CEL_INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-pillW * 0.5, pillY, pillW, 22, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = CEL_INK;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(promptText, 0, pillY + 11.5);
    }

    ctx.restore();
  }
  return nearest;
}
