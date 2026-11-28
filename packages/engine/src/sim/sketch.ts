export {
  commitPlayerSketch,
  eraseSketchPlatformAtIndex,
  isSketchNearSolidWall,
  type CommitSketchResult,
} from './sketch/sketchCommit.js';
export { stepSketchBots } from './sketch/sketchBots.js';
export {
  clearSketchModeState,
  grantChalkOnCombatHit,
  pruneBrokenSketchConstructs,
  stepReflectiveInkWalls,
  stepSketchSimulation,
  tryAbsorbWithSketchShield,
} from './sketch/sketchLifecycle.js';
