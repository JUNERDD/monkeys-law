import { DEFAULT_FIGHTER_ID } from '@monkeys-law/shared';
import type {
  EasterEggId,
  FighterId,
  MainChapterId,
  PveShopItemKind,
  PveStatKey,
  PveWorldMapNodeId,
  RoomConfigPatch,
  RoomStatePayload,
  SideQuestId,
} from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../render/graphicsSettings.js';
import type { LocalCampaignProgress } from './app/campaignProgressStorage.js';
import { LazyWorldMapOverlay } from './app/lazyModals.js';
import { DEFAULT_CAMERA_MODE } from './cameraMode.js';
import type { CameraMode } from './cameraMode.js';
import { LobbyDesktopBar } from './lobby/LobbyDesktopBar.js';
import { LobbyFighterPickerTray } from './lobby/LobbyFighterPickerTray.js';
import { LobbyMissionPickerPopover } from './lobby/LobbyMissionPickerPopover.js';
import { LobbyMobileBars } from './lobby/LobbyMobileBars.js';
import { LobbySetupDrawer } from './lobby/LobbySetupDrawer.js';
import {
  canStartLobbyMatch,
  deriveLobbyRoomView,
  resolveLobbyModeGroup,
} from './lobby/lobbyRoomView.js';
import type { LobbyActiveDrawer, LobbyModeGroup } from './lobby/lobbyRoomView.js';
import { resolveEffectiveLobbyDrawer, useLobbyController } from './lobby/useLobbyController.js';
import { LazyModalErrorBoundary } from './shared/LazyModalErrorBoundary.js';

export { canStartLobbyMatch, resolveEffectiveLobbyDrawer, resolveLobbyModeGroup };
export type { LobbyActiveDrawer, LobbyModeGroup };

export interface LobbyOverlayProps {
  readonly roomState: RoomStatePayload;
  readonly localPlayerId: string | null;
  readonly isHost: boolean;
  readonly selectedFighterId: FighterId;
  readonly completedChapters?: readonly MainChapterId[];
  readonly completedSideQuests?: readonly SideQuestId[];
  readonly discoveredSecrets?: readonly EasterEggId[];
  readonly campaignProgress?: LocalCampaignProgress;
  readonly sketchBrawlMatches?: number;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
  readonly onStartMatch: () => void;
  readonly onOpenByok: () => void;
  readonly onOpenCodex?: () => void;
  readonly onSelectNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onEnterNode?: (nodeId: PveWorldMapNodeId) => void;
  readonly onAllocateStat?: (stat: PveStatKey) => void;
  readonly onEquipLoadout?: (payload: {
    readonly weaponId?: string;
    readonly companionId?: string | null;
  }) => void;
  readonly onBuyItem?: (itemKind: PveShopItemKind, itemId?: string) => void;
  readonly canManageServerProviders?: boolean;
  readonly onOpenServerProviders?: () => void;
  readonly onDrawerOpenChange?: (open: boolean) => void;
  readonly defaultSetupOpen?: boolean;
  readonly cameraMode?: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly graphicsSettings?: GraphicsSettings;
  readonly autoEffectiveTier?: GraphicsQualityTier;
  readonly detectedHardwareTier?: GraphicsQualityTier;
  readonly onChangeGraphicsSettings?: (next: GraphicsSettings) => void;
  readonly muted?: boolean;
  readonly musicMuted?: boolean;
  readonly onToggleMute?: () => void;
  readonly onToggleMusic?: () => void;
  readonly onLeaveRoom: () => void;
}

function LobbyOverlayInner({
  roomState,
  localPlayerId,
  isHost,
  selectedFighterId,
  completedChapters = [],
  completedSideQuests = [],
  discoveredSecrets = [],
  campaignProgress,
  sketchBrawlMatches,
  onSelectFighter,
  onUpdateConfig,
  onStartMatch,
  onOpenByok,
  onOpenCodex,
  onSelectNode,
  onEnterNode,
  onAllocateStat,
  onEquipLoadout,
  onBuyItem,
  canManageServerProviders = false,
  onOpenServerProviders,
  onDrawerOpenChange,
  defaultSetupOpen = false,
  cameraMode = DEFAULT_CAMERA_MODE,
  onChangeCameraMode,
  graphicsSettings,
  autoEffectiveTier = 'high',
  detectedHardwareTier = 'high',
  onChangeGraphicsSettings,
  muted,
  musicMuted,
  onToggleMute,
  onToggleMusic,
  onLeaveRoom,
}: LobbyOverlayProps): JSX.Element {
  const { messages } = useI18n();
  const [worldMapDrawerOpen, setWorldMapDrawerOpen] = useState(false);
  const roomView = deriveLobbyRoomView(roomState, messages);
  const {
    isPve,
    hasDeck,
    modeGroup,
    modeOptions,
    activeDifficulty,
    activeMissionId,
    activeMission,
    activeMapId,
    canStart,
  } = roomView;

  const controller = useLobbyController({
    roomState,
    roomView,
    isHost,
    defaultSetupOpen,
    onUpdateConfig,
    onDrawerOpenChange,
  });

  const clearedChaptersSet = new Set<MainChapterId>([
    ...completedChapters,
    ...(roomState.pveState?.completedChapters ?? []),
  ]);
  const clearedQuestsSet = new Set<SideQuestId>([
    ...completedSideQuests,
    ...(roomState.pveState?.completedSideQuests ?? []),
  ]);
  const discoveredSecretsSet = new Set<EasterEggId>([
    ...discoveredSecrets,
    ...(roomState.pveState?.discoveredSecrets ?? []),
  ]);

  const localPlayer = roomState.players.find((p) => p.id === localPlayerId);
  const activeFighterId: FighterId =
    localPlayer?.fighterId ?? selectedFighterId ?? DEFAULT_FIGHTER_ID;

  const startButtonLabel = !canStart
    ? messages.lobby.needPlayersShort
    : modeGroup === 'pve_campaign'
      ? messages.pve.startCampaign
      : modeGroup === 'pve_side_quest'
        ? messages.pve.startSideQuest
        : messages.lobby.startMatch;

  return (
    <>
      {controller.effectiveDrawer === 'fighter' && (
        <LobbyFighterPickerTray
          activeFighterId={activeFighterId}
          {...(campaignProgress ? { campaignProgress } : {})}
          {...(roomState.pveState?.epochState ? { epochState: roomState.pveState.epochState } : {})}
          isPve={isPve}
          {...(sketchBrawlMatches !== undefined ? { sketchBrawlMatches } : {})}
          onSelectFighter={onSelectFighter}
          onClose={controller.closeDrawer}
        />
      )}

      {controller.effectiveDrawer === 'mission' && isPve && !worldMapDrawerOpen && (
        <LobbyMissionPickerPopover
          modeGroup={modeGroup}
          modeOptions={modeOptions}
          activeMissionId={activeMissionId}
          isHost={isHost}
          clearedChaptersSet={clearedChaptersSet}
          clearedQuestsSet={clearedQuestsSet}
          discoveredSecretsCount={discoveredSecretsSet.size}
          onSelectModeGroup={controller.handleSelectModeGroup}
          onSelectMission={controller.handleSelectMission}
          onOpenWorldMap={() => {
            controller.closeDrawer();
            setWorldMapDrawerOpen(true);
            onDrawerOpenChange?.(true);
          }}
          onOpenCodex={onOpenCodex}
          onClose={controller.closeDrawer}
        />
      )}

      {worldMapDrawerOpen && isPve && (
        <LazyModalErrorBoundary
          zIndex="top"
          onClose={() => {
            setWorldMapDrawerOpen(false);
            onDrawerOpenChange?.(false);
          }}
        >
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
            onSelectMission={controller.handleSelectMission}
            {...(onSelectNode ? { onSelectNode } : {})}
            {...(onEnterNode
              ? {
                  onEnterNode: (nodeId) => {
                    onEnterNode(nodeId);
                    setWorldMapDrawerOpen(false);
                    onDrawerOpenChange?.(false);
                  },
                }
              : {})}
            {...(onAllocateStat ? { onAllocateStat } : {})}
            {...(onEquipLoadout ? { onEquipLoadout } : {})}
            {...(onBuyItem ? { onBuyItem } : {})}
            {...(onOpenCodex ? { onOpenCodex } : {})}
            onClose={() => {
              setWorldMapDrawerOpen(false);
              onDrawerOpenChange?.(false);
            }}
          />
        </LazyModalErrorBoundary>
      )}

      <LobbyDesktopBar
        roomState={roomState}
        isHost={isHost}
        isPve={isPve}
        canStart={canStart}
        hasDeck={hasDeck}
        copied={controller.copied}
        effectiveDrawer={controller.effectiveDrawer}
        modeGroup={modeGroup}
        modeOptions={modeOptions}
        activeFighterId={activeFighterId}
        activeMission={activeMission}
        activeMapId={activeMapId}
        activeDifficulty={activeDifficulty}
        discoveredSecretsCount={discoveredSecretsSet.size}
        startButtonLabel={startButtonLabel}
        onCopyInvite={() => {
          void controller.handleCopyInvite();
        }}
        onLeaveRoom={onLeaveRoom}
        onToggleDrawer={controller.toggleDrawer}
        onSelectModeGroup={controller.handleSelectModeGroup}
        onSelectMap={controller.handleSelectMap}
        onOpenCodex={onOpenCodex}
        onStartMatch={onStartMatch}
      />

      <LobbyMobileBars
        roomState={roomState}
        isHost={isHost}
        canStart={canStart}
        copied={controller.copied}
        setupOpen={controller.effectiveDrawer === 'setup'}
        activeFighterId={activeFighterId}
        startButtonLabel={startButtonLabel}
        onCopyInvite={() => {
          void controller.handleCopyInvite();
        }}
        onToggleDrawer={controller.toggleDrawer}
        onLeaveRoom={onLeaveRoom}
        onStartMatch={onStartMatch}
      />

      {controller.effectiveDrawer === 'setup' && (
        <LobbySetupDrawer
          roomState={roomState}
          localPlayerId={localPlayerId}
          isHost={isHost}
          clearedChaptersSet={clearedChaptersSet}
          clearedQuestsSet={clearedQuestsSet}
          discoveredSecretsCount={discoveredSecretsSet.size}
          cameraMode={cameraMode}
          canManageServerProviders={canManageServerProviders}
          onSelectModeGroup={controller.handleSelectModeGroup}
          onSelectDifficulty={controller.handleSelectDifficulty}
          onSelectMission={controller.handleSelectMission}
          onSelectMap={controller.handleSelectMap}
          onUpdateConfig={onUpdateConfig}
          onChangeCameraMode={onChangeCameraMode}
          {...(graphicsSettings ? { graphicsSettings } : {})}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          {...(onChangeGraphicsSettings ? { onChangeGraphicsSettings } : {})}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusic={onToggleMusic}
          onOpenByok={onOpenByok}
          onOpenCodex={onOpenCodex}
          onOpenServerProviders={onOpenServerProviders}
          onClose={controller.closeDrawer}
        />
      )}
    </>
  );
}

export const LobbyOverlay = memo(LobbyOverlayInner);
