import { useEffect, useState } from 'react';

export const SOFT_KEYBOARD_DELTA_PX = 110;
export const COMPACT_IME_VIEWPORT_HEIGHT_PX = 260;

export interface VisualViewportState {
  readonly width: number;
  readonly height: number;
  readonly offsetTop: number;
  readonly offsetLeft: number;
  readonly scale: number;
  readonly isKeyboardOpen: boolean;
}

export interface VisualViewportLike {
  readonly width: number;
  readonly height: number;
  readonly offsetTop: number;
  readonly offsetLeft: number;
  readonly scale: number;
  addEventListener: (type: 'resize' | 'scroll', listener: () => void) => void;
  removeEventListener: (type: 'resize' | 'scroll', listener: () => void) => void;
}

export interface VisualViewportWindowLike {
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly visualViewport?: VisualViewportLike | null;
  readonly document?: {
    readonly documentElement?: {
      readonly clientWidth?: number;
      readonly clientHeight?: number;
    } | null;
  } | null;
  addEventListener: (type: 'resize', listener: () => void) => void;
  removeEventListener: (type: 'resize', listener: () => void) => void;
}

const DEFAULT_VISUAL_VIEWPORT_STATE: VisualViewportState = {
  width: 1024,
  height: 768,
  offsetTop: 0,
  offsetLeft: 0,
  scale: 1,
  isKeyboardOpen: false,
};

function finiteOr(value: number | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function isVisualViewportStateEqual(
  a: VisualViewportState,
  b: VisualViewportState,
): boolean {
  return (
    a.width === b.width &&
    a.height === b.height &&
    a.offsetTop === b.offsetTop &&
    a.offsetLeft === b.offsetLeft &&
    a.scale === b.scale &&
    a.isKeyboardOpen === b.isKeyboardOpen
  );
}

export function readVisualViewportSnapshot(
  win?: VisualViewportWindowLike | null,
): VisualViewportState {
  const target =
    win !== undefined
      ? win
      : typeof window !== 'undefined'
        ? (window as unknown as VisualViewportWindowLike)
        : null;

  if (!target) {
    return DEFAULT_VISUAL_VIEWPORT_STATE;
  }

  const docEl = target.document?.documentElement;
  const layoutWidth = Math.max(finiteOr(target.innerWidth, 0), finiteOr(docEl?.clientWidth, 0));
  const layoutHeight = Math.max(finiteOr(target.innerHeight, 0), finiteOr(docEl?.clientHeight, 0));

  const vv = target.visualViewport ?? null;
  if (!vv) {
    return {
      width: layoutWidth || DEFAULT_VISUAL_VIEWPORT_STATE.width,
      height: layoutHeight || DEFAULT_VISUAL_VIEWPORT_STATE.height,
      offsetTop: 0,
      offsetLeft: 0,
      scale: 1,
      isKeyboardOpen: false,
    };
  }

  const width = finiteOr(vv.width, layoutWidth || DEFAULT_VISUAL_VIEWPORT_STATE.width);
  const height = finiteOr(vv.height, layoutHeight || DEFAULT_VISUAL_VIEWPORT_STATE.height);
  const offsetTop = finiteOr(vv.offsetTop, 0);
  const offsetLeft = finiteOr(vv.offsetLeft, 0);
  const scale = finiteOr(vv.scale, 1);
  const effectiveLayoutHeight = layoutHeight > 0 ? layoutHeight : height;
  const isKeyboardOpen = effectiveLayoutHeight - height > SOFT_KEYBOARD_DELTA_PX;

  return {
    width,
    height,
    offsetTop,
    offsetLeft,
    scale,
    isKeyboardOpen,
  };
}

export function subscribeVisualViewport(
  onUpdate: (next: VisualViewportState) => void,
  win?: VisualViewportWindowLike | null,
): () => void {
  const target =
    win !== undefined
      ? win
      : typeof window !== 'undefined'
        ? (window as unknown as VisualViewportWindowLike)
        : null;

  if (!target) {
    return () => {};
  }

  const handleViewportChange = () => {
    onUpdate(readVisualViewportSnapshot(target));
  };

  const vv = target.visualViewport ?? null;
  if (vv) {
    vv.addEventListener('resize', handleViewportChange);
    vv.addEventListener('scroll', handleViewportChange);
  }
  target.addEventListener('resize', handleViewportChange);

  return () => {
    if (vv) {
      vv.removeEventListener('resize', handleViewportChange);
      vv.removeEventListener('scroll', handleViewportChange);
    }
    target.removeEventListener('resize', handleViewportChange);
  };
}

export function useVisualViewport(win?: VisualViewportWindowLike | null): VisualViewportState {
  const [viewport, setViewport] = useState<VisualViewportState>(() =>
    readVisualViewportSnapshot(win),
  );

  useEffect(() => {
    const sync = (next: VisualViewportState) => {
      setViewport((prev) => (isVisualViewportStateEqual(prev, next) ? prev : next));
    };
    sync(readVisualViewportSnapshot(win));
    return subscribeVisualViewport(sync, win);
  }, [win]);

  return viewport;
}
