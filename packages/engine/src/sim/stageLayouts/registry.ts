import { PROP_STATS } from '@monkeys-law/shared';
import type { MapId } from '@monkeys-law/shared';
import { ASTRAL_COLOSSEUM_PLATFORMS, ASTRAL_COLOSSEUM_PROPS } from './astralColosseum.js';
import {
  CLOCKWORK_HARBOR_PLATFORMS,
  CLOCKWORK_HARBOR_PROPS,
  CLOCKWORK_HARBOR_SECRET_ALCOVES,
} from './clockworkHarbor.js';
import { EMERALD_CANOPY_PLATFORMS, EMERALD_CANOPY_PROPS } from './emeraldCanopy.js';
import { FROSTPEAK_GLACIER_PLATFORMS, FROSTPEAK_GLACIER_PROPS } from './frostpeakGlacier.js';
import { CROWNHOLD_KEEP_PLATFORMS, CROWNHOLD_KEEP_PROPS } from './crownholdKeep.js';
import { MAGMA_FOUNDRY_PLATFORMS, MAGMA_FOUNDRY_PROPS } from './magmaFoundry.js';
import { NEON_ARCADE_PLATFORMS, NEON_ARCADE_PROPS } from './neonArcade.js';
import { OBSIDIAN_THRONE_PLATFORMS, OBSIDIAN_THRONE_PROPS } from './obsidianThrone.js';
import {
  SKY_CITADEL_PLATFORMS,
  SKY_CITADEL_PROPS,
  SKY_CITADEL_SECRET_ALCOVES,
} from './skyCitadel.js';
import {
  SUNKEN_ABYSS_PLATFORMS,
  SUNKEN_ABYSS_PROPS,
  SUNKEN_ABYSS_SECRET_ALCOVES,
} from './sunkenAbyss.js';
import { SUNSPIRE_BAZAAR_PLATFORMS, SUNSPIRE_BAZAAR_PROPS } from './sunspireBazaar.js';
import { WHISPERING_BAMBOO_PLATFORMS, WHISPERING_BAMBOO_PROPS } from './whisperingBamboo.js';
import type {
  InstantiatedPlatform,
  InstantiatedProp,
  PlatformBlueprint,
  PropAnchorBlueprint,
  StageLayout,
  StageSecretAlcove,
} from './types.js';

export const STAGE_PLATFORM_BLUEPRINTS: Readonly<Record<MapId, readonly PlatformBlueprint[]>> = {
  crownhold_keep: CROWNHOLD_KEEP_PLATFORMS,
  sky_citadel: SKY_CITADEL_PLATFORMS,
  magma_foundry: MAGMA_FOUNDRY_PLATFORMS,
  neon_arcade: NEON_ARCADE_PLATFORMS,
  emerald_canopy: EMERALD_CANOPY_PLATFORMS,
  frostpeak_glacier: FROSTPEAK_GLACIER_PLATFORMS,
  sunken_abyss: SUNKEN_ABYSS_PLATFORMS,
  astral_colosseum: ASTRAL_COLOSSEUM_PLATFORMS,
  sunspire_bazaar: SUNSPIRE_BAZAAR_PLATFORMS,
  clockwork_harbor: CLOCKWORK_HARBOR_PLATFORMS,
  whispering_bamboo: WHISPERING_BAMBOO_PLATFORMS,
  obsidian_throne: OBSIDIAN_THRONE_PLATFORMS,
};

export const STAGE_PROP_ANCHORS: Readonly<Record<MapId, readonly PropAnchorBlueprint[]>> = {
  crownhold_keep: CROWNHOLD_KEEP_PROPS,
  sky_citadel: SKY_CITADEL_PROPS,
  magma_foundry: MAGMA_FOUNDRY_PROPS,
  neon_arcade: NEON_ARCADE_PROPS,
  emerald_canopy: EMERALD_CANOPY_PROPS,
  frostpeak_glacier: FROSTPEAK_GLACIER_PROPS,
  sunken_abyss: SUNKEN_ABYSS_PROPS,
  astral_colosseum: ASTRAL_COLOSSEUM_PROPS,
  sunspire_bazaar: SUNSPIRE_BAZAAR_PROPS,
  clockwork_harbor: CLOCKWORK_HARBOR_PROPS,
  whispering_bamboo: WHISPERING_BAMBOO_PROPS,
  obsidian_throne: OBSIDIAN_THRONE_PROPS,
};

export const STAGE_SECRET_ALCOVES: Readonly<Partial<Record<MapId, readonly StageSecretAlcove[]>>> =
  {
    sky_citadel: SKY_CITADEL_SECRET_ALCOVES,
    sunken_abyss: SUNKEN_ABYSS_SECRET_ALCOVES,
    clockwork_harbor: CLOCKWORK_HARBOR_SECRET_ALCOVES,
  };

export function getStageSecretAlcoves(mapId: MapId): readonly StageSecretAlcove[] {
  return STAGE_SECRET_ALCOVES[mapId] ?? [];
}

export function getStageLayout(mapId: MapId): StageLayout {
  const secretAlcoves = STAGE_SECRET_ALCOVES[mapId];
  return {
    mapId,
    platforms: STAGE_PLATFORM_BLUEPRINTS[mapId],
    propAnchors: STAGE_PROP_ANCHORS[mapId],
    ...(secretAlcoves !== undefined ? { secretAlcoves } : {}),
  };
}

export function createStagePlatforms(mapId: MapId): InstantiatedPlatform[] {
  const blueprints = STAGE_PLATFORM_BLUEPRINTS[mapId];
  return blueprints.map((bp) => {
    const isDestructible =
      bp.destructible === true || bp.kind === 'breakable_floor' || bp.kind === 'breakable_wall';
    const maxHp = bp.maxHp ?? bp.hp;
    const hp = bp.hp ?? maxHp;
    return {
      id: bp.id,
      x: bp.x,
      y: bp.y,
      w: bp.w,
      h: bp.h,
      kind: bp.kind,
      passThrough: bp.passThrough,
      vx: 0,
      vy: 0,
      state: 'intact',
      ...(bp.conveyorSpeed !== undefined ? { conveyorSpeed: bp.conveyorSpeed } : {}),
      ...(bp.tilt !== undefined ? { tilt: bp.tilt } : {}),
      ...(hp !== undefined ? { hp } : {}),
      ...(maxHp !== undefined ? { maxHp } : {}),
      ...(isDestructible ? { destructible: true } : {}),
      ...(bp.material !== undefined ? { material: bp.material } : {}),
      ...(bp.styleTag !== undefined ? { styleTag: bp.styleTag } : {}),
      originX: bp.x,
      originY: bp.y,
      ...(bp.moveAmpX !== undefined ? { moveAmpX: bp.moveAmpX } : {}),
      ...(bp.moveAmpY !== undefined ? { moveAmpY: bp.moveAmpY } : {}),
      ...(bp.moveFreq !== undefined ? { moveFreq: bp.moveFreq } : {}),
      ...(bp.movePhase !== undefined ? { movePhase: bp.movePhase } : {}),
      ...(bp.isSeesaw !== undefined ? { isSeesaw: bp.isSeesaw } : {}),
      ...(bp.bounceSpeed !== undefined ? { bounceSpeed: bp.bounceSpeed } : {}),
      crumbleTimer: 0,
      respawnTimer: 0,
      rebuildTicks: 0,
      activeFlashTimer: 0,
    };
  });
}

export function createPropFromAnchor(anchor: PropAnchorBlueprint, id: string): InstantiatedProp {
  const stats = PROP_STATS[anchor.kind];
  return {
    id,
    anchorId: anchor.anchorId,
    kind: anchor.kind,
    x: anchor.x,
    y: anchor.y,
    vx: 0,
    vy: 0,
    w: stats.w,
    h: stats.h,
    hp: stats.hp,
    maxHp: stats.hp,
    state: 'intact',
    fuseTicks: 0,
    grounded: false,
    standingPlatformId: null,
    lastHitBy: null,
    ...(anchor.z !== undefined ? { z: anchor.z } : {}),
  };
}

export function createStageProps(mapId: MapId): InstantiatedProp[] {
  const anchors = STAGE_PROP_ANCHORS[mapId];
  return anchors.map((anchor) => createPropFromAnchor(anchor, anchor.anchorId));
}

export function getStagePropAnchors(mapId: MapId): readonly PropAnchorBlueprint[] {
  return STAGE_PROP_ANCHORS[mapId];
}
