/**
 * Guest bootstrap dispatch entrypoints (`__dispatch`, `__resetRound`),
 * recursive snapshot `deepFreeze`, and Host-private registration/guard-reset
 * closures returned only through `evalCode`.
 */
export const DISPATCH_BRIDGE_SCRIPT = `
  let cachedWorldJson = null;
  let cachedWorld = null;

  function __resetRound(roundIndex, matchSeed) {
    if (dispatching) {
      throw new ErrorCtor("Reentrant __resetRound is not allowed");
    }
    store = {};
    entitySeq = 0;
    zoneSeq = 0;
    roundTick = 0;
    cachedWorldJson = null;
    cachedWorld = null;
    rngFn = createMulberry32(hash32(matchSeed, roundIndex, MOD_ID));
  }

  function normalizeWorldPve(rawPve) {
    if (rawPve === null || typeof rawPve !== "object" || isArray(rawPve)) {
      return undefined;
    }
    const missionId = typeof rawPve.missionId === "string" ? stringSlice(rawPve.missionId, 0, 64) : "";
    const zoneIndex = NumberIsFinite(rawPve.zoneIndex)
      ? MathMax(0, MathMin(32, MathFloor(rawPve.zoneIndex)))
      : 0;
    const waveIndex = NumberIsFinite(rawPve.waveIndex)
      ? MathMax(0, MathMin(32, MathFloor(rawPve.waveIndex)))
      : 0;
    const bossId =
      typeof rawPve.bossId === "string" && rawPve.bossId.length > 0
        ? stringSlice(rawPve.bossId, 0, 64)
        : null;
    const bossHpPct = NumberIsFinite(rawPve.bossHpPct)
      ? MathMax(0, MathMin(100, rawPve.bossHpPct))
      : null;
    const bossPhase = NumberIsFinite(rawPve.bossPhase)
      ? MathMax(0, MathMin(10, MathFloor(rawPve.bossPhase)))
      : 0;
    return freeze({
      missionId: missionId,
      zoneIndex: zoneIndex,
      waveIndex: waveIndex,
      bossId: bossId,
      bossHpPct: bossHpPct,
      bossPhase: bossPhase,
    });
  }

  function deepFreeze(val) {
    if (val === null || typeof val !== "object") {
      return val;
    }
    if (isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        deepFreeze(val[i]);
      }
    } else {
      const keys = objectKeys(val);
      for (let i = 0; i < keys.length; i++) {
        deepFreeze(val[keys[i]]);
      }
    }
    return freeze(val);
  }

  function __dispatch(hookName, worldJson, eventJson) {
    if (dispatching) {
      throw new ErrorCtor("Reentrant __dispatch is not allowed");
    }
    const hookFn = hasOwn(hooks, hookName) ? hooks[hookName] : undefined;
    if (typeof hookFn !== "function") {
      return '{"cmds":[]}';
    }

    let world;
    if (typeof worldJson === "string" && cachedWorldJson === worldJson && cachedWorld !== null) {
      world = cachedWorld;
    } else {
      const rawParsedWorld = JSONParse(worldJson);
      if (rawParsedWorld !== null && typeof rawParsedWorld === "object" && !isArray(rawParsedWorld)) {
        if (hasOwn(rawParsedWorld, "pve")) {
          const cleanPve = normalizeWorldPve(rawParsedWorld.pve);
          if (cleanPve === undefined) {
            delete rawParsedWorld.pve;
          } else {
            rawParsedWorld.pve = cleanPve;
          }
        }
      }
      const parsedWorld = deepFreeze(rawParsedWorld);
      if (typeof worldJson === "string" && parsedWorld !== null && typeof parsedWorld === "object") {
        cachedWorldJson = worldJson;
        cachedWorld = parsedWorld;
      } else {
        cachedWorldJson = null;
        cachedWorld = null;
      }
      world = parsedWorld;
    }
    const worldTick = world && typeof world.tick === "number" ? world.tick : -1;
    const hasEvent = eventJson !== undefined && eventJson !== "";
    const ev = hasEvent ? deepFreeze(JSONParse(eventJson)) : undefined;

    const queue = [];
    activeQueue = queue;
    activeQueueCount = 0;
    activeQueueBytes = 10; // {"cmds":[]}
    batchOverflow = false;
    dispatching = true;

    const currentRoundTick = roundTick;

    try {
      if (hookName === "onRoundStart" || hookName === "onTick") {
        hookFn(world, api, store);
      } else {
        hookFn(ev, world, api, store);
      }
    } finally {
      activeQueue = null;
      activeQueueBytes = 0;
      dispatching = false;
      if (hookName === "onTick") {
        roundTick += 1;
      }
    }

    // Guest-side pre-return checks BEFORE returning string to Host
    if (batchOverflow || queue.length > MAX_COMMANDS) {
      return ERR_BATCH_TOO_LARGE;
    }

    // queue and env contain only pure null-prototype snapshots created by pushCmd(),
    // so JSONStringify cannot invoke any user code (toJSON, getters, or Proxy traps).
    const env = ObjectCreate(null);
    env.cmds = queue;
    const outJson = JSONStringify(env);
    if (typeof outJson !== "string") {
      return '{"cmds":[]}';
    }
    if (outJson.length > MAX_BATCH_BYTES) {
      return ERR_BATCH_TOO_LARGE;
    }
    if (outJson.length > MAX_BATCH_BYTES / 3 && utf8ByteLength(outJson) > MAX_BATCH_BYTES) {
      return ERR_BATCH_TOO_LARGE;
    }

    // Defense-in-depth: validate store as the very final gate after serialization
    // so zero user code can mutate store after measurePureStore completes.
    const shouldCheckStore =
      hookName === "onRoundStart" ||
      currentRoundTick === 0 ||
      currentRoundTick % STORE_CHECK_INTERVAL === 0 ||
      (worldTick >= 0 && (worldTick === 0 || worldTick % STORE_CHECK_INTERVAL === 0));

    if (shouldCheckStore) {
      if (!measurePureStore(store, MAX_STORE_BYTES)) {
        return ERR_STORE_TOO_LARGE;
      }
    }

    return outJson;
  }

  // Expose __dispatch and __resetRound non-writable, non-configurable on globalThis
  defineProperty(globalThis, "__dispatch", {
    value: __dispatch,
    writable: false,
    configurable: false,
  });
  defineProperty(globalThis, "__resetRound", {
    value: __resetRound,
    writable: false,
    configurable: false,
  });

  // Private Host-only helpers returned ONLY via evalCode (never exposed on globalThis)
  function registerModExports(modExports) {
    if (registered) {
      throw new ErrorCtor("Mod exports already registered");
    }
    registered = true;
    const names = [];
    if (modExports && typeof modExports === "object") {
      for (let i = 0; i < ALLOWED_HOOKS.length; i++) {
        const hookName = ALLOWED_HOOKS[i];
        if (hasOwn(modExports, hookName) && typeof modExports[hookName] === "function") {
          hooks[hookName] = modExports[hookName];
          names[names.length] = hookName;
        }
      }
    }
    freeze(hooks);
    return JSONStringify(names);
  }

  // Called ONLY by Host after an uncatchable QuickJS interrupt/OOM unwinds
  // past finally blocks, so subsequent dispatches do not see stale dispatching=true.
  function resetDispatchGuard() {
    activeQueue = null;
    activeQueueCount = 0;
    activeQueueBytes = 0;
    batchOverflow = false;
    dispatching = false;
    cachedWorldJson = null;
    cachedWorld = null;
  }

  return [registerModExports, resetDispatchGuard];
`;
