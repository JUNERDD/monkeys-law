import type { getArenaEventDef, getMapCatalogEntry } from '@monkeys-law/shared';
import type { ActiveArenaEventState, WorldState } from '../world.js';

export type ArenaEventDef = ReturnType<typeof getArenaEventDef>;
export type ArenaMapSizeTier = ReturnType<typeof getMapCatalogEntry>['sizeTier'];

export interface ArenaEventHandler {
  getTargetCount(sizeTier: ArenaMapSizeTier): number;
  readonly usesDirection?: boolean;
  onTelegraphStart?(world: WorldState, ev: ActiveArenaEventState, def: ArenaEventDef): void;
  onActiveStart?(world: WorldState, ev: ActiveArenaEventState): void;
  stepActive?(world: WorldState, ev: ActiveArenaEventState, activeElapsed: number): void;
}
