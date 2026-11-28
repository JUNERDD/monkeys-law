import type { GamePhase, PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import type { JSX, ReactNode } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { InputController, InputMode } from '../../input/inputController.js';
import { useTouchControlsSettings } from '../../input/touchSettings.js';
import type { TouchControlsSettings } from '../../input/touchSettings.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { CombatActionPad } from './CombatActionPad.js';
import { VirtualJoystick } from './VirtualJoystick.js';

const ACTIVE_COMBAT_TOUCH_PHASES: ReadonlySet<GamePhase> = new Set<GamePhase>([
  'ROUND_INTRO',
  'ROUND_ACTIVE',
  'WAVE_CLEAR',
  'ROUND_END',
]);

export function isPlayableTouchPhase(
  phase: GamePhase,
  _lobbyDrawerOpen = false,
  pveState?: Pick<PackedPveState, 'stageStyle' | 'activeCutscene'> | null,
): boolean {
  const activeCutscene = pveState?.activeCutscene ?? null;
  if (activeCutscene && activeCutscene.mode !== 'playable_setpiece') {
    return false;
  }
  if (ACTIVE_COMBAT_TOUCH_PHASES.has(phase)) {
    return true;
  }
  if (phase === 'PVE_TOWN' && pveState?.stageStyle === 'walkable_town') {
    return true;
  }
  return (
    (phase === 'CHAPTER_COMPLETE' || phase === 'CAMPAIGN_VICTORY') &&
    activeCutscene?.mode === 'playable_setpiece'
  );
}

export interface TouchControlsVisibilityParams {
  readonly phase: GamePhase;
  readonly modalBlocking: boolean;
  readonly lobbyDrawerOpen?: boolean;
  readonly isSpectator?: boolean;
  readonly localPlayer?: PackedPlayer | null;
  readonly pveState?: PackedPveState | null;
  readonly inputMode: InputMode;
  readonly isTouchPrimary: boolean;
}

/**
 * Determines whether the touch controls overlay should mount.
 * Visible during playable in-room phases (`ROUND_INTRO`/`ROUND_ACTIVE`/`WAVE_CLEAR`/`ROUND_END`
 * when no non-setpiece cutscene is active, `PVE_TOWN` with `stageStyle === 'walkable_town'`, or
 * `CHAPTER_COMPLETE`/`CAMPAIGN_VICTORY` with `activeCutscene.mode === 'playable_setpiece'`),
 * suppressed in `LOBBY_WARMUP` and non-playable cutscenes, when no modal blocks input, the local
 * fighter is alive (`!isSpectator`), and touch controls are active (`inputMode === 'touch'` or
 * primary-touch device until Bluetooth gamepad hysteresis transitions `inputMode` to `'gamepad'`).
 */
export function shouldShowTouchControlsOverlay(params: TouchControlsVisibilityParams): boolean {
  if (params.modalBlocking) {
    return false;
  }
  if (!isPlayableTouchPhase(params.phase, Boolean(params.lobbyDrawerOpen), params.pveState)) {
    return false;
  }
  if (params.isSpectator) {
    return false;
  }
  if (params.localPlayer && params.localPlayer.lifecycle !== 'ALIVE') {
    return false;
  }
  if (params.inputMode === 'touch') {
    return true;
  }
  return params.isTouchPrimary && params.inputMode !== 'gamepad';
}

export interface TouchControlsOverlayProps {
  readonly inputController: InputController;
  readonly phase: GamePhase;
  readonly modalBlocking: boolean;
  readonly localPlayer: PackedPlayer | null;
  readonly pveState?: PackedPveState | null;
  readonly isBeltScroll: boolean;
  readonly lobbyDrawerOpen?: boolean;
  readonly isSpectator?: boolean;
  readonly invertControls?: boolean;
  readonly sfx?: Pick<SfxEngine, 'unlock'> | null;
  readonly settingsOverride?: TouchControlsSettings;
  readonly isTouchPrimaryOverride?: boolean;
  readonly sketchControlsSlot?: ReactNode;
  readonly hideCombatPad?: boolean;
}

export function TouchControlsOverlay({
  inputController,
  phase,
  modalBlocking,
  localPlayer,
  pveState,
  isBeltScroll,
  lobbyDrawerOpen = false,
  isSpectator = false,
  invertControls,
  sfx,
  settingsOverride,
  isTouchPrimaryOverride,
  sketchControlsSlot,
  hideCombatPad = false,
}: TouchControlsOverlayProps): JSX.Element | null {
  const device = useDeviceCapabilities();
  const { settings: persistedSettings } = useTouchControlsSettings();
  const settings = settingsOverride ?? persistedSettings;
  const isTouchPrimary = isTouchPrimaryOverride ?? device.isTouchPrimary;

  const subscribeMode = useCallback(
    (onStoreChange: () => void) => inputController.subscribeInputMode(() => onStoreChange()),
    [inputController],
  );
  const getMode = useCallback(() => inputController.getInputMode(), [inputController]);
  const inputMode = useSyncExternalStore(subscribeMode, getMode, getMode);

  const visible = shouldShowTouchControlsOverlay({
    phase,
    modalBlocking,
    lobbyDrawerOpen,
    isSpectator,
    localPlayer,
    pveState: pveState ?? null,
    inputMode,
    isTouchPrimary,
  });

  const wasVisibleRef = useRef(false);
  useEffect(() => {
    if (visible) {
      wasVisibleRef.current = true;
      return () => {
        wasVisibleRef.current = false;
        inputController.clearTouchState();
      };
    }
    if (wasVisibleRef.current) {
      wasVisibleRef.current = false;
      inputController.clearTouchState();
    }
    return undefined;
  }, [visible, inputController]);

  const handleTouchInteract = useCallback(() => {
    sfx?.unlock();
  }, [sfx]);

  if (!visible) {
    return null;
  }

  const isWalkableTown = phase === 'PVE_TOWN' && pveState?.stageStyle === 'walkable_town';
  const effectiveInverted = invertControls ?? Boolean(localPlayer?.invertControls);
  const sketchSlotInset = hideCombatPad
    ? `max(14px, calc(var(--${settings.leftHandedMirror ? 'sal' : 'sar'}, 0px) + 10px))`
    : `max(108px, calc(var(--${settings.leftHandedMirror ? 'sal' : 'sar'}, 0px) + 96px))`;
  const sketchSlotStyle = settings.leftHandedMirror
    ? { left: sketchSlotInset }
    : { right: sketchSlotInset };
  const sketchIdleBottom = `min(calc(max(12px, var(--sab, 0px) + 8px) + ${Math.round(202 * settings.buttonScale)}px), calc(100dvh - var(--sat, 0px) - 52px - ${Math.round(56 * settings.buttonScale)}px))`;

  return (
    <div
      data-testid="touch-controls-overlay"
      data-input-mode={inputMode}
      data-mirror={settings.leftHandedMirror ? 'true' : 'false'}
      data-combat-pad-hidden={hideCombatPad ? 'true' : 'false'}
      onPointerDownCapture={handleTouchInteract}
      className="va-touch-none pointer-events-none fixed inset-0 z-40 select-none"
    >
      <VirtualJoystick
        inputController={inputController}
        isBeltScroll={isBeltScroll || isWalkableTown}
        invertControls={effectiveInverted}
        floating={isWalkableTown ? false : settings.floatingJoystick}
        leftHandedMirror={settings.leftHandedMirror}
        scale={settings.buttonScale}
        opacity={settings.opacity}
        hapticsEnabled={settings.hapticsEnabled}
        onTouchInteract={handleTouchInteract}
      />

      {!hideCombatPad && !isWalkableTown && (
        <CombatActionPad
          inputController={inputController}
          localPlayer={localPlayer}
          pveState={pveState}
          isBeltScroll={isBeltScroll}
          leftHandedMirror={settings.leftHandedMirror}
          scale={settings.buttonScale}
          opacity={settings.opacity}
          hapticsEnabled={settings.hapticsEnabled}
          onTouchInteract={handleTouchInteract}
        />
      )}

      {sketchControlsSlot && (
        <div
          data-testid="touch-sketch-controls-slot"
          className="va-touch-none pointer-events-none fixed z-40 select-none"
          style={{
            ...sketchSlotStyle,
            bottom: hideCombatPad ? 'max(14px, calc(var(--sab, 0px) + 10px))' : sketchIdleBottom,
          }}
        >
          {sketchControlsSlot}
        </div>
      )}
    </div>
  );
}
