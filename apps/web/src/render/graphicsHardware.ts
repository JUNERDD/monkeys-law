import type { GraphicsQualityTier } from './graphicsSettings.js';

export interface HardwareCapabilitySample {
  hardwareConcurrency?: number;
  deviceMemory?: number;
  devicePixelRatio?: number;
  prefersReducedMotion?: boolean;
  webglRenderer?: string | null;
  maxTouchPoints?: number;
  coarsePointer?: boolean;
  viewportWidth?: number;
  viewportHeight?: number;
  userAgent?: string;
}

const SOFTWARE_RENDERER_RE =
  /(swiftshader|llvmpipe|softpipe|lavapipe|mesa\s+offscreen|microsoft\s+basic\s+render|basic\s+render|software\s+rasterizer|virtualbox|vmware)/i;
const INTEGRATED_GPU_RE =
  /(intel\b|uhd\s*graphics|iris\b|hd\s*graphics|mali\b|adreno\b|powervr\b|radeon\(tm\)\s*graphics|vega\s*\d+)/i;
const APPLE_GPU_RE = /apple\s*gpu/i;
const MOBILE_GPU_RE = /(mali\b|adreno\b|powervr\b|immortalis\b|xclipse\b|tegra\b)/i;
const MOBILE_UA_RE = /(iphone|ipad|ipod|android|mobile|harmonyos|micromessenger)/i;

let cachedWebglRenderer: string | null | undefined;
let cachedWebglDoc: unknown;

function isPosNum(v: unknown): v is number {
  return typeof v === 'number' && Number.isFinite(v) && v > 0;
}

function readMaxTouchPoints(sample?: HardwareCapabilitySample): number {
  const raw =
    sample !== undefined
      ? sample.maxTouchPoints
      : typeof navigator !== 'undefined'
        ? navigator.maxTouchPoints
        : 0;
  return typeof raw === 'number' && Number.isFinite(raw) && raw > 0 ? raw : 0;
}

function probeCoarsePointer(): boolean | undefined {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return undefined;
  try {
    return window.matchMedia('(pointer: coarse)').matches;
  } catch {
    return undefined;
  }
}

function probeWebglRendererOnce(): string | null {
  if (typeof document === 'undefined' || typeof document.createElement !== 'function') {
    return null;
  }
  if (cachedWebglRenderer !== undefined && cachedWebglDoc === document) {
    return cachedWebglRenderer;
  }
  cachedWebglDoc = document;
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
    if (typeof navigator.maxTouchPoints === 'number' && Number.isFinite(navigator.maxTouchPoints)) {
      sample.maxTouchPoints = navigator.maxTouchPoints;
    }
    if (typeof navigator.userAgent === 'string' && navigator.userAgent.length > 0) {
      sample.userAgent = navigator.userAgent;
    }
  }
  if (typeof window !== 'undefined') {
    if (isPosNum(window.devicePixelRatio)) sample.devicePixelRatio = window.devicePixelRatio;
    if (isPosNum(window.innerWidth)) sample.viewportWidth = window.innerWidth;
    if (isPosNum(window.innerHeight)) sample.viewportHeight = window.innerHeight;
    try {
      if (typeof window.matchMedia === 'function') {
        sample.prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        sample.coarsePointer = window.matchMedia('(pointer: coarse)').matches;
      }
    } catch {
      // Ignore matchMedia errors in headless environments
    }
  }
  sample.webglRenderer = probeWebglRendererOnce();
  return sample;
}

/** Identifies iOS/iPadOS Apple GPU strictly when touch points exist (preserving macOS Safari desktop `'high'`). */
export function isMobileAppleGpu(sample?: HardwareCapabilitySample): boolean {
  const touchPoints = readMaxTouchPoints(sample);
  if (touchPoints <= 0) return false;
  const renderer =
    sample !== undefined
      ? typeof sample.webglRenderer === 'string'
        ? sample.webglRenderer.trim()
        : ''
      : (probeWebglRendererOnce() ?? '');
  return renderer.length > 0 && APPLE_GPU_RE.test(renderer);
}

/** Detects mobile/tablet graphics targets (`maxTouchPoints > 0` combined with mobile GPU, coarse pointer, UA, or viewport). */
export function isMobileGraphicsDevice(sample?: HardwareCapabilitySample): boolean {
  const touchPoints = readMaxTouchPoints(sample);
  if (touchPoints <= 0) return false;

  const coarse = sample !== undefined ? sample.coarsePointer : probeCoarsePointer();
  if (coarse === true) return true;

  const ua =
    sample !== undefined
      ? typeof sample.userAgent === 'string'
        ? sample.userAgent
        : ''
      : typeof navigator !== 'undefined' && typeof navigator.userAgent === 'string'
        ? navigator.userAgent
        : '';
  if (ua.length > 0 && MOBILE_UA_RE.test(ua)) return true;

  const vw =
    sample !== undefined
      ? isPosNum(sample.viewportWidth)
        ? sample.viewportWidth
        : undefined
      : typeof window !== 'undefined' && isPosNum(window.innerWidth)
        ? window.innerWidth
        : undefined;
  const vh =
    sample !== undefined
      ? isPosNum(sample.viewportHeight)
        ? sample.viewportHeight
        : undefined
      : typeof window !== 'undefined' && isPosNum(window.innerHeight)
        ? window.innerHeight
        : undefined;
  if (vw !== undefined && vh !== undefined && Math.min(vw, vh) <= 600) {
    return true;
  }

  const renderer =
    sample !== undefined
      ? typeof sample.webglRenderer === 'string'
        ? sample.webglRenderer.trim()
        : ''
      : (probeWebglRendererOnce() ?? '');
  return renderer.length > 0 && (APPLE_GPU_RE.test(renderer) || MOBILE_GPU_RE.test(renderer));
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
    isMobileAppleGpu(caps) ||
    isMobileGraphicsDevice(caps) ||
    (cores !== undefined && cores <= 6) ||
    (memory !== undefined && memory <= 6) ||
    (renderer.length > 0 && INTEGRATED_GPU_RE.test(renderer) && dpr !== undefined && dpr >= 1.5)
  ) {
    return 'medium';
  }
  return 'high';
}
