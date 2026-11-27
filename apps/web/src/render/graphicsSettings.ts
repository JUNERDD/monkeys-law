import { getSafeLocalStorage } from '../storage.js';
import type { StorageLike } from '../storage.js';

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
}

export interface HardwareCapabilitySample {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  devicePixelRatio?: number;
  prefersReducedMotion?: boolean;
  webglRenderer?: string | null;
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

export const DEFAULT_GRAPHICS_SETTINGS: Readonly<GraphicsSettings> = Object.freeze({
  preset: 'auto',
  particles: true,
  backdropEffects: true,
  screenShake: true,
  showMinimap: true,
  showFps: true,
  showPacketLoss: true,
});

const TIER_BASE: Record<GraphicsQualityTier, readonly [number, number, number, number, number]> = {
  high: [2, 1, 120, 1, 2],
  medium: [1.25, 0.9, 56, 0.55, 1.35],
  low: [1, 0.78, 20, 0.25, 1],
};

const SOFTWARE_RENDERER_RE =
  /(swiftshader|llvmpipe|softpipe|lavapipe|mesa\s+offscreen|microsoft\s+basic\s+render|basic\s+render|software\s+rasterizer|virtualbox|vmware)/i;
const INTEGRATED_GPU_RE =
  /(intel\b|uhd\s*graphics|iris\b|hd\s*graphics|mali\b|adreno\b|powervr\b|radeon\(tm\)\s*graphics|vega\s*\d+)/i;

let cachedWebglRenderer: string | null | undefined;

function isPosNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function isGraphicsPreset(v: unknown): v is GraphicsPreset {
  return typeof v === 'string' && (GRAPHICS_PRESETS as readonly string[]).includes(v);
}

function readBool(obj: Record<string, unknown>, key: string, fallback: boolean): boolean {
  return typeof obj[key] === 'boolean' ? obj[key] : fallback;
}

function probeWebglRendererOnce(): string | null {
  if (cachedWebglRenderer !== undefined) return cachedWebglRenderer;
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return (cachedWebglRenderer = null);
  }
  let gl: WebGLRenderingContext | null = null;
  try {
    const canvas = document.createElement('canvas');
    if (typeof canvas.getContext !== 'function') return (cachedWebglRenderer = null);
    gl = (canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
    if (!gl) return (cachedWebglRenderer = null);
    const dbg = gl.getExtension('WEBGL_debug_renderer_info') as {
      readonly UNMASKED_RENDERER_WEBGL: number;
    } | null;
    let renderer: unknown =
      dbg && typeof dbg.UNMASKED_RENDERER_WEBGL === 'number'
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : null;
    if (typeof renderer !== 'string' || renderer.trim().length === 0) {
      renderer = gl.getParameter(gl.RENDERER);
    }
    cachedWebglRenderer =
      typeof renderer === 'string' && renderer.trim().length > 0 ? renderer.trim() : null;
  } catch {
    cachedWebglRenderer = null;
  } finally {
    try {
      (gl?.getExtension('WEBGL_lose_context') as { loseContext(): void } | null)?.loseContext();
    } catch {
      // Ignore cleanup errors in restricted environments
    }
  }
  return cachedWebglRenderer;
}

export function probeHardwareCapabilities(): HardwareCapabilitySample {
  const sample: HardwareCapabilitySample = {};
  if (typeof navigator !== 'undefined') {
    if (isPosNum(navigator.hardwareConcurrency)) {
      sample.hardwareConcurrency = navigator.hardwareConcurrency;
    }
    const navMemory = (navigator as Navigator & { deviceMemory?: unknown }).deviceMemory;
    if (isPosNum(navMemory)) sample.deviceMemory = navMemory;
  }
  if (typeof window !== 'undefined') {
    if (isPosNum(window.devicePixelRatio)) sample.devicePixelRatio = window.devicePixelRatio;
    try {
      if (typeof window.matchMedia === 'function') {
        sample.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      }
    } catch {
      // Ignore matchMedia errors in headless environments
    }
  }
  sample.webglRenderer = probeWebglRendererOnce();
  return sample;
}

export function detectHardwareQualityTier(sample?: HardwareCapabilitySample): GraphicsQualityTier {
  const caps = sample ?? probeHardwareCapabilities();
  const renderer = typeof caps.webglRenderer === 'string' ? caps.webglRenderer.trim() : '';
  const cores = isPosNum(caps.hardwareConcurrency) ? caps.hardwareConcurrency : undefined;
  const memory = isPosNum(caps.deviceMemory) ? caps.deviceMemory : undefined;
  const dpr = isPosNum(caps.devicePixelRatio) ? caps.devicePixelRatio : undefined;

  if (
    caps.prefersReducedMotion === true ||
    (renderer.length > 0 && SOFTWARE_RENDERER_RE.test(renderer)) ||
    (cores !== undefined && cores <= 4) ||
    (memory !== undefined && memory <= 4)
  ) {
    return 'low';
  }
  if (
    (cores !== undefined && cores <= 6) ||
    (memory !== undefined && memory <= 6) ||
    (renderer.length > 0 && INTEGRATED_GPU_RE.test(renderer) && dpr !== undefined && dpr >= 1.5)
  ) {
    return 'medium';
  }
  return 'high';
}

export function resolveGraphicsProfile(
  settings: GraphicsSettings,
  autoTier: GraphicsQualityTier,
): ResolvedGraphicsProfile {
  const tier: GraphicsQualityTier = settings.preset === 'auto' ? autoTier : settings.preset;
  const [maxDpr, resolutionScale, particleCap, particleDensity, spriteCacheMaxScale] =
    TIER_BASE[tier];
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
  };
}

export function readStoredGraphicsSettings(storage?: StorageLike | null): GraphicsSettings {
  const target = getSafeLocalStorage(storage);
  if (!target) return { ...DEFAULT_GRAPHICS_SETTINGS };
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
        showFps: DEFAULT_GRAPHICS_SETTINGS.showFps,
        showPacketLoss: DEFAULT_GRAPHICS_SETTINGS.showPacketLoss,
      };
    }
    return { ...DEFAULT_GRAPHICS_SETTINGS };
  } catch {
    return { ...DEFAULT_GRAPHICS_SETTINGS };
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
