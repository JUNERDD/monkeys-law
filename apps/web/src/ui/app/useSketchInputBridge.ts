import { isSketchBrawlMode } from '@monkeys-law/shared';
import type {
  GamePhase,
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

export interface SketchBridgeSessionLike {
  readonly roomState: RoomStatePayload | null;
  readonly hudSnapshot: ServerSnapshot | null;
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

export function useSketchInputBridge(
  session: SketchBridgeSessionLike,
  modalBlocking: boolean,
): void {
  const {
    roomState,
    hudSnapshot,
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
  const enabled =
    !modalBlocking &&
    matchMode !== undefined &&
    isSketchBrawlMode(matchMode) &&
    (activePhase === 'LOBBY_WARMUP' || activePhase === 'ROUND_ACTIVE');
  const enabledRef = useRef(enabled);
  const phaseRef = useRef(activePhase);
  const platformsRef = useRef<readonly PackedPlatform[]>(platforms ?? EMPTY_PLATFORMS);
  const controllerRef = useRef<SketchInputController | null>(null);

  useEffect(() => {
    platformsRef.current = platforms ?? EMPTY_PLATFORMS;
  }, [platforms]);

  useEffect(() => {
    enabledRef.current = enabled;
    phaseRef.current = activePhase;
    if (!enabled) {
      controllerRef.current?.cancelDraft(false);
    }
  }, [activePhase, enabled]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;

    const controller = new SketchInputController({
      isEnabled: () => enabledRef.current,
      getActivePhase: () => phaseRef.current,
      getLocalPlayer: () => sampledLocalPlayerRef.current ?? latestLocalPlayerRef.current,
      getStagePlatforms: () => platformsRef.current,
      screenToWorld: (sx, sy) => rendererRef.current?.screenToWorld(sx, sy) ?? { x: 0, y: 0 },
      onCommitSketch: (payload) => {
        transport.commitSketch(payload);
      },
      onSuppressMouseAttack: (suppressed) => {
        inputRef.current?.setSuppressMouseAttack(suppressed);
      },
      onPlaySfx: (id) => {
        sfx.play(id, { vol: 0.65 });
      },
    });
    controllerRef.current = controller;
    controller.attach(window, canvas);

    let rafId = 0;
    const pollLoop = () => {
      if (enabledRef.current) {
        controller.tickGamepad();
      }
      rafId = window.requestAnimationFrame(pollLoop);
    };
    rafId = window.requestAnimationFrame(pollLoop);

    return () => {
      window.cancelAnimationFrame(rafId);
      controller.detach();
      controllerRef.current = null;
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
}
