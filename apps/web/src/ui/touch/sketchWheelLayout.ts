import { clamp } from '@monkeys-law/shared';
import { TOUCH_WHEEL_RADIUS_PX } from '../../input/sketchWheelHelpers.js';

export const SKETCH_WHEEL_SIZE_PX = TOUCH_WHEEL_RADIUS_PX * 2 + 12;
const ATTACH_BAR_HEIGHT_PX = 42;
const WHEEL_ATTACH_GAP_PX = 6;
export const ATTACH_BAR_EST_WIDTH_PX = 312;
const WHEEL_HEADER_CLEARANCE_PX = 52;
const WHEEL_SIDE_BEZEL_MIN_PX = 108;

export interface SketchWheelLayoutParams {
  readonly anchorX?: number;
  readonly anchorY?: number;
  readonly viewportWidth: number;
  readonly viewportHeight: number;
  readonly leftHandedMirror: boolean;
  readonly safeTop?: number;
  readonly safeBottom?: number;
  readonly safeLeft?: number;
  readonly safeRight?: number;
}

export interface ClampedSketchWheelLayout {
  readonly wheelCenterX: number;
  readonly wheelCenterY: number;
  readonly wheelLeft: number;
  readonly wheelTop: number;
  readonly attachLeft: number;
  readonly attachTop: number;
  readonly attachMaxWidth: number;
}

/**
 * Computes viewport-clamped fixed coordinates for the radial wheel and attachment pill bar so all
 * 6 sectors, center cancel deadzone, and attachment pills remain 100% visible below `TouchHudHeader`
 * (`y >= safeTop + 52px`) and clear of side bezels on both `844x390` landscape and `375x667` portrait.
 */
export function computeClampedSketchWheelLayout(
  params: SketchWheelLayoutParams,
): ClampedSketchWheelLayout {
  const vw =
    Number.isFinite(params.viewportWidth) && params.viewportWidth > 0 ? params.viewportWidth : 844;
  const vh =
    Number.isFinite(params.viewportHeight) && params.viewportHeight > 0
      ? params.viewportHeight
      : 390;
  const safeTop = Math.max(0, params.safeTop ?? 0);
  const safeBottom = Math.max(0, params.safeBottom ?? 0);
  const safeLeft = Math.max(0, params.safeLeft ?? 0);
  const safeRight = Math.max(0, params.safeRight ?? 0);

  const halfWheel = SKETCH_WHEEL_SIZE_PX * 0.5;
  const sideGuard = Math.min(WHEEL_SIDE_BEZEL_MIN_PX, Math.max(halfWheel, vw * 0.35));
  const minCenterX = safeLeft + sideGuard;
  const maxCenterX = vw - safeRight - sideGuard;
  const defaultCenterX = params.leftHandedMirror ? safeLeft + 140 : vw - safeRight - 140;
  const rawCenterX =
    typeof params.anchorX === 'number' && Number.isFinite(params.anchorX) && params.anchorX > 0
      ? params.anchorX
      : defaultCenterX;
  const wheelCenterX = Math.round(
    minCenterX <= maxCenterX ? clamp(rawCenterX, minCenterX, maxCenterX) : vw * 0.5,
  );

  const minTop = safeTop + WHEEL_HEADER_CLEARANCE_PX;
  const maxBottom = vh - safeBottom - 12;
  const minCenterY = minTop + halfWheel;
  const maxCenterY = maxBottom - ATTACH_BAR_HEIGHT_PX - WHEEL_ATTACH_GAP_PX - halfWheel;
  const defaultCenterY = Math.round((minTop + maxBottom - ATTACH_BAR_HEIGHT_PX) * 0.5);
  const rawCenterY =
    typeof params.anchorY === 'number' && Number.isFinite(params.anchorY) && params.anchorY > 0
      ? params.anchorY
      : defaultCenterY;
  const wheelCenterY = Math.round(
    minCenterY <= maxCenterY ? clamp(rawCenterY, minCenterY, maxCenterY) : minCenterY,
  );

  const wheelLeft = Math.round(wheelCenterX - halfWheel);
  const wheelTop = Math.round(wheelCenterY - halfWheel);
  const attachMaxWidth = Math.max(SKETCH_WHEEL_SIZE_PX, vw - safeLeft - safeRight - 24);
  const attachWidth = Math.min(ATTACH_BAR_EST_WIDTH_PX, attachMaxWidth);
  const minAttachLeft = safeLeft + 12;
  const maxAttachLeft = Math.max(minAttachLeft, vw - safeRight - attachWidth - 12);
  const attachLeft = Math.round(
    clamp(wheelCenterX - attachWidth * 0.5, minAttachLeft, maxAttachLeft),
  );
  const attachTop = Math.round(
    Math.min(
      wheelTop + SKETCH_WHEEL_SIZE_PX + WHEEL_ATTACH_GAP_PX,
      maxBottom - ATTACH_BAR_HEIGHT_PX,
    ),
  );

  return {
    wheelCenterX,
    wheelCenterY,
    wheelLeft,
    wheelTop,
    attachLeft,
    attachTop,
    attachMaxWidth: attachWidth,
  };
}
