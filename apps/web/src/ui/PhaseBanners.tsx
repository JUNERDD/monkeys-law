import type {
  ActiveRuleSlot,
  GamePhase,
  MapId,
  PackedArenaEvent,
  PackedPlayer,
  PackedPveState,
  RoomPlayerSummary,
  RoundSummary,
  WishSlotStatus,
} from '@monkeys-law/shared';
import { memo, useCallback, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { InputMode } from '../input/touchCapabilities.js';
import type { ConnectionState } from '../transport/GameTransport.js';
import { BossHealthBar, findActiveBoss, hasActiveChapterBoss } from './banners/BossHealthBar.js';
import { getCombatPresentationPhase, isBlockingMatchModalPhase } from './app/phaseFlags.js';
import { BottomUtilityRail } from './banners/BottomUtilityRail.js';
import { CombatAlertOverlays } from './banners/CombatAlertOverlays.js';
import type { AnnouncementToast } from './banners/CombatAlertOverlays.js';
import { GoArrowBanner } from './banners/GoArrowBanner.js';
import { HeroFighterDock, filterHeroDockPlayers } from './banners/HeroFighterDock.js';
import { PhaseTransitionOverlays } from './banners/PhaseTransitionOverlays.js';
import { PveObjectiveHud } from './banners/PveObjectiveHud.js';
import { TopBroadcastRails } from './banners/TopBroadcastRails.js';
import { DEFAULT_CAMERA_MODE } from './cameraMode.js';
import type { CameraMode } from './cameraMode.js';
import { TouchHudHeader } from './mobile/TouchHudHeader.js';
import { useTouchHudActive } from './mobile/touchHudMode.js';

export { filterHeroDockPlayers, findActiveBoss, hasActiveChapterBoss };
export type { AnnouncementToast };

export interface PhaseBannersProps {
  readonly phase: GamePhase;
  readonly phaseTimeLeftSec: number;
  readonly round: number;
  readonly totalRounds: number;
  readonly shrinkWarning: boolean;
  readonly suddenDeath?: boolean;
  readonly maxStocks?: number;
  readonly activeMapId?: MapId;
  readonly localPlayer: PackedPlayer | null;
  readonly localPlayerId?: string | null;
  readonly players: readonly RoomPlayerSummary[];
  readonly packedPlayers?: readonly PackedPlayer[];
  readonly arenaEvents?: readonly PackedArenaEvent[];
  readonly pveState?: PackedPveState | null;
  readonly hasBeltPlane?: boolean;
  readonly lastRoundSummary?: RoundSummary;
  readonly wishSlots: readonly WishSlotStatus[];
  readonly toasts: readonly AnnouncementToast[];
  readonly connectionState: ConnectionState;
  readonly errorBanner: string | null;
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly cameraMode?: CameraMode;
  readonly onChangeCameraMode?: (mode: CameraMode) => void;
  readonly onToggleMute: () => void;
  readonly onToggleMusic: () => void;
  readonly onDismissError: () => void;
  readonly onOpenCodex?: () => void;
  readonly onOpenMatchMenu?: () => void;
  readonly activeRules?: readonly ActiveRuleSlot[];
  readonly sketchEnabled?: boolean;
  readonly inputMode?: InputMode;
}

function isHeroOrRoomPlayer(player: RoomPlayerSummary | PackedPlayer): boolean {
  if ('team' in player) {
    return player.team !== 'enemies' && player.team !== 'neutral';
  }
  return true;
}

function PhaseBannersInner({
  phase: serverPhase,
  phaseTimeLeftSec,
  round,
  totalRounds,
  shrinkWarning,
  suddenDeath = false,
  maxStocks = 3,
  activeMapId,
  localPlayer,
  localPlayerId = null,
  players,
  packedPlayers = [],
  arenaEvents = [],
  pveState = null,
  hasBeltPlane = false,
  lastRoundSummary,
  wishSlots,
  toasts,
  connectionState,
  errorBanner,
  muted,
  musicMuted,
  cameraMode = DEFAULT_CAMERA_MODE,
  onChangeCameraMode,
  onToggleMute,
  onToggleMusic,
  onDismissError,
  onOpenCodex,
  onOpenMatchMenu,
  activeRules,
  sketchEnabled = false,
  inputMode,
}: PhaseBannersProps): JSX.Element {
  const { messages } = useI18n();
  const touchHudActive = useTouchHudActive(inputMode);
  const [controlsOpen, setControlsOpen] = useState(false);
  const handleToggleControls = useCallback(() => {
    setControlsOpen((open) => !open);
  }, []);

  const { playerMap, sortedPlayers, topScore, aliveCount } = useMemo(() => {
    const map = new Map<string, RoomPlayerSummary>();
    const standings: RoomPlayerSummary[] = [];
    let alive = 0;
    let maxScore = 0;

    for (const p of players) {
      if (!isHeroOrRoomPlayer(p)) continue;
      const summary: RoomPlayerSummary = {
        id: p.id,
        name: p.name,
        color: p.color,
        fighterId: p.fighterId,
        isBot: p.isBot,
        isHost: 'isHost' in p ? Boolean(p.isHost) : false,
        connected: 'connected' in p ? Boolean(p.connected) : true,
        score: p.score,
        lifecycle: p.lifecycle,
      };
      map.set(summary.id, summary);
      standings.push(summary);
      if (summary.lifecycle === 'ALIVE') alive += 1;
      if (summary.score > maxScore) maxScore = summary.score;
    }

    standings.sort((a, b) => b.score - a.score || a.name.localeCompare(b.name));
    return { playerMap: map, sortedPlayers: standings, topScore: maxScore, aliveCount: alive };
  }, [players]);

  const phaseTimeLeftInt = Math.max(0, Math.ceil(phaseTimeLeftSec));

  const resolvedLocalId = localPlayerId ?? localPlayer?.id ?? null;

  const isPveActive = Boolean(pveState);
  const phase = getCombatPresentationPhase(serverPhase, pveState);
  const isMatchActivePhase =
    phase === 'ROUND_ACTIVE' ||
    phase === 'ROUND_INTRO' ||
    phase === 'ROUND_END' ||
    phase === 'WAVE_CLEAR';
  const isLobbyPhase = phase === 'LOBBY_WARMUP';
  const isWalkableTown = phase === 'PVE_TOWN' && pveState?.stageStyle === 'walkable_town';
  const isBeltScrollHud =
    isPveActive && (pveState?.stageStyle === 'belt_scroll' || hasBeltPlane) && isMatchActivePhase;

  const heroDockPlayers = useMemo(() => filterHeroDockPlayers(packedPlayers), [packedPlayers]);
  const showFighterDock = (isMatchActivePhase || isLobbyPhase) && heroDockPlayers.length > 0;
  const activeBoss = useMemo(
    () => (isMatchActivePhase ? findActiveBoss(packedPlayers) : null),
    [isMatchActivePhase, packedPlayers],
  );
  const hasDownedAlly =
    isPveActive &&
    phase === 'ROUND_ACTIVE' &&
    heroDockPlayers.some(
      (p) =>
        p.id !== resolvedLocalId &&
        (p.lifecycle === 'ELIMINATED' || (p.downedReviveProgress ?? 0) > 0),
    );

  const activeMapName = activeMapId ? messages.maps[activeMapId].name : null;
  const showTouchCombatHeader = touchHudActive && isMatchActivePhase;

  return (
    <>
      {showTouchCombatHeader && (
        <TouchHudHeader
          phase={phase}
          phaseTimeLeftSec={phaseTimeLeftInt}
          round={round}
          totalRounds={totalRounds}
          shrinkWarning={shrinkWarning}
          suddenDeath={suddenDeath}
          maxStocks={maxStocks}
          isPveActive={isPveActive}
          isBeltScrollHud={isBeltScrollHud}
          pveState={pveState}
          localPlayer={localPlayer}
          resolvedLocalId={resolvedLocalId}
          heroDockPlayers={heroDockPlayers}
          activeBoss={activeBoss}
          hasDownedAlly={hasDownedAlly}
          {...(activeRules ? { activeRules } : {})}
          sketchEnabled={sketchEnabled}
          cameraMode={cameraMode}
          {...(onChangeCameraMode ? { onChangeCameraMode } : {})}
          {...(onOpenMatchMenu ? { onOpenMatchMenu } : {})}
        />
      )}

      {activeBoss && !showTouchCombatHeader && (
        <BossHealthBar activeBoss={activeBoss} isBeltScrollHud={isBeltScrollHud} />
      )}

      {isPveActive && pveState && isMatchActivePhase && !isBeltScrollHud && (
        <PveObjectiveHud
          pveState={pveState}
          touchHudActive={showTouchCombatHeader}
          hasBossBar={Boolean(activeBoss)}
        />
      )}

      {isPveActive && pveState?.scrollBounds && isMatchActivePhase && (
        <GoArrowBanner
          scrollBounds={pveState.scrollBounds}
          pointLeft={Boolean(
            localPlayer &&
            pveState.objective?.focusX !== undefined &&
            pveState.objective.focusX < localPlayer.x,
          )}
        />
      )}

      <TopBroadcastRails
        phase={phase}
        phaseTimeLeftSec={phaseTimeLeftInt}
        round={round}
        totalRounds={totalRounds}
        shrinkWarning={shrinkWarning}
        suddenDeath={suddenDeath}
        isPveActive={isPveActive}
        isBeltScrollHud={isBeltScrollHud}
        isMatchActivePhase={isMatchActivePhase}
        isLobbyPhase={isLobbyPhase}
        pveState={pveState}
        activeMapName={activeMapName}
        sortedPlayers={sortedPlayers}
        aliveCount={aliveCount}
        topScore={topScore}
        resolvedLocalId={resolvedLocalId}
        cameraMode={cameraMode}
        {...(onChangeCameraMode ? { onChangeCameraMode } : {})}
        muted={muted}
        musicMuted={musicMuted}
        onToggleMute={onToggleMute}
        onToggleMusic={onToggleMusic}
        {...(onOpenCodex ? { onOpenCodex } : {})}
        touchHudActive={showTouchCombatHeader}
        hideMatchBannerInTouchHeader={showTouchCombatHeader}
      />

      <CombatAlertOverlays
        phase={phase}
        isPveActive={isPveActive}
        isBeltScrollHud={isBeltScrollHud}
        isMatchActivePhase={isMatchActivePhase}
        hasActiveBoss={Boolean(activeBoss)}
        suddenDeath={suddenDeath}
        pveState={pveState}
        localPlayer={localPlayer}
        heroDockPlayers={heroDockPlayers}
        arenaEvents={arenaEvents}
        toasts={toasts}
        connectionState={connectionState}
        errorBanner={errorBanner}
        onDismissError={onDismissError}
        touchHudActive={showTouchCombatHeader}
      />

      <PhaseTransitionOverlays
        phase={phase}
        phaseTimeLeftSec={phaseTimeLeftInt}
        round={round}
        totalRounds={totalRounds}
        isPveActive={isPveActive}
        pveState={pveState}
        {...(lastRoundSummary ? { lastRoundSummary } : {})}
        playerMap={playerMap}
        resolvedLocalId={resolvedLocalId}
        wishSlots={wishSlots}
      />

      {showFighterDock && (
        <HeroFighterDock
          heroDockPlayers={heroDockPlayers}
          resolvedLocalId={resolvedLocalId}
          isPveActive={isPveActive}
          isBeltScrollHud={isBeltScrollHud}
          hasActiveBoss={Boolean(activeBoss)}
          pveState={pveState}
          isLobbyPhase={isLobbyPhase}
          hasDownedAlly={hasDownedAlly}
          topScore={topScore}
          maxStocks={maxStocks}
          touchHudActive={showTouchCombatHeader}
        />
      )}

      {!isBlockingMatchModalPhase(phase) && (
        <BottomUtilityRail
          isLobbyPhase={isLobbyPhase}
          isBeltScrollHud={isBeltScrollHud}
          controlsOpen={controlsOpen}
          onToggleControls={handleToggleControls}
          isSpectatorQueued={localPlayer?.lifecycle === 'SPECTATOR_QUEUED'}
          cameraMode={cameraMode}
          {...(onChangeCameraMode ? { onChangeCameraMode } : {})}
          muted={muted}
          musicMuted={musicMuted}
          onToggleMute={onToggleMute}
          onToggleMusic={onToggleMusic}
          {...(onOpenMatchMenu ? { onOpenMatchMenu } : {})}
          touchHudActive={showTouchCombatHeader || (touchHudActive && isWalkableTown)}
        />
      )}
    </>
  );
}

export const PhaseBanners = memo(PhaseBannersInner);
