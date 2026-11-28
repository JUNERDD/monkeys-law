export type VisibilityWakeSource = 'pageshow' | 'online';

export interface VisibilityDocumentLike {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
}

export interface PageShowEventLike {
  readonly persisted?: boolean;
}

export interface VisibilityWindowLike {
  addEventListener(type: string, listener: (ev?: PageShowEventLike) => void): void;
  removeEventListener(type: string, listener: (ev?: PageShowEventLike) => void): void;
}

export function getVisibilityDocument(): VisibilityDocumentLike | null {
  if (
    typeof document === 'undefined' ||
    typeof document.addEventListener !== 'function' ||
    typeof document.removeEventListener !== 'function'
  ) {
    return null;
  }
  return document;
}

export function getVisibilityWindow(): VisibilityWindowLike | null {
  if (
    typeof window === 'undefined' ||
    typeof window.addEventListener !== 'function' ||
    typeof window.removeEventListener !== 'function'
  ) {
    return null;
  }
  return window as unknown as VisibilityWindowLike;
}

export function attachDocumentVisibilityListener(
  onChange: (hidden: boolean, wasHidden: boolean) => void,
  onWake?: (source: VisibilityWakeSource) => void,
): () => void {
  const doc = getVisibilityDocument();
  const win = onWake ? getVisibilityWindow() : null;
  if (!doc && !win) {
    return () => {};
  }

  let lastHidden = Boolean(doc?.hidden);
  const cleanups: Array<() => void> = [];

  if (doc) {
    const onVisibilityChange = () => {
      const nextHidden = Boolean(doc.hidden);
      const prevHidden = lastHidden;
      lastHidden = nextHidden;
      onChange(nextHidden, prevHidden);
    };
    doc.addEventListener('visibilitychange', onVisibilityChange);
    cleanups.push(() => {
      doc.removeEventListener('visibilitychange', onVisibilityChange);
    });
  }

  if (win && onWake) {
    const onPageShow = (ev?: PageShowEventLike) => {
      if (!ev?.persisted) {
        return;
      }
      if (doc) {
        lastHidden = Boolean(doc.hidden);
      }
      onWake('pageshow');
    };
    const onOnline = () => {
      onWake('online');
    };
    win.addEventListener('pageshow', onPageShow);
    win.addEventListener('online', onOnline);
    cleanups.push(() => {
      win.removeEventListener('pageshow', onPageShow);
      win.removeEventListener('online', onOnline);
    });
  }

  return () => {
    for (const detach of cleanups) {
      detach();
    }
    cleanups.length = 0;
  };
}

export class VisibilityController {
  private detachFn: (() => void) | null = null;

  attach(
    onChange: (hidden: boolean, wasHidden: boolean) => void,
    onWake?: (source: VisibilityWakeSource) => void,
  ): void {
    this.detach();
    this.detachFn = attachDocumentVisibilityListener(onChange, onWake);
  }

  detach(): void {
    if (!this.detachFn) return;
    this.detachFn();
    this.detachFn = null;
  }
}
