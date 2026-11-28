import { clamp } from '@monkeys-law/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { Locale } from '../i18n/index.js';
import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';

export const TOUCH_SETTINGS_STORAGE_KEY = 'va_touch_settings_v1';
export const TOUCH_SETTINGS_CHANGE_EVENT = 'va:touch-settings-changed';
export const TOUCH_BUTTON_SCALE_MIN = 0.85;
export const TOUCH_BUTTON_SCALE_MAX = 1.25;
export const TOUCH_OPACITY_MIN = 0.35;
export const TOUCH_OPACITY_MAX = 0.9;

export interface TouchControlsSettings {
  readonly floatingJoystick: boolean;
  readonly leftHandedMirror: boolean;
  readonly buttonScale: number;
  readonly opacity: number;
  readonly hapticsEnabled: boolean;
}

export const DEFAULT_TOUCH_CONTROLS_SETTINGS: Readonly<TouchControlsSettings> = Object.freeze({
  floatingJoystick: true,
  leftHandedMirror: false,
  buttonScale: 1.0,
  opacity: 0.72,
  hapticsEnabled: true,
});

type TouchSettingsListener = (next: TouchControlsSettings) => void;
const inMemoryListeners = new Set<TouchSettingsListener>();

function clampRounded(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return fallback;
  }
  return Math.round(clamp(value, min, max) * 100) / 100;
}

export function normalizeTouchControlsSettings(raw: unknown): TouchControlsSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_TOUCH_CONTROLS_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    floatingJoystick:
      typeof obj['floatingJoystick'] === 'boolean'
        ? obj['floatingJoystick']
        : DEFAULT_TOUCH_CONTROLS_SETTINGS.floatingJoystick,
    leftHandedMirror:
      typeof obj['leftHandedMirror'] === 'boolean'
        ? obj['leftHandedMirror']
        : DEFAULT_TOUCH_CONTROLS_SETTINGS.leftHandedMirror,
    buttonScale: clampRounded(
      obj['buttonScale'],
      TOUCH_BUTTON_SCALE_MIN,
      TOUCH_BUTTON_SCALE_MAX,
      DEFAULT_TOUCH_CONTROLS_SETTINGS.buttonScale,
    ),
    opacity: clampRounded(
      obj['opacity'],
      TOUCH_OPACITY_MIN,
      TOUCH_OPACITY_MAX,
      DEFAULT_TOUCH_CONTROLS_SETTINGS.opacity,
    ),
    hapticsEnabled:
      typeof obj['hapticsEnabled'] === 'boolean'
        ? obj['hapticsEnabled']
        : DEFAULT_TOUCH_CONTROLS_SETTINGS.hapticsEnabled,
  };
}

export function areTouchControlsSettingsEqual(
  a: TouchControlsSettings,
  b: TouchControlsSettings,
): boolean {
  return (
    a.floatingJoystick === b.floatingJoystick &&
    a.leftHandedMirror === b.leftHandedMirror &&
    a.buttonScale === b.buttonScale &&
    a.opacity === b.opacity &&
    a.hapticsEnabled === b.hapticsEnabled
  );
}

export function readTouchControlsSettings(storage?: StorageLike | null): TouchControlsSettings {
  const store = getSafeLocalStorage(storage);
  if (!store) {
    return { ...DEFAULT_TOUCH_CONTROLS_SETTINGS };
  }
  try {
    const raw = store.getItem(TOUCH_SETTINGS_STORAGE_KEY);
    if (!raw) {
      return { ...DEFAULT_TOUCH_CONTROLS_SETTINGS };
    }
    return normalizeTouchControlsSettings(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_TOUCH_CONTROLS_SETTINGS };
  }
}

export function writeTouchControlsSettings(
  next: TouchControlsSettings,
  storage?: StorageLike | null,
): TouchControlsSettings {
  const normalized = normalizeTouchControlsSettings(next);
  const store = getSafeLocalStorage(storage);
  if (store) {
    try {
      store.setItem(TOUCH_SETTINGS_STORAGE_KEY, JSON.stringify(normalized));
    } catch {
      // Ignore storage quota or private browsing write failures.
    }
  }
  if (storage === undefined) {
    for (const listener of inMemoryListeners) {
      listener(normalized);
    }
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      try {
        const ev =
          typeof CustomEvent === 'function'
            ? new CustomEvent<TouchControlsSettings>(TOUCH_SETTINGS_CHANGE_EVENT, {
                detail: normalized,
              })
            : new Event(TOUCH_SETTINGS_CHANGE_EVENT);
        window.dispatchEvent(ev);
      } catch {
        // Ignore non-DOM environment CustomEvent errors.
      }
    }
  }
  return normalized;
}

export function subscribeTouchControlsSettings(listener: TouchSettingsListener): () => void {
  inMemoryListeners.add(listener);
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return () => {
      inMemoryListeners.delete(listener);
    };
  }
  const handleCustomEvent = (ev: Event) => {
    const detail = (ev as { readonly detail?: unknown }).detail;
    listener(
      detail && typeof detail === 'object'
        ? normalizeTouchControlsSettings(detail)
        : readTouchControlsSettings(),
    );
  };
  const handleStorageEvent = (ev: Event) => {
    const key = (ev as { readonly key?: string | null }).key;
    if (key !== null && key !== undefined && key !== TOUCH_SETTINGS_STORAGE_KEY) {
      return;
    }
    listener(readTouchControlsSettings());
  };
  window.addEventListener(TOUCH_SETTINGS_CHANGE_EVENT, handleCustomEvent);
  window.addEventListener('storage', handleStorageEvent);
  return () => {
    inMemoryListeners.delete(listener);
    window.removeEventListener(TOUCH_SETTINGS_CHANGE_EVENT, handleCustomEvent);
    window.removeEventListener('storage', handleStorageEvent);
  };
}

export interface UseTouchControlsSettingsResult {
  readonly settings: TouchControlsSettings;
  readonly updateSettings: (
    next:
      | TouchControlsSettings
      | Partial<TouchControlsSettings>
      | ((prev: TouchControlsSettings) => TouchControlsSettings),
  ) => void;
  readonly resetSettings: () => void;
}

export function useTouchControlsSettings(): UseTouchControlsSettingsResult {
  const [settings, setSettingsState] = useState<TouchControlsSettings>(() =>
    readTouchControlsSettings(),
  );
  const settingsRef = useRef(settings);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    const syncIfChanged = (candidate: TouchControlsSettings) => {
      settingsRef.current = candidate;
      setSettingsState((prev) =>
        areTouchControlsSettingsEqual(prev, candidate) ? prev : candidate,
      );
    };
    return subscribeTouchControlsSettings(syncIfChanged);
  }, []);

  const updateSettings = useCallback(
    (
      next:
        | TouchControlsSettings
        | Partial<TouchControlsSettings>
        | ((prev: TouchControlsSettings) => TouchControlsSettings),
    ) => {
      const base = settingsRef.current;
      const merged = typeof next === 'function' ? next(base) : { ...base, ...next };
      const saved = writeTouchControlsSettings(merged);
      settingsRef.current = saved;
      setSettingsState((prev) => (areTouchControlsSettingsEqual(prev, saved) ? prev : saved));
    },
    [],
  );

  const resetSettings = useCallback(() => {
    const saved = writeTouchControlsSettings(DEFAULT_TOUCH_CONTROLS_SETTINGS);
    settingsRef.current = saved;
    setSettingsState((prev) => (areTouchControlsSettingsEqual(prev, saved) ? prev : saved));
  }, []);

  return { settings, updateSettings, resetSettings };
}

export type TouchMobileCopyKey =
  | 'touchAttack'
  | 'touchJump'
  | 'touchSpecial'
  | 'touchDownSkill'
  | 'touchShield'
  | 'touchUltimate'
  | 'touchItem'
  | 'touchInverted'
  | 'touchSettingsTitle'
  | 'touchFloatingStick'
  | 'touchLeftHanded'
  | 'touchButtonScale'
  | 'touchButtonOpacity'
  | 'touchHaptics';

const FALLBACK_TOUCH_COPY: Readonly<
  Record<TouchMobileCopyKey, { readonly en: string; readonly zh: string }>
> = {
  touchAttack: { en: 'Attack', zh: '攻击' },
  touchJump: { en: 'Jump', zh: '跳跃' },
  touchSpecial: { en: 'Special', zh: '特技' },
  touchDownSkill: { en: 'Down', zh: '下技' },
  touchShield: { en: 'Shield', zh: '盾反' },
  touchUltimate: { en: 'Ult', zh: '大招' },
  touchItem: { en: 'Item', zh: '道具' },
  touchInverted: { en: 'Inverted', zh: '反向' },
  touchSettingsTitle: { en: 'Touch Controls', zh: '触控设置' },
  touchFloatingStick: { en: 'Floating Joystick', zh: '浮动摇杆' },
  touchLeftHanded: { en: 'Left-Handed Layout', zh: '左手镜像布局' },
  touchButtonScale: { en: 'Button Scale', zh: '按键缩放' },
  touchButtonOpacity: { en: 'Overlay Opacity', zh: '触控透明度' },
  touchHaptics: { en: 'Haptic Feedback', zh: '按键震动反馈' },
};

/**
 * Reads PR4 `messages.mobile.*` keys with matched bilingual fallback so touch controls
 * typecheck and render cleanly before branch consolidation with `shell-diagnostics-author`.
 */
export function readTouchMobileCopy(
  messages: { readonly mobile: unknown },
  locale: Locale,
  key: TouchMobileCopyKey,
): string {
  const mobileRecord = messages.mobile as unknown as Partial<Record<string, unknown>>;
  const value = mobileRecord[key];
  if (typeof value === 'string' && value.length > 0) {
    return value;
  }
  const fallback = FALLBACK_TOUCH_COPY[key];
  return locale === 'zh-CN' ? fallback.zh : fallback.en;
}
