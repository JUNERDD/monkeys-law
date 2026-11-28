import { PVE_KINGDOMS, PVE_WORLD_MAP_NODES, PVE_WORLD_MAP_NODE_BY_ID } from '@monkeys-law/shared';
import type {
  PveKingdomId,
  PveWorldMapNodeDef,
  PveWorldMapNodeId,
  PveWorldMapNodeKind,
} from '@monkeys-law/shared';
import { memo, useMemo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';
import { TownBastionGlyph } from '../icons/townEmblems.js';
import { OverworldCornerBrackets } from './WorldMapArtwork.js';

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

const KINGDOM_SCROLL_INK: Readonly<Record<PveKingdomId, string>> = {
  crownlands: '#4ADE80',
  highpeaks: '#7DD3FC',
  sunspire: '#FCD34D',
  ironcrypt: '#FDBA74',
  brassharbor: '#5EEAD4',
  astralrealm: '#D8B4FE',
};

const NODE_KIND_ICON_NAME: Readonly<Record<Exclude<PveWorldMapNodeKind, 'town'>, ArenaIconName>> = {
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
      className="relative aspect-[16/9] shrink-0 overflow-hidden bg-[#141b17]"
    >
      {/* Illustrated Kingdom Overworld Parchment Backdrop */}
      <img
        {...resolveAssetImgProps('/art/story/world-map-kingdom.webp')}
        alt={messages.pve.worldMapTitle}
        className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
      />

      {/* Crisp Warm-Ink Inner War-Table Frame Vignette & 4 Brass Corner Ornaments */}
      <div
        aria-hidden="true"
        className="va-overworld-vignette pointer-events-none absolute inset-0 z-10"
      />
      <OverworldCornerBrackets />

      {/* 6 Hand-Inked Cartography Realm Scroll Banners tucked cleanly below top war-table crests */}
      <div
        data-testid="world-map-realm-banners"
        className="pointer-events-none absolute inset-x-3 top-[58px] z-15 flex flex-wrap items-center justify-between gap-1"
      >
        {PVE_KINGDOMS.map((kingdom) => {
          const inkColor = KINGDOM_SCROLL_INK[kingdom.id] ?? kingdom.accentHex;
          return (
            <div
              key={kingdom.id}
              className="va-realm-scroll-banner relative inline-flex items-center gap-1 rounded-[5px] px-2 py-[2px]"
            >
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rotate-45 border border-[#181412]"
                style={{ backgroundColor: kingdom.accentHex }}
              />
              <span
                style={{ color: inkColor, fontFamily: 'var(--font-display)' }}
                className="va-cel-ink-text-sm whitespace-nowrap text-[9.5px] font-black uppercase tracking-[0.03em] sm:text-[10px]"
              >
                {pickBilingualText(kingdom.name, kingdom.nameZh, locale)}
              </span>
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rotate-45 border border-[#181412]"
                style={{ backgroundColor: kingdom.accentHex }}
              />
            </div>
          );
        })}
      </div>

      {/* Smooth Curved Quadratic Bézier Expedition Trails */}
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
              strokeWidth={edge.completed ? 8 : edge.unlocked ? 7.5 : 5.5}
              strokeLinecap="round"
              strokeOpacity={edge.unlocked ? 0.88 : 0.72}
            />
            <path
              d={edge.pathD}
              fill="none"
              stroke={edge.completed ? '#F4C430' : edge.unlocked ? '#FEF08A' : '#94A3B8'}
              strokeWidth={edge.completed ? 4 : edge.unlocked ? 3.4 : 2.2}
              strokeDasharray={edge.completed ? undefined : edge.unlocked ? '8 6' : '5 6'}
              strokeLinecap="round"
              strokeOpacity={edge.unlocked ? 0.96 : 0.62}
            />
            {edge.completed && (
              <path
                d={edge.pathD}
                fill="none"
                stroke="#FFFBEB"
                strokeWidth="1.2"
                strokeLinecap="round"
                strokeOpacity="0.6"
              />
            )}
          </g>
        ))}
      </svg>

      {/* Animated Hand-Inked Guild Squad Pennant at currentNodeId */}
      <div
        aria-hidden="true"
        data-testid="world-map-squad-banner"
        style={{
          left: `${currentNode.x * 100}%`,
          top: `${Math.max(8, currentNode.y * 100 - 5.2)}%`,
        }}
        className="va-overworld-pennant-bob pointer-events-none absolute z-25 flex flex-col items-center"
      >
        <div className="flex items-center gap-1 rounded-[7px] border-[2px] border-[#181412] bg-gradient-to-b from-[#FDE047] via-[#F4C430] to-[#C88412] px-2 py-[3px] text-[10px] font-black text-[#181412] shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#FFFBEB]/65">
          <ArenaIcon name="flag" size={11} />
          <ArenaIcon name="star" size={10} />
        </div>
        <span className="-mt-[1px] h-0 w-0 border-x-[5px] border-t-[6px] border-x-transparent border-t-[#181412]" />
      </div>

      {/* All 32 Interactive Cel-Vector Map Medallions */}
      {PVE_WORLD_MAP_NODES.map((node: PveWorldMapNodeDef) => {
        const unlocked = unlockedNodeSet.has(node.id);
        const completed = completedNodeSet.has(node.id);
        const isCurrent = node.id === currentNodeId;
        const isSelected = node.id === selectedNodeId;
        const accent = KINGDOM_COLOR[node.kingdom] ?? '#F4C430';
        const title = pickBilingualText(node.title, node.titleZh, locale);
        const isBigStage = node.kind === 'stage';
        const isTown = node.kind === 'town';

        return (
          <button
            key={node.id}
            type="button"
            data-testid={`map-node-${node.id}`}
            aria-pressed={isSelected}
            aria-label={`${title} (${completed ? messages.pve.nodeCompleted : unlocked ? (isTown ? messages.pve.enterTown : messages.pve.enterStage) : messages.pve.nodeLocked})`}
            title={title}
            onClick={() => onSelectNode(node.id)}
            style={{
              left: `${node.x * 100}%`,
              top: `${node.y * 100}%`,
              borderColor: isSelected
                ? '#FFFDF5'
                : isTown && unlocked
                  ? '#F4C430'
                  : completed
                    ? '#F4C430'
                    : unlocked
                      ? accent
                      : '#94A3B8',
              boxShadow: isSelected
                ? '0 0 0 2.5px #181412, 0 0 0 5px #F4C430, 0 4px 0 3px #12100e'
                : isCurrent
                  ? '0 0 0 2.5px #181412, 0 0 0 4.5px #F4C430, 0 3px 0 2px #12100e'
                  : '0 0 0 2px #181412, 0 3px 0 #12100e',
            }}
            className={`group absolute flex -translate-x-1/2 -translate-y-1/2 cursor-pointer items-center justify-center border-[2.5px] transition-transform duration-150 hover:z-30 hover:scale-115 ${
              isTown ? 'rounded-[10px]' : 'rounded-full'
            } ${isSelected ? 'z-25 scale-110' : 'z-20'} ${
              isBigStage || isTown ? 'h-8 w-8 sm:h-9 sm:w-9' : 'h-7 w-7 sm:h-8 sm:w-8'
            } ${
              isTown && unlocked
                ? 'bg-gradient-to-b from-[#4c3410] to-[#231807] text-[#FEF08A]'
                : completed
                  ? 'bg-gradient-to-b from-[#3d2d0d] to-[#231907] text-[#FDE047]'
                  : unlocked
                    ? 'bg-gradient-to-b from-[#1e3325] to-[#0f1d14] text-[#FFFDF5]'
                    : 'bg-gradient-to-b from-[#2b3748] to-[#1a2230] text-[#CBD5E1]'
            }`}
          >
            {isSelected && (
              <span
                aria-hidden="true"
                className={`va-node-beacon-ring pointer-events-none absolute -inset-2 border-[2.5px] border-[#FEF08A] ${
                  isTown ? 'rounded-[13px]' : 'rounded-full'
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute inset-[2px] border border-white/15 ${
                isTown ? 'rounded-[7px]' : 'rounded-full'
              }`}
            />
            {!unlocked ? (
              <ArenaIcon name="lock" size={13} />
            ) : node.kind === 'town' ? (
              <TownBastionGlyph size={18} />
            ) : (
              <ArenaIcon name={NODE_KIND_ICON_NAME[node.kind]} size={isBigStage ? 15 : 13} />
            )}
            {completed && (
              <span
                aria-hidden="true"
                className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-[1.5px] border-[#181412] bg-gradient-to-b from-[#34D399] to-[#059669] text-[#181412] shadow-[0_1.5px_0_#12100e]"
              >
                <ArenaIcon name="check" size={9} />
              </span>
            )}
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute top-full mt-1.5 whitespace-nowrap rounded-[6px] border-[2px] border-[#181412] bg-[#1e1710] px-2 py-[2px] text-[10px] font-black tracking-[0.02em] text-[#FFFDF5] shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/55 transition-opacity duration-150 ${
                isSelected ? 'z-30 opacity-100' : 'opacity-0 group-hover:opacity-100'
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
