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
import type { ArenaIconName } from '../icons.js';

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

const NODE_KIND_ICON_NAME: Readonly<Record<PveWorldMapNodeKind, ArenaIconName>> = {
  stage: 'sword',
  shop: 'anvil',
  crossroads: 'flame',
  shrine: 'spark',
};

interface MapTrailEdge {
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

function buildTrails(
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
    <div
      data-testid="world-map-canvas"
      style={{
        width: 'min(100cqw, calc(100cqh * 16 / 9))',
        height: 'min(100cqh, calc(100cqw * 9 / 16))',
      }}
      className="relative aspect-[16/9] shrink-0 overflow-hidden rounded-2xl border-[2.5px] border-[#181412] bg-[#1b140c] shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/65"
    >
      {/* Illustrated Kingdom Overworld Parchment Backdrop */}
      <img
        src="/art/story/world-map-kingdom.jpg"
        alt={messages.pve.worldMapTitle}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0b0907]/45 via-transparent to-[#0b0907]/28"
      />

      {/* 4 Kingdom Region Badges along top (matte warm-ink pills, zero backdrop-blur) */}
      <div className="pointer-events-none absolute inset-x-2.5 top-2 z-10 flex flex-wrap items-center justify-between gap-1.5">
        {PVE_KINGDOMS.map((kingdom) => (
          <span
            key={kingdom.id}
            style={{ color: kingdom.accentHex }}
            className="rounded-full border-2 border-[#181412] bg-[#101812]/94 px-2.5 py-0.5 text-[10px] font-extrabold tracking-wide shadow-[0_2px_0_#12100e]"
          >
            {pickBilingualText(kingdom.name, kingdom.nameZh, locale)}
          </span>
        ))}
      </div>

      {/* Smooth Curved Quadratic Bézier Parchment Trails */}
      <svg
        viewBox="0 0 1000 562.5"
        preserveAspectRatio="xMidYMid meet"
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 h-full w-full"
      >
        {trails.map((edge) => (
          <g key={edge.key}>
            <path
              d={edge.pathD}
              fill="none"
              stroke="#181412"
              strokeWidth={edge.unlocked ? 7.5 : 5.5}
              strokeLinecap="round"
              strokeOpacity={edge.unlocked ? 0.85 : 0.72}
            />
            <path
              d={edge.pathD}
              fill="none"
              stroke={edge.completed ? '#F4C430' : edge.unlocked ? '#FEF08A' : '#94A3B8'}
              strokeWidth={edge.unlocked ? 3.5 : 2.3}
              strokeDasharray={edge.completed ? undefined : '7 7'}
              strokeLinecap="round"
              strokeOpacity={edge.unlocked ? 0.96 : 0.65}
            />
          </g>
        ))}
      </svg>

      {/* Animated Hero Squad Pennant at currentNodeId */}
      <div
        aria-hidden="true"
        data-testid="world-map-squad-banner"
        style={{
          left: `${currentNode.x * 100}%`,
          top: `${Math.max(7, currentNode.y * 100 - 6.5)}%`,
        }}
        className="pointer-events-none absolute z-30 -translate-x-1/2 -translate-y-full animate-bounce will-change-transform"
      >
        <div className="flex items-center gap-1 rounded-full border-2 border-[#181412] bg-gradient-to-r from-[#d97706] to-[#f4c430] px-2 py-0.5 text-[10px] font-extrabold text-[#181412] shadow-[0_3px_0_#12100e]">
          <ArenaIcon name="flag" size={11} />
          <ArenaIcon name="star" size={10} />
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
                ? '#FFFDF5'
                : completed
                  ? '#F4C430'
                  : unlocked
                    ? accent
                    : '#CBD5E1',
              boxShadow: isSelected
                ? `0 0 0 2.5px #181412, 0 3px 0 #12100e`
                : isCurrent
                  ? '0 0 0 2.5px #181412, 0 0 0 4px #F4C430'
                  : '0 0 0 2px #181412, 0 3px 0 #12100e',
            }}
            className={`group absolute z-20 flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border-2 transition-transform duration-150 hover:z-30 hover:scale-115 ${
              isBigStage ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-7 w-7 sm:h-8 sm:w-8'
            } ${
              completed
                ? 'bg-[#2a210a] text-[#f4c430]'
                : unlocked
                  ? 'bg-[#122017] text-[#fffdf5]'
                  : 'bg-[#1e293b]/95 text-[#e2e8f0]'
            }`}
          >
            {!unlocked ? (
              <ArenaIcon name="lock" size={13} />
            ) : (
              <ArenaIcon name={NODE_KIND_ICON_NAME[node.kind]} size={isBigStage ? 15 : 13} />
            )}
            {completed && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border border-[#181412] bg-[#10b981] text-[#181412]"
              >
                <ArenaIcon name="check" size={9} />
              </span>
            )}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-full mt-1 whitespace-nowrap rounded-md border-[1.5px] border-[#181412] bg-[#0f1a13]/96 px-1.5 py-0.5 text-[9.5px] font-extrabold text-[#fffdf5] shadow-[0_2px_0_#12100e] transition-opacity duration-150 ${
                isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
            >
              {title}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export const WorldMapNodes = memo(WorldMapNodesInner);
