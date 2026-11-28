import { PVE_KINGDOMS, PVE_WORLD_MAP_NODES, PVE_WORLD_MAP_NODE_BY_ID } from '@monkeys-law/shared';
import type { PveKingdomId, PveWorldMapNodeKind } from '@monkeys-law/shared';
import type { ArenaIconName } from '../icons.js';

export const KINGDOM_COLOR: Readonly<Record<string, string>> = Object.fromEntries(
  PVE_KINGDOMS.map((k) => [k.id, k.accentHex]),
);

export const KINGDOM_SCROLL_INK: Readonly<Record<PveKingdomId, string>> = {
  crownlands: '#4ADE80',
  highpeaks: '#7DD3FC',
  sunspire: '#FCD34D',
  ironcrypt: '#FDBA74',
  brassharbor: '#5EEAD4',
  astralrealm: '#D8B4FE',
};

export const NODE_KIND_ICON_NAME: Readonly<
  Record<Exclude<PveWorldMapNodeKind, 'town'>, ArenaIconName>
> = {
  stage: 'sword',
  shop: 'anvil',
  crossroads: 'flame',
  shrine: 'spark',
};

export interface MapTrailEdge {
  readonly key: string;
  readonly pathD: string;
  readonly unlocked: boolean;
  readonly completed: boolean;
}

function buildCurvedPathD(x1: number, y1: number, x2: number, y2: number, edgeIdx: number): string {
  const mx = (x1 + x2) * 0.5;
  const my = (y1 + y2) * 0.5;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const bend = Math.min(28, len * 0.16) * (edgeIdx % 2 === 0 ? 1 : -1);
  const cx = mx + (-dy / len) * bend;
  const cy = my + (dx / len) * bend;
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

export function buildWorldMapTrails(
  unlockedSet: ReadonlySet<string>,
  completedSet: ReadonlySet<string>,
): readonly MapTrailEdge[] {
  const edges: MapTrailEdge[] = [];
  let idx = 0;
  for (const node of PVE_WORLD_MAP_NODES) {
    for (const parentId of node.parentIds) {
      const parent = PVE_WORLD_MAP_NODE_BY_ID[parentId];
      if (!parent) continue;
      edges.push({
        key: `${parentId}->${node.id}`,
        pathD: buildCurvedPathD(
          parent.x * 1000,
          parent.y * 562.5,
          node.x * 1000,
          node.y * 562.5,
          idx,
        ),
        unlocked: unlockedSet.has(node.id) && unlockedSet.has(parentId),
        completed: completedSet.has(node.id) && completedSet.has(parentId),
      });
      idx += 1;
    }
  }
  return edges;
}
