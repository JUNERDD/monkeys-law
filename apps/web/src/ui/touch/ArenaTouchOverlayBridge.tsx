import { isSketchBrawlMode } from '@monkeys-law/shared';
import type { GamePhase, MatchMode, PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useState, useSyncExternalStore } from 'react';
import type { JSX } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import { triggerTouchHaptic } from '../../input/haptics.js';
import type { InputController } from '../../input/inputController.js';
import type { SketchInputController } from '../../input/sketchInputController.js';
import { useTouchControlsSettings } from '../../input/touchSettings.js';
import type { TouchControlsSettings } from '../../input/touchSettings.js';
import { SketchTouchControls } from './SketchTouchControls.js';
import { TouchControlsOverlay } from './TouchControlsOverlay.js';

type StoreListener = () => void;

let publishedInputController: InputController | null = null;
let publishedSketchController: SketchInputController | null = null;
const inputListeners = new Set<StoreListener>();
const sketchListeners = new Set<StoreListener>();

function notify(listeners: ReadonlySet<StoreListener>): void {
  for (const listener of listeners) {
    listener();
  }
}

export function publishArenaInputController(controller: InputController | null): void {
  if (publishedInputController === controller) return;
  publishedInputController = controller;
  notify(inputListeners);
}

export function publishArenaSketchController(controller: SketchInputController | null): void {
  if (publishedSketchController === controller) return;
  publishedSketchController = controller;
  notify(sketchListeners);
}

export function resetArenaControllerStoreForTests(): void {
  publishedInputController = null;
  publishedSketchController = null;
  notify(inputListeners);
  notify(sketchListeners);
}

function subscribeInputController(listener: StoreListener): () => void {
  inputListeners.add(listener);
  return () => {
    inputListeners.delete(listener);
  };
}

function getPublishedInputController(): InputController | null {
  return publishedInputController;
}

function subscribeSketchController(listener: StoreListener): () => void {
  sketchListeners.add(listener);
  return () => {
    sketchListeners.delete(listener);
  };
}

function getPublishedSketchController(): SketchInputController | null {
  return publishedSketchController;
}

export interface ArenaTouchOverlayBridgeProps {
  readonly inputController?: InputController | null;
  readonly sketchController?: SketchInputController | null;
  readonly localPlayer: PackedPlayer | null;
  readonly pveState: PackedPveState | null;
  readonly activePhase: GamePhase;
  readonly matchMode?: MatchMode;
  readonly sketchEnabled?: boolean;
  readonly isBeltScroll: boolean;
  readonly modalBlocking: boolean;
  readonly lobbyDrawerOpen: boolean;
  readonly sfx?: Pick<SfxEngine, 'unlock'> | null;
  readonly isTouchPrimaryOverride?: boolean;
  readonly settingsOverride?: TouchControlsSettings;
}

function isSketchInteractivePhase(phase: GamePhase): boolean {
  return phase === 'LOBBY_WARMUP' || phase === 'ROUND_ACTIVE';
}

/**
 * Top-level shell bridge connecting `<TouchControlsOverlay>` and `<SketchTouchControls>`.
 * - Subscribes via `useSyncExternalStore` to the live `InputController` and `SketchInputController`
 *   published by `useArenaCanvasLoop` and `useSketchInputBridge` (with direct prop overrides for tests).
 * - Hides `<CombatActionPad>` while keeping `<VirtualJoystick>` live during touch freehand ink.
 * - Shares live `useTouchControlsSettings()` (mirror, scale, opacity, haptics) across both layers.
 * - Guarantees clean freehand exit and touch-state cleanup on hitstun, modal block, phase exit, or unmount.
 */
export function ArenaTouchOverlayBridge({
  inputController,
  sketchController,
  localPlayer,
  pveState,
  activePhase,
  matchMode,
  sketchEnabled,
  isBeltScroll,
  modalBlocking,
  lobbyDrawerOpen,
  sfx,
  isTouchPrimaryOverride,
  settingsOverride,
}: ArenaTouchOverlayBridgeProps): JSX.Element | null {
  const { settings: persistedSettings } = useTouchControlsSettings();
  const settings = settingsOverride ?? persistedSettings;
  const [touchFreehandActive, setTouchFreehandActive] = useState(false);

  const syncedInput = useSyncExternalStore(
    subscribeInputController,
    getPublishedInputController,
    getPublishedInputController,
  );
  const syncedSketch = useSyncExternalStore(
    subscribeSketchController,
    getPublishedSketchController,
    getPublishedSketchController,
  );

  const resolvedInput = inputController !== undefined ? inputController : syncedInput;
  const resolvedSketch = sketchController !== undefined ? sketchController : syncedSketch;

  const effectiveSketchEnabled =
    sketchEnabled ?? Boolean(matchMode !== undefined && isSketchBrawlMode(matchMode));
  const sketchInteractive =
    effectiveSketchEnabled &&
    !modalBlocking &&
    !lobbyDrawerOpen &&
    isSketchInteractivePhase(activePhase) &&
    localPlayer !== null &&
    localPlayer.lifecycle === 'ALIVE' &&
    localPlayer.stocks > 0;
  const effectiveFreehandActive = sketchInteractive && touchFreehandActive;

  const handleSketchHaptic = useCallback(
    (kind: 'tap' | 'confirm' | 'cancel') => {
      triggerTouchHaptic(
        kind === 'confirm' ? 'medium' : kind === 'cancel' ? 'light' : 'tap',
        settings.hapticsEnabled,
      );
    },
    [settings.hapticsEnabled],
  );

  if (!resolvedInput) {
    return null;
  }

  const isWalkableTown = activePhase === 'PVE_TOWN' && pveState?.stageStyle === 'walkable_town';
  const isSpectator =
    localPlayer?.lifecycle === 'SPECTATOR_QUEUED' || localPlayer?.lifecycle === 'ELIMINATED';

  const sketchControlsSlot = effectiveSketchEnabled ? (
    <SketchTouchControls
      sketchController={resolvedSketch}
      localPlayer={localPlayer}
      enabled={sketchInteractive}
      leftHandedMirror={settings.leftHandedMirror}
      buttonScale={settings.buttonScale}
      opacity={settings.opacity}
      onHaptic={handleSketchHaptic}
      onFreehandActiveChange={setTouchFreehandActive}
    />
  ) : undefined;

  return (
    <TouchControlsOverlay
      inputController={resolvedInput}
      phase={activePhase}
      modalBlocking={modalBlocking}
      localPlayer={localPlayer}
      pveState={pveState}
      isBeltScroll={isBeltScroll || isWalkableTown}
      lobbyDrawerOpen={lobbyDrawerOpen}
      isSpectator={isSpectator}
      sfx={sfx ?? null}
      hideCombatPad={effectiveFreehandActive || isWalkableTown}
      sketchControlsSlot={sketchControlsSlot}
      {...(settingsOverride ? { settingsOverride } : {})}
      {...(isTouchPrimaryOverride !== undefined ? { isTouchPrimaryOverride } : {})}
    />
  );
}
