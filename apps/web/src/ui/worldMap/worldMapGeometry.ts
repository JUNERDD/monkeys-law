import { PVE_KINGDOMS, PVE_WORLD_MAP_NODES, PVE_WORLD_MAP_NODE_BY_ID } from '@monkeys-law/shared';
import type { PveKingdomId, PveWorldMapNodeDef, PveWorldMapNodeKind } from '@monkeys-law/shared';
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

export interface WorldMapLabelPlacement {
  readonly vertical: 'below' | 'above';
  readonly horizontal: 'center' | 'left' | 'right';
}

interface LabelBox {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

const COMPACT_STAGE_W = 844;
const COMPACT_STAGE_H = 270;
const COMPACT_LABEL_W = 86;
const COMPACT_LABEL_H = 16;
const COMPACT_LABEL_OFFSET_Y = 18;

function resolveHorizontalAnchor(x: number): 'left' | 'center' | 'right' {
  if (x <= 0.14) return 'left';
  if (x >= 0.86) return 'right';
  return 'center';
}

function estimateLabelBox(
  node: PveWorldMapNodeDef,
  horizontal: 'left' | 'center' | 'right',
  vertical: 'below' | 'above',
): LabelBox {
  const px = node.x * COMPACT_STAGE_W;
  const py = node.y * COMPACT_STAGE_H;
  const x0 =
    horizontal === 'left'
      ? px - 14
      : horizontal === 'right'
        ? px + 14 - COMPACT_LABEL_W
        : px - COMPACT_LABEL_W * 0.5;
  const cy = vertical === 'below' ? py + COMPACT_LABEL_OFFSET_Y : py - COMPACT_LABEL_OFFSET_Y;
  return {
    x0,
    x1: x0 + COMPACT_LABEL_W,
    y0: cy - COMPACT_LABEL_H * 0.5,
    y1: cy + COMPACT_LABEL_H * 0.5,
  };
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

export function computeCompactLabelPlacements(
  nodes: readonly PveWorldMapNodeDef[],
  visibleNodeIds: ReadonlySet<string>,
): ReadonlyMap<string, WorldMapLabelPlacement> {
  const placements = new Map<string, WorldMapLabelPlacement>();
  const placedBoxes: LabelBox[] = [];
  const visibleNodes = nodes
    .filter((node) => visibleNodeIds.has(node.id))
    .sort((a, b) => a.x - b.x || a.y - b.y);

  for (const node of visibleNodes) {
    const horizontal = resolveHorizontalAnchor(node.x);
    const preferAbove = node.y >= 0.74;
    const candidates: readonly ('below' | 'above')[] = preferAbove
      ? ['above', 'below']
      : ['below', 'above'];

    let bestVertical: 'below' | 'above' = candidates[0]!;
    let bestBox = estimateLabelBox(node, horizontal, bestVertical);
    let bestScore = Number.POSITIVE_INFINITY;

    for (let i = 0; i < candidates.length; i += 1) {
      const vertical = candidates[i]!;
      const box = estimateLabelBox(node, horizontal, vertical);
      let score = i;
      if (box.y0 < 20 || box.y1 > COMPACT_STAGE_H - 36) score += 1000;
      for (const prev of placedBoxes) {
        if (boxesOverlap(box, prev)) score += 120;
      }
      for (const other of visibleNodes) {
        if (other.id === node.id) continue;
        const ox = other.x * COMPACT_STAGE_W;
        const oy = other.y * COMPACT_STAGE_H;
        const pinBox: LabelBox = { x0: ox - 12, x1: ox + 12, y0: oy - 11, y1: oy + 11 };
        if (boxesOverlap(box, pinBox)) score += 45;
      }
      if (score < bestScore) {
        bestScore = score;
        bestVertical = vertical;
        bestBox = box;
      }
    }

    placements.set(node.id, { vertical: bestVertical, horizontal });
    placedBoxes.push(bestBox);
  }

  for (const node of nodes) {
    if (placements.has(node.id)) continue;
    placements.set(node.id, {
      vertical: node.y >= 0.74 ? 'above' : 'below',
      horizontal: resolveHorizontalAnchor(node.x),
    });
  }

  return placements;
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
