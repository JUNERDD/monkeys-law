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
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { useModalEscape } from '../shared/modalStack.js';
import { BlacksmithArmoryModal } from './BlacksmithArmoryModal.js';
import { HeroStatsPanel } from './HeroStatsPanel.js';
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
  const { locale, messages } = useI18n();
  const [armoryOpen, setArmoryOpen] = useState(false);

  useModalEscape(variant === 'drawer' && !armoryOpen && Boolean(onClose), 'modal', () => {
    onClose?.();
  });

  const rawNodeId = pveState?.currentNodeId;
  const currentNodeId: PveWorldMapNodeId =
    rawNodeId && rawNodeId in PVE_WORLD_MAP_NODE_BY_ID
      ? (rawNodeId as PveWorldMapNodeId)
      : resolveNodeForMission(activeMissionId ?? pveState?.missionId);

  const [selectedNodeId, setSelectedNodeId] = useState<PveWorldMapNodeId>(currentNodeId);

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
    selectedNode.kind === 'shop'
      ? messages.pve.nodeKindShop
      : selectedNode.kind === 'crossroads'
        ? messages.pve.nodeKindCrossroads
        : selectedNode.kind === 'shrine'
          ? messages.pve.nodeKindShrine
          : messages.pve.nodeKindStage;

  const enterLabel =
    selectedNode.kind === 'shop'
      ? messages.pve.enterShop
      : selectedNode.kind === 'crossroads'
        ? messages.pve.enterCrossroads
        : selectedNode.kind === 'shrine'
          ? messages.pve.enterShrine
          : messages.pve.enterStage;

  const handleSelectPin = (nodeId: PveWorldMapNodeId) => {
    setSelectedNodeId(nodeId);
    if (!isHost || !unlockedNodeSet.has(nodeId)) return;
    if (serverUnlockedNodeSet.has(nodeId)) onSelectNode?.(nodeId);
    const def = PVE_WORLD_MAP_NODE_BY_ID[nodeId];
    if (variant === 'drawer' && def?.missionId && onSelectMission) onSelectMission(def.missionId);
  };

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.worldMapTitle}
      className={
        variant === 'fullscreen'
          ? 'fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#07100a]/88 p-3 backdrop-blur-xs sm:p-5'
          : 'fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-[#07100a]/72 p-3 backdrop-blur-xs sm:p-5'
      }
    >
      <div className="va-pop-in flex w-full max-w-6xl flex-col gap-3 rounded-3xl border border-[#d4a44a]/65 bg-[var(--surface-panel)]/98 p-4 shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]">
        {/* Header Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <ArenaIcon name="map" size={18} className="shrink-0 text-[#f4c430]" />
              <h2 className="va-text-heading truncate text-[var(--ink-primary)]">
                {messages.pve.worldMapTitle}
              </h2>
            </div>
            <p className="va-text-sm text-[var(--ink-muted)]">{messages.pve.worldMapSubtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {onOpenCodex && (
              <button
                type="button"
                onClick={onOpenCodex}
                className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4c430]/55 bg-[#2a210a] px-3 py-1.5 font-bold text-[#f4c430] hover:bg-[#3a2d10]"
              >
                <ArenaIcon name="star" size={14} />
                <span>{messages.pve.codexShort}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setArmoryOpen(true)}
              className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#f4c430]/70 bg-[#2a210a] px-3 py-1.5 font-extrabold text-[#f4c430] hover:bg-[#3a2d10]"
            >
              <span aria-hidden="true">⚒️</span>
              <span>{messages.pve.armoryButton}</span>
            </button>
            {onClose && (
              <button
                type="button"
                aria-label={messages.common.close}
                onClick={onClose}
                className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
              >
                <ArenaIcon name="close" size={16} />
              </button>
            )}
          </div>
        </div>

        {/* Main Interactive Parchment Map */}
        <WorldMapNodes
          currentNodeId={currentNodeId}
          selectedNodeId={selectedNodeId}
          unlockedNodeSet={unlockedNodeSet}
          completedNodeSet={completedNodeSet}
          onSelectNode={handleSelectPin}
        />

        {/* Bottom Dock: Selected Node Card + Hero RPG Stat Allocator */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-[1fr_1.3fr]">
          <section className="flex flex-col justify-between gap-2.5 rounded-2xl border border-[var(--border-strong)] bg-[var(--surface-elevated)]/90 p-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#f4c430]/55 bg-[#2a210a] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#f4c430]">
                  {kindLabel}
                </span>
                {isSelectedCompleted && (
                  <span className="rounded-full bg-[#10b981]/20 px-2 py-0.5 text-[10px] font-extrabold text-[#34d399]">
                    ✓ {messages.pve.nodeCompleted}
                  </span>
                )}
                {!isSelectedUnlocked && (
                  <span className="rounded-full bg-[var(--surface-input)] px-2 py-0.5 text-[10px] font-bold text-[var(--ink-muted)]">
                    🔒 {messages.pve.nodeLocked}
                  </span>
                )}
              </div>
              <h3 className="va-text-body mt-1.5 font-extrabold text-[var(--ink-primary)]">
                {pickBilingualText(selectedNode.title, selectedNode.titleZh, locale)}
              </h3>
              <p className="va-text-sm text-[var(--ink-muted)]">
                {pickBilingualText(selectedNode.subtitle, selectedNode.subtitleZh, locale)}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              {!isHost && selectedNode.kind !== 'shop' ? (
                <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
                  {messages.pve.hostControlsMap}
                </span>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {isHost &&
                    !isAtSelected &&
                    serverUnlockedNodeSet.has(selectedNode.id) &&
                    onSelectNode && (
                      <button
                        type="button"
                        data-testid="world-map-march-btn"
                        onClick={() => onSelectNode(selectedNode.id)}
                        className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3.5 py-2 font-bold text-[var(--ink-primary)] hover:border-[#f4c430]"
                      >
                        <span>🚩 {messages.pve.marchHere}</span>
                      </button>
                    )}
                  <button
                    type="button"
                    data-testid="world-map-enter-btn"
                    disabled={!isSelectedUnlocked || (!isHost && selectedNode.kind !== 'shop')}
                    onClick={handleEnterSelected}
                    className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2 font-extrabold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[background-color,transform] duration-150 hover:bg-[var(--accent-hover)] active:translate-y-0.5 disabled:cursor-default disabled:opacity-45"
                  >
                    <ArenaIcon name="play" size={14} />
                    <span>{enterLabel}</span>
                  </button>
                </div>
              )}
            </div>
          </section>

          <HeroStatsPanel
            heroProgress={heroProgress}
            partyGold={partyGold}
            canAllocate={Boolean(onAllocateStat)}
            onAllocateStat={(stat) => onAllocateStat?.(stat)}
          />
        </div>
      </div>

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
