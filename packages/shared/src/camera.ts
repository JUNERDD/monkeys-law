import { z } from 'zod';

// ---------------------------------------------------------------------------
// Canonical Camera Mode Contract (Shared Across Web Renderer, i18n & UI)
// ---------------------------------------------------------------------------

export const CAMERA_MODES = ['personal', 'global', 'auto'] as const;
export type CameraMode = (typeof CAMERA_MODES)[number];
export const CameraModeSchema = z.enum(CAMERA_MODES);
export const DEFAULT_CAMERA_MODE: CameraMode = 'personal';
export const DEFAULT_PVE_CAMERA_MODE: CameraMode = 'auto';

const CAMERA_MODE_SET: ReadonlySet<string> = new Set<string>(CAMERA_MODES);

export function isCameraMode(value: unknown): value is CameraMode {
  return typeof value === 'string' && CAMERA_MODE_SET.has(value);
}

export function resolveDefaultCameraMode(isPve: boolean): CameraMode {
  return isPve ? DEFAULT_PVE_CAMERA_MODE : DEFAULT_CAMERA_MODE;
}
