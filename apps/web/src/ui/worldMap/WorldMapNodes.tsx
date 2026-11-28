import { PVE_KINGDOMS, PVE_WORLD_MAP_NODES, PVE_WORLD_MAP_NODE_BY_ID } from '@monkeys-law/shared';
import type { PveWorldMapNodeDef, PveWorldMapNodeId } from '@monkeys-law/shared';
import { memo, useMemo } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { ArenaIcon } from '../icons.js';
import { OverworldCornerBrackets } from './WorldMapArtwork.js';
import { WorldMapNodeButton } from './WorldMapNodeButton.js';
import {
  KINGDOM_SCROLL_INK,
  buildWorldMapTrails,
  computeCompactLabelPlacements,
  computeDesktopLabelPlacements,
} from './worldMapGeometry.js';

export interface WorldMapNodesProps {
  readonly currentNodeId: PveWorldMapNodeId;
  readonly selectedNodeId: PveWorldMapNodeId;
  readonly unlockedNodeSet: ReadonlySet<string>;
  readonly labelUnlockedNodeSet?: ReadonlySet<string>;
  readonly completedNodeSet: ReadonlySet<string>;
  readonly isCompactViewport?: boolean;
  readonly isShortLandscape?: boolean;
  readonly mapPlaneStyle?: CSSProperties;
  readonly onSelectNode: (nodeId: PveWorldMapNodeId, keyboard?: boolean) => void;
}

function WorldMapNodesInner({
  currentNodeId,
  selectedNodeId,
  unlockedNodeSet,
  labelUnlockedNodeSet,
  completedNodeSet,
  isCompactViewport = false,
  isShortLandscape = false,
  mapPlaneStyle,
  onSelectNode,
}: WorldMapNodesProps): JSX.Element {
  const { locale, messages } = useI18n();
  const trails = useMemo(
    () => buildWorldMapTrails(unlockedNodeSet, completedNodeSet),
    [unlockedNodeSet, completedNodeSet],
  );
  const currentNode = PVE_WORLD_MAP_NODE_BY_ID[currentNodeId] ?? PVE_WORLD_MAP_NODES[0]!;
  const labelSet = labelUnlockedNodeSet ?? unlockedNodeSet;
  const labelPlacements = useMemo(() => {
    const visibleIds = new Set<string>([currentNodeId, selectedNodeId]);
    for (const node of PVE_WORLD_MAP_NODES) {
      if (labelSet.has(node.id) && !completedNodeSet.has(node.id)) {
        visibleIds.add(node.id);
      }
    }
    return isCompactViewport
      ? computeCompactLabelPlacements(PVE_WORLD_MAP_NODES, visibleIds, currentNodeId)
      : computeDesktopLabelPlacements(PVE_WORLD_MAP_NODES, visibleIds, currentNodeId);
  }, [completedNodeSet, currentNodeId, isCompactViewport, labelSet, selectedNodeId]);

  const nodeLayerStyle: CSSProperties | undefined = isShortLandscape
    ? {
        top: '20px',
        bottom: 'calc(72px + env(safe-area-inset-bottom, 0px))',
        left: '4px',
        right: '4px',
      }
    : undefined;

  return (
    <div
      data-testid="world-map-canvas"
      data-full-bleed-landscape={isShortLandscape ? 'true' : 'false'}
      style={
        isShortLandscape
          ? { width: '100%', height: '100%' }
          : {
              width: 'min(100cqw, calc(100cqh * 16 / 9))',
              height: 'min(100cqh, calc(100cqw * 9 / 16))',
            }
      }
      className={`relative shrink-0 overflow-hidden bg-[#141b17] ${
        isShortLandscape ? 'h-full w-full' : 'aspect-[16/9]'
      }`}
    >
      {/* Pan & Pinch-Zoom Inner Map Plane ONLY (vignette, corners, and realm banners stay unscaled) */}
      <div
        data-testid="world-map-plane"
        style={mapPlaneStyle}
        className="absolute inset-0 will-change-transform"
      >
        {/* Illustrated Kingdom Overworld Parchment Backdrop */}
        <img
          {...resolveAssetImgProps('/art/story/world-map-kingdom.webp')}
          alt={messages.pve.worldMapTitle}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover select-none"
        />

        {/* Safe-padded node & trail coordinate layer so bottom nodes never clip behind docks */}
        <div
          data-testid="world-map-node-layer"
          style={nodeLayerStyle}
          className={
            isShortLandscape
              ? 'absolute'
              : isCompactViewport
                ? 'absolute inset-x-1 top-3 bottom-2'
                : 'absolute inset-0 min-[1152px]:bottom-9'
          }
        >
          {/* Smooth Curved Quadratic Bézier Expedition Trails */}
          <svg
            viewBox="0 0 1000 562.5"
            preserveAspectRatio="none"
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

          {/* All Interactive Cel-Vector Map Medallions */}
          {PVE_WORLD_MAP_NODES.map((node: PveWorldMapNodeDef) => {
            const placement = labelPlacements.get(node.id);
            return (
              <WorldMapNodeButton
                key={node.id}
                node={node}
                unlocked={unlockedNodeSet.has(node.id)}
                labelUnlocked={labelSet.has(node.id)}
                completed={completedNodeSet.has(node.id)}
                isCurrent={node.id === currentNodeId}
                isSelected={node.id === selectedNodeId}
                compact={isCompactViewport}
                {...(placement ? { labelPlacement: placement } : {})}
                onSelectNode={onSelectNode}
              />
            );
          })}
        </div>
      </div>

      {/* Crisp Warm-Ink Inner War-Table Frame Vignette & 4 Brass Corner Ornaments (Unscaled) */}
      <div
        aria-hidden="true"
        className="va-overworld-vignette pointer-events-none absolute inset-0 z-15"
      />
      <OverworldCornerBrackets />

      {/* 6 Hand-Inked Cartography Realm Scroll Banners (Unscaled) */}
      <div
        data-testid="world-map-realm-banners"
        className={`pointer-events-none absolute z-25 flex items-center min-[1152px]:inset-x-3 min-[1152px]:top-[58px] min-[1152px]:flex-wrap min-[1152px]:justify-between min-[1152px]:gap-1 ${
          isCompactViewport
            ? 'inset-x-1.5 top-1 flex-nowrap justify-between gap-0.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : 'inset-x-3 top-2 flex-wrap justify-between gap-1'
        }`}
      >
        {PVE_KINGDOMS.map((kingdom) => {
          const inkColor = KINGDOM_SCROLL_INK[kingdom.id] ?? kingdom.accentHex;
          return (
            <div
              key={kingdom.id}
              className={`va-realm-scroll-banner relative inline-flex shrink-0 items-center rounded-[5px] ${
                isCompactViewport ? 'gap-0.5 px-1 py-[1px]' : 'gap-1 px-2 py-[2px]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`rotate-45 border border-[#181412] ${
                  isCompactViewport ? 'h-1 w-1' : 'h-1.5 w-1.5'
                }`}
                style={{ backgroundColor: kingdom.accentHex }}
              />
              <span
                style={{ color: inkColor, fontFamily: 'var(--font-display)' }}
                className={`va-cel-ink-text-sm whitespace-nowrap font-black uppercase tracking-[0.02em] ${
                  isCompactViewport ? 'text-[7.5px]' : 'text-[9.5px] sm:text-[10px]'
                }`}
              >
                {pickBilingualText(kingdom.name, kingdom.nameZh, locale)}
              </span>
              <span
                aria-hidden="true"
                className={`rotate-45 border border-[#181412] ${
                  isCompactViewport ? 'h-1 w-1' : 'h-1.5 w-1.5'
                }`}
                style={{ backgroundColor: kingdom.accentHex }}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}

export const WorldMapNodes = memo(WorldMapNodesInner);
