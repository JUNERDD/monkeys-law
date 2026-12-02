import { isPveMatchMode } from '@monkeys-law/shared';
import type {
  ActiveRuleSlot,
  FighterId,
  GamePhase,
  PackedPlayer,
  PackedPveState,
  RoomStatePayload,
  RuleEvictedMessage,
  ServerSnapshot,
  WishSlotStatus,
} from '@monkeys-law/shared';
import type { Dispatch, MutableRefObject, SetStateAction } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import {
  localizeEvictedRule,
  localizeLlmNotice,
  localizeServerError,
  localizeTerminalDisconnect,
} from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import type { SnapshotInterpolator } from '../../render/interpolator.js';
import {
  clearSketchRenderStore,
  registerDefinedSketch,
  syncRoomSketches,
} from '../../render/sketch/sketchStore.js';
import type {
  ConnectionState,
  GameTransport,
  GameTransportCallbacks,
} from '../../transport/GameTransport.js';
import type { AnnouncementToast } from '../banners/CombatAlertOverlays.js';
import { shouldBufferRevealCards, shouldClearRevealCards } from './pveSessionHelpers.js';
import { reconcileHudSnapshotWithRoomState } from './roomSnapshotReconciler.js';
import { handleIncomingSnapshot } from './snapshotEventHandler.js';

export interface PendingDeckConfig {
  readonly pureDeckReplay: boolean;
  readonly autoFillBots?: boolean;
}

export interface SensoryFrame {
  snapshot: ServerSnapshot;
  localPlayer: PackedPlayer | null;
}

export interface ArenaSessionRefs {
  readonly localPlayerIdRef: MutableRefObject<string | null>;
  readonly latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly sampledLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly lastSensoryFrameRef: MutableRefObject<SensoryFrame | null>;
  readonly lastCountdownSecRef: MutableRefObject<number | null>;
  readonly pendingDeckConfigRef: MutableRefObject<PendingDeckConfig | null>;
  readonly lastNarrationKeyRef: MutableRefObject<string | null>;
  readonly currentPhaseRef: MutableRefObject<GamePhase>;
  readonly isPveModeRef: MutableRefObject<boolean>;
  readonly rendererRef: MutableRefObject<ArenaRenderer | null>;
  readonly localeRef: MutableRefObject<Locale>;
  readonly messagesRef: MutableRefObject<TranslationMessages>;
}

export interface RoomSessionResetDeps {
  readonly refs: ArenaSessionRefs;
  readonly sfx: Pick<SfxEngine, 'stopStoryNarration' | 'setBgmForPhase' | 'clearListenerPosition'>;
  readonly interpolator: Pick<SnapshotInterpolator, 'reset'>;
  readonly setLocalPlayerId: Dispatch<SetStateAction<string | null>>;
  readonly setRoomState: Dispatch<SetStateAction<RoomStatePayload | null>>;
  readonly setHudSnapshot: Dispatch<SetStateAction<ServerSnapshot | null>>;
  readonly setWishSlotsOverride: Dispatch<SetStateAction<WishSlotStatus[] | null>>;
  readonly setRevealCards: Dispatch<SetStateAction<ActiveRuleSlot[]>>;
  readonly setEvictedRules: Dispatch<SetStateAction<RuleEvictedMessage[]>>;
  readonly setByokOpen: Dispatch<SetStateAction<boolean>>;
  readonly setCodexOpen: Dispatch<SetStateAction<boolean>>;
  readonly setLobbyDrawerOpen: Dispatch<SetStateAction<boolean>>;
  readonly setMatchMenuOpen?: Dispatch<SetStateAction<boolean>>;
}

/**
 * Canonical room teardown shared by both terminal disconnects and manual room leaves.
 * Guarantees `pendingDeckConfigRef`, audio narration/listener, refs, and UI state reset identically.
 */
export function resetRoomSessionState(
  deps: RoomSessionResetDeps,
  options: { readonly clearBgm?: boolean } = {},
): void {
  const { refs, sfx, interpolator } = deps;
  sfx.stopStoryNarration();
  if (options.clearBgm) {
    sfx.setBgmForPhase(null, false);
  }
  sfx.clearListenerPosition();
  refs.pendingDeckConfigRef.current = null;
  refs.lastNarrationKeyRef.current = null;
  refs.lastSensoryFrameRef.current = null;
  refs.lastCountdownSecRef.current = null;
  refs.currentPhaseRef.current = 'LOBBY_WARMUP';
  refs.isPveModeRef.current = false;
  refs.localPlayerIdRef.current = null;
  refs.latestLocalPlayerRef.current = null;
  refs.sampledLocalPlayerRef.current = null;
  interpolator.reset();
  clearSketchRenderStore();
  refs.rendererRef.current?.clearEffects();
  deps.setLocalPlayerId(null);
  deps.setRoomState(null);
  deps.setHudSnapshot(null);
  deps.setWishSlotsOverride(null);
  deps.setRevealCards([]);
  deps.setEvictedRules([]);
  deps.setByokOpen(false);
  deps.setCodexOpen(false);
  deps.setLobbyDrawerOpen(false);
  deps.setMatchMenuOpen?.(false);
}

export interface TransportCallbackDeps extends RoomSessionResetDeps {
  readonly transport: Pick<GameTransport, 'updateRoomConfig'> & {
    readonly isLocalSolo?: () => boolean;
    readonly getParticipantRole?: () => 'combatant' | 'spectator' | 'pve_dm' | undefined;
  };
  readonly sfx: Pick<
    SfxEngine,
    'play' | 'playAnnouncer' | 'stopStoryNarration' | 'setBgmForPhase' | 'clearListenerPosition'
  >;
  readonly interpolator: Pick<SnapshotInterpolator, 'push' | 'reset'>;
  readonly mergeServerPveProgress: (
    pveState: PackedPveState | undefined,
    localPlayerId?: string | null,
    phase?: GamePhase,
    clearActiveTownBuff?: boolean,
  ) => void;
  readonly recordSketchBrawlMatchCompleted?: () => void;
  readonly pushToast: (
    text: string,
    tone: AnnouncementToast['tone'],
    icon?: string,
    ms?: number,
  ) => void;
  readonly setConnectionState: Dispatch<SetStateAction<ConnectionState>>;
  readonly setConnectingAction: Dispatch<SetStateAction<boolean>>;
  readonly setErrorBanner: Dispatch<SetStateAction<string | null>>;
  readonly setSelectedFighterId: Dispatch<SetStateAction<FighterId>>;
}

export function createTransportCallbacks(deps: TransportCallbackDeps): GameTransportCallbacks {
  const { refs, transport, sfx, mergeServerPveProgress, pushToast } = deps;
  let matchId: string | null = null;

  return {
    onConnectionState: (state) => {
      deps.setConnectionState(state);
      if (state === 'connected' || state === 'disconnected') {
        deps.setConnectingAction(false);
      }
    },
    onTerminalDisconnect: (info) => {
      resetRoomSessionState(deps, { clearBgm: true });
      deps.setConnectingAction(false);
      const localized = localizeTerminalDisconnect(info, refs.localeRef.current);
      deps.setErrorBanner(localized);
      if (info.replaced) {
        pushToast(localized, 'warning', undefined, 5000);
      }
    },
    onWelcome: (msg) => {
      refs.lastSensoryFrameRef.current = null;
      matchId = null;
      refs.localPlayerIdRef.current = msg.playerId;
      deps.setLocalPlayerId(msg.playerId);
      deps.setErrorBanner(null);
      deps.setConnectingAction(false);
      if (typeof window !== 'undefined' && !transport.isLocalSolo?.()) {
        const spectateQuery = transport.getParticipantRole?.() === 'spectator' ? '?spectate=1' : '';
        window.history.replaceState(
          null,
          '',
          `/room/${encodeURIComponent(msg.roomCode)}${spectateQuery}`,
        );
      }
      if (refs.pendingDeckConfigRef.current) {
        const cfg = refs.pendingDeckConfigRef.current;
        refs.pendingDeckConfigRef.current = null;
        if (msg.isHost) {
          transport.updateRoomConfig({
            pureDeckReplay: cfg.pureDeckReplay,
            matchMode: cfg.pureDeckReplay ? 'pure_deck_replay' : 'deck',
            ...(cfg.autoFillBots !== undefined ? { autoFillBots: cfg.autoFillBots } : {}),
          });
        }
      }
    },
    onRoomState: (msg) => {
      if (matchId !== null && matchId !== msg.state.matchId)
        refs.lastSensoryFrameRef.current = null;
      matchId = msg.state.matchId;
      const prevPhase = refs.currentPhaseRef.current;
      const wasPve = refs.isPveModeRef.current;
      refs.currentPhaseRef.current = msg.state.phase;
      refs.isPveModeRef.current = isPveMatchMode(msg.state.config.matchMode);
      if (msg.state.phase !== 'ROUND_INTRO') {
        refs.lastCountdownSecRef.current = null;
      }
      deps.setRoomState(msg.state);
      syncRoomSketches(msg.state.sketches, msg.state.config.sketchDisplayMode);
      deps.setHudSnapshot((prev) => reconcileHudSnapshotWithRoomState(prev, msg.state));
      deps.setWishSlotsOverride(null);
      const returnedFromActivePveRun =
        (wasPve || refs.isPveModeRef.current) &&
        prevPhase !== 'LOBBY_WARMUP' &&
        msg.state.phase === 'LOBBY_WARMUP';
      if (
        msg.state.config.matchMode === 'sketch_brawl' &&
        msg.state.phase === 'MATCH_AWARDS' &&
        prevPhase !== 'MATCH_AWARDS'
      ) {
        deps.recordSketchBrawlMatchCompleted?.();
      }
      mergeServerPveProgress(
        msg.state.pveState,
        refs.localPlayerIdRef.current,
        msg.state.phase,
        returnedFromActivePveRun,
      );
      const localSummary = msg.state.players.find((p) => p.id === refs.localPlayerIdRef.current);
      if (localSummary) {
        deps.setSelectedFighterId(localSummary.fighterId);
      }
      if (msg.state.phase !== 'CARD_REVEAL') {
        deps.setEvictedRules([]);
      }
      if (shouldClearRevealCards(msg.state.phase)) {
        deps.setRevealCards([]);
      }
    },
    onSnapshot: (msg) => {
      handleIncomingSnapshot(deps, msg.snapshot);
    },
    onRuleReveal: (msg) => {
      if (shouldBufferRevealCards(refs.currentPhaseRef.current, refs.isPveModeRef.current)) {
        deps.setRevealCards(msg.cards);
      }
    },
    onRuleEvicted: (msg) => {
      deps.setEvictedRules((prev) => [...prev.slice(-3), msg]);
      if (msg.reason === 'circuit_breaker') {
        sfx.play('zap');
        const localizedTitle = localizeEvictedRule(msg, refs.localeRef.current).title;
        pushToast(
          refs.messagesRef.current.app.circuitBreakerToast(localizedTitle),
          'warning',
          undefined,
          4000,
        );
      }
    },
    onLlmStatus: (msg) => {
      deps.setRoomState((prev) => (prev ? { ...prev, llmStatus: msg.llmStatus } : prev));
      if (msg.notice) {
        pushToast(
          localizeLlmNotice(msg.notice, refs.localeRef.current),
          'referee',
          undefined,
          3800,
        );
      }
    },
    onWishProgress: (msg) => {
      deps.setWishSlotsOverride(msg.slots);
    },
    onSketchDefined: (msg) => {
      registerDefinedSketch(msg.sketch, msg.peelX ?? 0, msg.peelY ?? 0);
    },
    onServerError: (msg) => {
      deps.setErrorBanner(localizeServerError(msg.code, msg.message, refs.localeRef.current));
      deps.setConnectingAction(false);
    },
    onProtocolError: (reason, code) => {
      pushToast(
        localizeServerError(code ?? 'PROTOCOL_ERROR', reason, refs.localeRef.current),
        'warning',
        undefined,
        3600,
      );
    },
  };
}
