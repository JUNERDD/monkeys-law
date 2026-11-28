import { stepFallAndKo, stepPhysics, type TickPhysicsEvents } from '../physics.js';
import { stepPveSimulation, stepStageCutscene, stepWalkableTown } from '../pve.js';
import type { WorldState } from '../world.js';

/**
 * Executes phase-specific physics, walkable-town simulation, PvE encounters,
 * and deterministic 30Hz StageBeat cutscene advancement for the current tick.
 */
export function stepPhasePhysicsAndPve(
  world: WorldState,
  preStepEvents: TickPhysicsEvents,
): TickPhysicsEvents {
  if (world.phase === 'LOBBY_WARMUP' || world.phase === 'ROUND_ACTIVE') {
    const stepEvs = stepPhysics(world);
    stepFallAndKo(world, stepEvs);
    if (world.phase === 'ROUND_ACTIVE' && world.pve !== null) {
      stepPveSimulation(world, stepEvs);
      stepStageCutscene(world);
    }
    return preStepEvents.outEvents.length > 0
      ? {
          ...stepEvs,
          outEvents: [...preStepEvents.outEvents, ...stepEvs.outEvents],
        }
      : stepEvs;
  }

  if (world.phase === 'PVE_TOWN' && world.pve !== null) {
    stepWalkableTown(world);
    return preStepEvents;
  }

  if (
    (world.phase === 'CHAPTER_COMPLETE' || world.phase === 'CAMPAIGN_VICTORY') &&
    world.pve?.activeCutscene
  ) {
    if (world.pve.activeCutscene.mode === 'playable_setpiece') {
      stepPhysics(world);
    }
    stepStageCutscene(world);
  }

  return preStepEvents;
}
