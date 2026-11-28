import { DEFAULT_PVE_WEAPON_ID, PVE_KINGDOMS, clamp } from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  CampaignCycle,
  ForgedPveGear,
  HeroPveProgress,
  PackedPlayer,
  PackedPveBountyProgress,
  PackedPveState,
  PveBountyId,
  PveCurioOfferId,
  PveShopItemKind,
  PveStatKey,
  PveTownBuffId,
  TownCycleLayer,
  TownInteractivePropDef,
  WalkableTownStageDef,
} from '@monkeys-law/shared';
import { useEffect } from 'react';
import { isGameUiTarget } from '../../input/keyBindings.js';
import type { InputMode } from '../../input/touchCapabilities.js';

export interface WalkableTownHudProps {
  readonly pveState: PackedPveState;
  readonly localPlayerId?: string | null;
  readonly localPlayer?: PackedPlayer | null;
  readonly isHost: boolean;
  readonly isLocalSolo?: boolean;
  readonly sketchBrawlMatches?: number;
  readonly fallbackPartyGold?: number;
  readonly fallbackHeroProgress?: HeroPveProgress;
  readonly fallbackForgedGear?: readonly ForgedPveGear[];
  readonly fallbackTalkedNpcIds?: readonly AllTownNpcId[];
  readonly fallbackActiveTownBuff?: PveTownBuffId;
  readonly fallbackActiveBounties?: readonly PackedPveBountyProgress[];
  readonly fallbackCompletedBountyIds?: readonly PveBountyId[];
  readonly fallbackPurchasedCurioIds?: readonly PveCurioOfferId[];
  readonly onMoveToProp?: (targetX: number, targetZ: number) => void;
  readonly onInteractProp: (propId: string) => void;
  readonly onTalkNpc: (npcId: AllTownNpcId) => void;
  readonly onOrderMeal: (buffId: PveTownBuffId) => void;
  readonly onAcceptBounty: (bountyId: PveBountyId) => void;
  readonly onClaimBounty: (bountyId: PveBountyId) => void;
  readonly onBuyCurio: (offerId: PveCurioOfferId) => void;
  readonly onLeaveTown: () => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onEnterPvpMode: (mode: 'standard' | 'sketch_brawl') => void;
  readonly onOpenDeckReplay: (deckId: string) => void;
  readonly onOpenCodex?: () => void;
  readonly onOpenMatchMenu?: () => void;
  readonly inputMode?: InputMode;
  readonly onDrawerOpenChange?: (open: boolean) => void;
}

export const DEFAULT_WALKABLE_HERO_PROGRESS: HeroPveProgress = {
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

export const TOWN_KINGDOM_BY_ID = Object.fromEntries(PVE_KINGDOMS.map((k) => [k.id, k]));

export function resolveTownCycleLayer(cycle?: CampaignCycle): TownCycleLayer {
  if (cycle === 'chronicle_2') return 'cycle2_crisis';
  if (cycle === 'convergence_act5') return 'act5_convergence';
  return 'cycle1_veiled';
}

export function isPlayerInPropRange(
  prop: TownInteractivePropDef,
  playerX: number | undefined,
  playerZ: number | undefined,
): boolean {
  if (playerX === undefined || !Number.isFinite(playerX)) return false;
  const pz = playerZ !== undefined && Number.isFinite(playerZ) ? playerZ : 0;
  return Math.hypot(playerX - prop.x, pz - prop.z) <= prop.interactRadius;
}

export function findNearbyWalkableProp(
  props: readonly TownInteractivePropDef[],
  playerX: number | undefined,
  playerZ: number | undefined,
  cycleLayer: TownCycleLayer,
): TownInteractivePropDef | null {
  if (playerX === undefined || !Number.isFinite(playerX)) return null;
  const pz = playerZ !== undefined && Number.isFinite(playerZ) ? playerZ : 0;
  const visible = props.filter((p) => !p.cycleMask || p.cycleMask.includes(cycleLayer));
  let best: TownInteractivePropDef | null = null;
  let bestDist = Infinity;
  for (const prop of visible) {
    const dist = Math.hypot(playerX - prop.x, pz - prop.z);
    if (dist <= prop.interactRadius && dist < bestDist) {
      bestDist = dist;
      best = prop;
    }
  }
  return best;
}

export function mapCanvasClickToTownTarget(
  clientX: number,
  clientY: number,
  rect: {
    readonly left: number;
    readonly top: number;
    readonly width: number;
    readonly height: number;
  },
  stageDef: WalkableTownStageDef,
  anchorX: number | undefined,
): { readonly targetX: number; readonly targetZ: number } | null {
  if (rect.width <= 0 || rect.height <= 0) return null;
  const normX = clamp((clientX - rect.left) / rect.width, 0, 1);
  const normY = clamp((clientY - rect.top) / rect.height, 0, 1);
  // Restrict ground walk clicks to the walkable street band (lower ~60% of viewport)
  if (normY < 0.32 || normY > 0.92) return null;
  const viewSpanX = Math.min(stageDef.stageWidth, 1200);
  const center =
    anchorX !== undefined && Number.isFinite(anchorX)
      ? clamp(
          anchorX,
          viewSpanX * 0.5,
          Math.max(viewSpanX * 0.5, stageDef.stageWidth - viewSpanX * 0.5),
        )
      : stageDef.spawnX;
  const targetX = clamp(center + (normX - 0.5) * viewSpanX, 48, stageDef.stageWidth - 48);
  const zRatio = clamp((normY - 0.45) / 0.42, 0, 1);
  const targetZ = stageDef.minZ + zRatio * (stageDef.maxZ - stageDef.minZ);
  return { targetX: Math.round(targetX), targetZ: Math.round(targetZ) };
}

export interface WalkableTownControlsParams {
  readonly stageDef: WalkableTownStageDef;
  readonly visibleProps: readonly TownInteractivePropDef[];
  readonly nearbyProp: TownInteractivePropDef | null;
  readonly playerX: number | undefined;
  readonly playerZ: number | undefined;
  readonly pendingPropId: string | null;
  readonly disabled: boolean;
  readonly onClearPendingProp: () => void;
  readonly onActivateInRangeProp: (prop: TownInteractivePropDef) => void;
  readonly onMoveToProp?: (targetX: number, targetZ: number) => void;
}

export function useWalkableTownControls({
  stageDef,
  visibleProps,
  nearbyProp,
  playerX,
  playerZ,
  pendingPropId,
  disabled,
  onClearPendingProp,
  onActivateInRangeProp,
  onMoveToProp,
}: WalkableTownControlsParams): void {
  useEffect(() => {
    if (!pendingPropId || disabled) return;
    const targetProp = visibleProps.find((p) => p.propId === pendingPropId);
    if (!targetProp) {
      onClearPendingProp();
      return;
    }
    if (isPlayerInPropRange(targetProp, playerX, playerZ)) {
      onClearPendingProp();
      onActivateInRangeProp(targetProp);
    }
  }, [
    disabled,
    onActivateInRangeProp,
    onClearPendingProp,
    pendingPropId,
    playerX,
    playerZ,
    visibleProps,
  ]);

  useEffect(() => {
    if (typeof window === 'undefined' || !nearbyProp || disabled) return undefined;
    const handleKey = (ev: KeyboardEvent) => {
      if (
        ev.defaultPrevented ||
        ev.repeat ||
        ev.isComposing ||
        ev.metaKey ||
        ev.ctrlKey ||
        ev.altKey ||
        isGameUiTarget(ev.target)
      )
        return;
      if (ev.code === 'KeyE') {
        ev.preventDefault();
        onActivateInRangeProp(nearbyProp);
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [disabled, nearbyProp, onActivateInRangeProp]);

  useEffect(() => {
    if (typeof window === 'undefined' || disabled || !onMoveToProp) return undefined;
    const handlePointerDown = (ev: PointerEvent) => {
      if (ev.button !== 0 || !(ev.target instanceof HTMLCanvasElement)) return;
      const rect = ev.target.getBoundingClientRect();
      const target = mapCanvasClickToTownTarget(ev.clientX, ev.clientY, rect, stageDef, playerX);
      if (!target) return;
      onClearPendingProp();
      onMoveToProp(target.targetX, target.targetZ);
    };
    window.addEventListener('pointerdown', handlePointerDown);
    return () => window.removeEventListener('pointerdown', handlePointerDown);
  }, [disabled, onClearPendingProp, onMoveToProp, playerX, stageDef]);
}
