export type {
  InstantiatedPlatform,
  InstantiatedProp,
  PlatformBlueprint,
  PropAnchorBlueprint,
  StageLayout,
  StageSecretAlcove,
} from './stageLayouts/types.js';
export {
  STAGE_PLATFORM_BLUEPRINTS,
  STAGE_PROP_ANCHORS,
  STAGE_SECRET_ALCOVES,
  createPropFromAnchor,
  createStagePlatforms,
  createStageProps,
  getStageLayout,
  getStagePropAnchors,
  getStageSecretAlcoves,
} from './stageLayouts/registry.js';
