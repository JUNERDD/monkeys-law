import { useEffect, useRef } from 'react';

export type ModalEscapeLayer = 'modal' | 'top';

interface ModalEscapeEntry {
  readonly id: number;
  readonly layer: ModalEscapeLayer;
  readonly onClose: () => void;
}

/**
 * LIFO Escape-key coordinator shared by all dismissible modals and drawers.
 * Preserves `top`-over-`modal` layer priority so a `z-50` top modal consumes Escape without
 * closing underlying `z-40` dialogs, and closes only the most recently mounted entry on the
 * active layer.
 */
export class ModalEscapeStack {
  private readonly entries: ModalEscapeEntry[] = [];
  private nextId = 1;
  private attached = false;

  get size(): number {
    return this.entries.length;
  }

  hasAny(): boolean {
    return this.entries.length > 0;
  }

  hasLayer(layer: ModalEscapeLayer): boolean {
    return this.entries.some((entry) => entry.layer === layer);
  }

  register(layer: ModalEscapeLayer, onClose: () => void): () => void {
    const id = this.nextId++;
    this.entries.push({ id, layer, onClose });
    this.syncWindowListener();

    let removed = false;
    return () => {
      if (removed) return;
      removed = true;
      const idx = this.entries.findIndex((entry) => entry.id === id);
      if (idx >= 0) {
        this.entries.splice(idx, 1);
      }
      this.syncWindowListener();
    };
  }

  handleEscape(): boolean {
    const topTarget = this.findTopMostEntry('top') ?? this.findTopMostEntry('modal');
    if (!topTarget) {
      return false;
    }
    topTarget.onClose();
    return true;
  }

  clear(): void {
    this.entries.length = 0;
    this.syncWindowListener();
  }

  private findTopMostEntry(layer: ModalEscapeLayer): ModalEscapeEntry | null {
    for (let i = this.entries.length - 1; i >= 0; i -= 1) {
      const entry = this.entries[i];
      if (entry && entry.layer === layer) {
        return entry;
      }
    }
    return null;
  }

  private readonly onWindowKeyDown = (ev: KeyboardEvent): void => {
    if (
      ev.key !== 'Escape' ||
      ev.defaultPrevented ||
      ev.repeat ||
      ev.isComposing ||
      ev.keyCode === 229
    ) {
      return;
    }
    if (this.handleEscape()) {
      ev.preventDefault();
    }
  };

  private syncWindowListener(): void {
    if (typeof window === 'undefined') {
      return;
    }
    if (this.entries.length > 0 && !this.attached) {
      window.addEventListener('keydown', this.onWindowKeyDown);
      this.attached = true;
    } else if (this.entries.length === 0 && this.attached) {
      window.removeEventListener('keydown', this.onWindowKeyDown);
      this.attached = false;
    }
  }
}

export const globalModalEscapeStack = new ModalEscapeStack();

export function useModalEscape(
  enabled: boolean,
  layer: ModalEscapeLayer,
  onClose: (() => void) | undefined,
): void {
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  const active = enabled && onClose !== undefined;

  useEffect(() => {
    if (!active) {
      return undefined;
    }
    return globalModalEscapeStack.register(layer, () => {
      onCloseRef.current?.();
    });
  }, [active, layer]);
}
