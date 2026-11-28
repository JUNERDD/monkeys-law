export type TouchHapticKind =
  | 'tap'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'special'
  | 'shield'
  | 'ultimate'
  | 'item'
  | 'dropThrough'
  | 'swipe';

export const TOUCH_HAPTIC_PATTERNS: Readonly<Record<TouchHapticKind, number | readonly number[]>> =
  Object.freeze({
    tap: 8,
    light: 10,
    medium: 14,
    heavy: 20,
    special: [10, 18, 12],
    shield: 12,
    ultimate: [18, 26, 24],
    item: 12,
    dropThrough: 8,
    swipe: 10,
  });

export interface HapticNavigatorLike {
  readonly vibrate?: (pattern: number | number[]) => boolean;
}

export function supportsTouchHaptics(
  nav: HapticNavigatorLike | null | undefined = typeof navigator !== 'undefined' ? navigator : null,
): boolean {
  return Boolean(nav && typeof nav.vibrate === 'function');
}

/**
 * Triggers short tactile feedback on supporting browsers (Android Chrome/WebView)
 * while safely no-oping on iOS Safari, SSR, disabled settings, or blocked contexts.
 */
export function triggerTouchHaptic(
  kind: TouchHapticKind,
  enabled = true,
  nav?: HapticNavigatorLike | null,
): boolean {
  if (!enabled) {
    return false;
  }
  const targetNav = nav !== undefined ? nav : typeof navigator !== 'undefined' ? navigator : null;
  if (!supportsTouchHaptics(targetNav) || !targetNav?.vibrate) {
    return false;
  }
  const pattern = TOUCH_HAPTIC_PATTERNS[kind];
  try {
    const payload = typeof pattern === 'number' ? pattern : [...pattern];
    return Boolean(targetNav.vibrate(payload));
  } catch {
    return false;
  }
}
