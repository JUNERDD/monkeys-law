type Direction = 'left' | 'right' | 'up' | 'down';

const DIRECTIONS: Readonly<Record<string, Direction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  a: 'left',
  d: 'right',
  w: 'up',
  s: 'down',
};
const CONTROLS =
  'button, input, select, textarea, a[href], summary, [contenteditable="true"], [tabindex]';
const scopes = new Set<HTMLElement>();
let activation: HTMLElement | null = null;
let returningTo: HTMLElement | null = null;

function syncDialogState(doc: Document): void {
  doc.documentElement.toggleAttribute(
    'data-game-dialog',
    Array.from(scopes).some((el) => el.isConnected && !el.dataset.gameScreen),
  );
}

function activeScope(): HTMLElement | null {
  let top: HTMLElement | null = null;
  for (const node of scopes) {
    if (!node.isConnected) continue;
    if (!top || top.contains(node) || (!node.contains(top) && priority(node) >= priority(top))) {
      top = node;
    }
  }
  return top;
}

function priority(node: HTMLElement): number {
  if (node.dataset.gameScreen) return 0;
  return node.dataset.modalLayer === 'top' ? 2 : 1;
}

function isAvailable(node: HTMLElement, forArrow = false): boolean {
  return (
    (node.tabIndex >= 0 || (forArrow && node.hasAttribute('data-game-arrow-stop'))) &&
    !node.matches(':disabled') &&
    !node.closest('[hidden], [inert], [aria-hidden="true"]') &&
    node.getClientRects().length > 0 &&
    getComputedStyle(node).visibility !== 'hidden'
  );
}

function controls(scope: HTMLElement, forArrow = false): HTMLElement[] {
  return Array.from(scope.querySelectorAll<HTMLElement>(CONTROLS)).filter((el) =>
    isAvailable(el, forArrow),
  );
}

function focusInitial(scope: HTMLElement): void {
  const items = controls(scope);
  const first =
    items.find((item) => item.hasAttribute('data-game-initial')) ??
    items.find((item) => !item.matches('input, textarea, select, [contenteditable]')) ??
    scope;
  first.focus({ preventScroll: true });
}

/** Dismiss the native editing keyboard while preserving the opener of the match menu. */
export function releaseFocusForDialog(): void {
  if (typeof document === 'undefined' || !(document.activeElement instanceof HTMLElement)) return;
  returningTo = document.activeElement;
  returningTo.blur();
}

/** React callback ref for a screen or modal. The foremost mounted scope owns menu navigation. */
export function gameMenuScope(node: HTMLElement | null): (() => void) | undefined {
  if (!node) return;
  const doc = node.ownerDocument;
  const current =
    doc.activeElement instanceof HTMLElement && doc.activeElement !== doc.body
      ? doc.activeElement
      : null;
  const previous =
    [activation, current, returningTo].find(
      (element) => element?.isConnected && !node.contains(element),
    ) ?? null;
  returningTo = null;
  node.tabIndex = -1;
  scopes.add(node);
  syncDialogState(doc);
  if (activeScope() === node && !node.contains(doc.activeElement)) focusInitial(node);
  return () => {
    const wasTop = activeScope() === node;
    scopes.delete(node);
    syncDialogState(doc);
    if (!wasTop) return;
    returningTo = previous;
    queueMicrotask(() => {
      if (returningTo === previous) returningTo = null;
      const next = activeScope();
      // Another screen or nested dialog may have taken focus during the same commit.
      if (doc.activeElement !== doc.body && doc.activeElement?.isConnected) return;
      if (
        previous?.isConnected &&
        (!next ||
          next.contains(previous) ||
          (next.dataset.gameScreen === 'lobby' && previous.hasAttribute('data-game-canvas'))) &&
        isAvailable(previous)
      ) {
        previous.focus({ preventScroll: true });
      } else if (next) {
        focusInitial(next);
      } else {
        doc.querySelector<HTMLElement>('[data-game-canvas]')?.focus({ preventScroll: true });
      }
    });
  };
}

type Rect = Pick<DOMRectReadOnly, 'left' | 'right' | 'top' | 'bottom'>;

/** Choose the closest control ahead, preferring a shared row/column and then diagonal distance. */
export function directionalIndex(
  origin: Rect,
  candidates: readonly Rect[],
  direction: Direction,
): number {
  const horizontal = direction === 'left' || direction === 'right';
  const sign = direction === 'up' || direction === 'left' ? -1 : 1;
  const [u, v] = horizontal ? (['left', 'right'] as const) : (['top', 'bottom'] as const);
  const [a, b] = horizontal ? (['top', 'bottom'] as const) : (['left', 'right'] as const);
  let best = -1;
  let bestScore = Infinity;
  let bestAligned = false;
  for (let i = 0; i < candidates.length; i++) {
    const rect = candidates[i]!;
    const forward = (sign * (rect[u] + rect[v] - origin[u] - origin[v])) / 2;
    if (forward < 1) continue;
    const sideGap = Math.max(0, rect[a] - origin[b], origin[a] - rect[b]);
    const side = Math.abs(rect[a] + rect[b] - origin[a] - origin[b]) / 2;
    const score = forward + side * 0.6 + sideGap * 4;
    const aligned = sideGap === 0;
    if ((!bestAligned && aligned) || (aligned === bestAligned && score < bestScore)) {
      bestAligned = aligned;
      best = i;
      bestScore = score;
    }
  }
  return best;
}

function moveFocus(node: HTMLElement | undefined): void {
  if (!node) return;
  node.focus({ preventScroll: true });
  node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
}

export function installGameKeyboard(root: HTMLElement): () => void {
  const doc = root.ownerDocument;
  const rememberTrigger = (event: Event) => {
    activation =
      event.target instanceof Element && root.contains(event.target)
        ? event.target.closest<HTMLElement>(CONTROLS)
        : null;
  };
  const onClick = (event: MouseEvent) => {
    const target = activation;
    queueMicrotask(() => {
      if (!target || activation !== target) return;
      activation = null;
      // HUD controls release pointer focus for immediate movement. Keep keyboard activation
      // selected when a control releases focus without opening a new screen.
      if (event.detail || doc.activeElement !== doc.body || !isAvailable(target)) return;
      const scope = activeScope();
      if (!scope || scope.contains(target)) target.focus({ preventScroll: true });
    });
  };

  const onKey = (event: KeyboardEvent) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.keyCode === 229 ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    )
      return;
    const focused = doc.activeElement instanceof HTMLElement ? doc.activeElement : null;
    if (focused && focused !== doc.body && !root.contains(focused)) return;
    const scope = activeScope();
    const canvas = root.querySelector<HTMLElement>('[data-game-canvas]');
    const playing = !scope || scope.dataset.gameScreen === 'lobby';
    const onPlayfield = playing && (focused === canvas || focused === doc.body);
    if (onPlayfield) {
      if (scope && event.key === 'Escape') {
        event.preventDefault();
        focusInitial(scope);
        return;
      }
      // Forward Tab in lobby warmup is its settings shortcut. Shift+Tab returns to the lobby bar.
      if (event.key !== 'Tab' || (scope && !event.shiftKey)) return;
    }
    if (
      !onPlayfield &&
      playing &&
      event.key === 'Escape' &&
      focused &&
      !focused.matches('input, select, textarea, [contenteditable]')
    ) {
      event.preventDefault();
      canvas?.focus({ preventScroll: true });
      return;
    }
    if (event.key === 'Tab') {
      const items = controls(scope ?? root);
      const index = focused ? items.indexOf(focused) : -1;
      if (!items.length) {
        if (scope) event.preventDefault();
        return;
      }
      const next =
        index < 0
          ? event.shiftKey
            ? items.length - 1
            : 0
          : (index + (event.shiftKey ? -1 : 1) + items.length) % items.length;
      event.preventDefault();
      moveFocus(items[next]);
      return;
    }
    if (
      focused?.matches('input, textarea, select, [contenteditable]') ||
      focused?.isContentEditable
    )
      return;
    if (event.repeat && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      return;
    }
    const direction = DIRECTIONS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
    if (!direction || event.shiftKey) return;
    const region = scope ?? root;
    event.preventDefault();
    if (!focused || !region.contains(focused) || focused === region) {
      focusInitial(region);
      return;
    }
    const items = controls(region, true);
    const index = directionalIndex(
      focused.getBoundingClientRect(),
      items.map((el) => el.getBoundingClientRect()),
      direction,
    );
    moveFocus(items[index]);
  };

  doc.addEventListener('click', rememberTrigger, true);
  doc.addEventListener('click', onClick);
  doc.addEventListener('keydown', onKey);
  return () => {
    doc.removeEventListener('click', rememberTrigger, true);
    doc.removeEventListener('click', onClick);
    doc.removeEventListener('keydown', onKey);
  };
}
