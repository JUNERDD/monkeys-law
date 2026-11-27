/**
 * Guest bootstrap eager command snapshotter:
 * Clones queued command payloads into pure, null-prototype JSON data at
 * `pushCmd()` time while enforcing lower-bound batch byte ceilings and rejecting
 * `toJSON`, accessors, functions, symbols, bigints, cycles, non-plain prototypes,
 * and prototype-spoofed internal-slot objects.
 */
export const COMMAND_SNAPSHOT_SCRIPT = `
  function snapshotPureCommand(cmd) {
    let bytes = activeQueueBytes + (activeQueueCount > 0 ? 1 : 0) + 2;
    if (bytes > MAX_BATCH_BYTES) {
      batchOverflow = true;
      return null;
    }
    const ancestors = [];

    function cloneValue(val, nextDepth) {
      if (val === null || val === undefined) {
        bytes += 4;
        if (bytes > MAX_BATCH_BYTES) {
          batchOverflow = true;
          return null;
        }
        return null;
      }
      const vt = typeof val;
      if (vt === "string") {
        bytes += val.length + 2;
        if (bytes > MAX_BATCH_BYTES) {
          batchOverflow = true;
          return null;
        }
        return val;
      }
      if (vt === "number") {
        if (NumberIsFinite(val)) {
          bytes += 1;
          if (bytes > MAX_BATCH_BYTES) {
            batchOverflow = true;
            return null;
          }
          return val;
        }
        bytes += 4;
        if (bytes > MAX_BATCH_BYTES) {
          batchOverflow = true;
          return null;
        }
        return null;
      }
      if (vt === "boolean") {
        bytes += val ? 4 : 5;
        if (bytes > MAX_BATCH_BYTES) {
          batchOverflow = true;
          return null;
        }
        return val;
      }
      if (vt === "function" || vt === "symbol" || vt === "bigint") {
        throw new TypeErrorCtor("Command arguments must contain only pure JSON data.");
      }
      return cloneComplex(val, nextDepth);
    }

    function cloneComplex(val, depth) {
      if (depth > MAX_TRAVERSE_DEPTH) {
        batchOverflow = true;
        return null;
      }
      for (let i = 0; i < ancestors.length; i++) {
        if (ancestors[i] === val) {
          throw new TypeErrorCtor("Circular reference in command arguments.");
        }
      }

      const isArr = isArray(val);
      const proto = getPrototypeOf(val);
      if (isArr) {
        if (proto !== ArrayProto) {
          throw new TypeErrorCtor("Command array arguments must use Array.prototype.");
        }
      } else if (proto !== ObjectProto && proto !== null) {
        throw new TypeErrorCtor("Command object arguments must be plain objects.");
      }

      if ("toJSON" in val) {
        throw new TypeErrorCtor("Command arguments must not define toJSON.");
      }

      if (getOwnPropertySymbols(val).length > 0) {
        throw new TypeErrorCtor("Command arguments must not contain symbol properties.");
      }

      if (isExoticInternalSlotObject(val, isArr)) {
        throw new TypeErrorCtor("Command arguments must be plain JSON objects or arrays.");
      }

      ancestors[ancestors.length] = val;

      try {
        if (isArr) {
          const len = val.length;
          bytes += 2;
          if (len > MAX_BATCH_BYTES || bytes > MAX_BATCH_BYTES) {
            batchOverflow = true;
            return null;
          }
          const ownNames = getOwnPropertyNames(val);
          for (let i = 0; i < ownNames.length; i++) {
            const name = ownNames[i];
            if (name === "toJSON") {
              throw new TypeErrorCtor("Command arguments must not define toJSON.");
            }
            if (name === "length") {
              continue;
            }
            const desc = getOwnPropertyDescriptor(val, name);
            if (desc && (desc.get !== undefined || desc.set !== undefined)) {
              throw new TypeErrorCtor("Command arguments must not contain accessor properties.");
            }
          }
          const outArr = [];
          for (let i = 0; i < len; i++) {
            if (i > 0) {
              bytes += 1;
              if (bytes > MAX_BATCH_BYTES) {
                batchOverflow = true;
                return null;
              }
            }
            const desc = getOwnPropertyDescriptor(val, i);
            if (!desc) {
              bytes += 4;
              if (bytes > MAX_BATCH_BYTES) {
                batchOverflow = true;
                return null;
              }
              outArr[i] = null;
            } else {
              if (desc.get !== undefined || desc.set !== undefined) {
                throw new TypeErrorCtor("Command arguments must not contain accessor properties.");
              }
              const cloned = cloneValue(desc.value, depth + 1);
              if (batchOverflow) {
                return null;
              }
              outArr[i] = cloned;
            }
          }
          return outArr;
        }

        bytes += 2;
        if (bytes > MAX_BATCH_BYTES) {
          batchOverflow = true;
          return null;
        }
        const outObj = ObjectCreate(null);
        const names = getOwnPropertyNames(val);
        let written = 0;
        for (let i = 0; i < names.length; i++) {
          const key = names[i];
          if (key === "toJSON") {
            throw new TypeErrorCtor("Command arguments must not define toJSON.");
          }
          const desc = getOwnPropertyDescriptor(val, key);
          if (!desc) {
            continue;
          }
          if (desc.get !== undefined || desc.set !== undefined) {
            throw new TypeErrorCtor("Command arguments must not contain accessor properties.");
          }
          const pv = desc.value;
          if (!desc.enumerable || pv === undefined) {
            continue;
          }
          bytes += (written > 0 ? 1 : 0) + key.length + 3;
          if (bytes > MAX_BATCH_BYTES) {
            batchOverflow = true;
            return null;
          }
          const cloned = cloneValue(pv, depth + 1);
          if (batchOverflow) {
            return null;
          }
          outObj[key] = cloned;
          written += 1;
        }
        return outObj;
      } finally {
        ancestors.length -= 1;
      }
    }

    // Fast-path the trusted outer command literal constructed by api.*, while
    // validating every guest-supplied argument value identically.
    const outCmd = ObjectCreate(null);
    const topKeys = objectKeys(cmd);
    let topWritten = 0;
    for (let i = 0; i < topKeys.length; i++) {
      const key = topKeys[i];
      const rawVal = cmd[key];
      if (rawVal === undefined) {
        continue;
      }
      bytes += (topWritten > 0 ? 1 : 0) + key.length + 3;
      if (bytes > MAX_BATCH_BYTES) {
        batchOverflow = true;
        return null;
      }
      const cloned = cloneValue(rawVal, 1);
      if (batchOverflow) {
        return null;
      }
      outCmd[key] = cloned;
      topWritten += 1;
    }
    activeQueueBytes = bytes;
    return outCmd;
  }
`;
