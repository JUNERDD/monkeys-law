import type { ActiveRuleSlot } from '@monkeys-law/shared';
import { useSyncExternalStore } from 'react';
import type { InputMode } from '../../input/touchCapabilities.js';
import { useDeviceCapabilities } from './useDeviceCapabilities.js';

/**
 * Maximum viewport width where a touch-primary device activates `TouchHudHeader`
 * without requiring an explicit `'touch'` input mode event (covers `840x690` unfolded
 * foldables and `960x540` phones while sparing split-screen Windows touch laptops).
 */
export const TOUCH_HUD_MAX_VIEWPORT_WIDTH_PX = 1024;

export interface TouchHudActivationParams {
  readonly inputMode?: InputMode | undefined;
  readonly isTouchPrimary: boolean;
  readonly viewportWidth: number;
}

/**
 * Canonical activation gate for `TouchHudHeader`:
 * active when `inputMode === 'touch' || (isTouchPrimary && viewportWidth < 1024)`.
 */
export function shouldActivateTouchHudHeader({
  inputMode,
  isTouchPrimary,
  viewportWidth,
}: TouchHudActivationParams): boolean {
  if (inputMode === 'touch') {
    return true;
  }
  return isTouchPrimary && viewportWidth < TOUCH_HUD_MAX_VIEWPORT_WIDTH_PX;
}

type Listener = () => void;

const EMPTY_RULES: readonly ActiveRuleSlot[] = [];

let activeInputMode: InputMode | undefined;
let syncedActiveRules: readonly ActiveRuleSlot[] = EMPTY_RULES;
let touchHudHeaderMountCount = 0;

const inputModeListeners = new Set<Listener>();
const rulesListeners = new Set<Listener>();
const headerMountListeners = new Set<Listener>();

function notify(listeners: ReadonlySet<Listener>): void {
  for (const listener of listeners) {
    listener();
  }
}

export function publishActiveInputMode(mode: InputMode | undefined): void {
  if (activeInputMode === mode) return;
  activeInputMode = mode;
  notify(inputModeListeners);
}

export function getActiveInputMode(): InputMode | undefined {
  return activeInputMode;
}

export function subscribeActiveInputMode(listener: Listener): () => void {
  inputModeListeners.add(listener);
  return () => {
    inputModeListeners.delete(listener);
  };
}

export function publishTopRuleBarRules(rules: readonly ActiveRuleSlot[]): void {
  if (syncedActiveRules === rules) return;
  syncedActiveRules = rules;
  notify(rulesListeners);
}

export function getSyncedActiveRules(): readonly ActiveRuleSlot[] {
  return syncedActiveRules;
}

export function subscribeSyncedActiveRules(listener: Listener): () => void {
  rulesListeners.add(listener);
  return () => {
    rulesListeners.delete(listener);
  };
}

export function retainTouchHudHeaderMount(): () => void {
  touchHudHeaderMountCount += 1;
  if (touchHudHeaderMountCount === 1) {
    notify(headerMountListeners);
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    touchHudHeaderMountCount = Math.max(0, touchHudHeaderMountCount - 1);
    if (touchHudHeaderMountCount === 0) {
      notify(headerMountListeners);
    }
  };
}

export function isTouchHudHeaderMounted(): boolean {
  return touchHudHeaderMountCount > 0;
}

export function subscribeTouchHudHeaderMounted(listener: Listener): () => void {
  headerMountListeners.add(listener);
  return () => {
    headerMountListeners.delete(listener);
  };
}

export function resetTouchHudBridgeForTests(): void {
  activeInputMode = undefined;
  syncedActiveRules = EMPTY_RULES;
  touchHudHeaderMountCount = 0;
  notify(inputModeListeners);
  notify(rulesListeners);
  notify(headerMountListeners);
}

export function useSyncedInputMode(override?: InputMode): InputMode | undefined {
  const published = useSyncExternalStore(
    subscribeActiveInputMode,
    getActiveInputMode,
    getActiveInputMode,
  );
  return override ?? published;
}

export function useTouchHudActive(inputModeOverride?: InputMode): boolean {
  const { isTouchPrimary, viewportWidth } = useDeviceCapabilities();
  const inputMode = useSyncedInputMode(inputModeOverride);
  return shouldActivateTouchHudHeader({ inputMode, isTouchPrimary, viewportWidth });
}

export function useSyncedActiveRules(
  explicitRules?: readonly ActiveRuleSlot[],
): readonly ActiveRuleSlot[] {
  const synced = useSyncExternalStore(
    subscribeSyncedActiveRules,
    getSyncedActiveRules,
    getSyncedActiveRules,
  );
  return explicitRules ?? synced;
}

export function useTouchHudHeaderMounted(): boolean {
  return useSyncExternalStore(
    subscribeTouchHudHeaderMounted,
    isTouchHudHeaderMounted,
    isTouchHudHeaderMounted,
  );
}
