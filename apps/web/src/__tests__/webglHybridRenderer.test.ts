import type { PackedEntity, PackedProp, PackedZone, SensoryEvent } from '@monkeys-law/shared';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CanvasArenaRenderer } from '../render/arenaRenderer.js';
import { createArenaRenderer } from '../render/createArenaRenderer.js';
import { DEFAULT_GRAPHICS_SETTINGS, resolveGraphicsProfile } from '../render/graphicsSettings.js';
import {
  INSTANCE_FLOATS,
  MAX_DYNAMIC_LIGHTS,
  MAX_EMISSIVE_SPARKS,
} from '../render/webgl/glInstancedBatch.js';
import { probeWebGL2Support } from '../render/webgl/glContext.js';
import { extractSnapshotLights, parseCssColorInto } from '../render/webgl/glSceneExtract.js';
import type { DynamicLightCollector, WorldToUvTransform } from '../render/webgl/glSceneExtract.js';
import {
  dispatchPostProcessSensoryEvents,
  dispatchSparkSensoryEvents,
  hashSensoryEvents,
} from '../render/webgl/glSensoryEvents.js';
import { MAX_SHOCKWAVES } from '../render/webgl/glShaders.js';
import { HybridWebGL2ArenaRenderer } from '../render/webgl/hybridWebglRenderer.js';
import { makePlayer, makeSnapshot } from './helpers/snapshotFixtures.js';

interface MockGlHandle {
  readonly kind: string;
  readonly id: number;
  deleted: boolean;
}

interface MockWebGL2Tracker {
  readonly gl: WebGL2RenderingContext;
  readonly handles: MockGlHandle[];
  readonly shaders: Array<{ handle: MockGlHandle; source: string }>;
  readonly uniforms: Map<string, unknown>;
  readonly framebufferBinds: Array<MockGlHandle | null>;
  readonly drawArraysCalls: Array<{
    fbo: MockGlHandle | null;
    mode: number;
    first: number;
    count: number;
  }>;
  readonly drawInstancedCalls: Array<{
    fbo: MockGlHandle | null;
    mode: number;
    first: number;
    count: number;
    instanceCount: number;
  }>;
  readonly texImage2DCalls: Array<{ args: unknown[] }>;
  readonly texSubImage2DCalls: Array<{ args: unknown[] }>;
  readonly bufferSubDataCalls: Array<{ floatLength: number; dataCopy: Float32Array }>;
  readonly loseContextSpy: ReturnType<typeof vi.fn>;
  setContextLost(lost: boolean): void;
  resetPerFrameCounters(): void;
}

function createMockWebGL2(opts?: {
  failShaderCompile?: boolean;
  failFramebuffer?: boolean;
}): MockWebGL2Tracker {
  let nextId = 1;
  const handles: MockGlHandle[] = [];
  const shaders: Array<{ handle: MockGlHandle; source: string }> = [];
  const uniforms = new Map<string, unknown>();
  const framebufferBinds: Array<MockGlHandle | null> = [];
  const drawArraysCalls: MockWebGL2Tracker['drawArraysCalls'] = [];
  const drawInstancedCalls: MockWebGL2Tracker['drawInstancedCalls'] = [];
  const texImage2DCalls: MockWebGL2Tracker['texImage2DCalls'] = [];
  const texSubImage2DCalls: MockWebGL2Tracker['texSubImage2DCalls'] = [];
  const bufferSubDataCalls: MockWebGL2Tracker['bufferSubDataCalls'] = [];
  const loseContextSpy = vi.fn();

  let currentFbo: MockGlHandle | null = null;
  let contextLost = false;

  const makeHandle = (kind: string): MockGlHandle => {
    const h: MockGlHandle = { kind, id: nextId++, deleted: false };
    handles.push(h);
    return h;
  };
  const markDeleted = (h: unknown): void => {
    if (h && typeof h === 'object' && 'deleted' in h) {
      (h as MockGlHandle).deleted = true;
    }
  };
  const uniformKey = (loc: unknown): string =>
    loc && typeof loc === 'object' && 'name' in loc ? String((loc as { name: string }).name) : '';

  const gl = {
    VERTEX_SHADER: 0x8b31,
    FRAGMENT_SHADER: 0x8b30,
    COMPILE_STATUS: 0x8b81,
    LINK_STATUS: 0x8b82,
    TEXTURE_2D: 0x0de1,
    TEXTURE0: 0x84c0,
    TEXTURE1: 0x84c1,
    TEXTURE_MIN_FILTER: 0x2801,
    TEXTURE_MAG_FILTER: 0x2800,
    TEXTURE_WRAP_S: 0x2802,
    TEXTURE_WRAP_T: 0x2803,
    LINEAR: 0x2601,
    CLAMP_TO_EDGE: 0x812f,
    UNPACK_FLIP_Y_WEBGL: 0x9240,
    RGBA: 0x1908,
    UNSIGNED_BYTE: 0x1401,
    FRAMEBUFFER: 0x8d40,
    COLOR_ATTACHMENT0: 0x8ce0,
    FRAMEBUFFER_COMPLETE: 0x8cd5,
    FRAMEBUFFER_INCOMPLETE_ATTACHMENT: 0x8cd6,
    COLOR_BUFFER_BIT: 0x4000,
    ARRAY_BUFFER: 0x8892,
    DYNAMIC_DRAW: 0x88e8,
    FLOAT: 0x1406,
    BLEND: 0x0be2,
    ONE: 1,
    TRIANGLES: 0x0004,
    TRIANGLE_STRIP: 0x0005,

    isContextLost: vi.fn(() => contextLost),
    getExtension: vi.fn((name: string) =>
      name === 'WEBGL_lose_context' ? { loseContext: loseContextSpy } : null,
    ),
    createShader: vi.fn(() => makeHandle('shader')),
    shaderSource: vi.fn((handle: MockGlHandle, source: string) => {
      shaders.push({ handle, source });
    }),
    compileShader: vi.fn(),
    getShaderParameter: vi.fn(() => !opts?.failShaderCompile),
    getShaderInfoLog: vi.fn(() => (opts?.failShaderCompile ? 'mock compile failure' : '')),
    deleteShader: vi.fn(markDeleted),

    createProgram: vi.fn(() => makeHandle('program')),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getProgramParameter: vi.fn(() => true),
    getProgramInfoLog: vi.fn(() => ''),
    deleteProgram: vi.fn(markDeleted),
    useProgram: vi.fn(),

    createVertexArray: vi.fn(() => makeHandle('vao')),
    bindVertexArray: vi.fn(),
    deleteVertexArray: vi.fn(markDeleted),

    createBuffer: vi.fn(() => makeHandle('buffer')),
    bindBuffer: vi.fn(),
    bufferData: vi.fn(),
    bufferSubData: vi.fn(
      (_target: number, _offset: number, src: Float32Array, srcOffset = 0, len?: number) => {
        const floatLength = len ?? src.length - srcOffset;
        bufferSubDataCalls.push({
          floatLength,
          dataCopy: new Float32Array(src.subarray(srcOffset, srcOffset + floatLength)),
        });
      },
    ),
    deleteBuffer: vi.fn(markDeleted),
    enableVertexAttribArray: vi.fn(),
    vertexAttribPointer: vi.fn(),
    vertexAttribDivisor: vi.fn(),

    createTexture: vi.fn(() => makeHandle('texture')),
    activeTexture: vi.fn(),
    bindTexture: vi.fn(),
    texParameteri: vi.fn(),
    pixelStorei: vi.fn(),
    texImage2D: vi.fn((...args: unknown[]) => {
      texImage2DCalls.push({ args });
    }),
    texSubImage2D: vi.fn((...args: unknown[]) => {
      texSubImage2DCalls.push({ args });
    }),
    deleteTexture: vi.fn(markDeleted),

    createFramebuffer: vi.fn(() => makeHandle('framebuffer')),
    bindFramebuffer: vi.fn((_target: number, fbo: MockGlHandle | null) => {
      currentFbo = fbo;
      framebufferBinds.push(fbo);
    }),
    framebufferTexture2D: vi.fn(),
    checkFramebufferStatus: vi.fn(() => (opts?.failFramebuffer ? 0x8cd6 : 0x8cd5)),
    deleteFramebuffer: vi.fn(markDeleted),

    viewport: vi.fn(),
    clearColor: vi.fn(),
    clear: vi.fn(),
    enable: vi.fn(),
    disable: vi.fn(),
    blendFunc: vi.fn(),

    getUniformLocation: vi.fn((_prog: unknown, name: string) => ({ name })),
    uniform1i: vi.fn((loc: unknown, val: number) => {
      uniforms.set(uniformKey(loc), val);
    }),
    uniform1f: vi.fn((loc: unknown, val: number) => {
      uniforms.set(uniformKey(loc), val);
    }),
    uniform2f: vi.fn((loc: unknown, x: number, y: number) => {
      uniforms.set(uniformKey(loc), [x, y]);
    }),
    uniform4f: vi.fn((loc: unknown, x: number, y: number, z: number, w: number) => {
      uniforms.set(uniformKey(loc), [x, y, z, w]);
    }),
    uniform4fv: vi.fn((loc: unknown, data: Float32Array) => {
      uniforms.set(uniformKey(loc), new Float32Array(data));
    }),

    drawArrays: vi.fn((mode: number, first: number, count: number) => {
      drawArraysCalls.push({ fbo: currentFbo, mode, first, count });
    }),
    drawArraysInstanced: vi.fn(
      (mode: number, first: number, count: number, instanceCount: number) => {
        drawInstancedCalls.push({ fbo: currentFbo, mode, first, count, instanceCount });
      },
    ),
  } as unknown as WebGL2RenderingContext;

  return {
    gl,
    handles,
    shaders,
    uniforms,
    framebufferBinds,
    drawArraysCalls,
    drawInstancedCalls,
    texImage2DCalls,
    texSubImage2DCalls,
    bufferSubDataCalls,
    loseContextSpy,
    setContextLost(lost: boolean) {
      contextLost = lost;
    },
    resetPerFrameCounters() {
      framebufferBinds.length = 0;
      drawArraysCalls.length = 0;
      drawInstancedCalls.length = 0;
      texImage2DCalls.length = 0;
      texSubImage2DCalls.length = 0;
      bufferSubDataCalls.length = 0;
    },
  };
}

function createMock2dContext(): CanvasRenderingContext2D {
  const grad = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    scale: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    ellipse: vi.fn(),
    rect: vi.fn(),
    roundRect: vi.fn(),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    clip: vi.fn(),
    fillText: vi.fn(),
    strokeText: vi.fn(),
    drawImage: vi.fn(),
    setLineDash: vi.fn(),
    quadraticCurveTo: vi.fn(),
    bezierCurveTo: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    createRadialGradient: vi.fn(() => grad),
    measureText: vi.fn((text: string) => ({ width: text.length * 7 })),
    globalAlpha: 1,
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
  } as unknown as CanvasRenderingContext2D;
}

/**
 * Spec-faithful mock `<canvas>` that permanently locks context type on first successful
 * `getContext('2d' | 'webgl2')` call — enforcing the HTML Canvas lock-out invariant in tests!
 */
function createSpecMockCanvas(opts?: {
  support2d?: boolean;
  supportWebgl2?: boolean;
  failShaderCompile?: boolean;
  failFramebuffer?: boolean;
  rect?: { left: number; top: number; width: number; height: number };
}) {
  const support2d = opts?.support2d ?? true;
  const supportWebgl2 = opts?.supportWebgl2 ?? true;
  const rect = opts?.rect ?? { left: 0, top: 0, width: 1280, height: 720 };
  const ctx2d = createMock2dContext();
  const glTracker = createMockWebGL2({
    failShaderCompile: opts?.failShaderCompile,
    failFramebuffer: opts?.failFramebuffer,
  });
  let lockedKind: string | null = null;
  const getContextCalls: Array<[string, unknown]> = [];
  const listeners = new Map<string, Set<(event: Event) => void>>();

  const canvas = {
    width: rect.width,
    height: rect.height,
    clientWidth: rect.width,
    clientHeight: rect.height,
    getContext: vi.fn((kind: string, attrs?: unknown) => {
      getContextCalls.push([kind, attrs]);
      if (lockedKind !== null && lockedKind !== kind) {
        return null;
      }
      if (kind === '2d' && support2d) {
        lockedKind = '2d';
        return ctx2d;
      }
      if (kind === 'webgl2' && supportWebgl2) {
        lockedKind = 'webgl2';
        return glTracker.gl;
      }
      return null;
    }),
    getBoundingClientRect: vi.fn(() => ({ ...rect })),
    addEventListener: vi.fn((type: string, fn: (event: Event) => void) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    }),
    removeEventListener: vi.fn((type: string, fn: (event: Event) => void) => {
      listeners.get(type)?.delete(fn);
    }),
  } as unknown as HTMLCanvasElement;

  const dispatch = (type: string) => {
    const preventDefault = vi.fn();
    const evt = { type, preventDefault } as unknown as Event;
    for (const fn of listeners.get(type) ?? []) {
      fn(evt);
    }
    return { evt, preventDefault };
  };

  return { canvas, ctx2d, glTracker, getContextCalls, listeners, dispatch };
}

describe('Hybrid WebGL2 Compositor & Hardware-Tier Renderer Factory', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('returns CanvasArenaRenderer without touching target getContext("webgl2") on medium/low tiers or 2d override', () => {
    for (const opts of [
      { initialTier: 'low' as const },
      { initialTier: 'medium' as const },
      { initialTier: 'high' as const, forceBackend: '2d' as const },
    ]) {
      const target = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
      const renderer = createArenaRenderer(target.canvas, opts);
      expect(renderer).toBeInstanceOf(CanvasArenaRenderer);
      expect(target.getContextCalls.some(([k]) => k === 'webgl2')).toBe(false);
      expect(target.getContextCalls[0]?.[0]).toBe('2d');
      renderer.dispose();
    }
  });

  it('falls back cleanly to CanvasArenaRenderer in JSDOM/no-WebGL2 environments without locking target canvas', () => {
    const target = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
    const scratchNoGl = () =>
      createSpecMockCanvas({ support2d: true, supportWebgl2: false }).canvas;

    const renderer = createArenaRenderer(target.canvas, {
      initialTier: 'high',
      createScratchCanvas: scratchNoGl,
    });
    expect(renderer).toBeInstanceOf(CanvasArenaRenderer);
    expect(target.getContextCalls.some(([k]) => k === 'webgl2')).toBe(false);
    renderer.dispose();

    // Also falls back cleanly when offscreen 2D canvas is unavailable
    const target2 = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
    const scratchNo2d = () =>
      createSpecMockCanvas({ support2d: false, supportWebgl2: true }).canvas;
    const renderer2 = createArenaRenderer(target2.canvas, {
      initialTier: 'high',
      createScratchCanvas: scratchNo2d,
    });
    expect(renderer2).toBeInstanceOf(CanvasArenaRenderer);
    expect(target2.getContextCalls.some(([k]) => k === 'webgl2')).toBe(false);
    renderer2.dispose();
  });

  it('constructs HybridWebGL2ArenaRenderer on high tier after releasing WebGL2 probe context', () => {
    const target = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
    const probes: ReturnType<typeof createSpecMockCanvas>[] = [];
    const renderer = createArenaRenderer(target.canvas, {
      initialTier: 'high',
      createScratchCanvas: () => {
        const s = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
        probes.push(s);
        return s.canvas;
      },
    });

    expect(renderer).toBeInstanceOf(HybridWebGL2ArenaRenderer);
    expect(probes).toHaveLength(2);
    // Probe #2 ran WebGL2 check and released via WEBGL_lose_context
    expect(probes[1]?.glTracker.loseContextSpy).toHaveBeenCalledTimes(1);
    // Shaders are GLSL ES 3.00 and include 5 compiled programs (10 shaders)
    expect(target.glTracker.shaders).toHaveLength(10);
    expect(target.glTracker.shaders.every((s) => s.source.startsWith('#version 300 es'))).toBe(
      true,
    );
    renderer.dispose();
  });

  it('uploads 2D scene with texImage2D on initial/resize and texSubImage2D on steady frames', () => {
    const target = createSpecMockCanvas({
      rect: { left: 20, top: 30, width: 1280, height: 720 },
    });
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    const snap = makeSnapshot({ tick: 10, players: [makePlayer({ id: 'p1', x: 80, y: -20 })] });

    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 1000, 1 / 60, 'p1');
    expect(target.glTracker.texImage2DCalls).toHaveLength(1);
    expect(target.glTracker.texSubImage2DCalls).toHaveLength(0);

    // Steady frames at identical dimensions use texSubImage2D only
    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 1016, 1 / 60, 'p1');
    renderer.render(snap, 1032, 1 / 60, 'p1');
    expect(target.glTracker.texImage2DCalls).toHaveLength(0);
    expect(target.glTracker.texSubImage2DCalls).toHaveLength(2);

    // Resize triggers FBO realloc + single texImage2D on next upload, then back to texSubImage2D
    target.glTracker.resetPerFrameCounters();
    renderer.resize(1600, 900, 1);
    expect(target.canvas.width).toBe(1600);
    expect(target.canvas.height).toBe(900);
    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 1048, 1 / 60, 'p1');
    expect(target.glTracker.texImage2DCalls).toHaveLength(1);
    expect(target.glTracker.texSubImage2DCalls).toHaveLength(0);

    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 1064, 1 / 60, 'p1');
    expect(target.glTracker.texImage2DCalls).toHaveLength(0);
    expect(target.glTracker.texSubImage2DCalls).toHaveLength(1);

    // Coordinate transforms match CanvasArenaRenderer bit-identically with non-zero rect offset
    const directCanvas = createSpecMockCanvas({
      rect: { left: 20, top: 30, width: 1600, height: 900 },
    });
    const direct = new CanvasArenaRenderer(directCanvas.canvas);
    direct.resize(1600, 900, 1);
    direct.render(snap, 1064, 1 / 60, 'p1');

    const hybridPt = renderer.worldToScreen(120, -45);
    const directPt = direct.worldToScreen(120, -45);
    expect(hybridPt.x).toBeCloseTo(directPt.x, 5);
    expect(hybridPt.y).toBeCloseTo(directPt.y, 5);
    const roundTrip = renderer.screenToWorld(hybridPt.x, hybridPt.y);
    expect(roundTrip.x).toBeCloseTo(120, 5);
    expect(roundTrip.y).toBeCloseTo(-45, 5);

    direct.dispose();
    renderer.dispose();
  });

  it('caps dynamic lights and tick-deduped sparks and draws instanced emissive bloom', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });

    const props: PackedProp[] = [
      {
        id: 'c1',
        kind: 'crystal',
        x: -120,
        y: 40,
        vx: 0,
        vy: 0,
        w: 32,
        h: 48,
        hp: 20,
        maxHp: 20,
        state: 'intact',
      },
      {
        id: 'b1',
        kind: 'barrel',
        x: 140,
        y: 50,
        vx: 0,
        vy: 0,
        w: 36,
        h: 44,
        hp: 10,
        maxHp: 20,
        state: 'ignited',
      },
    ];
    const entities: PackedEntity[] = [
      {
        id: 'e1',
        ownerModId: 'core',
        kind: 'laser_beam',
        x: 0,
        y: -30,
        vx: 0,
        vy: 0,
        radius: 24,
        solid: false,
        color: '#00BBF9',
        emoji: null,
        ttl: 1,
        shape: 'beam',
        w: 320,
        h: 28,
      },
      {
        id: 'e2',
        ownerModId: 'core',
        kind: 'fire_projectile',
        x: 90,
        y: -10,
        vx: 200,
        vy: 0,
        radius: 14,
        solid: false,
        color: '#FF6E4A',
        emoji: null,
        ttl: 1,
      },
    ];
    const zones: PackedZone[] = [
      {
        id: 'z1',
        ownerModId: 'core',
        x: -80,
        y: 20,
        radius: 90,
        effect: 'speed',
        strength: 1.4,
        color: '#A855F7',
        ttl: 4,
        phase: 'active',
      },
    ];
    const events: SensoryEvent[] = [
      { k: 'fx', preset: 'shockwave', x: 40, y: -10, color: '#FF9B3D', count: 8 },
      { k: 'sfx', id: 'parry_clang', x: -20, y: 0 },
    ];
    const snap = makeSnapshot({
      tick: 42,
      players: [
        makePlayer({ id: 'p1', x: -40, y: 0, ultimateActiveTicks: 30 }),
        makePlayer({ id: 'boss', x: 180, y: 0, role: 'boss', bossEnraged: true }),
      ],
      arena: {
        ...makeSnapshot().arena,
        lavaY: 220,
        props,
      },
      entities,
      zones,
      events,
    });

    renderer.triggerLocalSpecialFeedback(1, '#00BBF9');
    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 2000, 1 / 60, 'p1');

    // 1 local burst + 2 player auras + 2 props + 2 entities + 1 lamp.
    expect(renderer.getActiveLightCount()).toBe(8);
    expect(renderer.getActiveSparkCount()).toBeGreaterThan(20);
    const firstFrameSparks = renderer.getActiveSparkCount();

    // Instanced batch drawn into non-null Emissive FBO, followed by 2 Kawase FBO draws + 1 composite to null
    expect(target.glTracker.drawInstancedCalls).toHaveLength(1);
    expect(target.glTracker.drawInstancedCalls[0]?.fbo).not.toBeNull();
    expect(target.glTracker.drawInstancedCalls[0]?.instanceCount).toBe(
      renderer.getActiveLightCount() + renderer.getActiveSparkCount(),
    );
    expect(target.glTracker.bufferSubDataCalls[0]?.floatLength).toBe(
      (renderer.getActiveLightCount() + renderer.getActiveSparkCount()) * INSTANCE_FLOATS,
    );
    expect(target.glTracker.drawArraysCalls).toHaveLength(3);
    expect(target.glTracker.drawArraysCalls[0]?.fbo).not.toBeNull();
    expect(target.glTracker.drawArraysCalls[1]?.fbo).not.toBeNull();
    expect(target.glTracker.drawArraysCalls[2]?.fbo).toBeNull();

    // Re-rendering the exact same snapshot.tick must NOT double-spawn sparks or shockwaves
    const initialShockwaves = renderer.getActiveShockwaveCount();
    renderer.render(snap, 2016, 1 / 60, 'p1');
    renderer.render(snap, 2032, 1 / 60, 'p1');
    expect(renderer.getActiveSparkCount()).toBeLessThanOrEqual(firstFrameSparks);
    expect(renderer.getActiveShockwaveCount()).toBe(initialShockwaves);

    // Pre-ingesting sensory events (as snapshotEventHandler does) then rendering that tick avoids double-spawn
    const tick43Events: SensoryEvent[] = [
      { k: 'fx', preset: 'shockwave', x: 0, y: 0, color: '#F4C430', count: 6 },
    ];
    renderer.clearEffects();
    renderer.ingestSensoryEvents(tick43Events);
    const afterIngestShockwaves = renderer.getActiveShockwaveCount();
    expect(afterIngestShockwaves).toBe(1);
    renderer.render(makeSnapshot({ tick: 43, events: tick43Events }), 2050, 1 / 60, 'p1');
    expect(renderer.getActiveShockwaveCount()).toBe(1);

    // Both the hardware limit and the current particle budget apply under sustained bursts.
    const manyProps: PackedProp[] = Array.from({ length: 40 }, (_, i) => ({
      id: `cr-${i}`,
      kind: 'crystal',
      x: (i - 20) * 18,
      y: 0,
      vx: 0,
      vy: 0,
      w: 24,
      h: 32,
      hp: 10,
      maxHp: 10,
      state: 'intact',
    }));
    const heavyEvents: SensoryEvent[] = Array.from({ length: 30 }, (_, i) => ({
      k: 'ko_burst',
      x: i * 4,
      y: 0,
      vx: 0,
      vy: -100,
      radius: 22,
      color: '#FF595E',
      role: 'minion',
      deathStyle: 'blast_cannon',
    }));
    renderer.render(
      makeSnapshot({
        tick: 44,
        arena: { ...makeSnapshot().arena, props: manyProps, lavaY: 200 },
        events: heavyEvents,
      }),
      2080,
      1 / 60,
      'p1',
    );
    expect(renderer.getActiveLightCount()).toBeLessThanOrEqual(MAX_DYNAMIC_LIGHTS);
    expect(renderer.getActiveSparkCount()).toBeLessThanOrEqual(
      Math.min(MAX_EMISSIVE_SPARKS, renderer.getGraphicsProfile().particleCap),
    );
    renderer.dispose();
  });

  it('keeps the direction of each KO at a shared impact and merges its point-only sound and FX', () => {
    const target = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, {
      sceneCanvas: createSpecMockCanvas().canvas,
    });
    const ko = {
      k: 'ko_burst',
      x: 45,
      y: -20,
      vx: -3,
      vy: 4,
      radius: 22,
      color: '#F4C430',
      role: 'hero',
      deathStyle: 'blast_cannon',
    } as const;
    const opposed = { ...ko, vx: 3, vy: -4 };
    expect(hashSensoryEvents([ko])).not.toBe(hashSensoryEvents([opposed]));
    const events: SensoryEvent[] = [
      { k: 'fx', preset: 'shockwave', x: ko.x, y: ko.y },
      ko,
      { k: 'sfx', id: 'bomb_explode', x: ko.x, y: ko.y },
      opposed,
      { k: 'fx', preset: 'shockwave', x: ko.x + 40, y: ko.y },
    ];
    renderer.render(makeSnapshot({ tick: 99, events }), 3000, 1 / 60, 'p1');
    expect(target.glTracker.uniforms.get('uShockwaveCount')).toBe(3);
    const origins = target.glTracker.uniforms.get('uShockwaves') as Float32Array;
    const axes = target.glTracker.uniforms.get('uShockwaveParams') as Float32Array;
    expect(origins[0]).toBe(origins[4]);
    expect(origins[1]).toBe(origins[5]);
    expect(origins[8]).toBeGreaterThan(origins[0]!);
    expect(axes[2]).toBeCloseTo(-0.6);
    expect(axes[3]).toBeCloseTo(-0.8);
    expect(axes[6]).toBeCloseTo(0.6);
    expect(axes[7]).toBeCloseTo(0.8);
    expect(axes[10]).toBe(0);
    expect(axes[11]).toBe(1);
    renderer.dispose();
  });

  it('tracks up to four directional impact fronts, decays KO chromatic punch over ~180ms, and gates vignette', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });

    const koEvents: SensoryEvent[] = Array.from({ length: 6 }, (_, i) => ({
      k: 'ko_burst',
      x: -100 + i * 40,
      y: 0,
      vx: 10,
      vy: -120,
      radius: 24,
      color: '#F4C430',
      role: 'hero',
      deathStyle: 'blast_cannon',
    }));
    const snap1 = makeSnapshot({ tick: 100, events: koEvents });
    renderer.render(snap1, 3000, 1 / 60, 'p1');

    expect(renderer.getActiveShockwaveCount()).toBe(MAX_SHOCKWAVES);
    expect(target.glTracker.uniforms.get('uShockwaveCount')).toBe(MAX_SHOCKWAVES);
    const swVec = target.glTracker.uniforms.get('uShockwaves') as Float32Array;
    const radiusAtStart = swVec[2] ?? 0;
    expect(radiusAtStart).toBeGreaterThan(0.018);

    // Chromatic punch starts elevated on KO and decays cleanly within ~180ms
    const chromaStart = renderer.getChromaStrength();
    expect(chromaStart).toBeGreaterThan(0.008);
    expect(target.glTracker.uniforms.get('uChromaStrength')).toBeCloseTo(chromaStart, 6);

    // Advance 60ms: shockwave expands, chroma decreases
    const calmSnap = makeSnapshot({ tick: 101, events: [] });
    renderer.render(calmSnap, 3060, 0.05, 'p1');
    const swVecMid = target.glTracker.uniforms.get('uShockwaves') as Float32Array;
    expect(swVecMid[2] ?? 0).toBeGreaterThan(radiusAtStart);
    expect(renderer.getChromaStrength()).toBeLessThan(chromaStart);

    // Advance past 180ms (4 x 50ms): chromatic punch hits 0
    for (let i = 0; i < 4; i++) {
      renderer.render(calmSnap, 3110 + i * 50, 0.05, 'p1');
    }
    expect(renderer.getChromaStrength()).toBe(0);

    // Advance past the lifetime of every impact front (~450ms total).
    for (let i = 0; i < 6; i++) {
      renderer.render(calmSnap, 3350 + i * 50, 0.05, 'p1');
    }
    expect(renderer.getActiveShockwaveCount()).toBe(0);
    expect(target.glTracker.uniforms.get('uShockwaveCount')).toBe(0);

    // Vignette respects profile.enableBackdropVignette
    const vigOn = target.glTracker.uniforms.get('uVignette') as number[];
    expect(vigOn[3]).toBeGreaterThan(0);

    renderer.setGraphicsProfile(
      resolveGraphicsProfile({ ...DEFAULT_GRAPHICS_SETTINGS, backdropEffects: false }, 'high'),
    );
    renderer.render(calmSnap, 3700, 1 / 60, 'p1');
    const vigOff = target.glTracker.uniforms.get('uVignette') as number[];
    expect(vigOff[3]).toBe(0);

    renderer.dispose();
  });

  it('switches to fast single-pass blit on runtime medium/low step-down and scales offscreen resolution', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    renderer.resize(1280, 720, 2);

    const mediumProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
      'medium',
    );
    renderer.setGraphicsProfile(mediumProfile);
    expect(renderer.isFastBlitMode()).toBe(true);
    expect(target.canvas.width).toBe(Math.round(1280 * 1.25 * 0.9));
    expect(target.canvas.height).toBe(Math.round(720 * 1.25 * 0.9));

    target.glTracker.resetPerFrameCounters();
    renderer.render(
      makeSnapshot({
        tick: 50,
        arena: { ...makeSnapshot().arena, lavaY: 200 },
        events: [{ k: 'fx', preset: 'shockwave', x: 0, y: 0, count: 6 }],
      }),
      4000,
      1 / 60,
      'p1',
    );

    // Fast-blit bypass: zero instanced draws, zero FBO renders, single fullscreen triangle blit to null
    expect(target.glTracker.drawInstancedCalls).toHaveLength(0);
    expect(target.glTracker.drawArraysCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls[0]?.fbo).toBeNull();
    expect(target.glTracker.framebufferBinds.every((f) => f === null)).toBe(true);

    // Stepping back up to 'high' restores full Emissive FBO + Dual-Kawase + Composite pipeline
    const highProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' },
      'high',
    );
    renderer.setGraphicsProfile(highProfile);
    expect(renderer.isFastBlitMode()).toBe(false);
    target.glTracker.resetPerFrameCounters();
    renderer.render(
      makeSnapshot({ tick: 51, players: [makePlayer({ id: 'p1', ultimateActiveTicks: 20 })] }),
      4016,
      1 / 60,
      'p1',
    );
    expect(target.glTracker.drawInstancedCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls).toHaveLength(3);
    renderer.dispose();
  });

  it('handles webglcontextlost/restored cleanly and releases all GL resources and listeners on dispose()', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    const snap = makeSnapshot({
      tick: 70,
      players: [makePlayer({ id: 'p1', ultimateActiveTicks: 20 })],
    });

    renderer.render(snap, 5000, 1 / 60, 'p1');
    const handlesBeforeLoss = target.glTracker.handles.length;

    // Simulate WebGL context loss
    const { preventDefault } = target.dispatch('webglcontextlost');
    target.glTracker.setContextLost(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(renderer.isContextLost()).toBe(true);

    // Rendering while context is lost issues zero GL draw/upload calls
    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 5016, 1 / 60, 'p1');
    expect(target.glTracker.drawArraysCalls).toHaveLength(0);
    expect(target.glTracker.drawInstancedCalls).toHaveLength(0);
    expect(target.glTracker.texSubImage2DCalls).toHaveLength(0);

    // Simulate context restore -> rebuilds programs, VAOs, buffers, textures, FBOs and resumes
    target.glTracker.setContextLost(false);
    target.dispatch('webglcontextrestored');
    expect(renderer.isContextLost()).toBe(false);
    expect(target.glTracker.handles.length).toBeGreaterThan(handlesBeforeLoss);

    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 5032, 1 / 60, 'p1');
    expect(target.glTracker.texImage2DCalls).toHaveLength(1);
    expect(target.glTracker.drawInstancedCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls).toHaveLength(3);

    // Dispose deletes every active handle allocated after restore & unregisters DOM listeners
    const postRestoreHandles = target.glTracker.handles.slice(handlesBeforeLoss);
    renderer.dispose();
    expect(target.listeners.get('webglcontextlost')?.size ?? 0).toBe(0);
    expect(target.listeners.get('webglcontextrestored')?.size ?? 0).toBe(0);
    expect(postRestoreHandles.every((h) => h.deleted)).toBe(true);

    // Idempotent second dispose does not throw
    expect(() => renderer.dispose()).not.toThrow();
  });

  it('cleans up partial GPU resources when shader compilation or FBO creation fails', () => {
    const target = createSpecMockCanvas({ failFramebuffer: true });
    const scene = createSpecMockCanvas();
    expect(
      () => new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas }),
    ).toThrow(/framebuffer incomplete/i);
    expect(target.glTracker.handles.every((h) => h.deleted)).toBe(true);
    // Caller-owned sceneCanvas is not mutated when ownsSceneCanvas is not set
    expect(scene.canvas.width).toBeGreaterThan(0);

    // Owned sceneCanvas (created via createScratchCanvas or ownsSceneCanvas: true) IS zeroed on ctor error and dispose()
    const ownedOnFail = createSpecMockCanvas();
    const targetFail = createSpecMockCanvas({ failFramebuffer: true });
    expect(
      () =>
        new HybridWebGL2ArenaRenderer(targetFail.canvas, {
          createScratchCanvas: () => ownedOnFail.canvas,
        }),
    ).toThrow(/framebuffer incomplete/i);
    expect(ownedOnFail.canvas.width).toBe(0);
    expect(ownedOnFail.canvas.height).toBe(0);

    const ownedOnDispose = createSpecMockCanvas();
    const targetOk = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(targetOk.canvas, {
      createScratchCanvas: () => ownedOnDispose.canvas,
    });
    expect(ownedOnDispose.canvas.width).toBeGreaterThan(0);
    renderer.dispose();
    expect(ownedOnDispose.canvas.width).toBe(0);
    expect(ownedOnDispose.canvas.height).toBe(0);

    // Production createArenaRenderer transfers sceneCanvas ownership so dispose() frees its backing store
    const prodTarget = createSpecMockCanvas();
    const scratches: ReturnType<typeof createSpecMockCanvas>[] = [];
    const prodRenderer = createArenaRenderer(prodTarget.canvas, {
      initialTier: 'high',
      createScratchCanvas: () => {
        const s = createSpecMockCanvas();
        scratches.push(s);
        return s.canvas;
      },
    });
    expect(prodRenderer).toBeInstanceOf(HybridWebGL2ArenaRenderer);
    expect(scratches[0]!.canvas.width).toBeGreaterThan(0);
    prodRenderer.dispose();
    expect(scratches[0]!.canvas.width).toBe(0);
    expect(scratches[0]!.canvas.height).toBe(0);
  });

  it('honors forceBackend="webgl2" on lower tiers, renders attract mode (null frame), and emits local ultimate bursts', () => {
    const target = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
    const renderer = createArenaRenderer(target.canvas, {
      initialTier: 'low',
      forceBackend: 'webgl2',
      createScratchCanvas: () =>
        createSpecMockCanvas({ support2d: true, supportWebgl2: true }).canvas,
    });
    expect(renderer).toBeInstanceOf(HybridWebGL2ArenaRenderer);
    const hybrid = renderer as HybridWebGL2ArenaRenderer;

    // Attract mode (null frame) composites cleanly without throwing
    expect(() => hybrid.render(null, 1000, 1 / 60, null)).not.toThrow();

    // Local ultimate feedback spawns burst light, sparks, shockwave, and chromatic punch
    hybrid.triggerLocalUltimateFeedback?.(-1, '#F4C430');
    hybrid.render(makeSnapshot({ tick: 88, events: [] }), 1016, 1 / 60, 'p1');
    expect(hybrid.getActiveLightCount()).toBeGreaterThanOrEqual(1);
    expect(hybrid.getActiveSparkCount()).toBeGreaterThanOrEqual(20);
    expect(hybrid.getActiveShockwaveCount()).toBe(1);
    const axes = target.glTracker.uniforms.get('uShockwaveParams') as Float32Array;
    expect(axes[2]).toBe(-1);
    expect(axes[3]).toBeCloseTo(0);
    expect(hybrid.getChromaStrength()).toBeGreaterThan(0.005);
    hybrid.dispose();
  });

  it('catches FBO incompleteness and shader compile failure during scratch probe without locking target canvas (#30.1)', () => {
    for (const failOpts of [{ failFramebuffer: true }, { failShaderCompile: true }]) {
      const target = createSpecMockCanvas({ support2d: true, supportWebgl2: true });
      const scratchCreated: ReturnType<typeof createSpecMockCanvas>[] = [];
      const renderer = createArenaRenderer(target.canvas, {
        initialTier: 'high',
        createScratchCanvas: () => {
          const s = createSpecMockCanvas({ support2d: true, supportWebgl2: true, ...failOpts });
          scratchCreated.push(s);
          return s.canvas;
        },
      });

      expect(renderer).toBeInstanceOf(CanvasArenaRenderer);
      expect(target.getContextCalls.some(([k]) => k === 'webgl2')).toBe(false);
      expect(target.getContextCalls[0]?.[0]).toBe('2d');
      // Probe #2 cleaned up all allocated GL handles and released context via WEBGL_lose_context
      const glProbe = scratchCreated[1];
      expect(glProbe?.glTracker.loseContextSpy).toHaveBeenCalledTimes(1);
      expect(glProbe?.glTracker.handles.every((h) => h.deleted)).toBe(true);
      renderer.dispose();
    }

    // Direct probeWebGL2Support check returns false for both failure modes
    expect(probeWebGL2Support(() => createSpecMockCanvas({ failFramebuffer: true }).canvas)).toBe(
      false,
    );
    expect(probeWebGL2Support(() => createSpecMockCanvas({ failShaderCompile: true }).canvas)).toBe(
      false,
    );
  });

  it('disables all GPU spark sources on high while preserving lights and shockwaves', () => {
    const renderer = new HybridWebGL2ArenaRenderer(createSpecMockCanvas().canvas, {
      sceneCanvas: createSpecMockCanvas().canvas,
    });
    const high = resolveGraphicsProfile({ ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' }, 'high');
    const off = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high', particles: false },
      'high',
    );
    const calm = makeSnapshot({ tick: 1, events: [] });
    renderer.triggerLocalSpecialFeedback(1, '#F4C430');
    renderer.render(calm, 1000, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(12);

    renderer.setGraphicsProfile(off);
    expect(renderer.getActiveSparkCount()).toBe(0);
    renderer.triggerLocalSpecialFeedback(1, '#F4C430');
    renderer.triggerLocalUltimateFeedback(1, '#F4C430');
    renderer.ingestSensoryEvents([{ k: 'sfx', id: 'parry_clang', x: 0, y: 0 }]);
    const strike = makeSnapshot({
      tick: 2,
      events: [{ k: 'fx', preset: 'shockwave', x: 0, y: 0 }],
    });
    renderer.render(strike, 1016, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(0);
    expect(renderer.getActiveLightCount()).toBeGreaterThan(0);
    expect(renderer.getActiveShockwaveCount()).toBeGreaterThan(0);
    expect(renderer.getChromaStrength()).toBeGreaterThan(0);

    renderer.setGraphicsProfile(high);
    renderer.render(strike, 1032, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(0);
    renderer.triggerLocalSpecialFeedback(1, '#F4C430');
    renderer.render(strike, 1048, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(12);
    renderer.dispose();
  });

  it('scales GPU spark density and gives Canvas particles first use of the shared cap', () => {
    const renderer = new HybridWebGL2ArenaRenderer(createSpecMockCanvas().canvas, {
      sceneCanvas: createSpecMockCanvas().canvas,
    });
    const budget = { ...renderer.getGraphicsProfile(), particleCap: 10, particleDensity: 0.5 };
    renderer.setGraphicsProfile(budget);
    const calm = makeSnapshot({ tick: 1, events: [] });
    renderer.ingestSensoryEvents([{ k: 'sfx', id: 'hit_light', x: 0, y: 0 }]);
    renderer.render(calm, 1000, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(2);

    const confetti: SensoryEvent = { k: 'fx', preset: 'confetti', x: 0, y: 0, count: 10 };
    renderer.ingestSensoryEvents([confetti]);
    renderer.triggerLocalUltimateFeedback(1, '#F4C430');
    renderer.render(calm, 1016, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(5);

    renderer.ingestSensoryEvents([confetti]);
    renderer.render(calm, 1032, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(0);
    renderer.setGraphicsProfile({ ...budget, particleCap: 20 });
    renderer.render(calm, 1048, 0, null);
    expect(renderer.getActiveSparkCount()).toBe(0);
    renderer.dispose();
  });

  it('clears and decays transient GPU shockwaves, chroma, and sparks across high -> medium -> high step transitions (#30.2)', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });

    const koSnap = makeSnapshot({
      tick: 10,
      events: [
        {
          k: 'ko_burst',
          x: 0,
          y: 0,
          vx: 0,
          vy: -120,
          radius: 22,
          color: '#FFE14D',
          role: 'minion',
          deathStyle: 'blast_cannon',
        },
      ],
    });
    renderer.render(koSnap, 1000, 1 / 60, 'p1');
    expect(renderer.getActiveShockwaveCount()).toBe(1);
    expect(renderer.getChromaStrength()).toBeGreaterThan(0.008);
    expect(renderer.getActiveSparkCount()).toBe(28);

    const mediumProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
      'medium',
    );
    const highProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' },
      'high',
    );

    renderer.setGraphicsProfile(mediumProfile);
    const calmSnap = makeSnapshot({ tick: 11, events: [] });
    for (let i = 0; i < 10; i++) {
      renderer.render(calmSnap, 1016 + i * 16, 1 / 60, 'p1');
    }

    // Stepping back up to 'high' on a calm frame must NOT replay stale KO shockwave/chroma/sparks
    renderer.setGraphicsProfile(highProfile);
    renderer.render(makeSnapshot({ tick: 12, events: [] }), 11000, 1 / 60, 'p1');
    expect(renderer.getActiveShockwaveCount()).toBe(0);
    expect(renderer.getChromaStrength()).toBe(0);
    expect(renderer.getActiveSparkCount()).toBe(0);
    renderer.dispose();
  });

  it('parses CSS colors and extracts snapshot lights directly via glSceneExtract (#29)', () => {
    const out = new Float32Array(3);
    parseCssColorInto('#f80', out);
    expect(out[0]).toBeCloseTo(1, 5);
    expect(out[1]).toBeCloseTo(0x88 / 255, 5);
    expect(out[2]).toBeCloseTo(0, 5);

    parseCssColorInto('#38BDF8', out);
    expect(out[0]).toBeCloseTo(0x38 / 255, 5);
    expect(out[1]).toBeCloseTo(0xbd / 255, 5);
    expect(out[2]).toBeCloseTo(0xf8 / 255, 5);

    parseCssColorInto('rgb(255, 128, 0)', out);
    expect(out[0]).toBeCloseTo(1, 5);
    expect(out[1]).toBeCloseTo(128 / 255, 5);
    expect(out[2]).toBeCloseTo(0, 5);

    parseCssColorInto('invalid', out, 0.2, 0.4, 0.6);
    expect(out[0]).toBeCloseTo(0.2, 5);
    expect(out[1]).toBeCloseTo(0.4, 5);
    expect(out[2]).toBeCloseTo(0.6, 5);

    const collected: Array<{ wx: number; wy: number; rad: number; inten: number }> = [];
    const collector: DynamicLightCollector = {
      hasLightCapacity: () => collected.length < 20,
      addLight(wx, wy, worldRad, _r, _g, _b, intensity) {
        collected.push({ wx, wy, rad: worldRad, inten: intensity });
      },
    };
    const transform: WorldToUvTransform = {
      originX: 640,
      originY: 360,
      scale: 1,
      cssWidth: 1280,
      cssHeight: 720,
    };
    const snap = makeSnapshot({
      players: [
        makePlayer({ id: 'p1', x: 10, y: 20, z: 15, ultimateActiveTicks: 10 }),
        makePlayer({ id: 'b1', x: 50, y: 30, z: -10, role: 'boss', bossEnraged: true }),
      ],
      arena: {
        ...makeSnapshot().arena,
        lavaY: 200,
        beltPlane: { groundY: 180, minZ: -90, maxZ: 90 },
        props: [
          {
            id: 'c1',
            kind: 'crystal',
            x: 0,
            y: 40,
            z: 8,
            vx: 0,
            vy: 0,
            w: 24,
            h: 32,
            hp: 10,
            maxHp: 10,
            state: 'intact',
            corrupted: true,
          },
        ],
      },
      entities: [
        {
          id: 'e1',
          ownerModId: 'core',
          kind: 'plasma_bolt',
          x: 70,
          y: 10,
          z: 5,
          vx: 0,
          vy: 0,
          radius: 16,
          solid: false,
          color: '#22D3EE',
          emoji: null,
          ttl: 1,
        },
      ],
      zones: [
        {
          id: 'z1',
          ownerModId: 'core',
          x: -40,
          y: 0,
          radius: 80,
          effect: 'speed',
          strength: 1,
          color: '#A855F7',
          ttl: 3,
          phase: 'telegraph',
        },
      ],
    });
    extractSnapshotLights(snap, transform, 1000, out, collector);
    // 2 players + 1 crystal + 1 plasma entity + 1 charging lamp.
    expect(collected).toHaveLength(5);
    // Player 2.5D z offset applied to wy
    expect(collected[0]?.wy).toBe(35);
    expect(collected[1]?.wy).toBe(20);
    // The speed beacon lights its floating lamp during charge.
    expect(collected[4]?.wy).toBeCloseTo(-27.2);
    expect(collected[4]?.inten).toBeCloseTo(0.26);
  });

  it('hashes and dispatches spark and post-process sensory events directly via glSensoryEvents (#29)', () => {
    const batchA: SensoryEvent[] = [
      { k: 'fx', preset: 'shockwave', x: 10, y: 20, color: '#FFE14D', count: 6 },
      { k: 'sfx', id: 'parry_clang', x: -5, y: 12 },
    ];
    const batchB: SensoryEvent[] = [
      { k: 'fx', preset: 'flame', x: 10, y: 20, color: '#F97316', count: 6 },
    ];
    expect(hashSensoryEvents(batchA)).toBe(hashSensoryEvents(batchA));
    expect(hashSensoryEvents(batchA)).not.toBe(0);
    expect(hashSensoryEvents(batchA)).not.toBe(hashSensoryEvents(batchB));

    const sparkCalls: Array<{ x: number; y: number; count: number }> = [];
    const postCalls: { shockwaves: number; punches: number[] } = { shockwaves: 0, punches: [] };
    const events: SensoryEvent[] = [
      ...batchA,
      {
        k: 'ko_burst',
        x: 50,
        y: -10,
        vx: 0,
        vy: -100,
        radius: 22,
        color: '#FF595E',
        role: 'hero',
        deathStyle: 'blast_cannon',
      },
      { k: 'fx', preset: 'star_burst', x: 0, y: 0, color: '#FFFFFF' },
      { k: 'sfx', id: 'bomb_explode', x: 30, y: 40 },
      { k: 'sfx', id: 'hit_heavy', x: 15, y: 15 },
      { k: 'sfx', id: 'ko_horn' },
    ];
    dispatchSparkSensoryEvents(events, {
      spawnSparks(wx, wy, count) {
        sparkCalls.push({ x: wx, y: wy, count });
      },
    });
    dispatchPostProcessSensoryEvents(events, {
      spawnShockwave() {
        postCalls.shockwaves += 1;
      },
      triggerChromaticPunch(strength) {
        postCalls.punches.push(strength);
      },
    });
    expect(sparkCalls).toHaveLength(6);
    expect(sparkCalls[2]?.count).toBe(28);
    expect(postCalls.shockwaves).toBe(4);
    expect(postCalls.punches.length).toBeGreaterThanOrEqual(6);
    expect(Math.max(...postCalls.punches)).toBeCloseTo(0.012, 5);
  });

  it('forwards setPacketLossPct, setCurrentFps, and setLocale through HybridWebGL2ArenaRenderer to the 2D scene HUD', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    const snap = makeSnapshot({ tick: 90, players: [makePlayer({ id: 'p1', x: 0, y: 0 })] });

    const telemetryProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, showFps: true, showPacketLoss: true },
      'high',
    );
    renderer.setGraphicsProfile(telemetryProfile);
    renderer.setLocale('en');
    renderer.setCurrentFps(59.8);
    renderer.setPacketLossPct(3.7);
    (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mockClear();

    renderer.render(snap, 6000, 1 / 60, 'p1');
    const enTexts = (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(enTexts).toContain('60 FPS · HIGH');
    expect(enTexts).toContain('LOSS 3.7%');

    // Out-of-range values clamp cleanly into [0, 100] and zh-CN localization forwards
    renderer.setLocale('zh-CN');
    renderer.setPacketLossPct(142);
    (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mockClear();
    renderer.render(snap, 6016, 1 / 60, 'p1');
    const clampedTexts = (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(clampedTexts).toContain('丢包 100.0%');

    // Clearing live packet loss (offline Local Solo) hides the loss segment cleanly; 0% live loss shows 0.0%
    renderer.setPacketLossPct(null);
    (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mockClear();
    renderer.render(snap, 6032, 1 / 60, 'p1');
    const nullLossTexts = (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(nullLossTexts.some((t) => t.includes('丢包') || t.includes('LOSS'))).toBe(false);

    renderer.setPacketLossPct(0);
    (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mockClear();
    renderer.render(snap, 6040, 1 / 60, 'p1');
    const zeroLossTexts = (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(zeroLossTexts).toContain('丢包 0.0%');

    renderer.setGraphicsProfile({ ...telemetryProfile, showPacketLoss: false });
    (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mockClear();
    renderer.render(snap, 6048, 1 / 60, 'p1');
    const hiddenTexts = (scene.ctx2d.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(hiddenTexts.some((t) => t.includes('丢包') || t.includes('LOSS'))).toBe(false);
    renderer.dispose();
  });

  it('releases all 3 Bloom FBOs on fast-blit downgrade, avoids re-leaking on resize/context-restore, and lazily rebuilds on high return', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    const snap = makeSnapshot({
      tick: 200,
      players: [makePlayer({ id: 'p1', ultimateActiveTicks: 20 })],
    });

    const initialFbos = target.glTracker.handles.filter((h) => h.kind === 'framebuffer');
    expect(initialFbos).toHaveLength(3);
    expect(initialFbos.every((h) => !h.deleted)).toBe(true);
    expect(renderer.hasPostProcessTargets()).toBe(true);

    // Downgrading high -> medium frees all 3 Bloom FBOs immediately
    const mediumProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' },
      'medium',
    );
    renderer.setGraphicsProfile(mediumProfile);
    expect(renderer.isFastBlitMode()).toBe(true);
    expect(renderer.hasPostProcessTargets()).toBe(false);
    expect(initialFbos.every((h) => h.deleted)).toBe(true);

    // Resizing while in medium must NOT allocate any new FBOs
    const fboCountAfterRelease = target.glTracker.handles.filter(
      (h) => h.kind === 'framebuffer',
    ).length;
    renderer.resize(1024, 600, 1);
    expect(renderer.hasPostProcessTargets()).toBe(false);
    expect(target.glTracker.handles.filter((h) => h.kind === 'framebuffer')).toHaveLength(
      fboCountAfterRelease,
    );

    // Context lost + restored while in medium must NOT re-allocate Bloom FBOs, yet fast-blit still renders
    target.dispatch('webglcontextlost');
    target.glTracker.setContextLost(true);
    target.glTracker.setContextLost(false);
    target.dispatch('webglcontextrestored');
    expect(renderer.isContextLost()).toBe(false);
    expect(renderer.hasPostProcessTargets()).toBe(false);
    expect(target.glTracker.handles.filter((h) => h.kind === 'framebuffer')).toHaveLength(
      fboCountAfterRelease,
    );

    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 7000, 1 / 60, 'p1');
    expect(target.glTracker.drawInstancedCalls).toHaveLength(0);
    expect(target.glTracker.drawArraysCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls[0]?.fbo).toBeNull();

    // Switching medium -> high lazily allocates 3 new Bloom FBOs via ensureTargets and resumes bloom pass
    const highProfile = resolveGraphicsProfile(
      { ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' },
      'high',
    );
    renderer.setGraphicsProfile(highProfile);
    expect(renderer.hasPostProcessTargets()).toBe(true);
    const restoredFbos = target.glTracker.handles
      .filter((h) => h.kind === 'framebuffer')
      .slice(fboCountAfterRelease);
    expect(restoredFbos).toHaveLength(3);
    expect(restoredFbos.every((h) => !h.deleted)).toBe(true);

    target.glTracker.resetPerFrameCounters();
    renderer.render(snap, 7016, 1 / 60, 'p1');
    expect(target.glTracker.drawInstancedCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls).toHaveLength(3);

    renderer.dispose();
    expect(restoredFbos.every((h) => h.deleted)).toBe(true);
  });

  it('falls back cleanly to fast-blit without leaking handles if ensureTargets FBO allocation fails on medium -> high', () => {
    const target = createSpecMockCanvas();
    const scene = createSpecMockCanvas();
    const renderer = new HybridWebGL2ArenaRenderer(target.canvas, { sceneCanvas: scene.canvas });
    const snap = makeSnapshot({
      tick: 210,
      players: [makePlayer({ id: 'p1', ultimateActiveTicks: 20 })],
    });

    renderer.setGraphicsProfile(
      resolveGraphicsProfile({ ...DEFAULT_GRAPHICS_SETTINGS, preset: 'medium' }, 'medium'),
    );
    expect(renderer.hasPostProcessTargets()).toBe(false);

    // Simulate GPU FBO allocation failure when switching back to 'high'
    const checkFboMock = target.glTracker.gl.checkFramebufferStatus as ReturnType<typeof vi.fn>;
    checkFboMock.mockReturnValue(0x8cd6);
    const handleCountBefore = target.glTracker.handles.length;

    expect(() =>
      renderer.setGraphicsProfile(
        resolveGraphicsProfile({ ...DEFAULT_GRAPHICS_SETTINGS, preset: 'high' }, 'high'),
      ),
    ).not.toThrow();
    expect(renderer.hasPostProcessTargets()).toBe(false);
    // Any partially allocated handles from the failed FBO build were deleted
    const failedHandles = target.glTracker.handles.slice(handleCountBefore);
    expect(failedHandles.length).toBeGreaterThan(0);
    expect(failedHandles.every((h) => h.deleted)).toBe(true);

    // Subsequent high-tier render falls back cleanly to single-pass fast-blit without retrying spam
    const handlesAfterFail = target.glTracker.handles.length;
    target.glTracker.resetPerFrameCounters();
    expect(() => renderer.render(snap, 8000, 1 / 60, 'p1')).not.toThrow();
    expect(target.glTracker.drawInstancedCalls).toHaveLength(0);
    expect(target.glTracker.drawArraysCalls).toHaveLength(1);
    expect(target.glTracker.drawArraysCalls[0]?.fbo).toBeNull();
    expect(target.glTracker.handles.length).toBe(handlesAfterFail);

    renderer.dispose();
  });
});
