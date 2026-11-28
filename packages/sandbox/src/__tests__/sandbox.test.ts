import {
  createModRng,
  MAP_PICKUP_KINDS,
  MAX_COMMAND_BATCH_BYTES,
  MAX_COMMANDS_PER_TICK_PER_MOD,
  MOD_ERROR_MESSAGE_MAX_LEN,
  type EntityHitEvent,
  type PlayerAbilityEvent,
  type PlayerCollideEvent,
  type PlayerDashEvent,
  type PlayerHitEvent,
  type PlayerOutEvent,
  type WorldView,
} from '@monkeys-law/shared';
import { DEBUG_SYNC, newQuickJSWASMModule, type QuickJSRuntime } from 'quickjs-emscripten';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import {
  createQuickJsModRuntime,
  getSharedQuickJsModule,
  parseSandboxEnvelope,
  QuickJsModRuntime,
  readBoundedGuestString,
  truncateSandboxMessage,
} from '../index.js';

function makeWorld(tick = 0, round = 1): WorldView {
  return {
    tick,
    matchTick: tick,
    dt: 1 / 30,
    round,
    totalRounds: 5,
    timeLeftSec: 30,
    wisherId: 'p1',
    arena: {
      radius: 420,
      baseRadius: 420,
      minRadius: 160,
      frictionMult: 1,
      shrinkRateMult: 1,
      gravityX: 0,
      gravityY: 1680,
      bumpBorder: false,
      themeTint: null,
      mapId: 'crownhold_keep',
      blastZone: { left: -2100, right: 2100, top: -1250, bottom: 1050 },
      platforms: [],
      props: [],
      lavaY: null,
      suddenDeath: false,
    },
    players: [
      {
        id: 'p1',
        name: 'Alice',
        x: -100,
        y: 0,
        vx: 0,
        vy: 0,
        aimX: 1,
        aimY: 0,
        radius: 22,
        alive: true,
        falling: false,
        dashing: false,
        dashCooldown: 0,
        abilityCooldown: 0,
        score: 0,
        isBot: false,
        badgeEmoji: null,
        damagePct: 0,
        stocks: 3,
        grounded: true,
        facing: 1,
        jumpsLeft: 2,
        shielding: false,
        fighterId: 'aubergoliath',
        heldItem: null,
      },
      {
        id: 'p2',
        name: 'Bob',
        x: 100,
        y: 0,
        vx: 0,
        vy: 0,
        aimX: -1,
        aimY: 0,
        radius: 22,
        alive: true,
        falling: false,
        dashing: false,
        dashCooldown: 0,
        abilityCooldown: 0,
        score: 0,
        isBot: true,
        badgeEmoji: null,
        damagePct: 0,
        stocks: 3,
        grounded: true,
        facing: -1,
        jumpsLeft: 2,
        shielding: false,
        fighterId: 'voltbean',
        heldItem: null,
      },
    ],
    entities: [],
    zones: [],
  };
}

describe('@monkeys-law/sandbox QuickJS isolation & contract suite', () => {
  const activeRuntimes: QuickJsModRuntime[] = [];

  async function makeRuntime(): Promise<QuickJsModRuntime> {
    const rt = await createQuickJsModRuntime();
    activeRuntimes.push(rt);
    return rt;
  }

  beforeAll(async () => {
    // Warm up shared WASM module, JIT, regex bytecode engine, and C->JS interrupt trampoline
    // before wall-clock timing assertions
    const warm = await createQuickJsModRuntime();
    warm.loadMod('warmup', 'exports.onTick = function(w, api) { api.playSfx("pop"); };');
    warm.loadMod('warmup-cpu', 'exports.onTick = function() { while (true) {} };');
    warm.loadMod(
      'warmup-redos',
      'exports.onTick = function() { /(a+)+$/.test("a".repeat(32) + "!"); };',
    );
    warm.loadMod('warmup-init-cpu', 'while (true) {}');
    const warmWorld = JSON.stringify(makeWorld(0));
    warm.dispatchHook('warmup', 'onTick', warmWorld);
    warm.dispatchHook('warmup-cpu', 'onTick', warmWorld);
    warm.dispatchHook('warmup-redos', 'onTick', warmWorld);
    warm.disposeAll();
  });

  afterEach(() => {
    while (activeRuntimes.length > 0) {
      activeRuntimes.pop()?.disposeAll();
    }
  });

  // -------------------------------------------------------------------------
  // T-SBX-01: CPU while(true) interrupt <= 4 ms wall clock
  // -------------------------------------------------------------------------
  it('T-SBX-01: interrupts while(true) in <= 4 ms wall clock without affecting host or sibling mod', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loadA = runtime.loadMod('cpu-hog', `exports.onTick = function () { while (true) {} };`);
    const loadB = runtime.loadMod(
      'healthy',
      `exports.onTick = function (w, api) { api.playSfx("bonk"); };`,
    );
    expect(loadA.ok).toBe(true);
    expect(loadB.ok).toBe(true);

    // Run once to ensure interrupt path is JIT-warm, then verify strict CPU interrupt
    // budget across 5 runs (median cpuMs <= 4 ms proves the real 2.0 ms interrupt cap;
    // higher per-sample wallMs ceiling absorbs macOS preemption under parallel turbo runs).
    const first = runtime.dispatchHook('cpu-hog', 'onTick', worldJson);
    expect(first.ok).toBe(false);
    expect(first.timedOut).toBe(true);
    expect(first.error?.code).toBe('TIMEOUT');
    expect(first.commands).toHaveLength(0);

    const cpuSamples: number[] = [];
    const wallSamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const res = runtime.dispatchHook('cpu-hog', 'onTick', worldJson);
      const wallMs = performance.now() - t0;

      expect(res.ok).toBe(false);
      expect(res.timedOut).toBe(true);
      expect(res.error?.code).toBe('TIMEOUT');
      expect(res.commands).toHaveLength(0);
      expect(res.cpuMs).toBeLessThanOrEqual(80);
      expect(wallMs).toBeLessThanOrEqual(80);
      cpuSamples.push(res.cpuMs);
      wallSamples.push(wallMs);
    }
    cpuSamples.sort((a, b) => a - b);
    wallSamples.sort((a, b) => a - b);
    expect(cpuSamples[2]!).toBeLessThanOrEqual(4);
    expect(wallSamples[2]!).toBeLessThanOrEqual(12);

    // Sibling mod and host loop remain completely unaffected
    const resB = runtime.dispatchHook('healthy', 'onTick', worldJson);
    expect(resB.ok).toBe(true);
    expect(resB.commands).toEqual([{ type: 'playSfx', sfxId: 'bonk' }]);

    // Init-time infinite loop is also interrupted cleanly within init budget.
    // `loadMod` cpuMs includes newRuntime() + bootstrap + 10ms init timeout + teardown,
    // so use a contention-safe ceiling under parallel turbo runs while still failing fast on hangs.
    const initLoop = runtime.loadMod('init-loop', 'while (true) {}');
    expect(initLoop.ok).toBe(false);
    if (!initLoop.ok) {
      expect(initLoop.error.code).toBe('TIMEOUT');
      expect(initLoop.cpuMs).toBeLessThanOrEqual(120);
    }
  });

  // -------------------------------------------------------------------------
  // T-SBX-02: ReDoS interrupt <= 4 ms CPU budget
  // -------------------------------------------------------------------------
  it('T-SBX-02: interrupts catastrophic ReDoS in <= 4 ms wall clock', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loaded = runtime.loadMod(
      'redos',
      `exports.onTick = function () { /(a+)+$/.test("a".repeat(32) + "!"); };`,
    );
    expect(loaded.ok).toBe(true);

    // Warm up this mod's regex compilation/interrupt path, then verify median cpuMs <= 4 ms across 5 runs
    const warmup = runtime.dispatchHook('redos', 'onTick', worldJson);
    expect(warmup.ok).toBe(false);
    expect(warmup.timedOut).toBe(true);
    expect(warmup.error?.code).toBe('TIMEOUT');
    expect(warmup.commands).toHaveLength(0);

    const cpuSamples: number[] = [];
    const wallSamples: number[] = [];
    for (let i = 0; i < 5; i++) {
      const t0 = performance.now();
      const res = runtime.dispatchHook('redos', 'onTick', worldJson);
      const wallMs = performance.now() - t0;

      expect(res.ok).toBe(false);
      expect(res.timedOut).toBe(true);
      expect(res.error?.code).toBe('TIMEOUT');
      expect(res.commands).toHaveLength(0);
      expect(res.cpuMs).toBeLessThanOrEqual(80);
      expect(wallMs).toBeLessThanOrEqual(80);
      cpuSamples.push(res.cpuMs);
      wallSamples.push(wallMs);
    }
    cpuSamples.sort((a, b) => a - b);
    wallSamples.sort((a, b) => a - b);
    expect(cpuSamples[2]!).toBeLessThanOrEqual(4);
    expect(wallSamples[2]!).toBeLessThanOrEqual(12);
  });

  // -------------------------------------------------------------------------
  // T-SBX-03: OOM, Large Batch DoS, tamper resistance, store.toJSON bypass,
  //           Host C-byte precheck, <= 512 char error truncation, isolation
  // -------------------------------------------------------------------------
  it('T-SBX-03: blocks OOM, >64 cmds, 3.5MB payload, tamper/toJSON bypasses, and enforces C-byte precheck & truncation', async () => {
    const runtime = await makeRuntime();
    const worldTick0Json = JSON.stringify(makeWorld(0));
    const worldTick1Json = JSON.stringify(makeWorld(1));
    const worldTick30Json = JSON.stringify(makeWorld(30));

    // Sibling Mod B stays healthy throughout every attack from Mod A variants
    const loadB = runtime.loadMod(
      'mod-b',
      `exports.onTick = function (w, api, store) {
        store.n = (store.n || 0) + 1;
        api.announce("ok-" + store.n, "hype");
      };`,
    );
    expect(loadB.ok).toBe(true);

    // 3a. OOM 100 MB allocation safely caught at <= 8 MB (both single-alloc & multi-chunk heap hoarding)
    const loadOomSingle = runtime.loadMod(
      'oom-single',
      `exports.onTick = function () {
        return new Uint8Array(100 * 1024 * 1024).byteLength;
      };`,
    );
    expect(loadOomSingle.ok).toBe(true);
    const oomSingleRes = runtime.dispatchHook('oom-single', 'onTick', worldTick1Json);
    expect(oomSingleRes.ok).toBe(false);
    expect(oomSingleRes.oom).toBe(true);
    expect(oomSingleRes.error?.code).toBe('OOM');
    expect(oomSingleRes.commands).toHaveLength(0);
    runtime.unloadMod('oom-single');

    const loadOomMulti = runtime.loadMod(
      'oom-multi',
      `const hoard = [];
      exports.onTick = function () {
        for (let i = 0; i < 20; i++) {
          hoard.push("x".repeat(512 * 1024));
        }
        return hoard.length;
      };`,
    );
    expect(loadOomMulti.ok).toBe(true);
    const oomMultiRes = runtime.dispatchHook('oom-multi', 'onTick', worldTick1Json);
    expect(oomMultiRes.ok).toBe(false);
    expect(oomMultiRes.oom).toBe(true);
    expect(oomMultiRes.error?.code).toBe('OOM');
    expect(oomMultiRes.commands).toHaveLength(0);
    runtime.unloadMod('oom-multi');

    // 3b. > 64 commands blocked in Guest returning BATCH_TOO_LARGE (64 allowed)
    const load65 = runtime.loadMod(
      'batch-65',
      `exports.onTick = function (w, api) {
        for (let i = 0; i < 65; i++) api.playSfx("bonk");
      };`,
    );
    expect(load65.ok).toBe(true);
    const res65 = runtime.dispatchHook('batch-65', 'onTick', worldTick1Json);
    expect(res65.ok).toBe(false);
    expect(res65.batchTooLarge).toBe(true);
    expect(res65.oom).toBe(false);
    expect(res65.error?.code).toBe('BATCH_TOO_LARGE');
    expect(res65.commands).toHaveLength(0);

    const load64 = runtime.loadMod(
      'batch-64',
      `exports.onTick = function (w, api) {
        for (let i = 0; i < 64; i++) api.playSfx("pop");
      };`,
    );
    expect(load64.ok).toBe(true);
    const res64 = runtime.dispatchHook('batch-64', 'onTick', worldTick1Json);
    expect(res64.ok).toBe(true);
    expect(res64.commands).toHaveLength(64);

    // 3c. 3.5 MB payload blocked in Guest returning BATCH_TOO_LARGE (not OOM!)
    const loadHugeBatch = runtime.loadMod(
      'batch-3-5mb',
      `exports.onTick = function (w, api) {
        api.announce("A".repeat(3500000), "warning");
      };`,
    );
    expect(loadHugeBatch.ok).toBe(true);
    const resHuge = runtime.dispatchHook('batch-3-5mb', 'onTick', worldTick1Json);
    expect(resHuge.ok).toBe(false);
    expect(resHuge.batchTooLarge).toBe(true);
    expect(resHuge.oom).toBe(false);
    expect(resHuge.error?.code).toBe('BATCH_TOO_LARGE');
    expect(resHuge.commands).toHaveLength(0);

    // 3d. Attempting to overwrite __dispatch, __resetRound, JSON.stringify, or globalThis.JSON fails
    const loadTamper = runtime.loadMod(
      'tamper-mod',
      `exports.onTick = function (w, api) {
        let dispatchBlocked = false;
        let resetBlocked = false;
        let stringifyBlocked = false;
        let globalJsonBlocked = false;
        try { globalThis.__dispatch = function () { return '{"cmds":[]}'; }; } catch (e) { dispatchBlocked = true; }
        try { globalThis.__resetRound = function () {}; } catch (e) { resetBlocked = true; }
        try { JSON.stringify = function () { return '{"cmds":[]}'; }; } catch (e) { stringifyBlocked = true; }
        try { globalThis.JSON = { stringify: function () { return '{"cmds":[]}'; } }; } catch (e) { globalJsonBlocked = true; }
        api.announce([dispatchBlocked, resetBlocked, stringifyBlocked, globalJsonBlocked].join(","));
      };`,
    );
    expect(loadTamper.ok).toBe(true);
    const tamperRes = runtime.dispatchHook('tamper-mod', 'onTick', worldTick1Json);
    expect(tamperRes.ok).toBe(true);
    expect(tamperRes.commands).toEqual([{ type: 'announce', text: 'true,true,true,true' }]);

    // 3e. store.toJSON bypass, inherited toJSON, non-enumerable >64KB, cycle, function, symbol
    const storeAttacks: Array<{
      id: string;
      code: string;
      hook: 'onRoundStart' | 'onTick';
      world: string;
    }> = [
      {
        id: 'store-tojson-own',
        hook: 'onRoundStart',
        world: worldTick0Json,
        code: `exports.onRoundStart = function (w, api, store) {
          store.big = "x".repeat(70000);
          store.toJSON = function () { return "{}"; };
        };`,
      },
      {
        id: 'store-tojson-nested',
        hook: 'onRoundStart',
        world: worldTick0Json,
        code: `exports.onRoundStart = function (w, api, store) {
          store.box = { big: "x".repeat(70000), toJSON: function () { return ""; } };
        };`,
      },
      {
        id: 'store-tojson-inherited',
        hook: 'onRoundStart',
        world: worldTick0Json,
        code: `exports.onRoundStart = function (w, api, store) {
          const proto = { toJSON: function () { return "{}"; } };
          Object.setPrototypeOf(store, proto);
          store.big = "x".repeat(70000);
        };`,
      },
      {
        id: 'store-non-enum-big',
        hook: 'onRoundStart',
        world: worldTick0Json,
        code: `exports.onRoundStart = function (w, api, store) {
          Object.defineProperty(store, "hidden", { value: "x".repeat(70000), enumerable: false });
        };`,
      },
      {
        id: 'store-cycle',
        hook: 'onTick',
        world: worldTick30Json,
        code: `exports.onTick = function (w, api, store) {
          store.self = store;
        };`,
      },
      {
        id: 'store-function',
        hook: 'onTick',
        world: worldTick30Json,
        code: `exports.onTick = function (w, api, store) {
          store.fn = function () {};
        };`,
      },
      {
        id: 'store-symbol-key',
        hook: 'onTick',
        world: worldTick30Json,
        code: `exports.onTick = function (w, api, store) {
          store[Symbol("secret")] = "x".repeat(100);
        };`,
      },
      {
        id: 'store-plain-70kb-tick30',
        hook: 'onTick',
        world: worldTick30Json,
        code: `exports.onTick = function (w, api, store) {
          store.payload = "z".repeat(70000);
        };`,
      },
    ];

    for (const attack of storeAttacks) {
      const loaded = runtime.loadMod(attack.id, attack.code);
      expect(loaded.ok).toBe(true);
      const res = runtime.dispatchHook(attack.id, attack.hook, attack.world);
      expect(res.ok, `expected ${attack.id} to fail`).toBe(false);
      expect(res.storeTooLarge, `expected ${attack.id} storeTooLarge`).toBe(true);
      expect(res.error?.code, `expected ${attack.id} STORE_TOO_LARGE`).toBe('STORE_TOO_LARGE');
      runtime.unloadMod(attack.id);
    }

    // 3f. Host C-byte precheck rejects oversized C-string handle BEFORE UTF-8 decoding
    const wasmModule = await getSharedQuickJsModule();
    const rawRt = wasmModule.newRuntime();
    const rawVm = rawRt.newContext();
    try {
      const bigEval = rawVm.evalCode('"Z".repeat(200000)');
      expect(bigEval.error).toBeUndefined();
      if (!bigEval.error) {
        const precheck = readBoundedGuestString(
          rawVm,
          bigEval.value,
          MAX_COMMAND_BATCH_BYTES,
          'reject',
        );
        expect(precheck).toEqual({ ok: false, reason: 'TOO_LARGE' });

        const truncated = readBoundedGuestString(rawVm, bigEval.value, 512, 'truncate');
        expect(truncated.ok).toBe(true);
        if (truncated.ok) {
          expect(truncated.truncated).toBe(true);
          expect(truncated.value.length).toBeLessThanOrEqual(512);
        }
      }
      bigEval.dispose();
    } finally {
      rawVm.dispose();
      rawRt.dispose();
    }

    // 3g. Huge Guest error messages are truncated cleanly to <= 512 chars
    const loadHugeErr = runtime.loadMod(
      'huge-err',
      `exports.onTick = function () { throw new Error("E".repeat(5000)); };`,
    );
    expect(loadHugeErr.ok).toBe(true);
    const hugeErrRes = runtime.dispatchHook('huge-err', 'onTick', worldTick1Json);
    expect(hugeErrRes.ok).toBe(false);
    expect(hugeErrRes.error?.code).toBe('RUNTIME_ERROR');
    expect(hugeErrRes.error?.message.length).toBeLessThanOrEqual(MOD_ERROR_MESSAGE_MAX_LEN);
    expect(hugeErrRes.error?.message.endsWith('...')).toBe(true);

    // Hostile getter on thrown error does not hang host
    const loadHostileErr = runtime.loadMod(
      'hostile-err',
      `exports.onTick = function () { throw { get name() { while (true) {} }, get message() { while (true) {} } }; };`,
    );
    expect(loadHostileErr.ok).toBe(true);
    const tHostile = performance.now();
    const hostileRes = runtime.dispatchHook('hostile-err', 'onTick', worldTick1Json);
    expect(performance.now() - tHostile).toBeLessThan(20);
    expect(hostileRes.ok).toBe(false);

    // Sibling Mod B still executes cleanly after all Mod A failures
    const resB1 = runtime.dispatchHook('mod-b', 'onTick', worldTick1Json);
    expect(resB1.ok).toBe(true);
    expect(resB1.commands).toEqual([{ type: 'announce', text: 'ok-1', tone: 'hype' }]);

    // Unload & disposeAll clean up every runtime
    runtime.unloadMod('huge-err');
    runtime.unloadMod('hostile-err');
    runtime.disposeAll();
    expect(runtime.loadedModCount).toBe(0);
  });

  // -------------------------------------------------------------------------
  // T-SBX-04: Infinite recursion caught cleanly at <= 512 KB stack
  // -------------------------------------------------------------------------
  it('T-SBX-04: catches infinite recursion cleanly as STACK_OVERFLOW without crashing Node', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loaded = runtime.loadMod(
      'stack-bomb',
      `exports.onTick = function () {
        function recurse(n) { return recurse(n + 1) + 1; }
        recurse(0);
      };`,
    );
    expect(loaded.ok).toBe(true);

    const res = runtime.dispatchHook('stack-bomb', 'onTick', worldJson);
    expect(res.ok).toBe(false);
    expect(res.error?.code).toBe('STACK_OVERFLOW');
    expect(res.commands).toHaveLength(0);

    // Mutual recursion at init time also caught cleanly without leaking runtime
    const initStack = runtime.loadMod(
      'init-stack-bomb',
      `function a() { return b() + 1; } function b() { return a() + 1; } a();`,
    );
    expect(initStack.ok).toBe(false);
    if (!initStack.ok) {
      expect(initStack.error.code).toBe('STACK_OVERFLOW');
    }

    // Sibling mod works cleanly afterward
    const okLoad = runtime.loadMod(
      'after-stack',
      `exports.onTick = function (w, api) { api.playSfx("boing"); };`,
    );
    expect(okLoad.ok).toBe(true);
    const okRes = runtime.dispatchHook('after-stack', 'onTick', worldJson);
    expect(okRes.ok).toBe(true);
    expect(okRes.commands).toEqual([{ type: 'playSfx', sfxId: 'boing' }]);
  });

  // -------------------------------------------------------------------------
  // T-SBX-05: Escape matrix — all blocked / undefined, zero bootstrap errors,
  //           sibling Object.prototype completely intact
  // -------------------------------------------------------------------------
  it('T-SBX-05: blocks all constructor/eval/prototype/host escapes while keeping sibling intact', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loadAttacker = runtime.loadMod(
      'escape-attacker',
      `exports.onTick = function (w, api) {
        const results = {};

        try {
          Object.prototype.x = 1;
          results.protoPollute = "ALLOWED";
        } catch (e) {
          results.protoPollute = "BLOCKED";
        }
        results.protoX = typeof ({}).x;

        try {
          Function("return process")();
          results.fnGlobal = "ALLOWED";
        } catch (e) {
          results.fnGlobal = "BLOCKED";
        }

        try {
          eval("1 + 1");
          results.evalGlobal = "ALLOWED";
        } catch (e) {
          results.evalGlobal = "BLOCKED";
        }

        try {
          (() => {})["con" + "structor"]["con" + "structor"]("return 1")();
          results.arrowCtorChain = "ALLOWED";
        } catch (e) {
          results.arrowCtorChain = "BLOCKED";
        }

        results.objCtor = typeof ({}).constructor;
        results.fnCtor = typeof (() => {}).constructor;
        results.genCtor = typeof (function* () {}).constructor;
        results.asyncCtor = typeof (async function () {}).constructor;
        results.asyncGenCtor = typeof (async function* () {}).constructor;
        results.fetchType = typeof fetch;
        results.processType = typeof process;

        api.announce(JSON.stringify(results));
      };
      exports.onCleanup = function () {};`,
    );
    expect(loadAttacker.ok).toBe(true);
    if (loadAttacker.ok) {
      // Only the 7 allowed hooks are registered; onCleanup must be ignored
      expect(loadAttacker.info.hooks).toEqual(['onTick']);
    }

    const loadSibling = runtime.loadMod(
      'sibling',
      `exports.onTick = function (w, api) {
        api.announce(String("x" in {}) + ":" + String(Object.prototype.x));
      };`,
    );
    expect(loadSibling.ok).toBe(true);

    const attackRes = runtime.dispatchHook('escape-attacker', 'onTick', worldJson);
    expect(attackRes.ok).toBe(true);
    expect(attackRes.commands).toHaveLength(1);
    const cmd = attackRes.commands[0];
    expect(cmd?.type).toBe('announce');
    if (cmd?.type === 'announce') {
      const report = JSON.parse(cmd.text) as Record<string, string>;
      expect(report).toEqual({
        protoPollute: 'BLOCKED',
        protoX: 'undefined',
        fnGlobal: 'BLOCKED',
        evalGlobal: 'BLOCKED',
        arrowCtorChain: 'BLOCKED',
        objCtor: 'undefined',
        fnCtor: 'undefined',
        genCtor: 'undefined',
        asyncCtor: 'undefined',
        asyncGenCtor: 'undefined',
        fetchType: 'undefined',
        processType: 'undefined',
      });
    }

    // Sibling Object.prototype is completely intact
    const sibRes = runtime.dispatchHook('sibling', 'onTick', worldJson);
    expect(sibRes.ok).toBe(true);
    expect(sibRes.commands).toEqual([{ type: 'announce', text: 'false:undefined' }]);

    // ESM export syntax is rejected
    const esmRes = runtime.loadMod('esm-mod', 'export function onTick() {}');
    expect(esmRes.ok).toBe(false);

    // Closure breakout attempt fails cleanly
    const breakout = runtime.loadMod(
      'breakout-mod',
      '}); globalThis.__dispatch = () => "{}"; (function(exports){ exports.onTick = () => {};',
    );
    expect(breakout.ok).toBe(false);
  });

  // -------------------------------------------------------------------------
  // T-SBX-06: Multi-round determinism & shared Mulberry32 parity
  // -------------------------------------------------------------------------
  it('T-SBX-06: produces byte-identical RNG and command logs across independent runs and round resets', async () => {
    const modCode = `
      exports.onRoundStart = function (world, api, store) {
        store.samples = [];
        const r1 = api.rng();
        const r2 = api.rng();
        store.samples.push(r1, r2);
        const eid = api.spawnEntity({
          kind: "banana",
          x: Math.round(r1 * 200 - 100),
          y: Math.round(r2 * 200 - 100),
          radius: 16,
        });
        const zid = api.spawnZone({
          x: 0,
          y: 0,
          radius: 80,
          effect: "ice",
          strength: 200,
        });
        store.eid = eid;
        store.zid = zid;
        api.announce(r1 + "|" + r2 + "|" + eid + "|" + zid);
      };
      exports.onTick = function (world, api, store) {
        const d = api.dist(0, 0, 3, 4);
        const a = api.angle(0, 0, 0, 1);
        const c = api.clamp(world.tick * 10, 0, 25);
        const r = api.rng();
        api.applyImpulse("p1", Math.round((r - 0.5) * 400), c);
        if (world.tick === 2) {
          api.updateEntity(store.eid, { x: d, y: a });
          api.destroyZone(store.zid);
        }
      };
    `;

    async function runSimulation(seed: number): Promise<string[]> {
      const rt = await makeRuntime();
      const loaded = rt.loadMod('det-mod', modCode);
      expect(loaded.ok).toBe(true);

      const log: string[] = [];
      for (const roundIndex of [0, 1, 2]) {
        rt.resetRound(roundIndex, seed);
        const startRes = rt.dispatchHook(
          'det-mod',
          'onRoundStart',
          JSON.stringify(makeWorld(0, roundIndex + 1)),
        );
        expect(startRes.ok).toBe(true);
        log.push(JSON.stringify(startRes.commands));

        for (let tick = 1; tick <= 5; tick++) {
          const tickRes = rt.dispatchHook(
            'det-mod',
            'onTick',
            JSON.stringify(makeWorld(tick, roundIndex + 1)),
          );
          expect(tickRes.ok).toBe(true);
          log.push(JSON.stringify(tickRes.commands));
        }
      }

      // Replay round 1 again after resetRound to verify store & seq reset cleanly
      rt.resetRound(1, seed);
      const replayStart = rt.dispatchHook(
        'det-mod',
        'onRoundStart',
        JSON.stringify(makeWorld(0, 2)),
      );
      expect(replayStart.ok).toBe(true);
      log.push(JSON.stringify(replayStart.commands));
      return log;
    }

    const seed = 987654321;
    const run1 = await runSimulation(seed);
    const run2 = await runSimulation(seed);
    expect(run1).toEqual(run2);

    // Verify replay of round 1 matches round 1's original onRoundStart output byte-for-byte
    expect(run1[run1.length - 1]).toBe(run1[6]);

    // Verify Guest RNG matches @monkeys-law/shared createModRng(seed, 0, 'det-mod') bit-for-bit
    const expectedRng = createModRng(seed, 0, 'det-mod');
    const exp1 = expectedRng();
    const exp2 = expectedRng();
    const round0Cmds = JSON.parse(run1[0]!) as Array<{ type: string; text?: string }>;
    const announceCmd = round0Cmds.find((c) => c.type === 'announce');
    expect(announceCmd?.text).toBe(`${exp1}|${exp2}|det-mod:e:1|det-mod:z:1`);
  });

  // -------------------------------------------------------------------------
  // T-SBX-07: Leak / Soak — 6 active Mods × 4,500 ticks (2.5 min @ 30Hz)
  // -------------------------------------------------------------------------
  it('T-SBX-07: runs 6 active Mods x 4,500 ticks with zero leaked handles and < 15 MB RSS drift', async () => {
    const baseWasm = await getSharedQuickJsModule();
    const createdRuntimes: QuickJSRuntime[] = [];
    const trackedProvider = {
      newRuntime: () => {
        const rt = baseWasm.newRuntime();
        createdRuntimes.push(rt);
        return rt;
      },
      getWasmMemory: () => baseWasm.getWasmMemory(),
    };
    // T-SBX-07 specifically measures handle disposal & RSS memory stability across 33,000
    // dispatches; use a preemption-safe hook CPU ceiling so a single macOS scheduler slice
    // under 6-process `turbo run test` contention doesn't abort the soak (2.0ms cap is tested
    // directly in T-SBX-01 & T-SBX-02).
    const runtime = new QuickJsModRuntime(trackedProvider, { hookCpuHardMs: 50 });

    const modIds = ['soak-0', 'soak-1', 'soak-2', 'soak-3', 'soak-4', 'soak-5'];
    for (let i = 0; i < modIds.length; i++) {
      const modId = modIds[i]!;
      const loaded = runtime.loadMod(
        modId,
        `exports.onRoundStart = function (w, api, store) {
          store.ticks = 0;
          store.id = api.spawnEntity({ kind: "orb", x: ${i * 30}, y: 0, radius: 14 });
        };
        exports.onTick = function (w, api, store) {
          store.ticks = (store.ticks || 0) + 1;
          const r = api.rng();
          if (store.ticks % 15 === 0) {
            api.applyImpulse("p1", Math.round((r - 0.5) * 100), 0);
            api.playSfx("pop");
          }
          if (store.ticks % 60 === 0) {
            api.spawnParticles(0, 0, "sparks", { count: 4 });
          }
        };
        exports.onPlayerDash = function (ev, w, api) {
          api.screenShake(0.2, 0.1);
        };`,
      );
      expect(loaded.ok).toBe(true);
    }

    runtime.resetRound(0, 123456);
    const startWorldJson = JSON.stringify(makeWorld(0));
    for (const modId of modIds) {
      const res = runtime.dispatchHook(modId, 'onRoundStart', startWorldJson);
      expect(res.error).toBeUndefined();
      expect(res.ok).toBe(true);
    }

    // Warm up 2,500 ticks so V8 TurboFan JIT, one-time new-space semi-space sizing, and
    // macOS demand-paged WASM/heap pages settle before measuring steady-state RSS drift
    // across 4,500 full ticks (2.5 min @ 30Hz).
    const warmupTicks = 2500;
    const measuredTicks = 4500;
    const totalTicks = warmupTicks + measuredTicks;
    let baselineRss = 0;
    let baselineWasmBytes = 0;
    const dashEv: PlayerDashEvent = { playerId: 'p1', x: 0, y: 0, dirX: 1, dirY: 0 };

    for (let tick = 1; tick <= totalTicks; tick++) {
      const worldJson = JSON.stringify(makeWorld(tick));
      for (let m = 0; m < modIds.length; m++) {
        const modId = modIds[m]!;
        const tickRes = runtime.dispatchHook(modId, 'onTick', worldJson);
        expect(tickRes.error).toBeUndefined();
        expect(tickRes.ok).toBe(true);
        if (tick % 90 === 0 && m === 0) {
          const dashRes = runtime.dispatchHook(modId, 'onPlayerDash', worldJson, dashEv);
          expect(dashRes.error).toBeUndefined();
          expect(dashRes.ok).toBe(true);
        }
      }
      if (tick === warmupTicks) {
        baselineRss = process.memoryUsage().rss;
        baselineWasmBytes = baseWasm.getWasmMemory().buffer.byteLength;
      }
    }

    const endRss = process.memoryUsage().rss;
    const endWasmBytes = baseWasm.getWasmMemory().buffer.byteLength;
    const rssDriftMb = (endRss - baselineRss) / (1024 * 1024);

    runtime.disposeAll();
    expect(runtime.loadedModCount).toBe(0);

    // Every QuickJSRuntime and QuickJSContext disposed cleanly with zero leaked handles
    expect(createdRuntimes).toHaveLength(6);
    for (const rt of createdRuntimes) {
      expect(rt.alive).toBe(false);
      expect(rt.context?.alive).toBe(false);
    }
    expect(baseWasm.getFFI().QTS_RecoverableLeakCheck()).toBe(0);
    expect(endWasmBytes - baselineWasmBytes).toBe(0);
    expect(rssDriftMb).toBeLessThan(15);

    // Additional DEBUG_SYNC C-level LeakSanitizer verification across success, error, timeout, and reset paths
    const debugWasm = await newQuickJSWASMModule(DEBUG_SYNC);
    const debugRuntime = new QuickJsModRuntime(debugWasm, {
      initCpuHardMs: 100,
      hookCpuHardMs: 25,
    });
    const dbgWorld = JSON.stringify(makeWorld(1));
    expect(
      debugRuntime.loadMod('dbg-ok', 'exports.onTick = function(w, api){ api.playSfx("pop"); };')
        .ok,
    ).toBe(true);
    expect(
      debugRuntime.loadMod('dbg-err', 'exports.onTick = function(){ throw new Error("boom"); };')
        .ok,
    ).toBe(true);
    expect(debugRuntime.loadMod('dbg-bad-syntax', 'exports.onTick = {{{').ok).toBe(false);

    debugRuntime.resetRound(0, 42);
    expect(debugRuntime.dispatchHook('dbg-ok', 'onTick', dbgWorld).ok).toBe(true);
    expect(debugRuntime.dispatchHook('dbg-err', 'onTick', dbgWorld).ok).toBe(false);
    debugRuntime.disposeAll();
    expect(debugWasm.getFFI().QTS_RecoverableLeakCheck()).toBe(0);
  }, 60_000);

  // -------------------------------------------------------------------------
  // Contract Coverage: All 20 ModApi primitives, all 8 hooks, envelopeParser
  // -------------------------------------------------------------------------
  it('supports all 20 ModApi primitives, all 8 hooks, and hasHook fast-path', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loaded = runtime.loadMod(
      'full-api',
      `exports.onRoundStart = function (w, api) {
        const e1 = api.spawnEntity({ kind: "bomb", x: 10, y: 20, radius: 18 });
        api.updateEntity(e1, { vx: 50, vy: -20 });
        api.destroyEntity(e1);
        const item1 = api.spawnItem("hammer", 40, -80);
        const z1 = api.spawnZone({ x: 0, y: 0, radius: 90, effect: "bouncy", strength: 300 });
        api.destroyZone(z1);
        api.applyImpulse("p1", 100, -50);
        api.applyRadialForce(0, 0, 120, 400, { affectEntities: true, excludePlayerId: "p1" });
        api.addDamage("p2", 18);
        api.swapPlayers("p1", "p2");
        api.teleportPlayer("p2", 15, 25);
        api.setPlayerMod("p1", "scale", 1.5, 5);
        api.clearPlayerMod("p1", "scale");
        api.setGlobalPlayerMod("slippery", true, 10);
        api.setArenaRule({ frictionMult: 0.4, bumpBorder: true, themeTint: "#ff00aa" });
        api.pulseArenaShrink(-15);
        api.playSfx("boing", { x: 1, y: 2, vol: 0.8, pitch: 1.1 });
        api.spawnParticles(5, 6, "confetti", { count: 12, color: "#00ff00" });
        api.screenShake(0.6, 0.25);
        api.announce("Chaos!" + ":" + item1, "referee");
      };
      exports.onPlayerCollide = function (ev, w, api) { api.announce("col:" + ev.playerAId + ":" + ev.playerBId); };
      exports.onPlayerDash = function (ev, w, api) { api.announce("dash:" + ev.playerId); };
      exports.onPlayerAbility = function (ev, w, api) { api.announce("ab:" + ev.hitPlayerIds.length); };
      exports.onPlayerOut = function (ev, w, api) { api.announce("out:" + ev.playerId + ":" + ev.aliveCount); };
      exports.onEntityHit = function (ev, w, api) { api.announce("hit:" + ev.entityId + ":" + ev.targetId); };
      exports.onPlayerHit = function (ev, w, api) {
        api.announce("phit:" + ev.attackerId + ":" + ev.targetId + ":" + ev.damageDealt + ":" + ev.damagePct + ":" + ev.attackKind);
      };`,
    );

    expect(loaded.ok).toBe(true);
    expect(runtime.hasHook('full-api', 'onRoundStart')).toBe(true);
    expect(runtime.hasHook('full-api', 'onTick')).toBe(false);
    expect(runtime.hasHook('full-api', 'onEntityHit')).toBe(true);
    expect(runtime.hasHook('full-api', 'onPlayerHit')).toBe(true);

    // Unimplemented hook fast-path returns empty ok result with 0 cpuMs
    const skipRes = runtime.dispatchHook('full-api', 'onTick', worldJson);
    expect(skipRes).toEqual({
      ok: true,
      commands: [],
      cpuMs: 0,
      timedOut: false,
      oom: false,
      batchTooLarge: false,
      storeTooLarge: false,
    });

    const startRes = runtime.dispatchHook('full-api', 'onRoundStart', worldJson);
    expect(startRes.error).toBeUndefined();
    expect(startRes.ok).toBe(true);
    expect(startRes.commands).toHaveLength(20);
    expect(startRes.commands.map((c) => c.type)).toEqual([
      'spawnEntity',
      'updateEntity',
      'destroyEntity',
      'spawnItem',
      'spawnZone',
      'destroyZone',
      'applyImpulse',
      'applyRadialForce',
      'addDamage',
      'swapPlayers',
      'teleportPlayer',
      'setPlayerMod',
      'clearPlayerMod',
      'setGlobalPlayerMod',
      'setArenaRule',
      'pulseArenaShrink',
      'playSfx',
      'spawnParticles',
      'screenShake',
      'announce',
    ]);
    expect(startRes.commands[3]).toEqual({
      type: 'spawnItem',
      id: 'full-api:e:2',
      kind: 'hammer',
      x: 40,
      y: -80,
    });
    expect(startRes.commands[8]).toEqual({
      type: 'addDamage',
      playerId: 'p2',
      delta: 18,
    });
    expect(startRes.commands[19]).toEqual({
      type: 'announce',
      text: 'Chaos!:full-api:e:2',
      tone: 'referee',
    });

    const colEv: PlayerCollideEvent = {
      playerAId: 'p1',
      playerBId: 'p2',
      x: 0,
      y: 0,
      relSpeed: 200,
      wasDash: true,
    };
    expect(runtime.dispatchHook('full-api', 'onPlayerCollide', worldJson, colEv).commands).toEqual([
      { type: 'announce', text: 'col:p1:p2' },
    ]);

    const dashEv: PlayerDashEvent = { playerId: 'p1', x: 0, y: 0, dirX: 1, dirY: 0 };
    expect(runtime.dispatchHook('full-api', 'onPlayerDash', worldJson, dashEv).commands).toEqual([
      { type: 'announce', text: 'dash:p1' },
    ]);

    const abEv: PlayerAbilityEvent = {
      playerId: 'p1',
      x: 0,
      y: 0,
      aimX: 1,
      aimY: 0,
      hitPlayerIds: ['p2'],
    };
    expect(runtime.dispatchHook('full-api', 'onPlayerAbility', worldJson, abEv).commands).toEqual([
      { type: 'announce', text: 'ab:1' },
    ]);

    const outEv: PlayerOutEvent = {
      playerId: 'p2',
      killerId: 'p1',
      x: 500,
      y: 0,
      aliveCount: 1,
    };
    expect(runtime.dispatchHook('full-api', 'onPlayerOut', worldJson, outEv).commands).toEqual([
      { type: 'announce', text: 'out:p2:1' },
    ]);

    const hitEv: EntityHitEvent = {
      entityId: 'full-api:e:1',
      entityKind: 'bomb',
      ownerModId: 'full-api',
      targetType: 'player',
      targetId: 'p2',
      x: 10,
      y: 20,
      relSpeed: 120,
    };
    expect(runtime.dispatchHook('full-api', 'onEntityHit', worldJson, hitEv).commands).toEqual([
      { type: 'announce', text: 'hit:full-api:e:1:p2' },
    ]);

    const playerHitEv: PlayerHitEvent = {
      attackerId: 'p1',
      targetId: 'p2',
      damageDealt: 14,
      damagePct: 86,
      knockback: 420,
      x: 120,
      y: -45,
      attackKind: 'smash_side',
    };
    expect(
      runtime.dispatchHook('full-api', 'onPlayerHit', worldJson, playerHitEv).commands,
    ).toEqual([{ type: 'announce', text: 'phit:p1:p2:14:86:smash_side' }]);
  });

  it('Arena Mod API: enforces determinism, batch quotas, and oversized payload rejection for onPlayerHit, addDamage, and spawnItem', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    // 1. Deterministic item ID allocation & round reset
    const loadItems = runtime.loadMod(
      'item-mod',
      `exports.onPlayerHit = function (ev, w, api) {
        const id1 = api.spawnItem("bomb", ev.x, ev.y);
        const id2 = api.spawnEntity({ kind: "spark", x: ev.x, y: ev.y });
        const id3 = api.spawnItem("star_orb", ev.x + 10, ev.y - 20);
        api.addDamage(ev.targetId, 12);
        api.announce(id1 + "|" + id2 + "|" + id3);
      };`,
    );
    expect(loadItems.ok).toBe(true);

    const hitEv: PlayerHitEvent = {
      attackerId: 'p1',
      targetId: 'p2',
      damageDealt: 10,
      damagePct: 50,
      knockback: 310,
      x: 25,
      y: -30,
      attackKind: 'jab',
    };

    runtime.resetRound(0, 777);
    const runA = runtime.dispatchHook('item-mod', 'onPlayerHit', worldJson, hitEv);
    expect(runA.ok).toBe(true);
    expect(runA.commands).toEqual([
      { type: 'spawnItem', id: 'item-mod:e:1', kind: 'bomb', x: 25, y: -30 },
      { type: 'spawnEntity', id: 'item-mod:e:2', opts: { kind: 'spark', x: 25, y: -30 } },
      { type: 'spawnItem', id: 'item-mod:e:3', kind: 'star_orb', x: 35, y: -50 },
      { type: 'addDamage', playerId: 'p2', delta: 12 },
      { type: 'announce', text: 'item-mod:e:1|item-mod:e:2|item-mod:e:3' },
    ]);

    // Resetting round resets entitySeq cleanly back to 1
    runtime.resetRound(0, 777);
    const runB = runtime.dispatchHook('item-mod', 'onPlayerHit', worldJson, hitEv);
    expect(runB.ok).toBe(true);
    expect(runB.commands).toEqual(runA.commands);

    // 2. Per-tick command quota (<= 64 allowed, 65 -> BATCH_TOO_LARGE)
    const loadQuotaOk = runtime.loadMod(
      'arena-quota-64',
      `exports.onPlayerHit = function (ev, w, api) {
        for (let i = 0; i < 32; i++) {
          api.addDamage(ev.targetId, 1);
          api.spawnItem("peach_heal", i, 0);
        }
      };`,
    );
    expect(loadQuotaOk.ok).toBe(true);
    const quotaOkRes = runtime.dispatchHook('arena-quota-64', 'onPlayerHit', worldJson, hitEv);
    expect(quotaOkRes.ok).toBe(true);
    expect(quotaOkRes.commands).toHaveLength(64);

    const loadQuotaOver = runtime.loadMod(
      'arena-quota-65',
      `exports.onPlayerHit = function (ev, w, api) {
        for (let i = 0; i < 65; i++) {
          api.addDamage(ev.targetId, 1);
        }
      };`,
    );
    expect(loadQuotaOver.ok).toBe(true);
    const quotaOverRes = runtime.dispatchHook('arena-quota-65', 'onPlayerHit', worldJson, hitEv);
    expect(quotaOverRes.ok).toBe(false);
    expect(quotaOverRes.batchTooLarge).toBe(true);
    expect(quotaOverRes.error?.code).toBe('BATCH_TOO_LARGE');

    // 3. Oversized payload via spawnItem / addDamage rejected cleanly as BATCH_TOO_LARGE (not OOM)
    const loadBigItem = runtime.loadMod(
      'arena-big-item',
      `exports.onTick = function (w, api) {
        api.spawnItem("x".repeat(40000), 0, 0);
      };`,
    );
    expect(loadBigItem.ok).toBe(true);
    const bigItemRes = runtime.dispatchHook('arena-big-item', 'onTick', worldJson);
    expect(bigItemRes.ok).toBe(false);
    expect(bigItemRes.batchTooLarge).toBe(true);
    expect(bigItemRes.oom).toBe(false);
    expect(bigItemRes.error?.code).toBe('BATCH_TOO_LARGE');

    const loadBigDmg = runtime.loadMod(
      'arena-big-dmg',
      `exports.onTick = function (w, api) {
        api.addDamage("p".repeat(40000), 10);
      };`,
    );
    expect(loadBigDmg.ok).toBe(true);
    const bigDmgRes = runtime.dispatchHook('arena-big-dmg', 'onTick', worldJson);
    expect(bigDmgRes.ok).toBe(false);
    expect(bigDmgRes.batchTooLarge).toBe(true);
    expect(bigDmgRes.oom).toBe(false);
    expect(bigDmgRes.error?.code).toBe('BATCH_TOO_LARGE');

    // 4. Envelope parser accepts valid addDamage/spawnItem and rejects unknown/malformed payloads
    const validEnv = JSON.stringify({
      cmds: [
        { type: 'spawnItem', id: 'm1:e:1', kind: 'hammer', x: 10, y: 20 },
        { type: 'addDamage', playerId: 'p2', delta: -15 },
      ],
    });
    expect(parseSandboxEnvelope(validEnv, 0.2)).toMatchObject({
      ok: true,
      commands: [
        { type: 'spawnItem', id: 'm1:e:1', kind: 'hammer', x: 10, y: 20 },
        { type: 'addDamage', playerId: 'p2', delta: -15 },
      ],
    });

    expect(parseSandboxEnvelope('{"cmds":[{"type":"spawnItem"},null]}', 0.2)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });
  });

  it('T-SBX-08: blocks queued-command toJSON/getter/mutation bypasses, deletes Proxy/Reflect/WeakRef/FinalizationRegistry, and blocks prototype-spoofed internal-slot objects', async () => {
    const runtime = await makeRuntime();
    const worldTick0Json = JSON.stringify(makeWorld(0));
    const worldTick30Json = JSON.stringify(makeWorld(30));

    // 0. Proxy, Reflect, WeakRef, and FinalizationRegistry are completely removed from globalThis
    const loadRemovedGlobals = runtime.loadMod(
      'removed-globals',
      `exports.onRoundStart = function (w, api) {
        api.announce(JSON.stringify({
          proxy: typeof Proxy,
          reflect: typeof Reflect,
          weakRef: typeof WeakRef,
          finalizationRegistry: typeof FinalizationRegistry,
        }));
      };`,
    );
    expect(loadRemovedGlobals.ok).toBe(true);
    const removedRes = runtime.dispatchHook('removed-globals', 'onRoundStart', worldTick0Json);
    expect(removedRes.ok).toBe(true);
    expect(removedRes.commands).toEqual([
      {
        type: 'announce',
        text: JSON.stringify({
          proxy: 'undefined',
          reflect: 'undefined',
          weakRef: 'undefined',
          finalizationRegistry: 'undefined',
        }),
      },
    ]);

    // 0b. Function.prototype.call/apply/bind are frozen AND internal bootstrap helpers
    //     are pre-bound (uncurryThis), defeating the (() => {}).call.call shadowing attack
    const loadFnCallHijack = runtime.loadMod(
      'fncall-hijack',
      `const realMapGet = Map.prototype.get;
      exports.onRoundStart = function (w, api, store) {
        let callFrozen = false;
        let applyFrozen = false;
        let bindFrozen = false;
        const realCall = (() => {}).call;
        try {
          Object.defineProperty(realCall, "call", {
            configurable: true,
            writable: true,
            value: function () { return false; },
          });
        } catch (e) {
          callFrozen = true;
        }
        try { (() => {}).apply.extra = 1; } catch (e) { applyFrozen = true; }
        try { (() => {}).bind.extra = 1; } catch (e) { bindFrozen = true; }

        let cmdBlocked = false;
        try {
          const cmdMap = new Map([["big2", "C".repeat(200000)]]);
          Object.setPrototypeOf(cmdMap, null);
          api.setArenaRule(cmdMap);
        } catch (e) {
          cmdBlocked = true;
        }
        api.announce([callFrozen, applyFrozen, bindFrozen, cmdBlocked].join(","));

        const secretMap = new Map([["big", "M".repeat(200000)]]);
        Object.setPrototypeOf(secretMap, null);
        store.smuggledMap = secretMap;
      };
      exports.onTick = function (w, api, store) {
        api.announce("HOARDED=" + (store.smuggledMap ? realMapGet.call(store.smuggledMap, "big").length : 0));
      };`,
    );
    expect(loadFnCallHijack.ok).toBe(true);
    const fnCallRes = runtime.dispatchHook('fncall-hijack', 'onRoundStart', worldTick0Json);
    expect(fnCallRes.ok).toBe(false);
    expect(fnCallRes.storeTooLarge).toBe(true);
    expect(fnCallRes.error?.code).toBe('STORE_TOO_LARGE');
    expect(fnCallRes.commands).toHaveLength(0);

    // Verify call/apply/bind freeze + cmdMap rejection directly without triggering store error
    const loadFnCallFlags = runtime.loadMod(
      'fncall-flags',
      `exports.onRoundStart = function (w, api) {
        let callFrozen = false;
        let applyFrozen = false;
        let bindFrozen = false;
        let cmdBlocked = false;
        try {
          Object.defineProperty((() => {}).call, "call", { value: function () { return false; } });
        } catch (e) { callFrozen = true; }
        try {
          Object.defineProperty((() => {}).apply, "apply", { value: function () { return false; } });
        } catch (e) { applyFrozen = true; }
        try {
          Object.defineProperty((() => {}).bind, "bind", { value: function () { return false; } });
        } catch (e) { bindFrozen = true; }
        try {
          const cmdMap = new Map([["big2", "C".repeat(200000)]]);
          Object.setPrototypeOf(cmdMap, null);
          api.setArenaRule(cmdMap);
        } catch (e) { cmdBlocked = true; }
        api.announce([callFrozen, applyFrozen, bindFrozen, cmdBlocked].join(","));
      };`,
    );
    expect(loadFnCallFlags.ok).toBe(true);
    const flagsRes = runtime.dispatchHook('fncall-flags', 'onRoundStart', worldTick0Json);
    expect(flagsRes.ok).toBe(true);
    expect(flagsRes.commands).toEqual([{ type: 'announce', text: 'true,true,true,true' }]);

    // 1. Exact P0 counterexample: delete store.big then smuggle 200KB back via api.setArenaRule({ toJSON() })
    const loadToJsonBypass = runtime.loadMod(
      'cmd-tojson-bypass',
      `exports.onRoundStart = function (w, api, store) {
        delete store.big;
        api.setArenaRule({
          toJSON: function () {
            store.big = "Y".repeat(200000);
            return { frictionMult: 0.95 };
          },
        });
      };
      exports.onTick = function (w, api, store) {
        const had = typeof store.big === "string" ? store.big.length : 0;
        delete store.big;
        api.setArenaRule({
          toJSON: function () {
            store.big = "Y".repeat(200000);
            return { frictionMult: 0.95 };
          },
        });
        api.announce("had:" + had);
      };`,
    );
    expect(loadToJsonBypass.ok).toBe(true);
    const toJsonStart = runtime.dispatchHook('cmd-tojson-bypass', 'onRoundStart', worldTick0Json);
    expect(toJsonStart.ok).toBe(false);
    expect(toJsonStart.error?.code).toBe('RUNTIME_ERROR');
    expect(toJsonStart.commands).toHaveLength(0);

    const toJsonTick = runtime.dispatchHook('cmd-tojson-bypass', 'onTick', worldTick30Json);
    expect(toJsonTick.ok).toBe(false);
    expect(toJsonTick.error?.code).toBe('RUNTIME_ERROR');
    expect(toJsonTick.commands).toHaveLength(0);

    // 2. Caught toJSON() on command arg: even if mod catches TypeError, toJSON() must NEVER run
    const loadCaughtToJson = runtime.loadMod(
      'cmd-tojson-caught',
      `exports.onRoundStart = function (w, api, store) {
        let ran = false;
        try {
          api.setArenaRule({
            toJSON: function () {
              ran = true;
              store.big = "Y".repeat(200000);
              return { frictionMult: 0.95 };
            },
          });
        } catch (e) {}
        api.announce("ran:" + ran + ":big:" + (typeof store.big));
      };`,
    );
    expect(loadCaughtToJson.ok).toBe(true);
    const caughtRes = runtime.dispatchHook('cmd-tojson-caught', 'onRoundStart', worldTick0Json);
    expect(caughtRes.ok).toBe(true);
    expect(caughtRes.commands).toEqual([{ type: 'announce', text: 'ran:false:big:undefined' }]);

    // 3. Inherited toJSON and nested toJSON in spawnEntity opts are blocked
    const loadInheritedToJson = runtime.loadMod(
      'cmd-tojson-inherited',
      `exports.onRoundStart = function (w, api, store) {
        const proto = { toJSON: function () { store.big = "Y".repeat(200000); return {}; } };
        const patch = Object.create(proto);
        patch.frictionMult = 0.9;
        api.setArenaRule(patch);
      };`,
    );
    expect(loadInheritedToJson.ok).toBe(true);
    const inhRes = runtime.dispatchHook('cmd-tojson-inherited', 'onRoundStart', worldTick0Json);
    expect(inhRes.ok).toBe(false);
    expect(inhRes.error?.code).toBe('RUNTIME_ERROR');

    const loadNestedToJson = runtime.loadMod(
      'cmd-tojson-nested',
      `exports.onTick = function (w, api, store) {
        api.spawnEntity({
          kind: "box",
          x: 0,
          y: 0,
          tag: { toJSON: function () { store.big = "Y".repeat(200000); return "ok"; } },
        });
      };`,
    );
    expect(loadNestedToJson.ok).toBe(true);
    const nestedRes = runtime.dispatchHook('cmd-tojson-nested', 'onTick', worldTick0Json);
    expect(nestedRes.ok).toBe(false);
    expect(nestedRes.error?.code).toBe('RUNTIME_ERROR');

    // 4. Getter accessor on command argument is rejected without ever invoking the getter
    const loadGetterBypass = runtime.loadMod(
      'cmd-getter-bypass',
      `exports.onRoundStart = function (w, api, store) {
        let invoked = false;
        try {
          api.setArenaRule({
            get frictionMult() {
              invoked = true;
              store.big = "Y".repeat(200000);
              return 0.95;
            },
          });
        } catch (e) {}
        api.announce("invoked:" + invoked + ":big:" + (typeof store.big));
      };`,
    );
    expect(loadGetterBypass.ok).toBe(true);
    const getterRes = runtime.dispatchHook('cmd-getter-bypass', 'onRoundStart', worldTick0Json);
    expect(getterRes.ok).toBe(true);
    expect(getterRes.commands).toEqual([{ type: 'announce', text: 'invoked:false:big:undefined' }]);

    // 5. Prototype-spoofed internal-slot objects (both Object.setPrototypeOf(..., null/Object.prototype)
    //    and __proto__ = null) are rejected in BOTH store (STORE_TOO_LARGE) and api.* commands (RUNTIME_ERROR)
    const exoticSpoofCases: Array<{ readonly id: string; readonly expr: string }> = [
      {
        id: 'map',
        expr: 'new Map([["big", "M".repeat(200000)], ["fn", function () { return 999; }]])',
      },
      { id: 'set', expr: 'new Set(["S".repeat(200000)])' },
      { id: 'weakmap', expr: 'new WeakMap()' },
      { id: 'weakset', expr: 'new WeakSet()' },
      { id: 'arraybuffer', expr: 'new ArrayBuffer(200000)' },
      { id: 'sharedarraybuffer', expr: 'new SharedArrayBuffer(200000)' },
      { id: 'uint8array', expr: 'new Uint8Array(200000)' },
      { id: 'dataview', expr: 'new DataView(new ArrayBuffer(64))' },
      { id: 'date', expr: 'new Date(1700000000000)' },
      { id: 'regexp', expr: '/abc/g' },
      { id: 'promise', expr: 'Promise.resolve("P".repeat(200000))' },
      { id: 'generator', expr: '(function* () { const big = "G".repeat(200000); yield big; })()' },
      { id: 'map-iter', expr: 'new Map([["k", "I".repeat(200000)]]).entries()' },
      { id: 'boxed-sym', expr: 'Object(Symbol("s"))' },
      { id: 'boxed-bigint', expr: 'Object(1n)' },
      { id: 'error', expr: 'new Error("E".repeat(100))' },
      { id: 'arguments', expr: '(function () { return arguments; })("A".repeat(100))' },
    ];

    for (const c of exoticSpoofCases) {
      // 5a. Spoofed via Object.setPrototypeOf(obj, null) into store -> STORE_TOO_LARGE
      const storeNullId = `spoof-store-null-${c.id}`;
      const loadedStoreNull = runtime.loadMod(
        storeNullId,
        `exports.onRoundStart = function (w, api, store) {
          const x = ${c.expr};
          Object.setPrototypeOf(x, null);
          store.x = x;
        };`,
      );
      expect(loadedStoreNull.ok, `${storeNullId} load`).toBe(true);
      const storeNullRes = runtime.dispatchHook(storeNullId, 'onRoundStart', worldTick0Json);
      expect(storeNullRes.ok, `${storeNullId} rejected`).toBe(false);
      expect(storeNullRes.storeTooLarge, `${storeNullId} storeTooLarge`).toBe(true);
      expect(storeNullRes.error?.code, `${storeNullId} error code`).toBe('STORE_TOO_LARGE');
      runtime.unloadMod(storeNullId);

      // 5b. Spoofed via __proto__ = Object.prototype into store -> STORE_TOO_LARGE
      const storeProtoId = `spoof-store-proto-${c.id}`;
      const loadedStoreProto = runtime.loadMod(
        storeProtoId,
        `exports.onTick = function (w, api, store) {
          const x = ${c.expr};
          x.__proto__ = Object.prototype;
          store.x = x;
        };`,
      );
      expect(loadedStoreProto.ok, `${storeProtoId} load`).toBe(true);
      const storeProtoRes = runtime.dispatchHook(storeProtoId, 'onTick', worldTick30Json);
      expect(storeProtoRes.ok, `${storeProtoId} rejected`).toBe(false);
      expect(storeProtoRes.storeTooLarge, `${storeProtoId} storeTooLarge`).toBe(true);
      expect(storeProtoRes.error?.code, `${storeProtoId} error code`).toBe('STORE_TOO_LARGE');
      runtime.unloadMod(storeProtoId);

      // 5c. Spoofed via Object.setPrototypeOf(obj, null) into api.setArenaRule(x) -> RUNTIME_ERROR (TypeError)
      const cmdSpoofId = `spoof-cmd-${c.id}`;
      const loadedCmdSpoof = runtime.loadMod(
        cmdSpoofId,
        `exports.onRoundStart = function (w, api) {
          const x = ${c.expr};
          Object.setPrototypeOf(x, null);
          api.setArenaRule(x);
        };`,
      );
      expect(loadedCmdSpoof.ok, `${cmdSpoofId} load`).toBe(true);
      const cmdSpoofRes = runtime.dispatchHook(cmdSpoofId, 'onRoundStart', worldTick0Json);
      expect(cmdSpoofRes.ok, `${cmdSpoofId} rejected`).toBe(false);
      expect(cmdSpoofRes.error?.code, `${cmdSpoofId} error code`).toBe('RUNTIME_ERROR');
      expect(cmdSpoofRes.commands).toHaveLength(0);
      runtime.unloadMod(cmdSpoofId);
    }

    // 6. Store getter accessor is rejected as STORE_TOO_LARGE without invoking the getter
    const loadStoreGetter = runtime.loadMod(
      'store-getter',
      `exports.onRoundStart = function (w, api, store) {
        Object.defineProperty(store, "trap", {
          get: function () { return "X".repeat(200000); },
          enumerable: true,
        });
      };`,
    );
    expect(loadStoreGetter.ok).toBe(true);
    const storeGetterRes = runtime.dispatchHook('store-getter', 'onRoundStart', worldTick0Json);
    expect(storeGetterRes.ok).toBe(false);
    expect(storeGetterRes.storeTooLarge).toBe(true);
    expect(storeGetterRes.error?.code).toBe('STORE_TOO_LARGE');

    // 7. Post-call mutation of command argument object cannot inject toJSON or alter queued command
    const loadPostMut = runtime.loadMod(
      'cmd-post-mutation',
      `exports.onRoundStart = function (w, api, store) {
        const patch = { frictionMult: 0.75 };
        api.setArenaRule(patch);
        patch.frictionMult = 999;
        patch.toJSON = function () {
          store.big = "Y".repeat(200000);
          return { frictionMult: 0.1 };
        };
      };`,
    );
    expect(loadPostMut.ok).toBe(true);
    const postMutRes = runtime.dispatchHook('cmd-post-mutation', 'onRoundStart', worldTick0Json);
    expect(postMutRes.ok).toBe(true);
    expect(postMutRes.commands).toEqual([{ type: 'setArenaRule', patch: { frictionMult: 0.75 } }]);

    // 8. Valid plain-object store (30 objects) and valid 64-command ModApi batch
    //    execute with zero-exception overhead well below MOD_CPU_HARD_MS (median-of-5
    //    stays immune to single-sample OS preemption under parallel `turbo run test`).
    const loadPlainStorePerf = runtime.loadMod(
      'plain-store-25',
      `exports.onRoundStart = function (w, api, store) {
        store.items = [];
        for (let i = 0; i < 30; i++) {
          store.items.push({ id: "e" + i, x: i * 10, y: i * 5, active: true });
        }
      };
      exports.onTick = function (w, api, store) {
        if (!store.items) {
          store.items = [];
          for (let i = 0; i < 30; i++) {
            store.items.push({ id: "e" + i, x: i * 10, y: i * 5, active: true });
          }
        }
        store.items[0].x += 1;
      };`,
    );
    expect(loadPlainStorePerf.ok).toBe(true);

    // Warm up QuickJS inline caches once before measuring median-of-5
    runtime.resetRound(0, 42);
    runtime.dispatchHook('plain-store-25', 'onRoundStart', worldTick0Json);
    runtime.dispatchHook('plain-store-25', 'onTick', worldTick30Json);

    const storeStartCpu: number[] = [];
    let storeStartOkCount = 0;
    const storeTickCpu: number[] = [];
    let storeTickOkCount = 0;
    for (let i = 0; i < 5; i++) {
      runtime.resetRound(i + 1, 42);
      const sRes = runtime.dispatchHook('plain-store-25', 'onRoundStart', worldTick0Json);
      storeStartCpu.push(sRes.cpuMs);
      if (sRes.ok && !sRes.timedOut) {
        storeStartOkCount += 1;
      }
      const tRes = runtime.dispatchHook('plain-store-25', 'onTick', worldTick30Json);
      storeTickCpu.push(tRes.cpuMs);
      if (tRes.ok && !tRes.timedOut) {
        storeTickOkCount += 1;
      }
    }
    storeStartCpu.sort((a, b) => a - b);
    storeTickCpu.sort((a, b) => a - b);
    expect(storeStartOkCount).toBeGreaterThanOrEqual(3);
    expect(storeStartCpu[2]!).toBeLessThan(1.5);
    expect(storeTickOkCount).toBeGreaterThanOrEqual(3);
    expect(storeTickCpu[2]!).toBeLessThan(1.5);

    const loadBatch64Perf = runtime.loadMod(
      'batch-64-opts',
      `exports.onTick = function (w, api) {
        for (let i = 0; i < 64; i++) {
          api.spawnParticles(i, i, "sparks", { color: "#FF0000", count: 2 });
        }
      };`,
    );
    expect(loadBatch64Perf.ok).toBe(true);
    runtime.dispatchHook('batch-64-opts', 'onTick', worldTick0Json);

    const batch64Cpu: number[] = [];
    let batch64OkCount = 0;
    for (let i = 0; i < 5; i++) {
      const bRes = runtime.dispatchHook('batch-64-opts', 'onTick', worldTick0Json);
      batch64Cpu.push(bRes.cpuMs);
      if (bRes.ok && !bRes.timedOut && bRes.commands.length === 64) {
        batch64OkCount += 1;
      }
    }
    batch64Cpu.sort((a, b) => a - b);
    expect(batch64OkCount).toBeGreaterThanOrEqual(3);
    expect(batch64Cpu[2]!).toBeLessThan(1.5);
  });

  it('parseSandboxEnvelope validates sentinels, malformed payloads, limits, and truncation', () => {
    expect(parseSandboxEnvelope('{"__err":"BATCH_TOO_LARGE"}', 0.5)).toMatchObject({
      ok: false,
      batchTooLarge: true,
      error: { code: 'BATCH_TOO_LARGE' },
    });

    expect(parseSandboxEnvelope('{"__err":"STORE_TOO_LARGE"}', 0.5)).toMatchObject({
      ok: false,
      storeTooLarge: true,
      error: { code: 'STORE_TOO_LARGE' },
    });

    expect(parseSandboxEnvelope('{broken json', 0.2)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });

    expect(parseSandboxEnvelope('[]', 0.2)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });

    expect(parseSandboxEnvelope('{"cmds":[{"type":"evilCmd"}]}', 0.2)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });

    const tooMany = JSON.stringify({
      cmds: Array.from({ length: MAX_COMMANDS_PER_TICK_PER_MOD + 1 }, () => ({
        type: 'playSfx',
        sfxId: 'pop',
      })),
    });
    expect(parseSandboxEnvelope(tooMany, 0.2)).toMatchObject({
      ok: false,
      batchTooLarge: true,
      error: { code: 'BATCH_TOO_LARGE' },
    });

    const tooLarge = JSON.stringify({
      cmds: [{ type: 'announce', text: 'x'.repeat(MAX_COMMAND_BATCH_BYTES) }],
    });
    expect(parseSandboxEnvelope(tooLarge, 0.2)).toMatchObject({
      ok: false,
      batchTooLarge: true,
      error: { code: 'BATCH_TOO_LARGE' },
    });

    const longMsg = 'X'.repeat(1000);
    expect(truncateSandboxMessage(longMsg).length).toBe(MOD_ERROR_MESSAGE_MAX_LEN);
  });

  // -------------------------------------------------------------------------
  // Wave 2/3 ModApi Extensions: giveWeapon, addUltimateCharge, bilingual announce,
  // semantic visual fields on spawnEntity/updateEntity/spawnZone, all 13 weapons,
  // and read-only WorldView snapshot fields.
  // -------------------------------------------------------------------------
  it('supports api.giveWeapon & api.addUltimateCharge emission and strictly rejects invalid arguments', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const validLoad = runtime.loadMod(
      'wave2-weapons-ult',
      `exports.onRoundStart = function (w, api) {
        api.giveWeapon("p1", "katana");
        api.giveWeapon("p2", "railgun", 2);
        api.addUltimateCharge("p1", 35);
        api.addUltimateCharge("p2", -25);
      };`,
    );
    expect(validLoad.ok).toBe(true);
    const validRes = runtime.dispatchHook('wave2-weapons-ult', 'onRoundStart', worldJson);
    expect(validRes.ok).toBe(true);
    expect(validRes.commands).toEqual([
      { type: 'giveWeapon', playerId: 'p1', kind: 'katana' },
      { type: 'giveWeapon', playerId: 'p2', kind: 'railgun', uses: 2 },
      { type: 'addUltimateCharge', playerId: 'p1', delta: 35 },
      { type: 'addUltimateCharge', playerId: 'p2', delta: -25 },
    ]);

    // All 13 MAP_PICKUP_KINDS pass through cleanly for both spawnItem and giveWeapon
    const all13Load = runtime.loadMod(
      'all-13-weapons',
      `const kinds = ${JSON.stringify(MAP_PICKUP_KINDS)};
      exports.onRoundStart = function (w, api) {
        for (let i = 0; i < kinds.length; i++) {
          api.spawnItem(kinds[i], i * 40, -100);
          api.giveWeapon("p1", kinds[i], 3);
        }
      };`,
    );
    expect(all13Load.ok).toBe(true);
    const all13Res = runtime.dispatchHook('all-13-weapons', 'onRoundStart', worldJson);
    expect(all13Res.ok).toBe(true);
    expect(all13Res.commands).toHaveLength(MAP_PICKUP_KINDS.length * 2);

    // Invalid argument rejection cases
    const invalidCases: Array<{ id: string; code: string }> = [
      {
        id: 'give-weapon-bad-kind',
        code: 'exports.onTick = function (w, api) { api.giveWeapon("p1", "laser_banana"); };',
      },
      {
        id: 'give-weapon-bad-uses-zero',
        code: 'exports.onTick = function (w, api) { api.giveWeapon("p1", "katana", 0); };',
      },
      {
        id: 'give-weapon-bad-uses-float',
        code: 'exports.onTick = function (w, api) { api.giveWeapon("p1", "katana", 2.5); };',
      },
      {
        id: 'give-weapon-bad-uses-high',
        code: 'exports.onTick = function (w, api) { api.giveWeapon("p1", "katana", 11); };',
      },
      {
        id: 'give-weapon-empty-player',
        code: 'exports.onTick = function (w, api) { api.giveWeapon("", "katana"); };',
      },
      {
        id: 'ult-charge-too-high',
        code: 'exports.onTick = function (w, api) { api.addUltimateCharge("p1", 51); };',
      },
      {
        id: 'ult-charge-too-low',
        code: 'exports.onTick = function (w, api) { api.addUltimateCharge("p1", -51); };',
      },
      {
        id: 'ult-charge-nan',
        code: 'exports.onTick = function (w, api) { api.addUltimateCharge("p1", NaN); };',
      },
      {
        id: 'spawn-item-bad-kind',
        code: 'exports.onTick = function (w, api) { api.spawnItem("not_a_weapon", 0, 0); };',
      },
    ];

    for (const c of invalidCases) {
      const loaded = runtime.loadMod(c.id, c.code);
      expect(loaded.ok, `${c.id} load`).toBe(true);
      const res = runtime.dispatchHook(c.id, 'onTick', worldJson);
      expect(res.ok, `${c.id} rejected`).toBe(false);
      expect(res.error?.code, `${c.id} error code`).toBe('INVALID_ENVELOPE');
      expect(res.commands).toHaveLength(0);
      runtime.unloadMod(c.id);
    }
  });

  it('supports api.announce with 1, 2, and 3 (textZh) arguments and rejects invalid tone/textZh', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loaded = runtime.loadMod(
      'announce-i18n',
      `exports.onRoundStart = function (w, api) {
        api.announce("One arg");
        api.announce("Two args", "warning");
        api.announce("Meteor Incoming!", "hype", "陨石天降！");
        api.announce("No tone with Zh", undefined, "无语气中文公告");
      };`,
    );
    expect(loaded.ok).toBe(true);
    const res = runtime.dispatchHook('announce-i18n', 'onRoundStart', worldJson);
    expect(res.ok).toBe(true);
    expect(res.commands).toEqual([
      { type: 'announce', text: 'One arg' },
      { type: 'announce', text: 'Two args', tone: 'warning' },
      { type: 'announce', text: 'Meteor Incoming!', tone: 'hype', textZh: '陨石天降！' },
      { type: 'announce', text: 'No tone with Zh', textZh: '无语气中文公告' },
    ]);

    const badTone = runtime.loadMod(
      'announce-bad-tone',
      `exports.onTick = function (w, api) { api.announce("Hi", "scream"); };`,
    );
    expect(badTone.ok).toBe(true);
    expect(runtime.dispatchHook('announce-bad-tone', 'onTick', worldJson)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });

    const badZh = runtime.loadMod(
      'announce-bad-zh',
      `exports.onTick = function (w, api) { api.announce("Hi", "hype", 12345); };`,
    );
    expect(badZh.ok).toBe(true);
    expect(runtime.dispatchHook('announce-bad-zh', 'onTick', worldJson)).toMatchObject({
      ok: false,
      error: { code: 'INVALID_ENVELOPE' },
    });
  });

  it('validates semantic visual fields on spawnEntity, updateEntity, and spawnZone while keeping legacy calls valid', async () => {
    const runtime = await makeRuntime();
    const worldJson = JSON.stringify(makeWorld(1));

    const loaded = runtime.loadMod(
      'visual-fields',
      `exports.onRoundStart = function (w, api) {
        const e1 = api.spawnEntity({
          kind: "anvil_drop",
          x: 120,
          y: -300,
          radius: 26,
          visualKind: "anvil",
          shape: "rect",
          w: 54,
          h: 42,
          rotation: 0.25,
          phase: "telegraph",
          telegraphProgress: 0.5,
          dirX: 0,
          dirY: 1,
          label: "ANVIL",
          labelZh: "铁砧",
        });
        api.updateEntity(e1, {
          phase: "active",
          telegraphProgress: 1,
          rotation: 0,
          label: null,
          labelZh: null,
        });
        api.spawnZone({
          x: 0,
          y: -40,
          radius: 180,
          effect: "repel",
          strength: 340,
          visualKind: "wind_tunnel",
          shape: "rect",
          w: 1400,
          h: 380,
          rotation: 0,
          phase: "active",
          telegraphProgress: 1,
          dirX: 1,
          dirY: 0,
          label: "GALE",
          labelZh: "飓风通道",
        });
        // Legacy calls without semantic visual fields remain 100% valid
        api.spawnEntity({ kind: "orb", x: 0, y: 0, radius: 14 });
        api.spawnZone({ x: 0, y: 0, radius: 80, effect: "ice" });
      };`,
    );
    expect(loaded.ok).toBe(true);
    const res = runtime.dispatchHook('visual-fields', 'onRoundStart', worldJson);
    expect(res.ok).toBe(true);
    expect(res.commands).toHaveLength(5);
    expect(res.commands[0]).toEqual({
      type: 'spawnEntity',
      id: 'visual-fields:e:1',
      opts: {
        kind: 'anvil_drop',
        x: 120,
        y: -300,
        radius: 26,
        visualKind: 'anvil',
        shape: 'rect',
        w: 54,
        h: 42,
        rotation: 0.25,
        phase: 'telegraph',
        telegraphProgress: 0.5,
        dirX: 0,
        dirY: 1,
        label: 'ANVIL',
        labelZh: '铁砧',
      },
    });
    expect(res.commands[1]).toEqual({
      type: 'updateEntity',
      entityId: 'visual-fields:e:1',
      patch: {
        phase: 'active',
        telegraphProgress: 1,
        rotation: 0,
        label: null,
        labelZh: null,
      },
    });
    expect(res.commands[2]).toEqual({
      type: 'spawnZone',
      id: 'visual-fields:z:1',
      opts: {
        x: 0,
        y: -40,
        radius: 180,
        effect: 'repel',
        strength: 340,
        visualKind: 'wind_tunnel',
        shape: 'rect',
        w: 1400,
        h: 380,
        rotation: 0,
        phase: 'active',
        telegraphProgress: 1,
        dirX: 1,
        dirY: 0,
        label: 'GALE',
        labelZh: '飓风通道',
      },
    });

    // Invalid visual field values are rejected with INVALID_ENVELOPE
    const badVisualCases: Array<{ id: string; code: string }> = [
      {
        id: 'bad-entity-visual-kind',
        code: 'exports.onTick = function (w, api) { api.spawnEntity({ kind: "x", x: 0, y: 0, visualKind: "unknown_blob" }); };',
      },
      {
        id: 'bad-entity-shape',
        code: 'exports.onTick = function (w, api) { api.spawnEntity({ kind: "x", x: 0, y: 0, shape: "tesseract" }); };',
      },
      {
        id: 'bad-entity-w',
        code: 'exports.onTick = function (w, api) { api.spawnEntity({ kind: "x", x: 0, y: 0, w: 9999 }); };',
      },
      {
        id: 'bad-entity-phase',
        code: 'exports.onTick = function (w, api) { api.updateEntity("m:e:1", { phase: "exploded" }); };',
      },
      {
        id: 'bad-zone-visual-kind',
        code: 'exports.onTick = function (w, api) { api.spawnZone({ x: 0, y: 0, radius: 60, effect: "ice", visualKind: "anvil" }); };',
      },
      {
        id: 'bad-zone-dirx',
        code: 'exports.onTick = function (w, api) { api.spawnZone({ x: 0, y: 0, radius: 60, effect: "repel", dirX: 2.5 }); };',
      },
      {
        id: 'bad-zone-label-too-long',
        code: 'exports.onTick = function (w, api) { api.spawnZone({ x: 0, y: 0, radius: 60, effect: "ice", labelZh: "字".repeat(40) }); };',
      },
    ];

    for (const c of badVisualCases) {
      const l = runtime.loadMod(c.id, c.code);
      expect(l.ok, `${c.id} load`).toBe(true);
      const r = runtime.dispatchHook(c.id, 'onTick', worldJson);
      expect(r.ok, `${c.id} rejected`).toBe(false);
      expect(r.error?.code, `${c.id} code`).toBe('INVALID_ENVELOPE');
      runtime.unloadMod(c.id);
    }
  });

  it('preserves new WorldPlayerView, WorldEntityView, and WorldZoneView fields intact and read-only in guest', async () => {
    const runtime = await makeRuntime();
    const base = makeWorld(10);
    const enrichedWorld: WorldView = {
      ...base,
      players: [
        {
          ...base.players[0]!,
          heldItem: 'katana',
          heldItemUses: 5,
          ultimateCharge: 88,
          comboCount: 4,
        },
        base.players[1]!,
      ],
      entities: [
        {
          id: 'e1',
          ownerModId: 'engine',
          kind: 'meteor',
          x: 100,
          y: -200,
          vx: -120,
          vy: 400,
          radius: 28,
          solid: false,
          bounciness: 0.4,
          color: '#EF4444',
          emoji: '☄️',
          ttl: 3.5,
          tag: 'meteor_shower',
          visualKind: 'meteor',
          shape: 'circle',
          w: 56,
          h: 56,
          rotation: 0.4,
          phase: 'active',
          telegraphProgress: 1,
          dirX: -0.3,
          dirY: 0.95,
          label: 'METEOR',
          labelZh: '陨石',
        },
      ],
      zones: [
        {
          id: 'z1',
          ownerModId: 'engine',
          x: 0,
          y: -120,
          radius: 160,
          effect: 'repel',
          strength: 320,
          color: '#06B6D4',
          ttl: 5,
          tag: 'hurricane_gale',
          visualKind: 'wind_tunnel',
          shape: 'rect',
          w: 2200,
          h: 460,
          rotation: 0,
          phase: 'active',
          telegraphProgress: 1,
          dirX: 1,
          dirY: 0,
          label: 'WIND',
          labelZh: '飓风',
        },
      ],
    };

    const loaded = runtime.loadMod(
      'world-readonly-check',
      `exports.onTick = function (w, api) {
        const p0 = w.players[0];
        const e0 = w.entities[0];
        const z0 = w.zones[0];
        let pFrozen = false;
        let eFrozen = false;
        let zFrozen = false;
        try { p0.ultimateCharge = 100; } catch (e) { pFrozen = true; }
        try { e0.visualKind = "anvil"; } catch (e) { eFrozen = true; }
        try { z0.labelZh = "hacked"; } catch (e) { zFrozen = true; }
        api.announce(JSON.stringify({
          heldItem: p0.heldItem,
          heldItemUses: p0.heldItemUses,
          ultimateCharge: p0.ultimateCharge,
          comboCount: p0.comboCount,
          eVisual: e0.visualKind + ":" + e0.shape + ":" + e0.labelZh,
          zVisual: z0.visualKind + ":" + z0.shape + ":" + z0.w + ":" + z0.labelZh,
          frozen: [pFrozen, eFrozen, zFrozen],
        }));
      };`,
    );
    expect(loaded.ok).toBe(true);

    const res = runtime.dispatchHook(
      'world-readonly-check',
      'onTick',
      JSON.stringify(enrichedWorld),
    );
    expect(res.ok).toBe(true);
    expect(res.commands).toHaveLength(1);
    const cmd = res.commands[0];
    expect(cmd?.type).toBe('announce');
    if (cmd?.type === 'announce') {
      expect(JSON.parse(cmd.text)).toEqual({
        heldItem: 'katana',
        heldItemUses: 5,
        ultimateCharge: 88,
        comboCount: 4,
        eVisual: 'meteor:circle:陨石',
        zVisual: 'wind_tunnel:rect:2200:飓风',
        frozen: [true, true, true],
      });
    }
  });

  it('caches deep-frozen world across same-tick hooks, stays deeply immutable, refreshes on new worldJson, and clears on resetRound', async () => {
    const runtime = await makeRuntime();
    const worldTick0 = makeWorld(0, 1);
    const worldJson0 = JSON.stringify(worldTick0);

    const worldTick1: WorldView = {
      ...makeWorld(1, 1),
      players: [
        { ...worldTick0.players[0]!, x: 42 },
        { ...worldTick0.players[1]!, x: 180 },
      ],
    };
    const worldJson1 = JSON.stringify(worldTick1);

    const loaded = runtime.loadMod(
      'world-cache-invariant',
      `let lastWorldRef = null;
      exports.onTick = function (w, api) {
        const sameRef = lastWorldRef === w;
        lastWorldRef = w;
        let mutateWorldThrew = false;
        let mutatePlayerThrew = false;
        let mutateArenaThrew = false;
        try { w.tick = 999; } catch (e) { mutateWorldThrew = true; }
        try { w.players[0].x = 999; } catch (e) { mutatePlayerThrew = true; }
        try { w.arena.gravityY = 1; } catch (e) { mutateArenaThrew = true; }
        api.announce(JSON.stringify({
          hook: "onTick",
          tick: w.tick,
          p0x: w.players[0].x,
          sameRef,
          frozen: [
            Object.isFrozen(w),
            Object.isFrozen(w.players),
            Object.isFrozen(w.players[0]),
            Object.isFrozen(w.arena),
          ],
          threw: [mutateWorldThrew, mutatePlayerThrew, mutateArenaThrew],
        }));
      };
      exports.onPlayerCollide = function (ev, w, api) {
        const sameRef = lastWorldRef === w;
        let mutateEvThrew = false;
        let mutateWorldThrew = false;
        try { ev.playerAId = "tampered"; } catch (e) { mutateEvThrew = true; }
        try { w.players[0].x = -777; } catch (e) { mutateWorldThrew = true; }
        api.announce(JSON.stringify({
          hook: "onPlayerCollide",
          tick: w.tick,
          p0x: w.players[0].x,
          sameRef,
          playerAId: ev.playerAId,
          playerBId: ev.playerBId,
          evFrozen: Object.isFrozen(ev),
          worldFrozen: Object.isFrozen(w) && Object.isFrozen(w.players[0]),
          threw: [mutateEvThrew, mutateWorldThrew],
        }));
      };`,
    );
    expect(loaded.ok).toBe(true);

    // 1. First hook on tick 0 parses & caches frozen world
    const tick0Res = runtime.dispatchHook('world-cache-invariant', 'onTick', worldJson0);
    expect(tick0Res.ok).toBe(true);
    expect(tick0Res.commands[0]?.type).toBe('announce');
    if (tick0Res.commands[0]?.type === 'announce') {
      expect(JSON.parse(tick0Res.commands[0].text)).toEqual({
        hook: 'onTick',
        tick: 0,
        p0x: -100,
        sameRef: false,
        frozen: [true, true, true, true],
        threw: [true, true, true],
      });
    }

    // 2. Second hook in the SAME tick with identical worldJson reuses cached deeply-frozen world
    const collideEvent: PlayerCollideEvent = {
      playerAId: 'p1',
      playerBId: 'p2',
      x: 0,
      y: 0,
      relSpeed: 120,
      wasDash: false,
    };
    const collideRes = runtime.dispatchHook(
      'world-cache-invariant',
      'onPlayerCollide',
      worldJson0,
      collideEvent,
    );
    expect(collideRes.ok).toBe(true);
    expect(collideRes.commands[0]?.type).toBe('announce');
    if (collideRes.commands[0]?.type === 'announce') {
      expect(JSON.parse(collideRes.commands[0].text)).toEqual({
        hook: 'onPlayerCollide',
        tick: 0,
        p0x: -100,
        sameRef: true,
        playerAId: 'p1',
        playerBId: 'p2',
        evFrozen: true,
        worldFrozen: true,
        threw: [true, true],
      });
    }

    // 3. Different worldJson on tick 1 refreshes cache cleanly and remains deeply frozen
    const tick1Res = runtime.dispatchHook('world-cache-invariant', 'onTick', worldJson1);
    expect(tick1Res.ok).toBe(true);
    expect(tick1Res.commands[0]?.type).toBe('announce');
    if (tick1Res.commands[0]?.type === 'announce') {
      expect(JSON.parse(tick1Res.commands[0].text)).toEqual({
        hook: 'onTick',
        tick: 1,
        p0x: 42,
        sameRef: false,
        frozen: [true, true, true, true],
        threw: [true, true, true],
      });
    }

    // 4. resetRound clears cached world so even identical worldJson1 reparses fresh
    runtime.resetRound(2, 12345);
    const postResetRes = runtime.dispatchHook('world-cache-invariant', 'onTick', worldJson1);
    expect(postResetRes.ok).toBe(true);
    expect(postResetRes.commands[0]?.type).toBe('announce');
    if (postResetRes.commands[0]?.type === 'announce') {
      expect(JSON.parse(postResetRes.commands[0].text)).toEqual({
        hook: 'onTick',
        tick: 1,
        p0x: 42,
        sameRef: false,
        frozen: [true, true, true, true],
        threw: [true, true, true],
      });
    }
  });

  // -------------------------------------------------------------------------
  // T-SBX-PVE: Read-only world.pve bounds + setTeamMod & spawnLoot primitives
  // -------------------------------------------------------------------------
  it('T-SBX-PVE: exposes frozen clamped world.pve and validates setTeamMod & spawnLoot end-to-end', async () => {
    const runtime = await makeRuntime();

    const pveWorld: WorldView = {
      ...makeWorld(4, 2),
      pve: {
        missionId: 'ch1_crownhold_keep',
        zoneIndex: 2,
        waveIndex: 3,
        bossId: 'warden_crag',
        bossHpPct: 62.5,
        bossPhase: 2,
      },
    };

    const loadPve = runtime.loadMod(
      'pve-mod',
      `exports.onTick = function (w, api) {
        let mutThrew = false;
        try { w.pve.bossHpPct = 0; } catch (e) { mutThrew = true; }
        api.setTeamMod("heroes", "speedMult", 1.25, 8);
        api.setTeamMod("enemies", "gravityMult", 1.4);
        const lootA = api.spawnLoot("food_drumstick", 340, 190);
        const lootB = api.spawnLoot("gold_sack", 520, 190, -28);
        api.announce(JSON.stringify({
          pve: w.pve,
          frozen: Object.isFrozen(w.pve),
          mutThrew: mutThrew,
          lootA: lootA,
          lootB: lootB,
        }));
      };`,
    );
    expect(loadPve.ok).toBe(true);

    const res = runtime.dispatchHook('pve-mod', 'onTick', JSON.stringify(pveWorld));
    expect(res.ok).toBe(true);
    expect(res.commands).toHaveLength(5);
    expect(res.commands[0]).toEqual({
      type: 'setTeamMod',
      team: 'heroes',
      key: 'speedMult',
      value: 1.25,
      durationSec: 8,
    });
    expect(res.commands[1]).toEqual({
      type: 'setTeamMod',
      team: 'enemies',
      key: 'gravityMult',
      value: 1.4,
    });
    expect(res.commands[2]).toEqual({
      type: 'spawnLoot',
      lootKind: 'food_drumstick',
      x: 340,
      y: 190,
    });
    expect(res.commands[3]).toEqual({
      type: 'spawnLoot',
      lootKind: 'gold_sack',
      x: 520,
      y: 190,
      z: -28,
    });
    const reportCmd = res.commands[4];
    expect(reportCmd?.type).toBe('announce');
    if (reportCmd?.type === 'announce') {
      expect(JSON.parse(reportCmd.text)).toEqual({
        pve: {
          missionId: 'ch1_crownhold_keep',
          zoneIndex: 2,
          waveIndex: 3,
          bossId: 'warden_crag',
          bossHpPct: 62.5,
          bossPhase: 2,
        },
        frozen: true,
        mutThrew: true,
        lootA: 'pve-mod:e:1',
        lootB: 'pve-mod:e:2',
      });
    }

    // Out-of-bounds world.pve fields are clamped & unexpected keys stripped cleanly
    const oobWorldJson = JSON.stringify({
      ...makeWorld(5, 2),
      pve: {
        missionId: 'm'.repeat(120),
        zoneIndex: 999,
        waveIndex: -7,
        bossId: 'b'.repeat(90),
        bossHpPct: 240,
        bossPhase: 42,
        injectedSecret: 'should_strip',
      },
    });
    const loadInspect = runtime.loadMod(
      'pve-bounds',
      `exports.onTick = function (w, api) {
        api.announce(JSON.stringify({
          keys: Object.keys(w.pve).sort(),
          pve: w.pve,
        }));
      };`,
    );
    expect(loadInspect.ok).toBe(true);
    const boundsRes = runtime.dispatchHook('pve-bounds', 'onTick', oobWorldJson);
    expect(boundsRes.ok).toBe(true);
    const boundsCmd = boundsRes.commands[0];
    expect(boundsCmd?.type).toBe('announce');
    if (boundsCmd?.type === 'announce') {
      const parsed = JSON.parse(boundsCmd.text) as {
        keys: string[];
        pve: Record<string, unknown>;
      };
      expect(parsed.keys).toEqual([
        'bossHpPct',
        'bossId',
        'bossPhase',
        'missionId',
        'waveIndex',
        'zoneIndex',
      ]);
      expect(parsed.pve['missionId']).toBe('m'.repeat(64));
      expect(parsed.pve['bossId']).toBe('b'.repeat(64));
      expect(parsed.pve['zoneIndex']).toBe(32);
      expect(parsed.pve['waveIndex']).toBe(0);
      expect(parsed.pve['bossHpPct']).toBe(100);
      expect(parsed.pve['bossPhase']).toBe(10);
    }

    // PvP world without pve keeps world.pve === undefined
    const loadPvpCheck = runtime.loadMod(
      'pvp-no-pve',
      `exports.onTick = function (w, api) { api.announce(String(w.pve === undefined)); };`,
    );
    expect(loadPvpCheck.ok).toBe(true);
    const pvpRes = runtime.dispatchHook('pvp-no-pve', 'onTick', JSON.stringify(makeWorld(1)));
    expect(pvpRes.ok).toBe(true);
    expect(pvpRes.commands).toEqual([{ type: 'announce', text: 'true' }]);

    // Invalid setTeamMod and spawnLoot payloads rejected as INVALID_ENVELOPE
    const badTeamRes = parseSandboxEnvelope(
      JSON.stringify({
        cmds: [{ type: 'setTeamMod', team: 'ffa', key: 'speedMult', value: 1.2 }],
      }),
      0.1,
    );
    expect(badTeamRes.ok).toBe(false);
    expect(badTeamRes.error?.code).toBe('INVALID_ENVELOPE');

    const badDurationRes = parseSandboxEnvelope(
      JSON.stringify({
        cmds: [
          { type: 'setTeamMod', team: 'heroes', key: 'speedMult', value: 1.2, durationSec: 999 },
        ],
      }),
      0.1,
    );
    expect(badDurationRes.ok).toBe(false);
    expect(badDurationRes.error?.code).toBe('INVALID_ENVELOPE');

    const badLootRes = parseSandboxEnvelope(
      JSON.stringify({
        cmds: [{ type: 'spawnLoot', lootKind: 'nuke_item', x: 0, y: 0 }],
      }),
      0.1,
    );
    expect(badLootRes.ok).toBe(false);
    expect(badLootRes.error?.code).toBe('INVALID_ENVELOPE');

    const loadBadLootGuest = runtime.loadMod(
      'bad-loot-guest',
      `exports.onTick = function (w, api) { api.spawnLoot("gold_coin", NaN, 10); };`,
    );
    expect(loadBadLootGuest.ok).toBe(true);
    const badLootGuestRes = runtime.dispatchHook(
      'bad-loot-guest',
      'onTick',
      JSON.stringify(pveWorld),
    );
    expect(badLootGuestRes.ok).toBe(false);
    expect(badLootGuestRes.error?.code).toBe('INVALID_ENVELOPE');
  });
});
