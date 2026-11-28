import { isPveMatchMode, isSketchBrawlMode } from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  FighterId,
  GamePhase,
  PackedPlayer,
  PackedPveState,
  RoomConfigPatch,
  RoomStatePayload,
  RuleEvictedMessage,
  ServerSnapshot,
  WishSlotStatus,
} from '@monkeys-law/shared';
import { memo, useCallback } from 'react';
import type { JSX, ReactNode } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputMode } from '../../input/touchCapabilities.js';
import type { GraphicsQualityTier, GraphicsSettings } from '../../render/graphicsSettings.js';
import type { ConnectionState, GameTransport } from '../../transport/GameTransport.js';
import type { CameraMode } from '../cameraMode.js';
import { CardReveal } from '../CardReveal.js';
import { LobbyOverlay } from '../LobbyOverlay.js';
import type { MobileDiagnosticsSnapshot } from '../mobile/mobileDiagnostics.js';
import { PhaseBanners } from '../PhaseBanners.js';
import type { AnnouncementToast } from '../PhaseBanners.js';
import { LazyModalErrorBoundary } from '../shared/LazyModalErrorBoundary.js';
import { TopRuleBar } from '../TopRuleBar.js';
import type { LocalCampaignProgress } from './campaignProgressStorage.js';
import { LazyMatchAwardsModal, LazyWishModal } from './lazyModals.js';
import { MatchMenuOverlay } from './MatchMenuOverlay.js';
import { isMatchActivePhase } from './phaseFlags.js';
import { PveCampaignModals } from './PveCampaignModals.js';

export interface ArenaRoomHudProps {
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
  readonly roomState: RoomStatePayload;
  readonly hudSnapshot: ServerSnapshot | null;
  readonly activePhase: GamePhase;
  readonly activePveState: PackedPveState | null;
  readonly localPlayerId: string | null;
  readonly localPackedPlayer: PackedPlayer | null;
  readonly isHost: boolean;
  readonly canControlPve: boolean;
  readonly selectedFighterId: FighterId;
  readonly campaignProgress: LocalCampaignProgress;
  readonly displayedRevealCards: readonly ActiveRuleSlot[];
  readonly evictedRules: readonly RuleEvictedMessage[];
  readonly effectiveWishSlots: readonly WishSlotStatus[];
  readonly effectiveTimeLeft: number;
  readonly toasts: readonly AnnouncementToast[];
  readonly connectionState: ConnectionState;
  readonly errorBanner: string | null;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly cameraMode: CameraMode;
  readonly matchMenuOpen: boolean;
  readonly graphicsSettings: GraphicsSettings;
  readonly autoEffectiveTier: GraphicsQualityTier;
  readonly detectedHardwareTier: GraphicsQualityTier;
  readonly canOpenServerProviders: boolean;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly onUpdateConfig: (patch: RoomConfigPatch) => void;
  readonly onChangeCameraMode: (mode: CameraMode) => void;
  readonly onChangeGraphicsSettings: (next: GraphicsSettings) => void;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly onDismissError: () => void;
  readonly onLeaveRoom: () => void;
  readonly onSetLobbyDrawerOpen: (open: boolean) => void;
  readonly onSetMatchMenuOpen: (open: boolean) => void;
  readonly onSetByokOpen: (open: boolean) => void;
  readonly onSetCodexOpen: (open: boolean) => void;
  readonly onSetServerProvidersOpen: (open: boolean) => void;
  readonly onCardFlipSfx: (legendary: boolean) => void;
  readonly onEvictShredSfx: () => void;
  readonly onPlayStoryNarration: (clipId: string) => void;
  readonly onStopStoryNarration: () => void;
  readonly inputMode?: InputMode;
  readonly touchSettingsSlot?: ReactNode;
  readonly getDiagnosticsSnapshot?: () => MobileDiagnosticsSnapshot;
}

const EMPTY_PACKED_PLAYERS: readonly PackedPlayer[] = [];
const EMPTY_ARENA_EVENTS: NonNullable<ServerSnapshot['arenaEvents']> = [];
const EMPTY_AWARDS: NonNullable<RoomStatePayload['awards']> = [];

export const ArenaModalsAndHud = memo(function ArenaModalsAndHud({
  transport,
  sfx,
  roomState,
  hudSnapshot,
  activePhase,
  activePveState,
  localPlayerId,
  localPackedPlayer,
  isHost,
  canControlPve,
  selectedFighterId,
  campaignProgress,
  displayedRevealCards,
  evictedRules,
  effectiveWishSlots,
  effectiveTimeLeft,
  toasts,
  connectionState,
  errorBanner,
  muted,
  musicMuted,
  cameraMode,
  matchMenuOpen,
  graphicsSettings,
  autoEffectiveTier,
  detectedHardwareTier,
  canOpenServerProviders,
  onSelectFighter,
  onUpdateConfig,
  onChangeCameraMode,
  onChangeGraphicsSettings,
  onToggleMute,
  onToggleMusic,
  onDismissError,
  onLeaveRoom,
  onSetLobbyDrawerOpen,
  onSetMatchMenuOpen,
  onSetByokOpen,
  onSetCodexOpen,
  onSetServerProvidersOpen,
  onCardFlipSfx,
  onEvictShredSfx,
  onPlayStoryNarration,
  onStopStoryNarration,
  inputMode,
  touchSettingsSlot,
  getDiagnosticsSnapshot,
}: ArenaRoomHudProps): JSX.Element {
  const handleStartMatch = useCallback(() => {
    sfx.unlock();
    transport.startMatch();
  }, [sfx, transport]);
  const handleOpenByok = useCallback(() => onSetByokOpen(true), [onSetByokOpen]);
  const handleOpenCodex = useCallback(() => onSetCodexOpen(true), [onSetCodexOpen]);
  const handleOpenServerProviders = useCallback(
    () => onSetServerProvidersOpen(true),
    [onSetServerProvidersOpen],
  );
  const handleOpenMatchMenu = useCallback(() => onSetMatchMenuOpen(true), [onSetMatchMenuOpen]);
  const handleCloseMatchMenu = useCallback(() => onSetMatchMenuOpen(false), [onSetMatchMenuOpen]);
  const handleAbortMatch = useCallback(() => {
    transport.abortMatch();
    onSetMatchMenuOpen(false);
  }, [onSetMatchMenuOpen, transport]);

  const isBeltScrollCombat =
    Boolean(activePveState) &&
    (activePveState?.stageStyle === 'belt_scroll' || Boolean(hudSnapshot?.arena.beltPlane)) &&
    isMatchActivePhase(activePhase);

  const isLocalSolo = typeof transport.isLocalSolo === 'function' && transport.isLocalSolo();

  return (
    <>
      <TopRuleBar
        activeRules={roomState.activeRules}
        isPve={Boolean(activePveState) || isPveMatchMode(roomState.config.matchMode)}
        isBeltScrollCombat={isBeltScrollCombat}
      />

      {activePhase === 'LOBBY_WARMUP' && (
        <LobbyOverlay
          roomState={roomState}
          localPlayerId={localPlayerId}
          isHost={isHost}
          selectedFighterId={selectedFighterId}
          completedChapters={campaignProgress.completedChapters}
          completedSideQuests={campaignProgress.completedSideQuests}
          discoveredSecrets={campaignProgress.discoveredSecrets}
          campaignProgress={campaignProgress}
          onSelectFighter={onSelectFighter}
          onUpdateConfig={onUpdateConfig}
          onStartMatch={handleStartMatch}
          onOpenByok={handleOpenByok}
          onOpenCodex={handleOpenCodex}
          onSelectNode={(nodeId) => {
            sfx.unlock();
            transport.selectMapNode(nodeId);
          }}
          onEnterNode={(nodeId) => {
            sfx.unlock();
            transport.enterMapNode(nodeId);
          }}
          onAllocateStat={(stat) => transport.allocateStatPoint(stat)}
          onEquipLoadout={(payload) => transport.equipPveLoadout(payload)}
          onBuyItem={(itemKind, itemId) => transport.buyShopItem(itemKind, itemId)}
          canManageServerProviders={canOpenServerProviders}
          onOpenServerProviders={handleOpenServerProviders}
          onDrawerOpenChange={onSetLobbyDrawerOpen}
          cameraMode={cameraMode}
          onChangeCameraMode={onChangeCameraMode}
          graphicsSettings={graphicsSettings}
          autoEffectiveTier={autoEffectiveTier}
          detectedHardwareTier={detectedHardwareTier}
          onChangeGraphicsSettings={onChangeGraphicsSettings}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusic={onToggleMusic}
          onLeaveRoom={onLeaveRoom}
        />
      )}

      <PveCampaignModals
        transport={transport}
        sfx={sfx}
        roomState={roomState}
        activePhase={activePhase}
        activePveState={activePveState}
        localPlayerId={localPlayerId}
        isHost={isHost}
        canControlPve={canControlPve}
        campaignProgress={campaignProgress}
        effectiveTimeLeft={effectiveTimeLeft}
        onOpenCodex={handleOpenCodex}
        onLeaveRoom={onLeaveRoom}
        onPlayStoryNarration={onPlayStoryNarration}
        onStopStoryNarration={onStopStoryNarration}
      />

      {activePhase === 'WISH_PHASE' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={`${roomState.matchId}:${roomState.round}`}>
          <LazyWishModal
            key={`${roomState.matchId}:${roomState.round}`}
            round={roomState.round}
            matchId={roomState.matchId}
            timeLeftSec={effectiveTimeLeft}
            localPlayerId={localPlayerId}
            wishSlots={effectiveWishSlots}
            activeRules={roomState.activeRules}
            onSubmitWish={(text, wishEpoch) => {
              transport.submitWish(text, wishEpoch);
            }}
            onVoteEvict={(ruleId) => {
              transport.voteEvict(ruleId);
            }}
            onVibeReact={(emoji) => {
              transport.sendVibeReact(emoji);
            }}
          />
        </LazyModalErrorBoundary>
      )}

      {activePhase === 'CARD_REVEAL' && (
        <CardReveal
          key={`${roomState.matchId}:${roomState.round}`}
          round={roomState.round}
          cards={displayedRevealCards}
          evictedRules={evictedRules}
          onCardFlipSfx={onCardFlipSfx}
          onEvictShredSfx={onEvictShredSfx}
        />
      )}

      {activePhase === 'MATCH_AWARDS' && (
        <LazyModalErrorBoundary zIndex="modal" resetKey={roomState.matchId}>
          <LazyMatchAwardsModal
            roomId={roomState.roomId}
            matchId={roomState.matchId}
            timeLeftSec={effectiveTimeLeft}
            players={roomState.players}
            awards={roomState.awards ?? EMPTY_AWARDS}
            activeRules={roomState.activeRules}
            isHost={isHost}
            isLocalSolo={isLocalSolo}
            onSaveDeck={(roomId, matchId) => transport.saveDeckSnapshot(roomId, matchId)}
            onPlayAgain={(mode) => {
              transport.playAgain(mode);
            }}
            onLeaveRoom={onLeaveRoom}
          />
        </LazyModalErrorBoundary>
      )}

      <PhaseBanners
        phase={activePhase}
        phaseTimeLeftSec={effectiveTimeLeft}
        round={hudSnapshot?.round ?? roomState.round}
        totalRounds={hudSnapshot?.totalRounds ?? roomState.totalRounds}
        shrinkWarning={hudSnapshot?.arena.shrinkWarning ?? false}
        suddenDeath={hudSnapshot?.arena.suddenDeath ?? false}
        maxStocks={roomState.config.stocks}
        activeMapId={hudSnapshot?.arena.mapId ?? roomState.config.mapId}
        localPlayer={localPackedPlayer}
        localPlayerId={localPlayerId}
        players={hudSnapshot?.players ?? roomState.players}
        packedPlayers={hudSnapshot?.players ?? EMPTY_PACKED_PLAYERS}
        arenaEvents={hudSnapshot?.arenaEvents ?? EMPTY_ARENA_EVENTS}
        pveState={activePveState}
        hasBeltPlane={Boolean(hudSnapshot?.arena.beltPlane)}
        {...(roomState.lastRoundSummary ? { lastRoundSummary: roomState.lastRoundSummary } : {})}
        wishSlots={effectiveWishSlots}
        toasts={toasts}
        connectionState={connectionState}
        errorBanner={errorBanner}
        muted={muted}
        musicMuted={musicMuted}
        cameraMode={cameraMode}
        onChangeCameraMode={onChangeCameraMode}
        onToggleMute={onToggleMute}
        onToggleMusic={onToggleMusic}
        onDismissError={onDismissError}
        onOpenCodex={handleOpenCodex}
        onOpenMatchMenu={handleOpenMatchMenu}
        activeRules={roomState.activeRules}
        sketchEnabled={isSketchBrawlMode(roomState.config.matchMode)}
        {...(inputMode ? { inputMode } : {})}
      />

      <MatchMenuOverlay
        roomCode={roomState.roomCode}
        activePhase={activePhase}
        isHost={isHost}
        matchMenuOpen={matchMenuOpen}
        onOpenMatchMenu={handleOpenMatchMenu}
        onCloseMatchMenu={handleCloseMatchMenu}
        onAbortMatch={handleAbortMatch}
        onLeaveRoom={onLeaveRoom}
        cameraMode={cameraMode}
        onChangeCameraMode={onChangeCameraMode}
        muted={muted}
        musicMuted={musicMuted}
        onToggleMute={onToggleMute}
        onToggleMusic={onToggleMusic}
        graphicsSettings={graphicsSettings}
        autoEffectiveTier={autoEffectiveTier}
        detectedHardwareTier={detectedHardwareTier}
        onChangeGraphicsSettings={onChangeGraphicsSettings}
        {...(inputMode ? { inputMode } : {})}
        {...(touchSettingsSlot !== undefined ? { touchSettingsSlot } : {})}
        {...(getDiagnosticsSnapshot ? { getDiagnosticsSnapshot } : {})}
      />
    </>
  );
});
