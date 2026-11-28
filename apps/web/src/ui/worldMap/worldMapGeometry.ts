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
  readonly side?: 'right' | 'left';
}

interface LabelBox {
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
}

interface LabelLayoutConfig {
  readonly stageW: number;
  readonly stageH: number;
  readonly labelH: number;
  readonly offsetY: number;
  readonly sideOffsetX: number;
  readonly pinHalfW: number;
  readonly pinHalfH: number;
  readonly topBound: number;
  readonly bottomBound: number;
  readonly preferAboveY: number;
  readonly estimateLabelWidth: (node: PveWorldMapNodeDef) => number;
  readonly exclusionBoxes: readonly LabelBox[];
}

const COMPACT_LAYOUT_CONFIG: LabelLayoutConfig = {
  stageW: 836,
  stageH: 250,
  labelH: 15,
  offsetY: 22,
  sideOffsetX: 20,
  pinHalfW: 15,
  pinHalfH: 14,
  topBound: 4,
  bottomBound: 224,
  preferAboveY: 0.74,
  estimateLabelWidth: () => 86,
  exclusionBoxes: [],
};

const DESKTOP_LAYOUT_CONFIG: LabelLayoutConfig = {
  stageW: 1280,
  stageH: 684,
  labelH: 21,
  offsetY: 28,
  sideOffsetX: 24,
  pinHalfW: 20,
  pinHalfH: 20,
  topBound: 84,
  bottomBound: 676,
  preferAboveY: 0.76,
  estimateLabelWidth: (node) => Math.min(204, Math.max(88, node.title.length * 6.8 + 20)),
  exclusionBoxes: [
    // Bottom-left WorldMapNodeDetailCard safe zone
    { x0: 0, x1: 364, y0: 576, y1: 720 },
    // Bottom-right HeroStatsPanel + WorldMapZoomControls safe zone
    { x0: 874, x1: 1280, y0: 516, y1: 720 },
  ],
};

function resolveHorizontalAnchor(x: number): 'left' | 'center' | 'right' {
  if (x <= 0.14) return 'left';
  if (x >= 0.86) return 'right';
  return 'center';
}

function estimateLabelBox(
  node: PveWorldMapNodeDef,
  placement: WorldMapLabelPlacement,
  cfg: LabelLayoutConfig,
): LabelBox {
  const px = node.x * cfg.stageW;
  const py = node.y * cfg.stageH;
  const labelW = cfg.estimateLabelWidth(node);
  if (placement.side === 'right') {
    const x0 = px + cfg.sideOffsetX;
    return {
      x0,
      x1: x0 + labelW,
      y0: py - cfg.labelH * 0.5,
      y1: py + cfg.labelH * 0.5,
    };
  }
  if (placement.side === 'left') {
    const x1 = px - cfg.sideOffsetX;
    return {
      x0: x1 - labelW,
      x1,
      y0: py - cfg.labelH * 0.5,
      y1: py + cfg.labelH * 0.5,
    };
  }
  const x0 =
    placement.horizontal === 'left'
      ? px - cfg.pinHalfW
      : placement.horizontal === 'right'
        ? px + cfg.pinHalfW - labelW
        : px - labelW * 0.5;
  const cy = placement.vertical === 'below' ? py + cfg.offsetY : py - cfg.offsetY;
  return {
    x0,
    x1: x0 + labelW,
    y0: cy - cfg.labelH * 0.5,
    y1: cy + cfg.labelH * 0.5,
  };
}

function boxesOverlap(a: LabelBox, b: LabelBox): boolean {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function computeLabelPlacements(
  nodes: readonly PveWorldMapNodeDef[],
  visibleNodeIds: ReadonlySet<string>,
  cfg: LabelLayoutConfig,
  currentNodeId?: string,
): ReadonlyMap<string, WorldMapLabelPlacement> {
  const placements = new Map<string, WorldMapLabelPlacement>();
  const placedBoxes: LabelBox[] = [];
  const visibleNodes = nodes
    .filter((node) => visibleNodeIds.has(node.id))
    .sort((a, b) => a.x - b.x || a.y - b.y);

  const squadBannerBox: LabelBox | null = (() => {
    if (!currentNodeId) return null;
    const current = nodes.find((n) => n.id === currentNodeId);
    if (!current) return null;
    const cx = current.x * cfg.stageW;
    const cy = Math.max(0.08, current.y - 0.052) * cfg.stageH;
    return { x0: cx - 18, x1: cx + 18, y0: cy - 12, y1: cy + 10 };
  })();

  for (const node of visibleNodes) {
    const horizontal = resolveHorizontalAnchor(node.x);
    const preferAbove = node.y >= cfg.preferAboveY;
    const primaryVertical: 'below' | 'above' = preferAbove ? 'above' : 'below';
    const altVertical: 'below' | 'above' = preferAbove ? 'below' : 'above';

    const candidates: readonly { readonly p: WorldMapLabelPlacement; readonly bias: number }[] = [
      { p: { vertical: primaryVertical, horizontal }, bias: 0 },
      { p: { vertical: altVertical, horizontal }, bias: 3 },
      { p: { vertical: primaryVertical, horizontal, side: 'right' }, bias: 6 },
      { p: { vertical: primaryVertical, horizontal, side: 'left' }, bias: 7 },
    ];

    let bestPlacement: WorldMapLabelPlacement = candidates[0]!.p;
    let bestBox = estimateLabelBox(node, bestPlacement, cfg);
    let bestScore = Number.POSITIVE_INFINITY;

    for (const candidate of candidates) {
      const box = estimateLabelBox(node, candidate.p, cfg);
      let score = candidate.bias;
      if (
        box.y0 < cfg.topBound ||
        box.y1 > cfg.bottomBound ||
        box.x0 < 2 ||
        box.x1 > cfg.stageW - 2
      ) {
        score += 1000;
      }
      for (const excl of cfg.exclusionBoxes) {
        if (boxesOverlap(box, excl)) score += 900;
      }
      if (squadBannerBox && boxesOverlap(box, squadBannerBox)) {
        score += 180;
      }
      for (const prev of placedBoxes) {
        if (boxesOverlap(box, prev)) score += 140;
      }
      for (const other of nodes) {
        if (other.id === node.id) continue;
        const ox = other.x * cfg.stageW;
        const oy = other.y * cfg.stageH;
        const pinBox: LabelBox = {
          x0: ox - cfg.pinHalfW,
          x1: ox + cfg.pinHalfW,
          y0: oy - cfg.pinHalfH,
          y1: oy + cfg.pinHalfH,
        };
        if (boxesOverlap(box, pinBox)) score += 60;
      }
      if (score < bestScore) {
        bestScore = score;
        bestPlacement = candidate.p;
        bestBox = box;
      }
    }

    placements.set(node.id, bestPlacement);
    placedBoxes.push(bestBox);
  }

  for (const node of nodes) {
    if (placements.has(node.id)) continue;
    placements.set(node.id, {
      vertical: node.y >= cfg.preferAboveY ? 'above' : 'below',
      horizontal: resolveHorizontalAnchor(node.x),
    });
  }

  return placements;
}

export function computeCompactLabelPlacements(
  nodes: readonly PveWorldMapNodeDef[],
  visibleNodeIds: ReadonlySet<string>,
  currentNodeId?: string,
): ReadonlyMap<string, WorldMapLabelPlacement> {
  return computeLabelPlacements(nodes, visibleNodeIds, COMPACT_LAYOUT_CONFIG, currentNodeId);
}

export function computeDesktopLabelPlacements(
  nodes: readonly PveWorldMapNodeDef[],
  visibleNodeIds: ReadonlySet<string>,
  currentNodeId?: string,
): ReadonlyMap<string, WorldMapLabelPlacement> {
  return computeLabelPlacements(nodes, visibleNodeIds, DESKTOP_LAYOUT_CONFIG, currentNodeId);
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
