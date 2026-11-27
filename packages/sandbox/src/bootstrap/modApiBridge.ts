/**
 * Guest bootstrap closure-isolated per-mod state, command queue budget gate,
 * and frozen deterministic `ModApi` object reused across ticks.
 */
export const MOD_API_BRIDGE_SCRIPT = `
  // Mutable per-mod runtime state (strictly inside private closure)
  let store = {};
  let entitySeq = 0;
  let zoneSeq = 0;
  let roundTick = 0;
  let rngFn = createMulberry32(hash32(0, 0, MOD_ID));

  let activeQueue = null;
  let activeQueueCount = 0;
  let activeQueueBytes = 0;
  let batchOverflow = false;
  let dispatching = false;
  let registered = false;
  const hooks = {};

  function pushCmd(cmd) {
    if (activeQueue === null) {
      return;
    }
    if (batchOverflow || activeQueueCount >= MAX_COMMANDS) {
      batchOverflow = true;
      return;
    }
    const snapped = snapshotPureCommand(cmd);
    if (batchOverflow || snapped === null) {
      batchOverflow = true;
      return;
    }
    activeQueue[activeQueueCount] = snapped;
    activeQueueCount += 1;
  }

  // Single frozen deterministic ModApi object reused across ticks (zero per-tick alloc)
  const api = freeze({
    // Entities, Items, Weapons, Loot & Zones (8)
    spawnEntity: function (opts) {
      entitySeq += 1;
      const id = MOD_ID + ":e:" + entitySeq;
      pushCmd({ type: "spawnEntity", id: id, opts: opts });
      return id;
    },
    updateEntity: function (entityId, patch) {
      pushCmd({ type: "updateEntity", entityId: entityId, patch: patch });
    },
    destroyEntity: function (entityId) {
      pushCmd({ type: "destroyEntity", entityId: entityId });
    },
    spawnItem: function (kind, x, y) {
      if (activeQueue === null) {
        return null;
      }
      entitySeq += 1;
      const id = MOD_ID + ":e:" + entitySeq;
      pushCmd({ type: "spawnItem", id: id, kind: kind, x: x, y: y });
      return id;
    },
    spawnLoot: function (lootKind, x, y, z) {
      if (activeQueue === null) {
        return null;
      }
      entitySeq += 1;
      const id = MOD_ID + ":e:" + entitySeq;
      if (z === undefined) {
        pushCmd({ type: "spawnLoot", lootKind: lootKind, x: x, y: y });
      } else {
        pushCmd({ type: "spawnLoot", lootKind: lootKind, x: x, y: y, z: z });
      }
      return id;
    },
    giveWeapon: function (playerId, kind, uses) {
      if (uses === undefined) {
        pushCmd({ type: "giveWeapon", playerId: playerId, kind: kind });
      } else {
        pushCmd({ type: "giveWeapon", playerId: playerId, kind: kind, uses: uses });
      }
    },
    spawnZone: function (opts) {
      zoneSeq += 1;
      const id = MOD_ID + ":z:" + zoneSeq;
      pushCmd({ type: "spawnZone", id: id, opts: opts });
      return id;
    },
    destroyZone: function (zoneId) {
      pushCmd({ type: "destroyZone", zoneId: zoneId });
    },

    // Forces, Damage, Ultimate & Space (6)
    applyImpulse: function (targetId, ix, iy) {
      pushCmd({ type: "applyImpulse", targetId: targetId, ix: ix, iy: iy });
    },
    applyRadialForce: function (x, y, radius, strength, opts) {
      if (opts === undefined) {
        pushCmd({ type: "applyRadialForce", x: x, y: y, radius: radius, strength: strength });
      } else {
        pushCmd({ type: "applyRadialForce", x: x, y: y, radius: radius, strength: strength, opts: opts });
      }
    },
    addDamage: function (playerId, delta) {
      pushCmd({ type: "addDamage", playerId: playerId, delta: delta });
    },
    addUltimateCharge: function (playerId, delta) {
      pushCmd({ type: "addUltimateCharge", playerId: playerId, delta: delta });
    },
    swapPlayers: function (playerAId, playerBId) {
      pushCmd({ type: "swapPlayers", playerAId: playerAId, playerBId: playerBId });
    },
    teleportPlayer: function (playerId, x, y) {
      pushCmd({ type: "teleportPlayer", playerId: playerId, x: x, y: y });
    },

    // Player Comedic Modifiers (4)
    setPlayerMod: function (playerId, key, value, durationSec) {
      if (durationSec === undefined) {
        pushCmd({ type: "setPlayerMod", playerId: playerId, key: key, value: value });
      } else {
        pushCmd({ type: "setPlayerMod", playerId: playerId, key: key, value: value, durationSec: durationSec });
      }
    },
    clearPlayerMod: function (playerId, key) {
      if (key === undefined) {
        pushCmd({ type: "clearPlayerMod", playerId: playerId });
      } else {
        pushCmd({ type: "clearPlayerMod", playerId: playerId, key: key });
      }
    },
    setGlobalPlayerMod: function (key, value, durationSec) {
      if (durationSec === undefined) {
        pushCmd({ type: "setGlobalPlayerMod", key: key, value: value });
      } else {
        pushCmd({ type: "setGlobalPlayerMod", key: key, value: value, durationSec: durationSec });
      }
    },
    setTeamMod: function (team, key, value, durationSec) {
      if (durationSec === undefined) {
        pushCmd({ type: "setTeamMod", team: team, key: key, value: value });
      } else {
        pushCmd({ type: "setTeamMod", team: team, key: key, value: value, durationSec: durationSec });
      }
    },

    // Arena Rules (2)
    setArenaRule: function (patch) {
      pushCmd({ type: "setArenaRule", patch: patch });
    },
    pulseArenaShrink: function (deltaRadius) {
      pushCmd({ type: "pulseArenaShrink", deltaRadius: deltaRadius });
    },

    // Sensory Feedback (4)
    playSfx: function (sfxId, opts) {
      if (opts === undefined) {
        pushCmd({ type: "playSfx", sfxId: sfxId });
      } else {
        pushCmd({ type: "playSfx", sfxId: sfxId, opts: opts });
      }
    },
    spawnParticles: function (x, y, preset, opts) {
      if (opts === undefined) {
        pushCmd({ type: "spawnParticles", x: x, y: y, preset: preset });
      } else {
        pushCmd({ type: "spawnParticles", x: x, y: y, preset: preset, opts: opts });
      }
    },
    screenShake: function (intensity, durationSec) {
      if (durationSec === undefined) {
        pushCmd({ type: "screenShake", intensity: intensity });
      } else {
        pushCmd({ type: "screenShake", intensity: intensity, durationSec: durationSec });
      }
    },
    announce: function (text, tone, textZh) {
      const cmd = { type: "announce", text: text };
      if (tone !== undefined) {
        cmd.tone = tone;
      }
      if (textZh !== undefined) {
        cmd.textZh = textZh;
      }
      pushCmd(cmd);
    },

    // Pure Deterministic Helpers (4)
    rng: function () {
      return rngFn();
    },
    dist: function (ax, ay, bx, by) {
      if (!NumberIsFinite(ax) || !NumberIsFinite(ay) || !NumberIsFinite(bx) || !NumberIsFinite(by)) {
        return 0;
      }
      return MathHypot(bx - ax, by - ay);
    },
    angle: function (ax, ay, bx, by) {
      if (!NumberIsFinite(ax) || !NumberIsFinite(ay) || !NumberIsFinite(bx) || !NumberIsFinite(by)) {
        return 0;
      }
      return MathAtan2(by - ay, bx - ax);
    },
    clamp: function (value, min, max) {
      if (NumberIsNaN(value)) {
        return min;
      }
      return MathMin(max, MathMax(min, value));
    },
  });
`;
