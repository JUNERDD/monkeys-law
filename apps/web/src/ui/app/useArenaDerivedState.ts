import type {
  CampaignRelicId,
  ParticipantRole,
  RoomStatePayload,
  WishSlotStatus,
} from '@monkeys-law/shared';
import { useMemo } from 'react';
import { detectLiveBossFlags } from './lazyModals.js';
import { isMatchActivePhase, isModalBlockingPhase } from './phaseFlags.js';
import { canControlPveIntermission } from './pveSessionHelpers.js';
import { resolveActivePveState } from './roomSnapshotReconciler.js';
import type { useArenaSessionState } from './useArenaSessionState.js';

const EMPTY_RELIC_IDS: readonly CampaignRelicId[] = [];
const EMPTY_WISH_SLOTS: readonly WishSlotStatus[] = [];

export type ArenaSessionState = ReturnType<typeof useArenaSessionState>;

/**
 * Pure selector determining whether the local client occupies a permanent spectator seat
 * (either present in `roomState.spectators` or connected with `participantRole === 'spectator'`).
 */
export function deriveIsLocalSpectator(
  roomState: RoomStatePayload | null,
  localPlayerId: string | null,
  joinedParticipantRole?: ParticipantRole,
): boolean {
  if (!roomState) return false;
  if (localPlayerId && roomState.spectators?.some((seat) => seat.id === localPlayerId)) {
    return true;
  }
  if (
    localPlayerId &&
    roomState.players.some(
      (player) => player.id === localPlayerId && player.participantRole === 'spectator',
    )
  ) {
    return true;
  }
  return joinedParticipantRole === 'spectator';
}

/**
 * Pure memoized selectors derived from `useArenaSessionState` so `App.tsx` stays concise
 * and below the 350-line file cap.
 */
export function useArenaDerivedState(s: ArenaSessionState) {
  const isLocalSpectator = deriveIsLocalSpectator(
    s.roomState,
    s.localPlayerId,
    s.transport.getParticipantRole?.(),
  );
  const canControlPve =
    !isLocalSpectator && canControlPveIntermission(s.roomState, s.localPlayerId);
  const activePveState = useMemo(
    () => resolveActivePveState(s.hudSnapshot, s.roomState),
    [s.hudSnapshot, s.roomState],
  );
  const activeRelicKey = (activePveState?.activeRelicIds ?? EMPTY_RELIC_IDS).join('|');
  const stableActiveRelicIds = useMemo<readonly CampaignRelicId[]>(
    () => (activeRelicKey ? (activeRelicKey.split('|') as CampaignRelicId[]) : EMPTY_RELIC_IDS),
    [activeRelicKey],
  );
  const { hasBossBar, activeChapterBoss, activeBossKind } = useMemo(
    () => detectLiveBossFlags(s.hudSnapshot?.players),
    [s.hudSnapshot],
  );
  const hasTopOverlayOpen =
    s.codexOpen || s.byokOpen || s.serverProvidersOpen || s.previewDeckId !== null;
  const modalBlocking =
    !s.isInRoom ||
    s.matchMenuOpen ||
    hasTopOverlayOpen ||
    s.walkableTownDrawerOpen ||
    (s.activePhase === 'LOBBY_WARMUP' && s.lobbyDrawerOpen) ||
    isModalBlockingPhase(s.activePhase, activePveState);
  const isBeltScrollCombat =
    Boolean(activePveState) &&
    (activePveState?.stageStyle === 'belt_scroll' || Boolean(s.hudSnapshot?.arena.beltPlane)) &&
    isMatchActivePhase(s.activePhase);
  const isStartScreenVisible = !s.isInRoom && s.previewDeckId === null;
  const canOpenServerProviders = Boolean(
    s.playNetworkMode === 'online' &&
    s.providerAccess &&
    (s.providerAccess.canManage || s.providerAccess.requiresToken),
  );
  const roomActiveRules = s.roomState?.activeRules;
  const displayedRevealCards = useMemo(
    () => (s.revealCards.length > 0 ? s.revealCards : (roomActiveRules?.slice(-2) ?? [])),
    [s.revealCards, roomActiveRules],
  );
  const localPackedPlayer = useMemo(
    () =>
      s.hudSnapshot && s.localPlayerId
        ? (s.hudSnapshot.players.find((p) => p.id === s.localPlayerId) ?? null)
        : null,
    [s.hudSnapshot, s.localPlayerId],
  );
  const effectiveWishSlots = s.wishSlotsOverride ?? s.roomState?.wishSlots ?? EMPTY_WISH_SLOTS;
  const effectiveTimeLeft = s.hudSnapshot?.phaseTimeLeftSec ?? s.roomState?.phaseTimeLeftSec ?? 0;

  return {
    isLocalSpectator,
    canControlPve,
    activePveState,
    stableActiveRelicIds,
    hasBossBar,
    activeChapterBoss,
    activeBossKind,
    hasTopOverlayOpen,
    modalBlocking,
    isBeltScrollCombat,
    isStartScreenVisible,
    canOpenServerProviders,
    displayedRevealCards,
    localPackedPlayer,
    effectiveWishSlots,
    effectiveTimeLeft,
  };
}
