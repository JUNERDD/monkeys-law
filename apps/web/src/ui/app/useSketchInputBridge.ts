import { isSketchBrawlMode } from '@monkeys-law/shared';
import type {
  BlastZone,
  GamePhase,
  MatchMode,
  PackedPlatform,
  PackedPlayer,
  RoomStatePayload,
  ServerSnapshot,
} from '@monkeys-law/shared';
import { useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputController } from '../../input/inputController.js';
import { SketchInputController } from '../../input/sketchInputController.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import type { GameTransport } from '../../transport/GameTransport.js';
import { publishArenaSketchController } from '../touch/ArenaTouchOverlayBridge.js';
import { subscribeLocalSnapshotFastPath } from './snapshotEventHandler.js';

export interface SketchBridgeSessionLike {
  readonly roomState: RoomStatePayload | null;
  readonly hudSnapshot: ServerSnapshot | null;
  readonly localPlayerId?: string | null;
  readonly activePhase: GamePhase;
  readonly canvasRef: MutableRefObject<HTMLCanvasElement | null>;
  readonly rendererRef: MutableRefObject<ArenaRenderer | null>;
  readonly inputRef: MutableRefObject<InputController | null>;
  readonly latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly sampledLocalPlayerRef: MutableRefObject<PackedPlayer | null>;
  readonly transport: GameTransport;
  readonly sfx: SfxEngine;
}

const EMPTY_PLATFORMS: readonly PackedPlatform[] = [];

export interface ResolveSketchBridgeEnabledParams {
  readonly modalBlocking: boolean;
  readonly matchMode: MatchMode | undefined;
  readonly activePhase: GamePhase;
  readonly localPlayer: Pick<PackedPlayer, 'lifecycle'> | null;
}

/**
 * Pure gating predicate for Sketch Brawl input & gamepad polling.
 * Requires Sketch Brawl mode, an interactive phase (`LOBBY_WARMUP` or `ROUND_ACTIVE`),
 * no modal blocking, and an `ALIVE` local fighter (excludes `FALLING`, `ELIMINATED`, spectators).
 */
/**
 * Pure 30Hz fast-path interrupt predicate for Ink Forge touch controls.
 * Immediately cancels touch freehand / touch wheel when the local fighter enters hitstun,
 * loses all stocks / is KO'd (`lifecycle !== 'ALIVE'`), or leaves active sketch-enabled phases.
 */
export function shouldAutoExitSketchForSnapshot(
  phase: GamePhase,
  localPlayer: Pick<PackedPlayer, 'lifecycle' | 'hitstunTicks' | 'stocks'> | null,
): boolean {
  if (phase !== 'LOBBY_WARMUP' && phase !== 'ROUND_ACTIVE') {
    return true;
  }
  if (!localPlayer) {
    return true;
  }
  return (
    localPlayer.lifecycle !== 'ALIVE' || localPlayer.stocks <= 0 || localPlayer.hitstunTicks > 0
  );
}

export function resolveSketchBridgeEnabled({
  modalBlocking,
  matchMode,
  activePhase,
  localPlayer,
}: ResolveSketchBridgeEnabledParams): boolean {
  return (
    !modalBlocking &&
    matchMode !== undefined &&
    isSketchBrawlMode(matchMode) &&
    (activePhase === 'LOBBY_WARMUP' || activePhase === 'ROUND_ACTIVE') &&
    localPlayer !== null &&
    localPlayer.lifecycle === 'ALIVE'
  );
}

function resolveLocalPlayerForBridge(
  hudSnapshot: ServerSnapshot | null,
  roomState: RoomStatePayload | null,
  localPlayerId: string | null | undefined,
): Pick<PackedPlayer, 'lifecycle'> | null {
  if (!localPlayerId) return null;
  return (
    hudSnapshot?.players.find((p) => p.id === localPlayerId) ??
    roomState?.players.find((p) => p.id === localPlayerId) ??
    null
  );
}

export type SketchInputControllerRef = MutableRefObject<SketchInputController | null>;

export function useSketchInputBridge(
  session: SketchBridgeSessionLike,
  modalBlocking: boolean,
): SketchInputControllerRef {
  const {
    roomState,
    hudSnapshot,
    localPlayerId,
    activePhase,
    canvasRef,
    rendererRef,
    inputRef,
    latestLocalPlayerRef,
    sampledLocalPlayerRef,
    transport,
    sfx,
  } = session;
  const matchMode = roomState?.config.matchMode;
  const platforms = hudSnapshot?.arena.platforms;
  const blastZone = hudSnapshot?.arena.blastZone ?? null;
  const localPlayer = resolveLocalPlayerForBridge(hudSnapshot, roomState, localPlayerId);
  const enabled = resolveSketchBridgeEnabled({
    modalBlocking,
    matchMode,
    activePhase,
    localPlayer,
  });

  const enabledRef = useRef(enabled);
  const phaseRef = useRef(activePhase);
  const platformsRef = useRef<readonly PackedPlatform[]>(platforms ?? EMPTY_PLATFORMS);
  const blastZoneRef = useRef<BlastZone | null>(blastZone);
  const controllerRef = useRef<SketchInputController | null>(null);

  useEffect(() => {
    platformsRef.current = platforms ?? EMPTY_PLATFORMS;
    blastZoneRef.current = blastZone;
  }, [blastZone, platforms]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const controller = new SketchInputController({
      isEnabled: () => {
        if (!enabledRef.current) return false;
        const liveLocal = latestLocalPlayerRef.current ?? sampledLocalPlayerRef.current;
        return liveLocal
          ? liveLocal.lifecycle === 'ALIVE' && liveLocal.stocks > 0 && liveLocal.hitstunTicks === 0
          : true;
      },
      getActivePhase: () => phaseRef.current,
      getLocalPlayer: () => sampledLocalPlayerRef.current ?? latestLocalPlayerRef.current,
      getStagePlatforms: () => platformsRef.current,
      getBlastZone: () => blastZoneRef.current,
      screenToWorld: (sx, sy) => rendererRef.current?.screenToWorld(sx, sy) ?? { x: 0, y: 0 },
      onCommitSketch: (payload) => {
        transport.commitSketch(payload);
      },
      onSuppressMouseAttack: (suppressed) => {
        inputRef.current?.setSuppressMouseAttack(suppressed);
      },
      onSuppressGamepadWheel: (open, heldButtons) => {
        inputRef.current?.setSuppressGamepadWheel(open, heldButtons);
      },
      onPlaySfx: (id) => {
        sfx.play(id, { vol: 0.65 });
      },
    });
    controllerRef.current = controller;
    publishArenaSketchController(controller);
    controller.attach(window, canvas);
    const unsubscribeFastPath = subscribeLocalSnapshotFastPath(
      latestLocalPlayerRef,
      (phase, liveLocal) => {
        if (shouldAutoExitSketchForSnapshot(phase, liveLocal)) {
          controller.interruptTouchSketch();
        }
      },
    );
    const attachedInput = inputRef.current;

    return () => {
      unsubscribeFastPath();
      controller.detach();
      attachedInput?.setSketchGamepadMode(false);
      attachedInput?.setSuppressGamepadWheel(false);
      controllerRef.current = null;
      publishArenaSketchController(null);
    };
  }, [
    canvasRef,
    inputRef,
    latestLocalPlayerRef,
    rendererRef,
    sampledLocalPlayerRef,
    sfx,
    transport,
  ]);

  useEffect(() => {
    enabledRef.current = enabled;
    phaseRef.current = activePhase;
    inputRef.current?.setSketchGamepadMode(enabled);
    if (!enabled) {
      controllerRef.current?.cancelDraft(false);
      inputRef.current?.setSuppressGamepadWheel(false);
      return undefined;
    }
    if (!controllerRef.current) return undefined;

    let rafId = 0;
    const pollLoop = () => {
      if (!enabledRef.current) return;
      controllerRef.current?.tickGamepad();
      rafId = window.requestAnimationFrame(pollLoop);
    };
    rafId = window.requestAnimationFrame(pollLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [activePhase, enabled, inputRef]);

  return controllerRef;
}
