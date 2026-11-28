import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ArenaRenderer } from '../render/arena/types.js';
import { FpsGovernor } from '../render/fpsMonitor.js';
import {
  DEFAULT_GRAPHICS_SETTINGS,
  GRAPHICS_PRESETS,
  GRAPHICS_QUALITY_TIERS,
  GRAPHICS_SETTINGS_STORAGE_KEY,
  MOBILE_MAX_DPR,
  areResolvedGraphicsProfilesEqual,
  detectHardwareQualityTier,
  isMobileAppleGpu,
  isMobileGraphicsDevice,
  normalizeGraphicsSettings,
  probeHardwareCapabilities,
  readStoredGraphicsSettings,
  resolveGraphicsProfile,
  writeStoredGraphicsSettings,
  type GraphicsSettings,
  type ResolvedGraphicsProfile,
} from '../render/graphicsSettings.js';
import type { StorageLike } from '../storage.js';

function createMemoryStorage(): StorageLike & { store: Map<string, string> } {
  const store = new Map<string, string>();
  return {
    store,
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, value);
    },
    removeItem: (key) => {
      store.delete(key);
    },
  };
}

function advanceFrames(
  gov: FpsGovernor,
  startMs: number,
  count: number,
  dtMs: number,
  isHidden = false,
) {
  let now = startMs;
  let last = gov.getSnapshot();
  let changedAt: number | null = null;
  for (let i = 0; i < count; i++) {
    now += dtMs;
    last = gov.recordFrame(dtMs, now, isHidden);
    if (last.tierChanged && changedAt === null) {
      changedAt = now;
    }
  }
  return { last, endMs: now, changedAt };
}

describe('graphicsSettings contract', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('exports frozen preset/tier constants and expected default settings', () => {
    expect(GRAPHICS_PRESETS).toEqual(['auto', 'high', 'medium', 'low']);
    expect(GRAPHICS_QUALITY_TIERS).toEqual(['high', 'medium', 'low']);
    expect(GRAPHICS_SETTINGS_STORAGE_KEY).toBe('monkeys-law:graphics-settings:v2');
    expect(Object.isFrozen(DEFAULT_GRAPHICS_SETTINGS)).toBe(true);
    expect(DEFAULT_GRAPHICS_SETTINGS).toEqual({
      preset: 'auto',
      particles: true,
      backdropEffects: true,
      screenShake: true,
      showMinimap: true,
      showFps: false,
      showPacketLoss: true,
      highRefreshMode: false,
    });
  });

  it('classifies hardware capability samples into low / medium / high tiers', () => {
    // Low tier triggers
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 12,
        deviceMemory: 16,
        webglRenderer: 'Google SwiftShader',
      }),
    ).toBe('low');
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 12,
        deviceMemory: 16,
        webglRenderer: 'llvmpipe (LLVM 15.0.7)',
      }),
    ).toBe('low');
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 12,
        deviceMemory: 16,
        webglRenderer: 'Microsoft Basic Render Driver',
      }),
    ).toBe('low');
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 12,
        deviceMemory: 16,
        prefersReducedMotion: true,
      }),
    ).toBe('low');
    expect(detectHardwareQualityTier({ hardwareConcurrency: 4, deviceMemory: 16 })).toBe('low');
    expect(detectHardwareQualityTier({ hardwareConcurrency: 8, deviceMemory: 4 })).toBe('low');

    // Medium tier triggers
    expect(detectHardwareQualityTier({ hardwareConcurrency: 6, deviceMemory: 8 })).toBe('medium');
    expect(detectHardwareQualityTier({ hardwareConcurrency: 8, deviceMemory: 6 })).toBe('medium');
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 8,
        deviceMemory: 8,
        devicePixelRatio: 2,
        webglRenderer: 'ANGLE (Intel, Intel(R) Iris(TM) Xe Graphics)',
      }),
    ).toBe('medium');

    // High tier cases
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 8,
        deviceMemory: 8,
        devicePixelRatio: 1,
        webglRenderer: 'Intel(R) UHD Graphics 620',
      }),
    ).toBe('high');
    expect(
      detectHardwareQualityTier({
        hardwareConcurrency: 12,
        deviceMemory: 16,
        devicePixelRatio: 2,
        prefersReducedMotion: false,
        webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4070)',
      }),
    ).toBe('high');

    // macOS Safari Apple Silicon desktop (`Apple GPU`, maxTouchPoints=0) MUST retain 'high'
    const macDesktopSafari = {
      hardwareConcurrency: 10,
      deviceMemory: 16,
      devicePixelRatio: 2,
      maxTouchPoints: 0,
      coarsePointer: false,
      viewportWidth: 1512,
      viewportHeight: 982,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      webglRenderer: 'Apple GPU',
    };
    expect(isMobileAppleGpu(macDesktopSafari)).toBe(false);
    expect(isMobileGraphicsDevice(macDesktopSafari)).toBe(false);
    expect(detectHardwareQualityTier(macDesktopSafari)).toBe('high');

    // iPadOS with Magic Keyboard (desktop Safari UA + fine pointer, but Apple GPU + maxTouchPoints > 0) -> 'medium'
    const ipadMagicKeyboard = {
      hardwareConcurrency: 8,
      deviceMemory: 8,
      devicePixelRatio: 2,
      maxTouchPoints: 5,
      coarsePointer: false,
      viewportWidth: 1194,
      viewportHeight: 834,
      userAgent:
        'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Safari/605.1.15',
      webglRenderer: 'Apple GPU',
    };
    expect(isMobileAppleGpu(ipadMagicKeyboard)).toBe(true);
    expect(isMobileGraphicsDevice(ipadMagicKeyboard)).toBe(true);
    expect(detectHardwareQualityTier(ipadMagicKeyboard)).toBe('medium');

    // iPhone Safari -> 'medium' (or 'low' on 4-core/<=4GB)
    const iphoneSample = {
      hardwareConcurrency: 6,
      devicePixelRatio: 3,
      maxTouchPoints: 5,
      coarsePointer: true,
      viewportWidth: 844,
      viewportHeight: 390,
      userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15',
      webglRenderer: 'Apple GPU',
    };
    expect(isMobileAppleGpu(iphoneSample)).toBe(true);
    expect(isMobileGraphicsDevice(iphoneSample)).toBe(true);
    expect(detectHardwareQualityTier(iphoneSample)).toBe('medium');
    expect(detectHardwareQualityTier({ ...iphoneSample, hardwareConcurrency: 4 })).toBe('low');

    // Windows touchscreen laptop retains desktop classification
    const winTouchLaptop = {
      hardwareConcurrency: 12,
      deviceMemory: 16,
      devicePixelRatio: 1.5,
      maxTouchPoints: 10,
      coarsePointer: false,
      viewportWidth: 1920,
      viewportHeight: 1080,
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130.0.0.0',
      webglRenderer: 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060)',
    };
    expect(isMobileGraphicsDevice(winTouchLaptop)).toBe(false);
    expect(detectHardwareQualityTier(winTouchLaptop)).toBe('high');
  });

  it('resolves tier profiles accurately and applies user toggle overrides', () => {
    expect(resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'high')).toEqual({
      tier: 'high',
      maxDpr: 2,
      resolutionScale: 1,
      particleCap: 120,
      particleDensity: 1,
      enableBackdropMotes: true,
      enableBackdropVignette: true,
      enablePlatformShadows: true,
      enableScreenShake: true,
      showMinimap: true,
      showFps: false,
      showPacketLoss: true,
      spriteCacheMaxScale: 2,
    });

    expect(resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'medium')).toEqual({
      tier: 'medium',
      maxDpr: 1.25,
      resolutionScale: 0.9,
      particleCap: 56,
      particleDensity: 0.55,
      enableBackdropMotes: false,
      enableBackdropVignette: true,
      enablePlatformShadows: true,
      enableScreenShake: true,
      showMinimap: true,
      showFps: false,
      showPacketLoss: true,
      spriteCacheMaxScale: 1.35,
    });

    expect(resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'low')).toEqual({
      tier: 'low',
      maxDpr: 1,
      resolutionScale: 0.78,
      particleCap: 20,
      particleDensity: 0.25,
      enableBackdropMotes: false,
      enableBackdropVignette: false,
      enablePlatformShadows: false,
      enableScreenShake: true,
      showMinimap: true,
      showFps: false,
      showPacketLoss: true,
      spriteCacheMaxScale: 1,
    });

    const customized: GraphicsSettings = {
      preset: 'medium',
      particles: false,
      backdropEffects: false,
      screenShake: false,
      showMinimap: false,
      showFps: false,
      showPacketLoss: false,
    };
    const resolved = resolveGraphicsProfile(customized, 'high');
    expect(resolved).toEqual({
      tier: 'medium',
      maxDpr: 1.25,
      resolutionScale: 0.9,
      particleCap: 0,
      particleDensity: 0,
      enableBackdropMotes: false,
      enableBackdropVignette: false,
      enablePlatformShadows: true,
      enableScreenShake: false,
      showMinimap: false,
      showFps: false,
      showPacketLoss: false,
      spriteCacheMaxScale: 1.35,
    });

    // Mobile clamps maxDpr <= 1.5 across ALL presets while preserving tighter particle caps (56 / 20)
    const mobileHigh = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' },
      'high',
      { isMobile: true },
    );
    const mobileMed = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
      'medium',
      { isMobile: true },
    );
    const mobileLow = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'low' },
      'low',
      { isMobile: true },
    );
    expect(mobileHigh.maxDpr).toBe(MOBILE_MAX_DPR);
    expect(mobileMed.maxDpr).toBe(1.25);
    expect(mobileMed.particleCap).toBe(56);
    expect(mobileLow.maxDpr).toBe(1);
    expect(mobileLow.particleCap).toBe(20);
  });

  it('normalizes malformed settings, migrates legacy v1 storage, and persists cleanly via StorageLike', () => {
    expect(normalizeGraphicsSettings(null)).toEqual(DEFAULT_GRAPHICS_SETTINGS);
    expect(normalizeGraphicsSettings('bad')).toEqual(DEFAULT_GRAPHICS_SETTINGS);
    expect(normalizeGraphicsSettings(['high'])).toEqual(DEFAULT_GRAPHICS_SETTINGS);
    expect(
      normalizeGraphicsSettings({
        preset: 'ULTRA',
        particles: 'yes',
        backdropEffects: false,
        showFps: false,
        showPacketLoss: false,
      }),
    ).toEqual({
      ...DEFAULT_GRAPHICS_SETTINGS,
      backdropEffects: false,
      showFps: false,
      showPacketLoss: false,
    });

    const migratedStorage = createMemoryStorage();
    migratedStorage.setItem(
      'monkeys-law:graphics-settings:v1',
      JSON.stringify({
        preset: 'medium',
        particles: false,
        backdropEffects: false,
        screenShake: true,
        showMinimap: false,
        showFps: false,
      }),
    );
    expect(readStoredGraphicsSettings(migratedStorage)).toEqual({
      preset: 'medium',
      particles: false,
      backdropEffects: false,
      screenShake: true,
      showMinimap: false,
      showFps: false,
      showPacketLoss: true,
      highRefreshMode: false,
    });

    const storage = createMemoryStorage();
    const custom: GraphicsSettings = {
      preset: 'low',
      particles: false,
      backdropEffects: true,
      screenShake: false,
      showMinimap: false,
      showFps: false,
      showPacketLoss: false,
      highRefreshMode: true,
    };
    writeStoredGraphicsSettings(custom, storage);
    expect(readStoredGraphicsSettings(storage)).toEqual(custom);

    // Mobile defaults showMinimap & showFps to false ONLY when no persisted v2 settings exist
    const freshMobileStorage = createMemoryStorage();
    expect(readStoredGraphicsSettings(freshMobileStorage, { isMobile: true })).toEqual({
      ...DEFAULT_GRAPHICS_SETTINGS,
      showMinimap: false,
      showFps: false,
    });
    expect(DEFAULT_GRAPHICS_SETTINGS.showMinimap).toBe(true);
    expect(DEFAULT_GRAPHICS_SETTINGS.showFps).toBe(false);

    // Persisted v2 settings on mobile are honored verbatim without overwriting showMinimap/showFps
    writeStoredGraphicsSettings(
      { ...DEFAULT_GRAPHICS_SETTINGS, showMinimap: true, showFps: true, highRefreshMode: true },
      freshMobileStorage,
    );
    expect(readStoredGraphicsSettings(freshMobileStorage, { isMobile: true })).toEqual({
      ...DEFAULT_GRAPHICS_SETTINGS,
      showMinimap: true,
      showFps: true,
      highRefreshMode: true,
    });

    storage.setItem(GRAPHICS_SETTINGS_STORAGE_KEY, '{corrupt json');
    expect(readStoredGraphicsSettings(storage)).toEqual(DEFAULT_GRAPHICS_SETTINGS);
    expect(readStoredGraphicsSettings(null)).toEqual(DEFAULT_GRAPHICS_SETTINGS);

    const throwingStorage: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    expect(() => writeStoredGraphicsSettings(custom, throwingStorage)).not.toThrow();
    expect(readStoredGraphicsSettings(throwingStorage)).toEqual(DEFAULT_GRAPHICS_SETTINGS);
  });

  it('compares ResolvedGraphicsProfile instances field by field', () => {
    const a = resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'high');
    const b: ResolvedGraphicsProfile = { ...a };
    expect(areResolvedGraphicsProfilesEqual(a, b)).toBe(true);
    expect(areResolvedGraphicsProfilesEqual(a, { ...b, showFps: true })).toBe(false);
    expect(areResolvedGraphicsProfilesEqual(a, { ...b, showPacketLoss: false })).toBe(false);
    expect(areResolvedGraphicsProfilesEqual(a, { ...b, maxDpr: 1.5 })).toBe(false);
    expect(areResolvedGraphicsProfilesEqual(a, { ...b, spriteCacheMaxScale: 1.35 })).toBe(false);
  });

  it('probes WebGL renderer once and immediately calls WEBGL_lose_context.loseContext()', () => {
    const loseContext = vi.fn();
    const fakeGl = {
      RENDERER: 0x1f01,
      getExtension: vi.fn((name: string) => {
        if (name === 'WEBGL_debug_renderer_info') {
          return { UNMASKED_RENDERER_WEBGL: 0x9246 };
        }
        if (name === 'WEBGL_lose_context') {
          return { loseContext };
        }
        return null;
      }),
      getParameter: vi.fn((param: number) =>
        param === 0x9246 ? 'ANGLE (Apple, Apple M2)' : 'WebKit WebGL',
      ),
    };
    const getContext = vi.fn(() => fakeGl);
    const origCreateElement = globalThis.document?.createElement.bind(globalThis.document);
    if (typeof globalThis.document !== 'undefined') {
      vi.spyOn(globalThis.document, 'createElement').mockImplementation(((tagName: string) => {
        if (tagName === 'canvas') {
          return { getContext } as unknown as HTMLCanvasElement;
        }
        return origCreateElement!(tagName);
      }) as typeof document.createElement);
    }

    const first = probeHardwareCapabilities();
    const second = probeHardwareCapabilities();

    if (typeof globalThis.document !== 'undefined') {
      expect(first.webglRenderer).toBe('ANGLE (Apple, Apple M2)');
      expect(second.webglRenderer).toBe('ANGLE (Apple, Apple M2)');
      expect(getContext).toHaveBeenCalledTimes(1);
      expect(loseContext).toHaveBeenCalledTimes(1);
    } else {
      expect(first.webglRenderer).toBeNull();
      expect(second.webglRenderer).toBeNull();
    }
  });
});

describe('FpsGovernor hysteresis contract', () => {
  it('ignores hidden-tab frames, non-positive dt, and >200ms hitches', () => {
    const gov = new FpsGovernor('high');
    const baseline = gov.recordFrame(16, 100, false);
    expect(baseline.effectiveTier).toBe('high');
    expect(baseline.avgFrameMs).toBeCloseTo(16, 5);

    expect(gov.recordFrame(50, 200, true).avgFrameMs).toBeCloseTo(16, 5);
    expect(gov.recordFrame(0, 250, false).avgFrameMs).toBeCloseTo(16, 5);
    expect(gov.recordFrame(-5, 300, false).avgFrameMs).toBeCloseTo(16, 5);
    expect(gov.recordFrame(250, 550, false).avgFrameMs).toBeCloseTo(16, 5);
    expect(gov.recordFrame(Number.NaN, 600, false).avgFrameMs).toBeCloseTo(16, 5);
  });

  it('steps down only after sustained >19.5ms EMA for >=2200ms and enforces cooldown', () => {
    const gov = new FpsGovernor('high');

    // 2000ms of 25ms frames (< 2200ms sustain) must not step down yet
    const before = advanceFrames(gov, 0, 80, 25);
    expect(before.last.effectiveTier).toBe('high');
    expect(before.changedAt).toBeNull();

    // Additional frames cross 2200ms sustain -> step down to medium
    const down1 = advanceFrames(gov, before.endMs, 20, 25);
    expect(down1.last.effectiveTier).toBe('medium');
    expect(down1.changedAt).not.toBeNull();

    // Immediate next 2500ms (< 4000ms cooldown) must not step down to low yet
    const duringCooldown = advanceFrames(gov, down1.endMs, 100, 25);
    expect(duringCooldown.last.effectiveTier).toBe('medium');

    // Sustaining past cooldown -> step down to low
    const down2 = advanceFrames(gov, duringCooldown.endMs, 120, 25);
    expect(down2.last.effectiveTier).toBe('low');
    expect(down2.changedAt).not.toBeNull();
  });

  it('conservatively steps up only after sustained <11.5ms EMA for >=8000ms and respects maxTier', () => {
    const gov = new FpsGovernor('low', { maxTier: 'medium' });

    // 7000ms of 8ms frames (< 8000ms) -> stays low
    const shortFast = advanceFrames(gov, 0, 875, 8);
    expect(shortFast.last.effectiveTier).toBe('low');

    // Additional 1500ms -> crosses 8000ms -> steps up to medium
    const up1 = advanceFrames(gov, shortFast.endMs, 200, 8);
    expect(up1.last.effectiveTier).toBe('medium');
    expect(up1.changedAt).not.toBeNull();

    // Sustained fast frames beyond maxTier='medium' must remain bounded at 'medium'
    const bounded = advanceFrames(gov, up1.endMs, 2000, 8);
    expect(bounded.last.effectiveTier).toBe('medium');
    expect(bounded.changedAt).toBeNull();
  });

  it('does not oscillate after stepping down and supports reset()', () => {
    const gov = new FpsGovernor('high');
    const dropped = advanceFrames(gov, 0, 110, 25);
    expect(dropped.last.effectiveTier).toBe('medium');

    // Alternating 10ms / 18ms frames stay in neutral deadband (~14ms) -> never oscillates
    let now = dropped.endMs;
    for (let i = 0; i < 600; i++) {
      const dt = i % 2 === 0 ? 10 : 18;
      now += dt;
      const snap = gov.recordFrame(dt, now, false);
      expect(snap.tierChanged).toBe(false);
      expect(snap.effectiveTier).toBe('medium');
    }

    gov.reset('high', 'high');
    expect(gov.getSnapshot().effectiveTier).toBe('high');
    expect(gov.getSnapshot().fps).toBe(60);
  });

  it('keeps ArenaRenderer optional graphics methods type-compatible', () => {
    const profile = resolveGraphicsProfile(DEFAULT_GRAPHICS_SETTINGS, 'medium');
    const partialRenderer: Pick<
      ArenaRenderer,
      'setGraphicsProfile' | 'getGraphicsProfile' | 'setCurrentFps' | 'setPacketLossPct'
    > = {
      setGraphicsProfile: () => {},
      getGraphicsProfile: () => profile,
      setCurrentFps: () => {},
      setPacketLossPct: () => {},
    };
    partialRenderer.setGraphicsProfile?.(profile);
    partialRenderer.setCurrentFps?.(60);
    partialRenderer.setPacketLossPct?.(0.5);
    expect(partialRenderer.getGraphicsProfile?.()).toEqual(profile);
  });

  it('gates upgrades on allowUpgrade, decouples intentional 60fps pacing from downgrades, and supports resetFrameTimers()', () => {
    const gov = new FpsGovernor('low', { maxTier: 'medium' });

    // 10s of fast 8ms frames with allowUpgrade=false must never promote tier
    let now = 0;
    for (let i = 0; i < 1250; i++) {
      now += 8;
      const snap = gov.recordFrame(8, now, false, { allowUpgrade: false });
      expect(snap.effectiveTier).toBe('low');
      expect(snap.tierChanged).toBe(false);
    }

    // Enabling allowUpgrade requires a full fresh 8000ms sustain before stepping up
    for (let i = 0; i < 900; i++) {
      now += 8;
      expect(gov.recordFrame(8, now, false, { allowUpgrade: true }).effectiveTier).toBe('low');
    }
    let promoted = false;
    for (let i = 0; i < 200; i++) {
      now += 8;
      const snap = gov.recordFrame(8, now, false, { allowUpgrade: true });
      if (snap.tierChanged && snap.effectiveTier === 'medium') promoted = true;
    }
    expect(promoted).toBe(true);

    // Under intentional 60fps pacing (pacedTargetFrameMs = 16.67), 20.5ms EMA jitter does NOT downgrade
    const pacedGov = new FpsGovernor('medium', { maxTier: 'medium' });
    let t = 0;
    for (let i = 0; i < 250; i++) {
      t += 20.5;
      const snap = pacedGov.recordFrame(20.5, t, false, {
        allowUpgrade: true,
        pacedTargetFrameMs: 1000 / 60,
      });
      expect(snap.effectiveTier).toBe('medium');
    }
    // Resetting frame timers preserves tier while clearing accumulated pressure
    pacedGov.resetFrameTimers();
    expect(pacedGov.getSnapshot().effectiveTier).toBe('medium');
    expect(pacedGov.getSnapshot().fps).toBe(60);

    // Genuine sustained 28ms slowdowns still downgrade to 'low' even when paced
    for (let i = 0; i < 120; i++) {
      t += 28;
      pacedGov.recordFrame(28, t, false, {
        allowUpgrade: true,
        pacedTargetFrameMs: 1000 / 60,
      });
    }
    expect(pacedGov.getSnapshot().effectiveTier).toBe('low');
  });
});
