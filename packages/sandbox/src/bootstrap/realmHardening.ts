/**
 * Guest bootstrap section 1-4:
 * Captures & uncurries all built-in intrinsics BEFORE locking down prototypes
 * or running untrusted Mod code, removes dynamic codegen / Proxy / Reflect / GC
 * globals, guards prototype mutation against internal-slot spoofing, and freezes
 * core prototypes & intrinsics.
 */
export const REALM_HARDENING_SCRIPT = `
  // -------------------------------------------------------------------------
  // 1. Capture & uncurry ALL built-in references BEFORE locking down or
  //    running Mod code (Bound Function Exotic Objects perform zero property
  //    lookups at call time, defeating Function.prototype.call shadowing).
  // -------------------------------------------------------------------------
  const FnProto = Function.prototype;
  const fnBind = FnProto.bind;
  const fnCall = FnProto.call;
  const fnApply = FnProto.apply;
  const uncurryThis = fnBind.bind(fnCall);

  const ObjectCtor = Object;
  const ObjectProto = Object.prototype;
  const ArrayProto = Array.prototype;
  const ObjectCreate = Object.create;
  const objectKeys = Object.keys;
  const defineProperty = Object.defineProperty;
  const freeze = Object.freeze;
  const getPrototypeOf = Object.getPrototypeOf;
  const origSetPrototypeOf = Object.setPrototypeOf;
  const getOwnPropertyNames = Object.getOwnPropertyNames;
  const getOwnPropertySymbols = Object.getOwnPropertySymbols;
  const getOwnPropertyDescriptor = Object.getOwnPropertyDescriptor;
  const hasOwn = uncurryThis(ObjectProto.hasOwnProperty);
  const objToString = uncurryThis(ObjectProto.toString);
  const protoAccessorDesc = getOwnPropertyDescriptor(ObjectProto, "__proto__");
  const origProtoGet = protoAccessorDesc && protoAccessorDesc.get;
  const origProtoSet =
    protoAccessorDesc && typeof protoAccessorDesc.set === "function"
      ? uncurryThis(protoAccessorDesc.set)
      : null;
  const SymbolToStringTag = Symbol.toStringTag;
  const WeakSetCtor = WeakSet;
  const weakSetAdd = uncurryThis(WeakSet.prototype.add);
  const weakSetHas = uncurryThis(WeakSet.prototype.has);
  const ArrayBufferIsView = ArrayBuffer.isView;
  const isArray = Array.isArray;
  const JSONObj = JSON;
  const JSONParse = JSON.parse;
  const JSONStringify = JSON.stringify;
  const MathObj = Math;
  const MathHypot = Math.hypot;
  const MathAtan2 = Math.atan2;
  const MathMin = Math.min;
  const MathMax = Math.max;
  const MathFloor = Math.floor;
  const MathImul = Math.imul;
  const NumberFn = Number;
  const NumberIsFinite = Number.isFinite;
  const NumberIsNaN = Number.isNaN;
  const StringFn = String;
  const ErrorCtor = Error;
  const TypeErrorCtor = TypeError;
  const stringCharCodeAt = uncurryThis(String.prototype.charCodeAt);
  const stringSlice = uncurryThis(String.prototype.slice);

  const GenFnProto = getPrototypeOf(function* () {});
  const AsyncFnProto = getPrototypeOf(async function () {});
  const AsyncGenFnProto = getPrototypeOf(async function* () {});

  // -------------------------------------------------------------------------
  // 2. Lock .constructor on ALL 5 prototypes via Object.defineProperty
  //    (NEVER direct assignment, which throws on non-writable prototypes)
  // -------------------------------------------------------------------------
  const ctorProtos = [ObjectProto, FnProto, GenFnProto, AsyncFnProto, AsyncGenFnProto];
  for (let i = 0; i < ctorProtos.length; i++) {
    defineProperty(ctorProtos[i], "constructor", {
      value: undefined,
      writable: false,
      configurable: false,
    });
  }

  // -------------------------------------------------------------------------
  // 3. Remove dynamic codegen, Proxy/Reflect trap, and GC non-determinism globals
  // -------------------------------------------------------------------------
  delete globalThis.eval;
  delete globalThis.Function;
  delete globalThis.Proxy;
  delete globalThis.Reflect;
  delete globalThis.WeakRef;
  delete globalThis.FinalizationRegistry;

  // -------------------------------------------------------------------------
  // 4. Guard prototype mutation against internal-slot spoofing, then freeze
  //    core prototypes & intrinsics and lock globalThis.JSON
  // -------------------------------------------------------------------------
  const exoticProtoMutated = new WeakSetCtor();

  function recordNonPlainProtoMutation(target) {
    if (target !== null && (typeof target === "object" || typeof target === "function")) {
      const curProto = getPrototypeOf(target);
      if (curProto !== ObjectProto && curProto !== null && curProto !== ArrayProto) {
        weakSetAdd(exoticProtoMutated, target);
      }
    }
  }

  function guardedSetPrototypeOf(target, proto) {
    recordNonPlainProtoMutation(target);
    return origSetPrototypeOf(target, proto);
  }
  defineProperty(ObjectCtor, "setPrototypeOf", {
    value: guardedSetPrototypeOf,
    writable: false,
    configurable: false,
  });

  if (origProtoSet !== null) {
    function guardedProtoSet(proto) {
      recordNonPlainProtoMutation(this);
      return origProtoSet(this, proto);
    }
    defineProperty(ObjectProto, "__proto__", {
      get: origProtoGet,
      set: guardedProtoSet,
      enumerable: false,
      configurable: false,
    });
  }

  freeze(fnCall);
  freeze(fnApply);
  freeze(fnBind);
  freeze(ObjectProto);
  freeze(ArrayProto);
  freeze(FnProto);
  freeze(GenFnProto);
  freeze(AsyncFnProto);
  freeze(AsyncGenFnProto);
  freeze(MathObj);
  freeze(JSONObj);
  defineProperty(globalThis, "JSON", {
    value: JSONObj,
    writable: false,
    configurable: false,
  });
`;
