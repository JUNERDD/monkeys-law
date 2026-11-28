import {
  clamp,
  getMapCatalogEntry,
  getWalkableTownStage,
  type CampaignCycle,
  type ExpandedPveTownId,
  type PveScrollBiome,
  type TownCycleLayer,
} from '@monkeys-law/shared';
import { findBeltSquadGuide, makeBotInput } from '../bots/helpers.js';
import { stepPhysics } from '../physics.js';
import { ingestPlayerInputForPlayer } from '../physics/inputIngestion.js';
import {
  MAP_OWNER_MOD_ID,
  findPlayer,
  isPveSquadHero,
  recomputeAllModifiers,
  removeModFromRegistry,
  type PlatformState,
  type WalkableTownDummyTracker,
  type WalkableTownNpcRuntime,
  type WorldState,
} from '../world.js';
import { cleanupPveEnemyHazards } from './campaignState.js';
import { ensureHeroProgress, syncHeroCombatStats } from './rpgStats.js';
import {
  interactTownProp,
  stepTownDummiesAndNpcPatrols,
  type TownPropInteractionResult,
} from './walkableTownProps.js';

export { interactTownProp, type TownPropInteractionResult };

export function resolveTownCycleLayer(cycle: CampaignCycle): TownCycleLayer {
  if (cycle === 'convergence_act5') return 'act5_convergence';
  if (cycle === 'chronicle_2') return 'cycle2_crisis';
  return 'cycle1_veiled';
}

function resolveTownBiomeTheme(townId: ExpandedPveTownId): PveScrollBiome {
  switch (townId) {
    case 'town_oakhaven':
      return 'keep';
    case 'town_frosthearth':
      return 'glacier';
    case 'town_sunspire_oasis':
      return 'sunspire';
    case 'town_cinder_undercity':
      return 'foundry';
    case 'town_brass_anchorage':
      return 'harbor';
    case 'town_starlight_cloister':
      return 'astral';
  }
}

function makeTownPlatform(
  id: string,
  x: number,
  y: number,
  w: number,
  h: number,
  passThrough: boolean,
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
    material: 'stone',
    styleTag: passThrough ? 'catwalk' : 'deck',
  };
}

/**
 * Populates `world.arena` and `world.pve.walkableTown` for any of the 6 walkable
 * 2.5D Sanctuary Towns (`EXPANDED_PVE_TOWN_IDS`), applying town gravity (`0.88` in
 * `town_starlight_cloister`), NPC patrol schedules, and sparring-dummy trackers.
 */
export function populateWalkableTownStage(
  world: WorldState,
  townId: ExpandedPveTownId,
  cycle: CampaignCycle,
): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  const def = getWalkableTownStage(townId);
  const layer = resolveTownCycleLayer(cycle);
  const baseGravity = getMapCatalogEntry('crownhold_keep').defaultGravityY;
  const stageW = def.stageWidth;

  cleanupPveEnemyHazards(world);
  for (let i = world.players.length - 1; i >= 0; i--) {
    const p = world.players[i];
    if (p && (p.team === 'enemies' || p.team === 'neutral' || p.enemyKind !== undefined)) {
      world.players.splice(i, 1);
    }
  }
  for (let i = world.entities.length - 1; i >= 0; i--) {
    if (world.entities[i]?.ownerModId === MAP_OWNER_MOD_ID) {
      world.entities.splice(i, 1);
    }
  }
  for (let i = world.zones.length - 1; i >= 0; i--) {
    if (world.zones[i]?.ownerModId === MAP_OWNER_MOD_ID) {
      world.zones.splice(i, 1);
    }
  }
  removeModFromRegistry(world.modifiers, MAP_OWNER_MOD_ID);

  world.arena.beltPlane = {
    minZ: def.minZ,
    maxZ: def.maxZ,
    groundY: def.groundY,
    biomeTheme: resolveTownBiomeTheme(townId),
  };
  world.arena.worldBounds = { left: -120, right: stageW + 120, top: -900, bottom: 860 };
  world.arena.playableBounds = { left: 0, right: stageW, top: -540, bottom: def.groundY + 110 };
  world.arena.blastZone = { left: -240, right: stageW + 240, top: -960, bottom: 940 };
  world.arena.baseBlastZone = { ...world.arena.blastZone };
  world.arena.baseRadius = Math.round(stageW * 0.5);
  world.arena.radius = world.arena.baseRadius;
  world.arena.baseGravityY = Math.round(baseGravity * def.gravityMult);
  world.arena.lavaY = null;
  world.arena.suddenDeath = false;
  world.arena.suddenDeathElapsedSec = 0;

  const platforms: PlatformState[] = [
    makeTownPlatform('town_road_floor', stageW * 0.5, def.groundY + 32, stageW, 64, false),
  ];
  for (let i = 0; i < (def.platforms?.length ?? 0); i++) {
    const plat = def.platforms![i]!;
    platforms.push(
      makeTownPlatform(
        `town_plat_${i}`,
        clamp(plat.x, 60, stageW - 60),
        plat.y,
        plat.width,
        20,
        plat.oneWay !== false,
      ),
    );
  }
  world.arena.platforms = platforms;
  world.arena.props = [];
  world.arena.propAnchors = [];

  pve.stageStyle = 'walkable_town';
  pve.scrollStageWidth = stageW;

  const heroes = world.players.filter(
    (p) => p.lifecycle !== 'SPECTATOR_QUEUED' && p.enemyKind === undefined,
  );
  const midZ = (def.minZ + def.maxZ) * 0.5;
  for (let i = 0; i < heroes.length; i++) {
    const hero = heroes[i]!;
    hero.team = 'heroes';
    hero.role = hero.isBot ? 'ally' : 'hero';
    hero.lifecycle = 'ALIVE';
    hero.x = clamp(def.spawnX + i * 44, 48, stageW - 48);
    hero.y = def.groundY - hero.radius;
    hero.z = clamp(midZ + (i % 2 === 0 ? -16 : 16), def.minZ + 18, def.maxZ - 18);
    hero.vx = 0;
    hero.vy = 0;
    hero.vz = 0;
    hero.grounded = true;
    hero.standingPlatformId = 'town_road_floor';
    hero.facing = 1;
    hero.aimX = 1;
    hero.aimY = 0;
    ensureHeroProgress(pve, hero.id);
    syncHeroCombatStats(world, hero, {
      refillHp: hero.maxHp === 0,
      refillMana: hero.maxMana === 0,
    });
  }

  const npcs: WalkableTownNpcRuntime[] = def.npcSchedules.map((sched) => ({
    npcId: sched.npcId,
    x: sched.homeX,
    z: sched.homeZ,
    waypointIdx: 0,
    facing: 1,
    dwellTicks: 0,
    idlePose: sched.idlePose,
  }));
  const dummyTrackers: Record<string, WalkableTownDummyTracker> = {};
  for (const prop of def.props) {
    if (prop.kind === 'dummy_yard') {
      dummyTrackers[prop.propId] = {
        hits: 0,
        totalDamage: 0,
        comboCount: 0,
        dps: 0,
        lastHitTick: -999,
        windowStartTick: -999,
      };
    }
  }

  pve.scrollBounds = {
    minX: 0,
    maxX: stageW,
    locked: false,
    goArrow: false,
    zoneIndex: 0,
    totalZones: 1,
  };
  pve.walkableTown = {
    townId,
    cycleLayer: layer,
    gravityMult: def.gravityMult,
    npcs,
    moveIntents: {},
    dummyTrackers,
    inkWallPeelCount: 0,
    inspectedSealAlcoves: [],
    lastPropInteraction: null,
  };

  recomputeAllModifiers(world);
  world.arena.themeTint = def.cycleVariants[layer].lightingTintHex;
}

/** Sets a click/tap destination for a hero inside the walkable town. */
export function setTownMoveIntent(
  world: WorldState,
  playerId: string,
  targetX: number,
  targetZ?: number,
  pendingPropId?: string,
): boolean {
  const town = world.pve?.walkableTown;
  if (world.phase !== 'PVE_TOWN' || !town) {
    return false;
  }
  const player = findPlayer(world, playerId);
  if (!player || player.lifecycle !== 'ALIVE') {
    return false;
  }
  const def = getWalkableTownStage(town.townId);
  town.moveIntents[playerId] = {
    targetX: clamp(targetX, 36, def.stageWidth - 36),
    targetZ: clamp(targetZ ?? player.z, def.minZ + 16, def.maxZ - 16),
    ...(pendingPropId !== undefined ? { pendingPropId } : {}),
  };
  return true;
}

/**
 * Advances walkable town 2.5D movement (`TOWN_MOVE_INTENT` + regular inputs),
 * deterministic 12-NPC patrol schedules, and live sparring-dummy hit/DPS tracking.
 */
export function stepWalkableTown(world: WorldState): void {
  const pve = world.pve;
  const town = pve?.walkableTown;
  if (world.phase !== 'PVE_TOWN' || !pve || !town) {
    return;
  }
  const def = getWalkableTownStage(town.townId);
  const intentSteeredIds: string[] = [];

  for (let i = 0; i < world.players.length; i++) {
    const hero = world.players[i];
    if (!hero || !isPveSquadHero(hero) || hero.lifecycle !== 'ALIVE') continue;
    const intent = town.moveIntents[hero.id];
    if (hero.isBot && !intent) {
      const guide = findBeltSquadGuide(world, hero);
      const slot = (hero.joinedOrder % 3) - 1;
      const dx = guide ? clamp(guide.x + slot * 42, 32, def.stageWidth - 32) - hero.x : 0;
      const dz = guide ? clamp(guide.z + slot * 34, def.minZ, def.maxZ) - hero.z : 0;
      ingestPlayerInputForPlayer(
        world,
        hero,
        makeBotInput(hero, {
          moveX: Math.abs(dx) > 16 ? dx / 56 : 0,
          moveY: Math.abs(dz) > 12 ? dz / 40 : 0,
        }),
      );
      continue;
    }
    if (!intent) continue;
    if (Math.abs(hero.input.moveX) > 0.12 || Math.abs(hero.input.moveY) > 0.12) {
      delete town.moveIntents[hero.id];
      continue;
    }
    const dx = intent.targetX - hero.x;
    const dz = intent.targetZ - hero.z;
    if (Math.hypot(dx, dz) <= 16) {
      delete town.moveIntents[hero.id];
      hero.vx = 0;
      hero.vz = 0;
      if (intent.pendingPropId) interactTownProp(world, hero.id, intent.pendingPropId);
      continue;
    }
    hero.input = {
      ...hero.input,
      moveX: clamp(dx / 40, -1, 1),
      moveY: clamp(dz / 36, -1, 1),
    };
    intentSteeredIds.push(hero.id);
  }

  stepPhysics(world);
  for (let i = 0; i < world.players.length; i++) {
    const hero = world.players[i];
    if (!hero || !isPveSquadHero(hero) || hero.lifecycle !== 'ALIVE') continue;
    if (hero.y > def.groundY + 120) {
      hero.x = clamp(hero.x, 2 * hero.radius, def.stageWidth - 2 * hero.radius);
      hero.y = def.groundY - hero.radius;
      hero.vx = 0;
      hero.vy = 0;
      hero.grounded = true;
      hero.standingPlatformId = 'town_road_floor';
    }
    if (intentSteeredIds.includes(hero.id)) {
      hero.input = { ...hero.input, moveX: 0, moveY: 0 };
      const intent = town.moveIntents[hero.id];
      if (intent) {
        const pendingProp = intent.pendingPropId
          ? def.props.find((p) => p.propId === intent.pendingPropId)
          : undefined;
        const arriveRadius = pendingProp ? pendingProp.interactRadius + hero.radius + 8 : 16;
        if (Math.hypot(intent.targetX - hero.x, intent.targetZ - hero.z) <= arriveRadius) {
          delete town.moveIntents[hero.id];
          hero.vx = 0;
          hero.vz = 0;
          if (intent.pendingPropId) interactTownProp(world, hero.id, intent.pendingPropId);
        }
      }
    }
  }

  stepTownDummiesAndNpcPatrols(world);
}
