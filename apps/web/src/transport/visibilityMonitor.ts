export interface VisibilityDocumentLike {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', listener: () => void): void;
  removeEventListener(type: 'visibilitychange', listener: () => void): void;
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

export function attachDocumentVisibilityListener(
  onChange: (hidden: boolean, wasHidden: boolean) => void,
): () => void {
  const doc = getVisibilityDocument();
  if (!doc) {
    return () => {};
  }
  let lastHidden = Boolean(doc.hidden);
  const handler = () => {
    const nextHidden = Boolean(doc.hidden);
    const prevHidden = lastHidden;
    lastHidden = nextHidden;
    onChange(nextHidden, prevHidden);
  };
  doc.addEventListener('visibilitychange', handler);
  return () => {
    doc.removeEventListener('visibilitychange', handler);
  };
}

export class VisibilityController {
  private detachFn: (() => void) | null = null;

  attach(onChange: (hidden: boolean, wasHidden: boolean) => void): void {
    this.detach();
    this.detachFn = attachDocumentVisibilityListener(onChange);
  }

  detach(): void {
    if (!this.detachFn) return;
    this.detachFn();
    this.detachFn = null;
  }
}
