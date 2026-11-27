import type { EffectivePlayerMods, ModModifierRegistry } from './playerTypes.js';

export function createModModifierRegistry(): ModModifierRegistry {
  return {
    playerMods: new Map(),
    arenaRules: new Map(),
    insertionOrder: [],
  };
}

export function clearModModifierRegistry(registry: ModModifierRegistry): void {
  registry.playerMods.clear();
  registry.arenaRules.clear();
  registry.insertionOrder.length = 0;
}

export function trackModInRegistry(registry: ModModifierRegistry, modId: string): void {
  if (!registry.insertionOrder.includes(modId)) {
    registry.insertionOrder.push(modId);
  }
}

export function removeModFromRegistry(registry: ModModifierRegistry, modId: string): void {
  registry.playerMods.delete(modId);
  registry.arenaRules.delete(modId);
  const idx = registry.insertionOrder.indexOf(modId);
  if (idx !== -1) {
    registry.insertionOrder.splice(idx, 1);
  }
}

export function createDefaultEffectivePlayerMods(): EffectivePlayerMods {
  return {
    scale: 1,
    speedMult: 1,
    dashPowerMult: 1,
    dashCooldownMult: 1,
    knockbackTakenMult: 1,
    bounciness: 1,
    jumpMult: 1,
    gravityMult: 1,
    damageDealtMult: 1,
    invertControls: false,
    slippery: false,
    badgeEmoji: null,
  };
}
