import type { SketchAttachment } from '@monkeys-law/shared';
import { useCallback, useEffect, useState } from 'react';
import type { MouseEvent as ReactMouseEvent, PointerEvent as ReactPointerEvent } from 'react';
import type { SketchInputController } from '../../input/sketchInputController.js';
import { readSafeAreaInsetsFromDom } from '../app/arenaSafeInsets.js';
import { readDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import {
  SketchTouchGestureMachine,
  type SketchTouchGestureMode,
  type SketchTouchPointerLike,
  type SketchTouchViewState,
} from './sketchTouchGestureMachine.js';
import { computeClampedSketchWheelLayout } from './sketchWheelLayout.js';

export type { SketchTouchGestureMode, SketchTouchPointerLike };

export interface UseSketchTouchGestureParams {
  readonly sketchController: SketchInputController | null;
  readonly playerCanSketch: boolean;
  readonly canTrigger: boolean;
  readonly leftHandedMirror?: boolean;
  readonly onHaptic?: ((kind: 'tap' | 'confirm' | 'cancel') => void) | undefined;
  readonly onFreehandActiveChange?: ((active: boolean) => void) | undefined;
}

function resolveLiveWheelCenter(
  anchorX: number,
  anchorY: number,
  leftHandedMirror: boolean,
): { readonly x: number; readonly y: number } {
  const { viewportWidth, viewportHeight } = readDeviceCapabilities();
  const safe = readSafeAreaInsetsFromDom();
  const layout = computeClampedSketchWheelLayout({
    anchorX,
    anchorY,
    viewportWidth,
    viewportHeight,
    leftHandedMirror,
    safeTop: safe.top,
    safeBottom: safe.bottom,
    safeLeft: safe.left,
    safeRight: safe.right,
  });
  return { x: layout.wheelCenterX, y: layout.wheelCenterY };
}

export function useSketchTouchGesture({
  sketchController,
  playerCanSketch,
  canTrigger,
  leftHandedMirror = false,
  onHaptic,
  onFreehandActiveChange,
}: UseSketchTouchGestureParams) {
  const [machine] = useState(
    () =>
      new SketchTouchGestureMachine({
        getController: () => sketchController,
        canTrigger: () => canTrigger,
        getWheelCenter: (ax, ay) => resolveLiveWheelCenter(ax, ay, leftHandedMirror),
        onStateChange: () => {},
        onHaptic: (kind) => onHaptic?.(kind),
        onFreehandActiveChange: (active) => onFreehandActiveChange?.(active),
      }),
  );

  const [view, setView] = useState<SketchTouchViewState>(() => machine.getState());
  const [countdown, setCountdown] = useState<{ readonly ms: number; readonly ratio: number }>({
    ms: 0,
    ratio: 0,
  });

  useEffect(() => {
    machine.setHost({
      getController: () => sketchController,
      canTrigger: () => canTrigger,
      getWheelCenter: (ax, ay) => resolveLiveWheelCenter(ax, ay, leftHandedMirror),
      onStateChange: setView,
      onHaptic: (kind) => onHaptic?.(kind),
      onFreehandActiveChange: (active) => onFreehandActiveChange?.(active),
    });
  }, [canTrigger, leftHandedMirror, machine, onFreehandActiveChange, onHaptic, sketchController]);

  useEffect(() => {
    if (!sketchController) return undefined;
    machine.syncControllerColor();
    const unsubState = sketchController.subscribeTouchState((active) => {
      machine.handleControllerTouchState(active);
    });
    const unsubInterrupt = sketchController.subscribeTouchInterrupt(() => {
      machine.handleInterrupt();
    });
    return () => {
      unsubState();
      unsubInterrupt();
    };
  }, [machine, sketchController]);

  useEffect(() => {
    if (!playerCanSketch) {
      machine.handleDisabled();
    }
  }, [machine, playerCanSketch]);

  useEffect(
    () => () => {
      machine.dispose();
    },
    [machine],
  );

  useEffect(() => {
    if (view.mode !== 'freehand_active' || !sketchController) return undefined;
    const id = setInterval(() => {
      const cd = sketchController.getSecondStrokeCountdown();
      setCountdown({
        ms: cd.awaiting ? Math.ceil(cd.remainingMs) : 0,
        ratio: cd.awaiting ? cd.timeLeftRatio : 0,
      });
    }, 60);
    return () => clearInterval(id);
  }, [sketchController, view.mode]);

  useEffect(() => {
    if (
      (view.mode !== 'pending_tap' && view.mode !== 'wheel_active') ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return undefined;
    }
    const onMove = (e: PointerEvent) => machine.pointerMove(e);
    const onUp = (e: PointerEvent) => machine.pointerUp(e);
    const onCancel = (e: PointerEvent) => machine.pointerCancel(e);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
    };
  }, [machine, view.mode]);

  const handleTriggerPointerDown = useCallback(
    (ev: ReactPointerEvent<HTMLButtonElement>) => {
      if (!machine.pointerDown(ev)) return;
      ev.preventDefault?.();
      ev.stopPropagation?.();
      try {
        ev.currentTarget?.setPointerCapture?.(ev.pointerId);
      } catch {
        // Synthetic test environments may omit or reject pointer capture.
      }
    },
    [machine],
  );

  const handleGestureMove = useCallback(
    (ev: SketchTouchPointerLike) => {
      machine.pointerMove(ev);
    },
    [machine],
  );

  const handleGestureUp = useCallback(
    (ev: SketchTouchPointerLike) => {
      machine.pointerUp(ev);
    },
    [machine],
  );

  const handleGestureCancel = useCallback(
    (ev: SketchTouchPointerLike) => {
      machine.pointerCancel(ev);
    },
    [machine],
  );

  const handleSelectAttachment = useCallback(
    (att: SketchAttachment) => {
      machine.selectAttachment(att);
    },
    [machine],
  );

  const handleCycleColor = useCallback(() => {
    machine.cycleColor();
  }, [machine]);

  const handleCommitFreehand = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      machine.commitFreehand();
    },
    [machine],
  );

  const handleCancelFreehand = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      machine.cancelFreehand();
    },
    [machine],
  );

  const activeFreehand = view.mode === 'freehand_active';
  const liveCountdown =
    activeFreehand && sketchController ? sketchController.getSecondStrokeCountdown() : null;
  const countdownMs = activeFreehand
    ? Math.max(countdown.ms, liveCountdown?.awaiting ? Math.ceil(liveCountdown.remainingMs) : 0)
    : 0;
  const countdownRatio = activeFreehand
    ? liveCountdown?.awaiting
      ? liveCountdown.timeLeftRatio
      : countdown.ratio
    : 0;

  return {
    mode: view.mode,
    selectedIndex: view.selectedIndex,
    inCancelDeadzone: view.inCancelDeadzone,
    selectedAttachment: view.selectedAttachment,
    selectedColor: view.selectedColor,
    previewDraft: view.previewDraft,
    anchorX: view.anchorX,
    anchorY: view.anchorY,
    countdownMs,
    countdownRatio,
    handleTriggerPointerDown,
    handleGestureMove,
    handleGestureUp,
    handleGestureCancel,
    handleSelectAttachment,
    handleCycleColor,
    handleCommitFreehand,
    handleCancelFreehand,
  };
}
