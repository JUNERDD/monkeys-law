import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react';
import {
  DEFAULT_STAGE_RECT,
  INITIAL_PAN_ZOOM_TRANSFORM,
  TouchPanZoomController,
  WORLD_MAP_CLICK_SUPPRESS_MS,
  WORLD_MAP_DOUBLE_TAP_MAX_DIST_PX,
  WORLD_MAP_DOUBLE_TAP_WINDOW_MS,
  WORLD_MAP_DRAG_THRESHOLD_PX,
  WORLD_MAP_MAX_SCALE,
  WORLD_MAP_MIN_SCALE,
  WORLD_MAP_ZOOM_STEP,
  clampPanOffset,
  clampPanZoomScale,
} from './touchPanZoomController.js';
import type {
  ClickEventLike,
  PanZoomTransform,
  PointerLike,
  StageRectLike,
  TouchPanZoomControllerOptions,
} from './touchPanZoomController.js';

export {
  DEFAULT_STAGE_RECT,
  INITIAL_PAN_ZOOM_TRANSFORM,
  TouchPanZoomController,
  WORLD_MAP_CLICK_SUPPRESS_MS,
  WORLD_MAP_DOUBLE_TAP_MAX_DIST_PX,
  WORLD_MAP_DOUBLE_TAP_WINDOW_MS,
  WORLD_MAP_DRAG_THRESHOLD_PX,
  WORLD_MAP_MAX_SCALE,
  WORLD_MAP_MIN_SCALE,
  WORLD_MAP_ZOOM_STEP,
  clampPanOffset,
  clampPanZoomScale,
};
export type {
  ClickEventLike,
  PanZoomTransform,
  PointerLike,
  StageRectLike,
  TouchPanZoomControllerOptions,
};

export interface UseTouchPanZoomResult {
  readonly transform: PanZoomTransform;
  readonly isZoomedOrPanned: boolean;
  readonly stageRef: { current: HTMLDivElement | null };
  readonly mapPlaneStyle: CSSProperties;
  readonly zoomIn: () => void;
  readonly zoomOut: () => void;
  readonly reset: () => void;
  readonly onPointerDown: (ev: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerMove: (ev: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerUp: (ev: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onPointerCancel: (ev: ReactPointerEvent<HTMLDivElement>) => void;
  readonly onClickCapture: (ev: ReactMouseEvent<HTMLDivElement>) => void;
}

export interface PanZoomWindowLike {
  readonly addEventListener: (type: string, listener: EventListener) => void;
  readonly removeEventListener: (type: string, listener: EventListener) => void;
}

/**
 * Attaches global window pointer-end / blur / pagehide safety listeners so uncaptured
 * `<8px` pointers released off-stage or interrupted by focus loss never wedge pinch state.
 */
export function attachPanZoomWindowListeners(
  target: PanZoomWindowLike,
  readController: () => TouchPanZoomController | null,
): () => void {
  const onPointerEnd: EventListener = (ev) => {
    const pointerEv = ev as unknown as PointerLike;
    if (typeof pointerEv.pointerId === 'number') {
      readController()?.handlePointerUp(pointerEv, true);
    }
  };
  const onFocusLoss: EventListener = () => {
    readController()?.cancelAllPointers();
  };

  target.addEventListener('pointerup', onPointerEnd);
  target.addEventListener('pointercancel', onPointerEnd);
  target.addEventListener('blur', onFocusLoss);
  target.addEventListener('pagehide', onFocusLoss);

  return () => {
    target.removeEventListener('pointerup', onPointerEnd);
    target.removeEventListener('pointercancel', onPointerEnd);
    target.removeEventListener('blur', onFocusLoss);
    target.removeEventListener('pagehide', onFocusLoss);
    readController()?.cancelAllPointers();
  };
}

export function useTouchPanZoom(): UseTouchPanZoomResult {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [transform, setTransform] = useState<PanZoomTransform>(INITIAL_PAN_ZOOM_TRANSFORM);
  const controllerRef = useRef<TouchPanZoomController | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    return attachPanZoomWindowListeners(window, () => controllerRef.current);
  }, []);

  const getController = useCallback((): TouchPanZoomController => {
    if (controllerRef.current === null) {
      controllerRef.current = new TouchPanZoomController({
        getStageRect: () => stageRef.current?.getBoundingClientRect() ?? DEFAULT_STAGE_RECT,
        onTransformChange: (next) => setTransform(next),
      });
    }
    return controllerRef.current;
  }, []);

  const onPointerDown = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      getController().handlePointerDown(ev);
    },
    [getController],
  );

  const onPointerMove = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      getController().handlePointerMove(ev);
    },
    [getController],
  );

  const onPointerUp = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      getController().handlePointerUp(ev, false);
    },
    [getController],
  );

  const onPointerCancel = useCallback(
    (ev: ReactPointerEvent<HTMLDivElement>) => {
      getController().handlePointerUp(ev, true);
    },
    [getController],
  );

  const onClickCapture = useCallback(
    (ev: ReactMouseEvent<HTMLDivElement>) => {
      getController().handleClickCapture(ev);
    },
    [getController],
  );

  const zoomIn = useCallback(() => {
    getController().zoomIn();
  }, [getController]);

  const zoomOut = useCallback(() => {
    getController().zoomOut();
  }, [getController]);

  const reset = useCallback(() => {
    getController().reset();
  }, [getController]);

  const isZoomedOrPanned =
    Math.abs(transform.scale - 1) > 0.005 ||
    Math.abs(transform.tx) > 0.5 ||
    Math.abs(transform.ty) > 0.5;

  const mapPlaneStyle = useMemo<CSSProperties>(
    () => ({
      transform: `translate3d(${transform.tx.toFixed(2)}px, ${transform.ty.toFixed(2)}px, 0) scale(${transform.scale.toFixed(4)})`,
      transformOrigin: 'center center',
    }),
    [transform.tx, transform.ty, transform.scale],
  );

  return {
    transform,
    isZoomedOrPanned,
    stageRef,
    mapPlaneStyle,
    zoomIn,
    zoomOut,
    reset,
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onClickCapture,
  };
}
