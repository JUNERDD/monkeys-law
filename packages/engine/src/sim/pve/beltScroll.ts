import {
  MAX_STAGE_PLATFORMS,
  MAX_STAGE_PROPS,
  clamp,
  getMapCatalogEntry,
  getBeltGateCenterX,
  getPveScrollStage,
  isMainChapterId,
  type BeltRoadPoint,
  type CampaignMissionId,
  type MainChapterId,
  type MapPropKind,
  type PlatformMaterial,
  type PveScrollBiome,
  type PveScrollStageSpec,
} from '@monkeys-law/shared';
import type { PropAnchorBlueprint } from '../stageLayouts/types.js';
import {
  MAP_OWNER_MOD_ID,
  recomputeAllModifiers,
  removeModFromRegistry,
  type PlatformState,
  type PropState,
  type WorldState,
} from '../world.js';
import { getActiveHeroPlayers } from './campaignState.js';
import { spawnPveMountEntity } from './lootAndMounts.js';
import { createBeltScrollProp } from './scrollZoneProps.js';

export { BELT_AOE_Z_TOLERANCE, BELT_MELEE_Z_TOLERANCE } from '@monkeys-law/shared';

export function isBeltScrollWorld(world: WorldState): boolean {
  return world.arena.beltPlane !== undefined;
}
export function isWithinZLane(
  world: WorldState,
  zA: number | undefined,
  zB: number | undefined,
  tolerance: number,
): boolean {
  return !world.arena.beltPlane || Math.abs((zA ?? 0) - (zB ?? 0)) <= tolerance;
}

export function isBeltGateBetween(
  world: WorldState,
  from: BeltRoadPoint,
  to: BeltRoadPoint,
): boolean {
  const belt = world.arena.beltPlane;
  if (!belt || world.pve?.stageStyle !== 'belt_scroll') return false;
  return world.arena.props.some((prop) => {
    if (prop.kind !== 'castle_gate' || prop.hp <= 0) return false;
    const fromSide = from.x - getBeltGateCenterX(prop, belt.minZ, from.z ?? 0);
    const toSide = to.x - getBeltGateCenterX(prop, belt.minZ, to.z ?? 0);
    return fromSide * toSide < 0;
  });
}

function makeBeltPlatform(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  passThrough: boolean,
  extra?: Partial<PlatformState>,
): PlatformState {
  return {
    id,
    x,
    y,
    w,
    h,
    kind: passThrough ? 'passthrough' : 'solid',
    passThrough,
    vx: 0,
    vy: 0,
    state: 'intact',
    originX: x,
    originY: y,
    crumbleTimer: 0,
    respawnTimer: 0,
    rebuildTicks: 0,
    activeFlashTimer: 0,
    ...extra,
  };
}

function resolveElevatedPlatformMaterial(biome: PveScrollBiome): PlatformMaterial {
  if (biome === 'foundry' || biome === 'arcade' || biome === 'harbor') return 'steel';
  if (
    biome === 'glacier' ||
    biome === 'astral' ||
    biome === 'gauntlet' ||
    biome === 'six_bridges'
  ) {
    return 'crystal';
  }
  if (biome === 'canopy' || biome === 'bamboo' || biome === 'river' || biome === 'siege') {
    return 'wood';
  }
  return 'stone';
}

function addChapterEasterEggFixtures(
  missionId: CampaignMissionId,
  groundY: number,
  platforms: PlatformState[],
  props: PropState[],
  anchors: PropAnchorBlueprint[],
): void {
  const pushEgg = (id: string, kind: MapPropKind, x: number, z: number, anchorId: string) => {
    const prop = createBeltScrollProp(id, kind, x, groundY, z, { anchorId });
    props.push(prop);
    anchors.push({ anchorId, kind, x, y: prop.y, z });
  };
  if (
    missionId === 'ch1_crownhold_keep' ||
    missionId === 'ch2_emerald_canopy' ||
    missionId === 'ch_2c_sunspire_caravan'
  ) {
    pushEgg(`belt_egg_paw_${missionId}`, 'crystal', 840, -90, 'egg_golden_paw');
  }
  if (missionId === 'ch3_sky_citadel') {
    platforms.push(
      makeBeltPlatform('secret_tearoom_wall', 1020, groundY - 64, 34, 128, false, {
        kind: 'breakable_wall',
        destructible: true,
        hp: 36,
        maxHp: 36,
        material: 'stone',
      }),
    );
  }
  if (
    missionId === 'ch4_frostpeak_glacier' ||
    missionId === 'ch_4b_obsidian_tribunal' ||
    missionId === 'ch8_astral_colosseum'
  ) {
    pushEgg(`belt_egg_oracle_${missionId}`, 'pillar', 920, -80, 'egg_oracle_monolith');
  }
  if (missionId === 'ch6_neon_arcade' || missionId === 'ch_3c_clockwork_docks') {
    for (let t = 1; t <= 3; t++) {
      pushEgg(
        `belt_egg_triad_${t}`,
        'crystal',
        820 + t * 160,
        -95 + t * 25,
        `egg_arcade_triad_${t}`,
      );
    }
  }
}

/**
 * Builds each chapter's continuous 2.5D road with its elevated platforms,
 * interactive props, and mounts at their authored locations.
 */
export function populateBeltScrollStage(
  world: WorldState,
  missionId: CampaignMissionId,
): PveScrollStageSpec {
  const spec = getPveScrollStage(missionId);
  if (!spec) {
    throw new Error(`No belt-scroll stage spec registered for mission: ${missionId}`);
  }
  const catalogEntry = getMapCatalogEntry(world.arena.mapId);
  const groundY = spec.beltPlane.groundY;
  const stageW = spec.stageWidth;

  world.arena.beltPlane = {
    minZ: spec.beltPlane.minZ,
    maxZ: spec.beltPlane.maxZ,
    groundY,
    biomeTheme: spec.beltPlane.biomeTheme,
  };
  world.arena.worldBounds = { left: -360, right: stageW + 240, top: -1100, bottom: 1000 };
  world.arena.playableBounds = { left: 0, right: stageW, top: -620, bottom: groundY + 120 };
  world.arena.blastZone = { left: -320, right: stageW + 200, top: -1020, bottom: 920 };
  world.arena.baseBlastZone = { ...world.arena.blastZone };
  world.arena.spawnCorridorHalfWidth = 360;
  world.arena.baseRadius = Math.round(stageW * 0.5);
  world.arena.radius = world.arena.baseRadius;
  world.arena.baseGravityY = catalogEntry.defaultGravityY;
  world.arena.lavaY = null;
  world.arena.suddenDeath = false;
  world.arena.suddenDeathElapsedSec = 0;

  // Clear map-owned entities, zones & modifiers
  for (let i = world.entities.length - 1; i >= 0; i--) {
    if (world.entities[i]?.ownerModId === MAP_OWNER_MOD_ID) world.entities.splice(i, 1);
  }
  for (let i = world.zones.length - 1; i >= 0; i--) {
    if (world.zones[i]?.ownerModId === MAP_OWNER_MOD_ID) world.zones.splice(i, 1);
  }
  removeModFromRegistry(world.modifiers, MAP_OWNER_MOD_ID);

  // Build continuous road floor + elevated vertical platforming catwalks per zone
  const platforms: PlatformState[] = [
    makeBeltPlatform('belt_road_floor', stageW * 0.5, groundY + 32, stageW, 64, false, {
      material: 'stone',
      styleTag: 'deck',
    }),
  ];
  const elevMat = resolveElevatedPlatformMaterial(spec.biomeTheme);
  for (let zi = 0; zi < spec.zones.length; zi++) {
    const elevated = spec.zones[zi]?.elevatedPlatforms ?? [];
    for (let pi = 0; pi < elevated.length; pi++) {
      if (platforms.length >= MAX_STAGE_PLATFORMS) break;
      const ep = elevated[pi]!;
      platforms.push(
        makeBeltPlatform(
          `belt_elev_z${zi}_${pi}`,
          clamp(ep.x, 80, stageW - 80),
          ep.y,
          ep.width,
          20,
          ep.oneWay !== false,
          { material: elevMat, styleTag: 'catwalk' },
        ),
      );
    }
  }

  // Keep authored landmarks and unopened loot in place when the squad splits or backtracks.
  const props: PropState[] = [];
  const anchors: PropAnchorBlueprint[] = [];
  addChapterEasterEggFixtures(missionId, groundY, platforms, props, anchors);

  let propSeq = 1;
  const laneMinZ = spec.beltPlane.minZ + 22;
  const laneMaxZ = spec.beltPlane.maxZ - 22;
  for (let zi = 0; zi < spec.zones.length; zi++) {
    const zone = spec.zones[zi]!;
    for (const p of zone.props) {
      if (props.length >= MAX_STAGE_PROPS) {
        break;
      }
      const seq = propSeq++;
      props.push(
        createBeltScrollProp(
          `belt_prop_z${zi}_${seq}`,
          p.kind,
          clamp(p.x, 60, stageW - 60),
          groundY,
          clamp(p.z, laneMinZ, laneMaxZ),
          { zoneIndex: zi, ...(p.corrupted ? { corrupted: true } : {}) },
        ),
      );
    }
    for (const m of zone.mounts) {
      spawnPveMountEntity(
        world,
        m.kind,
        clamp(m.x, 60, stageW - 60),
        groundY - 24,
        clamp(m.z, laneMinZ, laneMaxZ),
      );
    }
  }

  world.arena.platforms = platforms;
  world.arena.props = props;
  world.arena.propAnchors = anchors;
  recomputeAllModifiers(world);
  return spec;
}

export function placeHeroesOnBeltScrollRoad(world: WorldState): void {
  const bp = world.arena.beltPlane;
  if (!bp) {
    return;
  }
  const zone0MinX = world.pve
    ? (getPveScrollStage(world.pve.missionId)?.zones[0]?.lockMinX ?? 0)
    : 0;
  const startBaseX = Math.max(180, zone0MinX + 64);
  const heroes = getActiveHeroPlayers(world);
  const laneMin = bp.minZ + 22;
  const laneMax = bp.maxZ - 22;
  const laneSpan = Math.max(0, laneMax - laneMin);
  const heroLaneFracs = [0.35, 0.62, 0.16, 0.84] as const;
  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i]!;
    const frac = heroLaneFracs[i % heroLaneFracs.length]!;
    hero.x = startBaseX + i * 52;
    hero.y = bp.groundY - hero.radius;
    hero.z = clamp(laneMin + frac * laneSpan, laneMin, laneMax);
    hero.vz = 0;
    hero.grounded = true;
    hero.standingPlatformId = 'belt_road_floor';
    hero.facing = 1;
    hero.aimX = 1;
    hero.aimY = 0;
  }
}

export function hasBeltScrollStage(missionId: CampaignMissionId): boolean {
  return getPveScrollStage(missionId) !== undefined;
}

export function isMainChapterBeltScroll(missionId: string): missionId is MainChapterId {
  return isMainChapterId(missionId);
}

/**
 * Beat-'em-up juggle knockback tuning for belt-scroll PvE so ground L-L-L chains and
 * aerial juggles stay punchy and comboable instead of launching foes 600px away.
 */
export function tuneBeltScrollKnockback(
  kb: number,
  attackKind: string | undefined,
  attackerTeam: string | undefined,
  victimTeam: string,
): number {
  const isLightChain =
    attackKind === 'jab_1' ||
    attackKind === 'jab_2' ||
    attackKind === 'neutral_air' ||
    attackKind === 'forward_air';
  if (attackerTeam === 'heroes' && victimTeam === 'enemies') {
    return isLightChain ? Math.min(kb * 0.42, 210) : Math.min(kb * 0.56, 380);
  }
  if (attackerTeam === 'enemies' && victimTeam === 'heroes') {
    return Math.min(kb * 0.5, 320);
  }
  return kb;
}
