import {
  CAMERA_MODES,
  DEFAULT_CAMERA_MODE,
  DEFAULT_PVE_CAMERA_MODE,
  isCameraMode,
  resolveDefaultCameraMode,
} from '@monkeys-law/shared';
import type { CameraMode } from '@monkeys-law/shared';
import type { SfxEngine } from '../audio/sfxEngine.js';
import type { ArenaRenderer } from '../render/arenaRenderer.js';
import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';

export {
  CAMERA_MODES,
  DEFAULT_CAMERA_MODE,
  DEFAULT_PVE_CAMERA_MODE,
  isCameraMode,
  resolveDefaultCameraMode,
};
export type { CameraMode };

export const CAMERA_MODE_STORAGE_KEY = 'monkeys-law:camera-mode';
const LEGACY_CAMERA_MODE_STORAGE_KEY = 'vibe-arena:camera-mode';

export function normalizeCameraMode(raw: string | null | undefined): CameraMode | null {
  if (!raw) {
    return null;
  }
  const cleaned = raw.trim().toLowerCase();
  return isCameraMode(cleaned) ? cleaned : null;
}

export function readStoredCameraModePreference(storage?: StorageLike | null): CameraMode | null {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return null;
  }
  try {
    return normalizeCameraMode(
      target.getItem(CAMERA_MODE_STORAGE_KEY) ?? target.getItem(LEGACY_CAMERA_MODE_STORAGE_KEY),
    );
  } catch {
    return null;
  }
}

export function readStoredCameraMode(storage?: StorageLike | null): CameraMode {
  return readStoredCameraModePreference(storage) ?? DEFAULT_CAMERA_MODE;
}

export function writeStoredCameraMode(mode: CameraMode, storage?: StorageLike | null): void {
  const target = getSafeLocalStorage(storage);
  if (!target) {
    return;
  }
  try {
    target.setItem(CAMERA_MODE_STORAGE_KEY, mode);
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function getNextCameraMode(current: CameraMode): CameraMode {
  const idx = CAMERA_MODES.indexOf(current);
  const nextIdx = idx === -1 ? 0 : (idx + 1) % CAMERA_MODES.length;
  return CAMERA_MODES[nextIdx] ?? DEFAULT_CAMERA_MODE;
}

export type SpatialAudioListener = Pick<SfxEngine, 'setListenerPosition' | 'clearListenerPosition'>;
export type CameraWorldPositionReader = Pick<ArenaRenderer, 'getCameraWorldPosition'>;

export function syncSfxListenerForCameraMode(
  sfx: SpatialAudioListener | null | undefined,
  cameraMode: CameraMode,
  localPlayer:
    | { readonly x: number; readonly y: number; readonly lifecycle: string }
    | null
    | undefined,
  renderer: CameraWorldPositionReader | null | undefined,
): void {
  if (!sfx) {
    return;
  }
  if (cameraMode === 'global') {
    sfx.clearListenerPosition();
    return;
  }
  if (localPlayer && localPlayer.lifecycle === 'ALIVE') {
    sfx.setListenerPosition(localPlayer.x, localPlayer.y);
    return;
  }
  if (renderer) {
    const camPos = renderer.getCameraWorldPosition();
    sfx.setListenerPosition(camPos.x, camPos.y);
  }
}
