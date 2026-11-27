import { PVE_KINGDOMS, PVE_WORLD_MAP_NODES, PVE_WORLD_MAP_NODE_BY_ID } from '@monkeys-law/shared';
import type {
  PveWorldMapNodeDef,
  PveWorldMapNodeId,
  PveWorldMapNodeKind,
} from '@monkeys-law/shared';
import { memo, useMemo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

export interface WorldMapNodesProps {
  readonly currentNodeId: PveWorldMapNodeId;
  readonly selectedNodeId: PveWorldMapNodeId;
  readonly unlockedNodeSet: ReadonlySet<string>;
  readonly completedNodeSet: ReadonlySet<string>;
  readonly onSelectNode: (nodeId: PveWorldMapNodeId) => void;
}

const KINGDOM_COLOR: Readonly<Record<string, string>> = Object.fromEntries(
  PVE_KINGDOMS.map((k) => [k.id, k.accentHex]),
);

const NODE_KIND_ICON: Readonly<Record<PveWorldMapNodeKind, string>> = {
  stage: '⚔️',
  shop: '⚒️',
  crossroads: '🔥',
  shrine: '✨',
};

interface MapTrailEdge {
  readonly key: string;
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly unlocked: boolean;
  readonly completed: boolean;
}

function buildTrails(
  unlockedSet: ReadonlySet<string>,
  completedSet: ReadonlySet<string>,
): readonly MapTrailEdge[] {
  const edges: MapTrailEdge[] = [];
  for (const node of PVE_WORLD_MAP_NODES) {
    for (const parentId of node.parentIds) {
      const parent = PVE_WORLD_MAP_NODE_BY_ID[parentId];
      if (!parent) continue;
      edges.push({
        key: `${parentId}->${node.id}`,
        x1: parent.x * 1000,
        y1: parent.y * 562.5,
        x2: node.x * 1000,
        y2: node.y * 562.5,
        unlocked: unlockedSet.has(node.id) && unlockedSet.has(parentId),
        completed: completedSet.has(node.id) && completedSet.has(parentId),
      });
    }
  }
  return edges;
}

function WorldMapNodesInner({
  currentNodeId,
  selectedNodeId,
  unlockedNodeSet,
  completedNodeSet,
  onSelectNode,
}: WorldMapNodesProps): JSX.Element {
  const { locale, messages } = useI18n();
  const trails = useMemo(
    () => buildTrails(unlockedNodeSet, completedNodeSet),
    [unlockedNodeSet, completedNodeSet],
  );
  const currentNode = PVE_WORLD_MAP_NODE_BY_ID[currentNodeId] ?? PVE_WORLD_MAP_NODES[0]!;

  return (
    <div className="relative aspect-[16/9] w-full overflow-hidden rounded-2xl border-2 border-[#d4a44a]/75 bg-[#1b140c] shadow-[var(--shadow-modal)] ring-2 ring-[#09120c]">
      {/* Illustrated Kingdom Overworld Parchment Backdrop */}
      <img
        src="/art/story/world-map-kingdom.jpg"
        alt={messages.pve.worldMapTitle}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0907]/55 via-transparent to-[#0b0907]/35"
      />

      {/* 4 Kingdom Region Badges along top */}
      <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex flex-wrap items-center justify-between gap-1.5">
        {PVE_KINGDOMS.map((kingdom) => (
          <span
            key={kingdom.id}
            style={{ borderColor: `${kingdom.accentHex}99`, color: kingdom.accentHex }}
            className="rounded-full border bg-[#111711]/85 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide shadow-sm backdrop-blur-xs"
          >
            {pickBilingualText(kingdom.name, kingdom.nameZh, locale)}
          </span>
        ))}
      </div>

      {/* SVG Connecting Trails */}
      <svg
        viewBox="0 0 1000 562.5"
        preserveAspectRatio="none"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      >
        {trails.map((edge) => (
          <g key={edge.key}>
            <line
              x1={edge.x1}
              y1={edge.y1}
              x2={edge.x2}
              y2={edge.y2}
              stroke="#120d08"
              strokeWidth={edge.unlocked ? 7 : 5}
              strokeLinecap="round"
              strokeOpacity={0.72}
            />
            <line
              x1={edge.x1}
              y1={edge.y1}
              x2={edge.x2}
              y2={edge.y2}
              stroke={edge.completed ? '#F4C430' : edge.unlocked ? '#FEF08A' : '#64748B'}
              strokeWidth={edge.unlocked ? 3.4 : 2.2}
              strokeDasharray={edge.completed ? undefined : '8 6'}
              strokeLinecap="round"
              strokeOpacity={edge.unlocked ? 0.95 : 0.45}
            />
          </g>
        ))}
      </svg>

      {/* Animated Hero Squad Banner at currentNodeId */}
      <div
        aria-hidden="true"
        data-testid="world-map-squad-banner"
        style={{
          left: `${currentNode.x * 100}%`,
          top: `${Math.max(5, currentNode.y * 100 - 6.5)}%`,
        }}
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full animate-bounce"
      >
        <div className="flex items-center gap-1 rounded-full border-2 border-[#09120c] bg-gradient-to-r from-[#d97706] to-[#f4c430] px-2 py-0.5 text-[10px] font-extrabold text-[#111c15] shadow-[0_3px_0_#09120c]">
          <span>🚩</span>
          <span>★</span>
        </div>
      </div>

      {/* All 22 Interactive Map Nodes */}
      {PVE_WORLD_MAP_NODES.map((node: PveWorldMapNodeDef) => {
        const unlocked = unlockedNodeSet.has(node.id);
        const completed = completedNodeSet.has(node.id);
        const isCurrent = node.id === currentNodeId;
        const isSelected = node.id === selectedNodeId;
        const accent = KINGDOM_COLOR[node.kingdom] ?? '#F4C430';
        const title = pickBilingualText(node.title, node.titleZh, locale);
        const isBigStage = node.kind === 'stage';

        return (
          <button
            key={node.id}
            type="button"
            data-testid={`map-node-${node.id}`}
            aria-pressed={isSelected}
            aria-label={`${title} (${completed ? messages.pve.nodeCompleted : unlocked ? messages.pve.enterStage : messages.pve.nodeLocked})`}
            title={title}
            onClick={() => onSelectNode(node.id)}
            style={{
              left: `${node.x * 100}%`,
              top: `${node.y * 100}%`,
              borderColor: isSelected
                ? '#FFFFFF'
                : completed
                  ? '#F4C430'
                  : unlocked
                    ? accent
                    : '#475569',
              boxShadow: isSelected
                ? `0 0 0 3px #09120c, 0 0 18px ${accent}`
                : isCurrent
                  ? '0 0 0 2px #09120c, 0 0 14px #F4C430'
                  : '0 2px 6px rgba(0,0,0,0.65)',
            }}
            className={`group absolute z-20 -translate-x-1/2 -translate-y-1/2 flex cursor-pointer items-center justify-center rounded-full border-2 transition-[transform,filter] duration-150 hover:z-30 hover:scale-115 ${
              isBigStage ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-7 w-7 sm:h-8 sm:w-8'
            } ${
              completed
                ? 'bg-[#2a210a] text-[#f4c430]'
                : unlocked
                  ? 'bg-[#121f17] text-white'
                  : 'bg-[#181d22]/85 text-[#94a3b8] opacity-75'
            }`}
          >
            {!unlocked ? (
              <ArenaIcon name="lock" size={12} />
            ) : (
              <span aria-hidden="true" className="text-[13px] leading-none sm:text-[14px]">
                {NODE_KIND_ICON[node.kind]}
              </span>
            )}
            {completed && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#09120c] bg-[#10b981] text-[8px] font-black text-white"
              >
                ✓
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export const WorldMapNodes = memo(WorldMapNodesInner);
