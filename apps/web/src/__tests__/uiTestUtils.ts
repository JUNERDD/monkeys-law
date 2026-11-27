import { DEFAULT_ROOM_CONFIG } from '@monkeys-law/shared';
import type { RoomStatePayload } from '@monkeys-law/shared';
import { Fragment, cloneElement, createElement, isValidElement } from 'react';
import type { ReactElement, ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { I18nProvider } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';

export function makeRoomState(overrides: Partial<RoomStatePayload> = {}): RoomStatePayload {
  return {
    roomCode: 'SIDE1',
    roomId: 'room_side',
    matchId: 'match_side',
    phase: 'LOBBY_WARMUP',
    phaseTimeLeftSec: 0,
    round: 1,
    totalRounds: 5,
    hostPlayerId: 'p1',
    config: { ...DEFAULT_ROOM_CONFIG },
    players: [
      {
        id: 'p1',
        name: 'HostHero',
        color: '#FF595E',
        fighterId: 'bramble',
        isBot: false,
        isHost: true,
        connected: true,
        score: 0,
        lifecycle: 'ALIVE',
      },
      {
        id: 'p2',
        name: 'BotBrawler',
        color: '#54D6B4',
        fighterId: 'peachy',
        isBot: true,
        isHost: false,
        connected: true,
        score: 0,
        lifecycle: 'ALIVE',
      },
    ],
    activeRules: [],
    wishSlots: [],
    llmStatus: { llmMode: 'fallback_only', hasHostKey: false },
    ...overrides,
  };
}

export class MemoryStorage implements Storage {
  private readonly store = new Map<string, string>();
  get length(): number {
    return this.store.size;
  }
  clear(): void {
    this.store.clear();
  }
  getItem(key: string): string | null {
    return this.store.get(key) ?? null;
  }
  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }
  removeItem(key: string): void {
    this.store.delete(key);
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

export function renderWithLocale(locale: Locale, element: ReactElement): string {
  return renderToStaticMarkup(createElement(I18nProvider, { initialLocale: locale }, element))
    .replaceAll('&#x27;', "'")
    .replaceAll('&amp;', '&')
    .replaceAll('&quot;', '"');
}

interface CaptureSlot {
  node: CapturedTree;
}

type CapturedTree =
  | string
  | number
  | boolean
  | null
  | undefined
  | readonly CapturedTree[]
  | { readonly __slot: CaptureSlot }
  | { readonly __el: ReactElement<Record<string, unknown>>; readonly __children: CapturedTree };

function isFunctionComponent(type: unknown): type is (props: Record<string, unknown>) => ReactNode {
  return (
    typeof type === 'function' &&
    !(type.prototype && (type.prototype as Record<string, unknown>)['isReactComponent'])
  );
}

function resolveFunctionComponent(
  type: unknown,
): ((props: Record<string, unknown>) => ReactNode) | null {
  if (isFunctionComponent(type)) {
    return type;
  }
  if (typeof type === 'object' && type !== null && 'type' in type) {
    const inner = (type as { readonly type?: unknown }).type;
    if (isFunctionComponent(inner)) {
      return inner;
    }
  }
  return null;
}

function wrapNodeForCapture(node: ReactNode): {
  readonly renderable: ReactNode;
  readonly captured: CapturedTree;
} {
  if (
    node == null ||
    typeof node === 'boolean' ||
    typeof node === 'string' ||
    typeof node === 'number'
  ) {
    return { renderable: node, captured: node };
  }
  if (Array.isArray(node)) {
    const renderables: ReactNode[] = [];
    const capturedItems: CapturedTree[] = [];
    for (const child of node) {
      const wrapped = wrapNodeForCapture(child);
      renderables.push(wrapped.renderable);
      capturedItems.push(wrapped.captured);
    }
    return { renderable: renderables, captured: capturedItems };
  }
  if (!isValidElement<Record<string, unknown>>(node)) {
    return { renderable: node, captured: null };
  }

  if (node.type === Fragment) {
    const wrappedChildren = wrapNodeForCapture(node.props['children'] as ReactNode);
    const renderable = Array.isArray(wrappedChildren.renderable)
      ? createElement(Fragment, { key: node.key }, ...wrappedChildren.renderable)
      : createElement(Fragment, { key: node.key }, wrappedChildren.renderable);
    return {
      renderable,
      captured: wrappedChildren.captured,
    };
  }

  const fnComponent = resolveFunctionComponent(node.type);
  if (fnComponent) {
    const slot: CaptureSlot = { node: null };
    return {
      renderable: createElement(CaptureProxy, {
        key: node.key,
        component: fnComponent,
        componentProps: node.props,
        slot,
      }),
      captured: { __slot: slot },
    };
  }

  if ('children' in node.props) {
    const wrappedChildren = wrapNodeForCapture(node.props['children'] as ReactNode);
    const renderable = Array.isArray(wrappedChildren.renderable)
      ? cloneElement(node, undefined, ...wrappedChildren.renderable)
      : cloneElement(node, undefined, wrappedChildren.renderable);
    return {
      renderable,
      captured: { __el: node, __children: wrappedChildren.captured },
    };
  }

  return {
    renderable: node,
    captured: { __el: node, __children: undefined },
  };
}

function CaptureProxy({
  component,
  componentProps,
  slot,
}: {
  readonly component: (props: Record<string, unknown>) => ReactNode;
  readonly componentProps: Record<string, unknown>;
  readonly slot: CaptureSlot;
}): ReactNode {
  const rendered = component(componentProps);
  const wrapped = wrapNodeForCapture(rendered);
  slot.node = wrapped.captured;
  return wrapped.renderable;
}

function materializeCapturedTree(tree: CapturedTree): ReactNode {
  if (
    tree == null ||
    typeof tree === 'boolean' ||
    typeof tree === 'string' ||
    typeof tree === 'number'
  ) {
    return tree;
  }
  if (Array.isArray(tree)) {
    return tree.map(materializeCapturedTree);
  }
  if ('__slot' in tree) {
    return materializeCapturedTree(tree.__slot.node);
  }
  if ('__el' in tree) {
    if (tree.__children === undefined) {
      return tree.__el;
    }
    return cloneElement(tree.__el, undefined, materializeCapturedTree(tree.__children));
  }
  return null;
}

/**
 * Renders a component tree under `I18nProvider` with real React hooks/context per component
 * and resolves all nested function components into their live host ReactElement tree.
 */
export function captureElementTree(locale: Locale, renderFn: () => ReactNode): ReactNode {
  const rootSlot: CaptureSlot = { node: null };
  function CaptureHost() {
    const rendered = renderFn();
    const wrapped = wrapNodeForCapture(rendered);
    rootSlot.node = wrapped.captured;
    return wrapped.renderable;
  }
  renderToStaticMarkup(
    createElement(I18nProvider, { initialLocale: locale }, createElement(CaptureHost)),
  );
  return materializeCapturedTree(rootSlot.node);
}

export function extractNodeText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractNodeText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractNodeText(node.props.children);
  }
  return '';
}

export function findElements(
  node: ReactNode,
  predicate: (el: ReactElement<Record<string, unknown>>) => boolean,
  acc: ReactElement<Record<string, unknown>>[] = [],
): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) {
    for (const child of node) {
      findElements(child, predicate, acc);
    }
    return acc;
  }
  if (isValidElement<Record<string, unknown>>(node)) {
    if (predicate(node)) {
      acc.push(node);
    }
    findElements(node.props['children'] as ReactNode, predicate, acc);
  }
  return acc;
}
