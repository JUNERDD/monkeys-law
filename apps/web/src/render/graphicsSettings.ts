import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';
import {
  detectHardwareQualityTier,
  isMobileAppleGpu,
  isMobileGraphicsDevice,
  probeHardwareCapabilities,
} from './graphicsHardware.js';
import type { HardwareCapabilitySample } from './graphicsHardware.js';

export {
  detectHardwareQualityTier,
  isMobileAppleGpu,
  isMobileGraphicsDevice,
  probeHardwareCapabilities,
};
export type { HardwareCapabilitySample };

export const GRAPHICS_PRESETS = ['auto', 'high', 'medium', 'low'] as const;
export type GraphicsPreset = (typeof GRAPHICS_PRESETS)[number];

export const GRAPHICS_QUALITY_TIERS = ['high', 'medium', 'low'] as const;
export type GraphicsQualityTier = (typeof GRAPHICS_QUALITY_TIERS)[number];

export interface GraphicsSettings {
  preset: GraphicsPreset;
  particles: boolean;
  backdropEffects: boolean;
  screenShake: boolean;
  showMinimap: boolean;
  showFps: boolean;
  showPacketLoss: boolean;
  highRefreshMode?: boolean;
}

export interface ResolveGraphicsProfileOptions {
  readonly isMobile?: boolean;
}

export interface ReadGraphicsSettingsOptions {
  readonly isMobile?: boolean;
}

export interface ResolvedGraphicsProfile {
  tier: GraphicsQualityTier;
  maxDpr: number;
  resolutionScale: number;
  particleCap: number;
  particleDensity: number;
  enableBackdropMotes: boolean;
  enableBackdropVignette: boolean;
  enablePlatformShadows: boolean;
  enableScreenShake: boolean;
  showMinimap: boolean;
  showFps: boolean;
  showPacketLoss: boolean;
  spriteCacheMaxScale: number;
}

const LEGACY_GRAPHICS_SETTINGS_STORAGE_KEY_V1 = 'monkeys-law:graphics-settings:v1';
export const GRAPHICS_SETTINGS_STORAGE_KEY = 'monkeys-law:graphics-settings:v2';
export const MOBILE_MAX_DPR = 1.5;

export const DEFAULT_GRAPHICS_SETTINGS: Readonly<GraphicsSettings> = Object.freeze({
  preset: 'auto',
  particles: true,
  backdropEffects: true,
  screenShake: true,
  showMinimap: true,
  showFps: false,
  showPacketLoss: true,
  highRefreshMode: false,
});

const TIER_BASE: Record<GraphicsQualityTier, readonly [number, number, number, number, number]> = {
  high: [2, 1, 120, 1, 2],
  medium: [1.25, 0.9, 56, 0.55, 1.35],
  low: [1, 0.78, 20, 0.25, 1],
};

function isGraphicsPreset(v: unknown): v is GraphicsPreset {
  return typeof v === 'string' && (GRAPHICS_PRESETS as readonly string[]).includes(v);
}

function readBool(obj: Record<string, unknown>, key: string, fallback: boolean): boolean {
  return typeof obj[key] === 'boolean' ? obj[key] : fallback;
}

export function resolveGraphicsProfile(
  settings: GraphicsSettings,
  autoTier: GraphicsQualityTier,
  options?: ResolveGraphicsProfileOptions,
): ResolvedGraphicsProfile {
  const tier: GraphicsQualityTier = settings.preset === 'auto' ? autoTier : settings.preset;
  const [baseMaxDpr, resolutionScale, particleCap, particleDensity, spriteCacheMaxScale] =
    TIER_BASE[tier];
  const isMobile = options?.isMobile ?? isMobileGraphicsDevice();
  const maxDpr = isMobile ? Math.min(baseMaxDpr, MOBILE_MAX_DPR) : baseMaxDpr;
  return {
    tier,
    maxDpr,
    resolutionScale,
    particleCap: settings.particles ? particleCap : 0,
    particleDensity: settings.particles ? particleDensity : 0,
    enableBackdropMotes: settings.backdropEffects && tier === 'high',
    enableBackdropVignette: settings.backdropEffects && tier !== 'low',
    enablePlatformShadows: tier !== 'low',
    enableScreenShake: settings.screenShake,
    showMinimap: settings.showMinimap,
    showFps: settings.showFps,
    showPacketLoss: settings.showPacketLoss,
    spriteCacheMaxScale,
  };
}

export function normalizeGraphicsSettings(raw: unknown): GraphicsSettings {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  }
  const obj = raw as Record<string, unknown>;
  const rawPreset = typeof obj.preset === 'string' ? obj.preset.trim().toLowerCase() : obj.preset;
  return {
    preset: isGraphicsPreset(rawPreset) ? rawPreset : DEFAULT_GRAPHICS_SETTINGS.preset,
    particles: readBool(obj, 'particles', DEFAULT_GRAPHICS_SETTINGS.particles),
    backdropEffects: readBool(obj, 'backdropEffects', DEFAULT_GRAPHICS_SETTINGS.backdropEffects),
    screenShake: readBool(obj, 'screenShake', DEFAULT_GRAPHICS_SETTINGS.screenShake),
    showMinimap: readBool(obj, 'showMinimap', DEFAULT_GRAPHICS_SETTINGS.showMinimap),
    showFps: readBool(obj, 'showFps', DEFAULT_GRAPHICS_SETTINGS.showFps),
    showPacketLoss: readBool(obj, 'showPacketLoss', DEFAULT_GRAPHICS_SETTINGS.showPacketLoss),
    highRefreshMode: readBool(
      obj,
      'highRefreshMode',
      DEFAULT_GRAPHICS_SETTINGS.highRefreshMode ?? false,
    ),
  };
}

function getDefaultSettingsForDevice(isMobile: boolean): GraphicsSettings {
  return isMobile
    ? { ...DEFAULT_GRAPHICS_SETTINGS, showMinimap: false, showFps: false }
    : { ...DEFAULT_GRAPHICS_SETTINGS };
}

export function readStoredGraphicsSettings(
  storage?: StorageLike | null,
  options?: ReadGraphicsSettingsOptions,
): GraphicsSettings {
  const isMobile = options?.isMobile ?? isMobileGraphicsDevice();
  const target = getSafeLocalStorage(storage);
  if (!target) return getDefaultSettingsForDevice(isMobile);
  try {
    const rawV2 = target.getItem(GRAPHICS_SETTINGS_STORAGE_KEY);
    if (rawV2) {
      return normalizeGraphicsSettings(JSON.parse(rawV2));
    }
    const rawV1 = target.getItem(LEGACY_GRAPHICS_SETTINGS_STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = normalizeGraphicsSettings(JSON.parse(rawV1));
      return {
        ...migrated,
        showMinimap: isMobile ? false : migrated.showMinimap,
        showFps: isMobile ? false : DEFAULT_GRAPHICS_SETTINGS.showFps,
        showPacketLoss: DEFAULT_GRAPHICS_SETTINGS.showPacketLoss,
      };
    }
    return getDefaultSettingsForDevice(isMobile);
  } catch {
    return getDefaultSettingsForDevice(isMobile);
  }
}

export function writeStoredGraphicsSettings(
  settings: GraphicsSettings,
  storage?: StorageLike | null,
): void {
  const target = getSafeLocalStorage(storage);
  if (!target) return;
  try {
    target.setItem(
      GRAPHICS_SETTINGS_STORAGE_KEY,
      JSON.stringify(normalizeGraphicsSettings(settings)),
    );
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function areResolvedGraphicsProfilesEqual(
  a: ResolvedGraphicsProfile,
  b: ResolvedGraphicsProfile,
): boolean {
  return (
    a.tier === b.tier &&
    a.maxDpr === b.maxDpr &&
    a.resolutionScale === b.resolutionScale &&
    a.particleCap === b.particleCap &&
    a.particleDensity === b.particleDensity &&
    a.enableBackdropMotes === b.enableBackdropMotes &&
    a.enableBackdropVignette === b.enableBackdropVignette &&
    a.enablePlatformShadows === b.enablePlatformShadows &&
    a.enableScreenShake === b.enableScreenShake &&
    a.showMinimap === b.showMinimap &&
    a.showFps === b.showFps &&
    a.showPacketLoss === b.showPacketLoss &&
    a.spriteCacheMaxScale === b.spriteCacheMaxScale
  );
}
