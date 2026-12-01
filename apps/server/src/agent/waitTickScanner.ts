import { isTelemetryTrackedActor, type MatchMachine } from '@monkeys-law/engine';
import { ULTIMATE_CHARGE_MAX, getWeaponDef } from '@monkeys-law/shared';

export interface WaitTickScanState {
  readonly prevStocksByPlayer: Map<string, number>;
  readonly prevUltReadyByPlayer: Map<string, boolean>;
  readonly seenHighTierEntityIds: Set<string>;
}

export function scanTickCombatEdges(
  machine: MatchMachine,
  state: WaitTickScanState,
): { readonly anyStockLost: boolean; readonly highTierSpawned: boolean } {
  const world = machine.world;
  let anyStockLost = false;
  for (const member of world.players) {
    if (!isTelemetryTrackedActor(member)) continue;
    const prevStocks = state.prevStocksByPlayer.get(member.id);
    if (prevStocks !== undefined && member.stocks < prevStocks) {
      anyStockLost = true;
    }
    state.prevStocksByPlayer.set(member.id, member.stocks);
  }

  let highTierSpawned = false;
  if (world.phase === 'ROUND_ACTIVE') {
    const liveIds = new Set<string>();
    for (const ent of world.entities) {
      liveIds.add(ent.id);
      if (ent.pickupKind && !state.seenHighTierEntityIds.has(ent.id)) {
        const rarity = getWeaponDef(ent.pickupKind).rarity;
        if (
          rarity === 'rare' ||
          rarity === 'epic' ||
          ent.pickupKind === 'star_orb' ||
          ent.pickupKind === 'ult_core'
        ) {
          state.seenHighTierEntityIds.add(ent.id);
          highTierSpawned = true;
        }
      }
    }
    for (const seenId of state.seenHighTierEntityIds) {
      if (!liveIds.has(seenId)) {
        state.seenHighTierEntityIds.delete(seenId);
      }
    }
  }

  return { anyStockLost, highTierSpawned };
}

export function didCombatantUltimateBecomeReady(
  machine: MatchMachine,
  playerId: string,
  prevUltReadyByPlayer: Map<string, boolean>,
): boolean {
  const me = machine.world.players.find((p) => p.id === playerId);
  if (!me) return false;
  const ultNow = me.ultimateCharge >= ULTIMATE_CHARGE_MAX;
  const ultPrev = prevUltReadyByPlayer.get(playerId) ?? false;
  prevUltReadyByPlayer.set(playerId, ultNow);
  return ultNow && !ultPrev;
}
