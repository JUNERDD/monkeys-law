export {
  commitPlayerSketch,
  eraseSketchPlatformAtIndex,
  isSketchNearSolidWall,
  type CommitSketchResult,
} from './sketch/sketchCommit.js';
export {
  grantChalkOnCombatHit,
  stepSketchBots,
  stepSketchSimulation,
  tryAbsorbWithSketchShield,
} from './sketch/sketchLifecycle.js';
