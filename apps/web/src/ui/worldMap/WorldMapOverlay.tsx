import { gameMenuScope } from '../shared/gameKeyboard.js';
import {
  DEFAULT_PVE_WEAPON_ID,
  PVE_WORLD_MAP_NODES,
  PVE_WORLD_MAP_NODE_BY_ID,
  getInitialUnlockedMapNodeIds,
} from '@monkeys-law/shared';
import type {
  CampaignMissionId,
  ForgedPveGear,
  HeroPveProgress,
  PackedPveState,
  PveShopItemKind,
  PveStatKey,
  PveWorldMapNodeId,
} from '@monkeys-law/shared';
import { memo, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { useTouchPanZoom } from '../mobile/useTouchPanZoom.js';
import { useModalEscape } from '../shared/modalStack.js';
import { BlacksmithArmoryModal } from './BlacksmithArmoryModal.js';
import { WorldMapBottomDock, WorldMapZoomControls } from './WorldMapBottomDrawer.js';
import { WorldMapHeader } from './WorldMapDock.js';
import { WorldMapNodes } from './WorldMapNodes.js';

export interface WorldMapOverlayProps {
  readonly pveState?: PackedPveState | null;
  readonly localPlayerId?: string | null;
  readonly isHost: boolean;
  readonly variant?: 'fullscreen' | 'drawer';
  readonly fallbackUnlockedNodeIds?: readonly PveWorldMapNodeId[];
  readonly fallbackCompletedNodeIds?: readonly PveWorldMapNodeId[];
  readonly fallbackPartyGold?: number;
  readonly fallbackHeroProgress?: HeroPveProgress;
  readonly fallbackForgedGear?: readonly ForgedPveGear[];
  readonly activeMissionId?: CampaignMissionId;
  readonly onSelectNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onEnterNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onSelectMission?: (missionId: CampaignMissionId) => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onOpenCodex?: () => void;
  readonly onClose?: () => void;
}

const DEFAULT_HERO_PROGRESS: HeroPveProgress = {
  level: 1,
  xp: 0,
  xpToNext: 100,
  statPoints: 0,
  stats: { str: 1, mag: 1, def: 1, agi: 1 },
  equippedWeaponId: DEFAULT_PVE_WEAPON_ID,
  equippedCompanionId: null,
  unlockedWeaponIds: [DEFAULT_PVE_WEAPON_ID],
  unlockedCompanionIds: [],
  potions: 1,
  tonics: 0,
};

function resolveNodeForMission(missionId?: CampaignMissionId): PveWorldMapNodeId {
  if (missionId) {
    const found = PVE_WORLD_MAP_NODES.find((n) => n.missionId === missionId);
    if (found) return found.id;
  }
  return 'node_ch1_keep';
}

export function useSyncedWorldMapSelection(
  currentNodeId: PveWorldMapNodeId,
): readonly [PveWorldMapNodeId, (nodeId: PveWorldMapNodeId) => void] {
  const [syncedCurrentNodeId, setSyncedCurrentNodeId] = useState<PveWorldMapNodeId>(currentNodeId);
  const [selectedNodeId, setSelectedNodeId] = useState<PveWorldMapNodeId>(currentNodeId);
  if (syncedCurrentNodeId !== currentNodeId) {
    setSyncedCurrentNodeId(currentNodeId);
    setSelectedNodeId(currentNodeId);
    return [currentNodeId, setSelectedNodeId] as const;
  }
  return [selectedNodeId, setSelectedNodeId] as const;
}

function WorldMapOverlayInner({
  pveState = null,
  localPlayerId = null,
  isHost,
  variant = 'fullscreen',
  fallbackUnlockedNodeIds,
  fallbackCompletedNodeIds,
  fallbackPartyGold = 0,
  fallbackHeroProgress,
  fallbackForgedGear = [],
  activeMissionId,
  onSelectNode,
  onEnterNode,
  onSelectMission,
  onAllocateStat,
  onEquipLoadout,
  onBuyItem,
  onOpenCodex,
  onClose,
}: WorldMapOverlayProps): JSX.Element {
  const { messages } = useI18n();
  const { isCompactViewport, isShortLandscape } = useDeviceCapabilities();
  const panZoom = useTouchPanZoom();
  const [armoryOpen, setArmoryOpen] = useState(false);
  const [compactDrawerOpen, setCompactDrawerOpen] = useState(() => !isShortLandscape);

  useModalEscape(variant === 'drawer' && !armoryOpen && Boolean(onClose), 'modal', () => {
    onClose?.();
  });

  const rawNodeId = pveState?.currentNodeId;
  const currentNodeId: PveWorldMapNodeId =
    rawNodeId && rawNodeId in PVE_WORLD_MAP_NODE_BY_ID
      ? (rawNodeId as PveWorldMapNodeId)
      : resolveNodeForMission(activeMissionId ?? pveState?.missionId);

  const [selectedNodeId, setSelectedNodeId] = useSyncedWorldMapSelection(currentNodeId);

  const serverUnlockedNodeSet = useMemo(() => {
    const ids = new Set<string>(getInitialUnlockedMapNodeIds());
    for (const id of fallbackUnlockedNodeIds ?? []) ids.add(id);
    for (const id of pveState?.unlockedNodeIds ?? []) ids.add(id);
    ids.add(currentNodeId);
    return ids;
  }, [currentNodeId, fallbackUnlockedNodeIds, pveState?.unlockedNodeIds]);

  const unlockedNodeSet = useMemo(() => {
    if (variant !== 'drawer') return serverUnlockedNodeSet;
    const ids = new Set<string>(serverUnlockedNodeSet);
    for (const n of PVE_WORLD_MAP_NODES) {
      if (n.missionId) ids.add(n.id);
    }
    return ids;
  }, [serverUnlockedNodeSet, variant]);

  const completedNodeSet = useMemo(() => {
    const ids = new Set<string>();
    for (const id of fallbackCompletedNodeIds ?? []) ids.add(id);
    for (const id of pveState?.completedNodeIds ?? []) ids.add(id);
    return ids;
  }, [fallbackCompletedNodeIds, pveState?.completedNodeIds]);

  const serverGoldIsFreshZero =
    pveState?.partyGold === 0 &&
    pveState.completedChapters.length === 0 &&
    (pveState.completedNodeIds?.length ?? 0) === 0 &&
    (pveState.forgedGear?.length ?? 0) === 0;
  const partyGold =
    serverGoldIsFreshZero && fallbackPartyGold > 0
      ? fallbackPartyGold
      : (pveState?.partyGold ?? fallbackPartyGold);
  const forgedGear = pveState?.forgedGear ?? fallbackForgedGear;
  const heroProgress: HeroPveProgress =
    (localPlayerId && pveState?.heroProgress?.[localPlayerId]) ||
    fallbackHeroProgress ||
    DEFAULT_HERO_PROGRESS;

  const selectedNode = PVE_WORLD_MAP_NODE_BY_ID[selectedNodeId] ?? PVE_WORLD_MAP_NODES[0]!;
  const isSelectedUnlocked = unlockedNodeSet.has(selectedNode.id);
  const isSelectedCompleted = completedNodeSet.has(selectedNode.id);
  const isAtSelected = selectedNode.id === currentNodeId;

  const kindLabel =
    selectedNode.kind === 'town'
      ? messages.pve.nodeKindTown
      : selectedNode.kind === 'shop'
        ? messages.pve.nodeKindShop
        : selectedNode.kind === 'crossroads'
          ? messages.pve.nodeKindCrossroads
          : selectedNode.kind === 'shrine'
            ? messages.pve.nodeKindShrine
            : messages.pve.nodeKindStage;

  const enterLabel =
    selectedNode.kind === 'town'
      ? messages.pve.enterTown
      : selectedNode.kind === 'shop'
        ? messages.pve.enterShop
        : selectedNode.kind === 'crossroads'
          ? messages.pve.enterCrossroads
          : selectedNode.kind === 'shrine'
            ? messages.pve.enterShrine
            : messages.pve.enterStage;

  const handleEnterSelected = () => {
    if (!isSelectedUnlocked) return;
    if (selectedNode.kind === 'shop') {
      if (isHost && !isAtSelected && serverUnlockedNodeSet.has(selectedNode.id)) {
        onSelectNode?.(selectedNode.id);
      }
      setArmoryOpen(true);
      return;
    }
    if (!isHost) return;
    const unlockedOnServer = serverUnlockedNodeSet.has(selectedNode.id);
    if (variant === 'drawer' && selectedNode.missionId && (!unlockedOnServer || !onEnterNode)) {
      onSelectMission?.(selectedNode.missionId);
      onClose?.();
      return;
    }
    if (!isAtSelected) onSelectNode?.(selectedNode.id);
    onEnterNode?.(selectedNode.id);
    if (variant === 'drawer') onClose?.();
  };

  const handleSelectPin = (nodeId: PveWorldMapNodeId, keyboard = false) => {
    if (keyboard && nodeId === selectedNodeId && isSelectedUnlocked) {
      handleEnterSelected();
      return;
    }
    setSelectedNodeId(nodeId);
    setCompactDrawerOpen(true);
    if (!isHost || !unlockedNodeSet.has(nodeId)) return;
    if (serverUnlockedNodeSet.has(nodeId)) onSelectNode?.(nodeId);
    const def = PVE_WORLD_MAP_NODE_BY_ID[nodeId];
    if (variant === 'drawer' && def?.missionId && onSelectMission) onSelectMission(def.missionId);
  };

  const canMarchHere = Boolean(
    isHost && !isAtSelected && serverUnlockedNodeSet.has(selectedNode.id) && onSelectNode,
  );

  return (
    <div
      ref={gameMenuScope}
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.worldMapTitle}
      data-testid="pve-world-map-overlay"
      className="fixed inset-0 z-45 flex h-[100dvh] max-h-[100dvh] w-full flex-col overflow-hidden bg-[#07100a] min-[1152px]:flex-row min-[1152px]:items-center min-[1152px]:justify-center"
    >
      {/* Full-Stage Interactive Map Viewport (Touch Pan / Pinch-Zoom / Double-Tap Reset) */}
      <div
        ref={panZoom.stageRef}
        data-testid="pve-world-map-stage"
        onPointerDown={panZoom.onPointerDown}
        onPointerMove={panZoom.onPointerMove}
        onPointerUp={panZoom.onPointerUp}
        onPointerCancel={panZoom.onPointerCancel}
        onClickCapture={panZoom.onClickCapture}
        className="relative order-2 flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden touch-none [container-type:size] min-[1152px]:order-none min-[1152px]:h-full"
      >
        <WorldMapNodes
          currentNodeId={currentNodeId}
          selectedNodeId={selectedNodeId}
          unlockedNodeSet={unlockedNodeSet}
          labelUnlockedNodeSet={serverUnlockedNodeSet}
          completedNodeSet={completedNodeSet}
          isCompactViewport={isCompactViewport}
          isShortLandscape={isShortLandscape}
          mapPlaneStyle={panZoom.mapPlaneStyle}
          onSelectNode={handleSelectPin}
        />

        <WorldMapZoomControls
          scale={panZoom.transform.scale}
          isCompactViewport={isCompactViewport}
          isShortLandscape={isShortLandscape}
          hidden={isShortLandscape && compactDrawerOpen}
          isZoomedOrPanned={panZoom.isZoomedOrPanned}
          onZoomIn={panZoom.zoomIn}
          onZoomOut={panZoom.zoomOut}
          onReset={panZoom.reset}
        />
      </div>

      {/* Floating Top War-Table Crests (>=1152px) / In-Flow Header (<1152px) */}
      <WorldMapHeader
        partyGold={partyGold}
        potions={heroProgress.potions}
        tonics={heroProgress.tonics}
        compact={isShortLandscape}
        onOpenArmory={() => setArmoryOpen(true)}
        {...(onOpenCodex ? { onOpenCodex } : {})}
        {...(onClose ? { onClose } : {})}
      />

      <WorldMapBottomDock
        isCompactViewport={isCompactViewport}
        isShortLandscape={isShortLandscape}
        compactDrawerOpen={compactDrawerOpen}
        onSetCompactDrawerOpen={setCompactDrawerOpen}
        selectedNode={selectedNode}
        isHost={isHost}
        isSelectedUnlocked={isSelectedUnlocked}
        isSelectedCompleted={isSelectedCompleted}
        canMarchHere={canMarchHere}
        kindLabel={kindLabel}
        enterLabel={enterLabel}
        heroProgress={heroProgress}
        partyGold={partyGold}
        canAllocate={Boolean(onAllocateStat)}
        onMarchHere={() => onSelectNode?.(selectedNode.id)}
        onEnterSelected={handleEnterSelected}
        onAllocateStat={(stat) => onAllocateStat?.(stat)}
      />

      {armoryOpen && (
        <BlacksmithArmoryModal
          heroProgress={heroProgress}
          partyGold={partyGold}
          forgedGear={forgedGear}
          onEquipLoadout={(payload) => onEquipLoadout?.(payload)}
          onBuyItem={(kind, id) => onBuyItem?.(kind, id)}
          onClose={() => setArmoryOpen(false)}
        />
      )}
    </div>
  );
}

export const WorldMapOverlay = memo(WorldMapOverlayInner);
