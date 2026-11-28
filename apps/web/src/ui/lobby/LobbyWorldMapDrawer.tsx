import type {
  CampaignMissionId,
  PveShopItemKind,
  PveStatKey,
  PveWorldMapNodeId,
  RoomStatePayload,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';
import { LazyWorldMapOverlay } from '../app/lazyModals.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';

export interface LobbyWorldMapDrawerProps {
  readonly roomState: RoomStatePayload;
  readonly localPlayerId: string | null;
  readonly isHost: boolean;
  readonly activeMissionId: CampaignMissionId;
  readonly campaignProgress?: LocalCampaignProgress;
  readonly onSelectMission: (missionId: CampaignMissionId) => void;
  readonly onSelectNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onEnterNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly onOpenCodex?: () => void;
  readonly onClose: () => void;
}

export function LobbyWorldMapDrawer({
  roomState,
  localPlayerId,
  isHost,
  activeMissionId,
  campaignProgress,
  onSelectMission,
  onSelectNode,
  onEnterNode,
  onAllocateStat,
  onEquipLoadout,
  onBuyItem,
  onOpenCodex,
  onClose,
}: LobbyWorldMapDrawerProps): JSX.Element {
  return (
    <LazyModalErrorBoundary zIndex="top" onClose={onClose}>
      <LazyWorldMapOverlay
        pveState={roomState.pveState ?? null}
        localPlayerId={localPlayerId}
        isHost={isHost}
        variant="drawer"
        activeMissionId={activeMissionId}
        {...(campaignProgress?.unlockedNodeIds
          ? { fallbackUnlockedNodeIds: campaignProgress.unlockedNodeIds }
          : {})}
        {...(campaignProgress?.completedNodeIds
          ? { fallbackCompletedNodeIds: campaignProgress.completedNodeIds }
          : {})}
        {...(campaignProgress?.partyGold !== undefined
          ? { fallbackPartyGold: campaignProgress.partyGold }
          : {})}
        {...(campaignProgress?.heroProgress
          ? { fallbackHeroProgress: campaignProgress.heroProgress }
          : {})}
        {...(campaignProgress?.forgedGear
          ? { fallbackForgedGear: campaignProgress.forgedGear }
          : {})}
        onSelectMission={onSelectMission}
        {...(onSelectNode ? { onSelectNode } : {})}
        {...(onEnterNode
          ? {
              onEnterNode: (nodeId) => {
                onEnterNode(nodeId);
                onClose();
              },
            }
          : {})}
        {...(onAllocateStat ? { onAllocateStat } : {})}
        {...(onEquipLoadout ? { onEquipLoadout } : {})}
        {...(onBuyItem ? { onBuyItem } : {})}
        {...(onOpenCodex ? { onOpenCodex } : {})}
        onClose={onClose}
      />
    </LazyModalErrorBoundary>
  );
}
