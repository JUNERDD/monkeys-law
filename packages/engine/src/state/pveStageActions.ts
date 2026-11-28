import {
  clamp,
  getWalkableTownStage,
  isPveMatchMode,
  type ConservedEpochState,
  type ForgedPveGear,
  type InteractTownPropMessage,
  type MainChapterId,
  type SideQuestId,
  type SkipStageCutsceneMessage,
  type TownMoveIntentMessage,
} from '@monkeys-law/shared';
import {
  HERO_MAX_POCKET_CONSUMABLES,
  ensureHeroProgress,
  interactTownProp,
  setTownMoveIntent,
  skipActiveStageCutscene,
  syncHeroCombatStats,
} from '../sim/pve.js';
import {
  findPlayer,
  isPveSquadHero,
  recomputeAllModifiers,
  type WorldState,
} from '../sim/world.js';
import {
  cloneEpochState,
  mergeEpochState,
  syncDerivedChallengerUnlocks,
} from './epochTransition.js';
import type { PveTransitionContext } from './pveTransitions.js';
import { recomputeUnlockedMapNodes, type PersistentWorldMapStore } from './pveWorldMap.js';
import { isRoomMember } from './rosterQueries.js';

export function applyDirectorEpochState(
  world: WorldState,
  store: PersistentWorldMapStore,
  completedChapters: readonly MainChapterId[],
  completedSideQuests: readonly SideQuestId[],
  state: ConservedEpochState,
  markRoomStateDirty: () => void,
): void {
  const next = mergeEpochState(store.epochState, state);
  store.pvpSketchBrawlMatches = clamp(
    Math.max(store.pvpSketchBrawlMatches, next.sketchBrawlMatches ?? 0),
    0,
    9999,
  );
  if (store.pvpSketchBrawlMatches > 0) {
    next.sketchBrawlMatches = store.pvpSketchBrawlMatches;
  }
  syncDerivedChallengerUnlocks(next, completedSideQuests, store.pvpSketchBrawlMatches);
  store.epochState = next;
  const graph = recomputeUnlockedMapNodes(
    store.completedNodeIds,
    completedChapters,
    completedSideQuests,
    store.unlockedNodeIds,
    next.cycle,
  );
  store.completedNodeIds = graph.completedNodeIds;
  store.unlockedNodeIds = graph.unlockedNodeIds;
  if (world.pve) {
    world.pve.epochState = cloneEpochState(next);
    world.pve.completedNodeIds = [...graph.completedNodeIds];
    world.pve.unlockedNodeIds = [...graph.unlockedNodeIds];
    recomputeAllModifiers(world);
  }
  markRoomStateDirty();
}

export function recordDirectorSketchBrawl(
  world: WorldState,
  store: PersistentWorldMapStore,
  completedSideQuests: readonly SideQuestId[],
): ConservedEpochState {
  store.pvpSketchBrawlMatches = clamp(
    Math.max(store.pvpSketchBrawlMatches, store.epochState.sketchBrawlMatches ?? 0) + 1,
    0,
    9999,
  );
  store.epochState.sketchBrawlMatches = store.pvpSketchBrawlMatches;
  syncDerivedChallengerUnlocks(store.epochState, completedSideQuests, store.pvpSketchBrawlMatches);
  if (world.pve) {
    world.pve.epochState = cloneEpochState(store.epochState);
  }
  return cloneEpochState(store.epochState);
}

export type PveStageActionMessage =
  | SkipStageCutsceneMessage
  | InteractTownPropMessage
  | TownMoveIntentMessage;

/**
 * Applies forged gear and pocket consumable deltas from a Crossroads resolution to all squad heroes.
 */
export function applyCrossroadsGearAndConsumables(
  world: WorldState,
  forgedGear?: ForgedPveGear,
  consumableDeltas?: { readonly potionsDelta?: number; readonly tonicsDelta?: number },
): void {
  const pve = world.pve;
  if (!pve) return;
  if (forgedGear) {
    const gear = { ...forgedGear };
    if (!pve.forgedGear.some((g) => g.id === gear.id) && pve.forgedGear.length < 24) {
      pve.forgedGear.push(gear);
    }
    for (const hero of world.players) {
      if (!isPveSquadHero(hero)) continue;
      const prog = ensureHeroProgress(pve, hero.id);
      if (gear.slot === 'weapon') {
        if (!prog.unlockedWeaponIds.includes(gear.id) && prog.unlockedWeaponIds.length < 32) {
          prog.unlockedWeaponIds.push(gear.id);
        }
        prog.equippedWeaponId = gear.id;
      } else {
        if (!prog.unlockedCompanionIds.includes(gear.id) && prog.unlockedCompanionIds.length < 16) {
          prog.unlockedCompanionIds.push(gear.id);
        }
        prog.equippedCompanionId = gear.id;
      }
      syncHeroCombatStats(world, hero);
    }
  }
  if (consumableDeltas) {
    for (const hero of world.players) {
      if (!isPveSquadHero(hero)) continue;
      const prog = ensureHeroProgress(pve, hero.id);
      if (consumableDeltas.potionsDelta) {
        prog.potions = clamp(
          prog.potions + consumableDeltas.potionsDelta,
          0,
          HERO_MAX_POCKET_CONSUMABLES,
        );
      }
      if (consumableDeltas.tonicsDelta) {
        prog.tonics = clamp(
          prog.tonics + consumableDeltas.tonicsDelta,
          0,
          HERO_MAX_POCKET_CONSUMABLES,
        );
      }
      syncHeroCombatStats(world, hero);
    }
  }
}

/**
 * Handles live in-stage PvE actions (`SKIP_STAGE_CUTSCENE`, `INTERACT_TOWN_PROP`,
 * `TOWN_MOVE_INTENT`) for `MatchMachine.handlePveStageAction`.
 */
export function handlePveStageActionImpl(
  ctx: PveTransitionContext,
  clientId: string,
  msg: PveStageActionMessage,
): boolean {
  if (!isPveMatchMode(ctx.getConfig().matchMode) || !ctx.world.pve) {
    return false;
  }

  switch (msg.type) {
    case 'SKIP_STAGE_CUTSCENE': {
      if (!ctx.roster.isAuthorizedPveActor(clientId)) {
        return false;
      }
      const skipped = skipActiveStageCutscene(ctx.world, msg.scriptId);
      if (skipped) {
        ctx.syncPersistentFromWorld();
        ctx.markRoomStateDirty();
      }
      return skipped;
    }

    case 'INTERACT_TOWN_PROP': {
      const town = ctx.world.pve.walkableTown;
      const actor = findPlayer(ctx.world, clientId);
      if (
        ctx.world.phase !== 'PVE_TOWN' ||
        !town ||
        !actor ||
        !isRoomMember(actor) ||
        actor.isBot ||
        !actor.connected ||
        actor.lifecycle !== 'ALIVE'
      ) {
        return false;
      }
      const propDef = getWalkableTownStage(town.townId).props.find((p) => p.propId === msg.propId);
      if (!propDef) {
        return false;
      }
      if (
        (propDef.kind === 'rift_gate' || propDef.serviceKind === 'world_map') &&
        !ctx.roster.isAuthorizedPveActor(clientId)
      ) {
        return false;
      }
      const res = interactTownProp(ctx.world, clientId, msg.propId);
      if (res.ok && !res.walkingToProp) {
        ctx.syncPersistentFromWorld();
        ctx.markRoomStateDirty();
      }
      return res.ok;
    }

    case 'TOWN_MOVE_INTENT': {
      const actor = findPlayer(ctx.world, clientId);
      if (
        ctx.world.phase !== 'PVE_TOWN' ||
        !actor ||
        !isRoomMember(actor) ||
        actor.isBot ||
        !actor.connected ||
        actor.lifecycle !== 'ALIVE'
      ) {
        return false;
      }
      return setTownMoveIntent(ctx.world, clientId, msg.targetX, msg.targetZ);
    }
  }
}
