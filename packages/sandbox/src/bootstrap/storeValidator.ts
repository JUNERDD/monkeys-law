/**
 * Guest bootstrap exotic-object guard and pure-data recursive store validator
 * (`<= 64 KB`, rejecting `toJSON`, accessors, symbols, circular refs, and
 * prototype-spoofed internal-slot objects).
 */
export const STORE_VALIDATOR_SCRIPT = `
  // O(1), zero-exception guard rejecting ALL prototype-spoofed exotic /
  // C-internal-slot objects (Map, Set, WeakMap, WeakSet, ArrayBuffer,
  // SharedArrayBuffer, TypedArray, DataView, Date, RegExp, Promise, Error,
  // Arguments, Generator, AsyncGenerator, Iterators, boxed primitives) even
  // after Object.setPrototypeOf(x, null) or x.__proto__ = Object.prototype.
  function isExoticInternalSlotObject(val, expectArray) {
    if (weakSetHas(exoticProtoMutated, val)) {
      return true;
    }
    if (SymbolToStringTag in val) {
      return true;
    }
    if (ArrayBufferIsView(val)) {
      return true;
    }
    const tag = objToString(val);
    return expectArray ? tag !== "[object Array]" : tag !== "[object Object]";
  }

  // Pure-data recursive traverser for store <= 64 KB.
  // Strictly IGNORES custom toJSON and rejects functions, symbols, circular refs,
  // accessors, exotic prototypes, prototype-spoofed internal-slot objects,
  // and any own or inherited 'toJSON' property.
  function measurePureStore(root, maxBytes) {
    const ancestors = [];
    let totalBytes = 0;

    function addBytes(n) {
      totalBytes += n;
      return totalBytes <= maxBytes;
    }

    function walk(val, depth) {
      if (depth > MAX_TRAVERSE_DEPTH) {
        return false;
      }
      if (val === null || val === undefined) {
        return addBytes(4);
      }
      const t = typeof val;
      if (t === "boolean") {
        return addBytes(val ? 4 : 5);
      }
      if (t === "number") {
        if (!NumberIsFinite(val)) {
          return addBytes(4);
        }
        return addBytes(StringFn(val).length);
      }
      if (t === "string") {
        const sb = jsonStringByteLength(val, maxBytes - totalBytes);
        if (sb < 0) {
          return false;
        }
        return addBytes(sb);
      }
      if (t === "function" || t === "symbol" || t === "bigint") {
        return false;
      }

      // Reject circular references via active ancestor stack
      for (let i = 0; i < ancestors.length; i++) {
        if (ancestors[i] === val) {
          return false;
        }
      }

      const isArr = isArray(val);
      const proto = getPrototypeOf(val);
      if (isArr) {
        if (proto !== ArrayProto) {
          return false;
        }
      } else if (proto !== ObjectProto && proto !== null) {
        return false;
      }

      // Reject any own or inherited 'toJSON' property
      if ("toJSON" in val) {
        return false;
      }

      // Reject any own symbol properties
      if (getOwnPropertySymbols(val).length > 0) {
        return false;
      }

      // Reject prototype-spoofed C-internal-slot & exotic objects
      if (isExoticInternalSlotObject(val, isArr)) {
        return false;
      }

      ancestors[ancestors.length] = val;

      if (isArr) {
        const len = val.length;
        // Each element takes at least 2 bytes (1 value + separator) except last
        if (len > maxBytes || !addBytes(2)) {
          ancestors.length -= 1;
          return false;
        }
        // Check all own property names (catches non-enumerable & expando keys)
        const ownNames = getOwnPropertyNames(val);
        for (let i = 0; i < ownNames.length; i++) {
          const name = ownNames[i];
          if (name === "toJSON") {
            ancestors.length -= 1;
            return false;
          }
          if (name === "length") {
            continue;
          }
          const desc = getOwnPropertyDescriptor(val, name);
          if (!desc || desc.get !== undefined || desc.set !== undefined) {
            ancestors.length -= 1;
            return false;
          }
          // Reject non-index expando keys on arrays to prevent hidden data storage
          const idx = NumberFn(name);
          if (!(idx >= 0 && idx < len && StringFn(idx) === name)) {
            ancestors.length -= 1;
            return false;
          }
        }
        for (let i = 0; i < len; i++) {
          if (i > 0 && !addBytes(1)) {
            ancestors.length -= 1;
            return false;
          }
          const desc = getOwnPropertyDescriptor(val, i);
          if (!desc) {
            if (!addBytes(4)) {
              ancestors.length -= 1;
              return false;
            }
          } else {
            if (desc.get !== undefined || desc.set !== undefined) {
              ancestors.length -= 1;
              return false;
            }
            if (!walk(desc.value, depth + 1)) {
              ancestors.length -= 1;
              return false;
            }
          }
        }
        ancestors.length -= 1;
        return true;
      }

      if (!addBytes(2)) {
        ancestors.length -= 1;
        return false;
      }
      // Inspect ALL own property names (enumerable + non-enumerable)
      const names = getOwnPropertyNames(val);
      for (let i = 0; i < names.length; i++) {
        const key = names[i];
        if (key === "toJSON") {
          ancestors.length -= 1;
          return false;
        }
        if (i > 0 && !addBytes(1)) {
          ancestors.length -= 1;
          return false;
        }
        const kb = jsonStringByteLength(key, maxBytes - totalBytes);
        if (kb < 0 || !addBytes(kb + 1)) {
          ancestors.length -= 1;
          return false;
        }
        const desc = getOwnPropertyDescriptor(val, key);
        if (!desc || desc.get !== undefined || desc.set !== undefined) {
          ancestors.length -= 1;
          return false;
        }
        if (!walk(desc.value, depth + 1)) {
          ancestors.length -= 1;
          return false;
        }
      }
      ancestors.length -= 1;
      return true;
    }

    return walk(root, 0);
  }
`;
