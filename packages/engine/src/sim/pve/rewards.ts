import {
  ANNOUNCE_MAX_LEN,
  MAX_ENTITIES_PER_ROOM,
  PVE_WORLD_MAP_NODES,
  STANDARD_RELIC_IDS,
  computeSquadRelicBonuses,
  getCampaignMission,
  sanitizeText,
} from '@monkeys-law/shared';
import type {
  CampaignRelicId,
  MainChapterId,
  MapPickupKind,
  SideQuestId,
} from '@monkeys-law/shared';
import { addPlayerUltimateCharge } from '../combat.js';
import { createStageItemEntity } from '../maps.js';
import {
  MAP_OWNER_MOD_ID,
  recomputeAllModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import {
  findWorldMapNodeForMission,
  getActiveHeroPlayers,
  isTrueEndingEligible,
} from './campaignState.js';
import { recordBountyProgress, resolveMissionKingdomId } from './pveTownBuffsAndBounties.js';

/**
 * Delegates hero ultimate-charge granting to `addPlayerUltimateCharge` while strictly
 * guarding `hero.lifecycle === 'ALIVE' && baseDelta > 0` so delayed KO attribution
 * never charges or alerts on a downed/eliminated hero.
 */
export function grantHeroUltCharge(world: WorldState, hero: PlayerState, baseDelta: number): void {
  if (hero.lifecycle !== 'ALIVE' || baseDelta <= 0) {
    return;
  }
  addPlayerUltimateCharge(world, hero, baseDelta, true);
}

export function dropLootBundle(
  world: WorldState,
  x: number,
  y: number,
  kinds: readonly MapPickupKind[],
): void {
  for (let i = 0; i < kinds.length; i++) {
    if (world.entities.length >= MAX_ENTITIES_PER_ROOM) {
      break;
    }
    const kind = kinds[i]!;
    const spread = (i - (kinds.length - 1) * 0.5) * 44;
    const item = createStageItemEntity(world, kind, x + spread, y - 16, MAP_OWNER_MOD_ID);
    item.vx = spread * 2.2;
    item.vy = -210;
    world.entities.push(item);
    world.events.push({
      k: 'fx',
      preset: 'stars',
      x: item.x,
      y: item.y,
      color: item.color,
      count: 4,
    });
  }
}

export function completeSideObjective(world: WorldState): void {
  const pve = world.pve;
  if (!pve || !pve.sideObjective || pve.sideObjective.status !== 'active') {
    return;
  }
  pve.sideObjective.status = 'completed';
  for (const hero of getActiveHeroPlayers(world)) {
    if (hero.lifecycle === 'ALIVE') {
      grantHeroUltCharge(world, hero, pve.sideObjective.bonusUltCharge);
    }
  }
  world.events.push(
    { k: 'sfx', id: 'fanfare' },
    {
      k: 'announce',
      text: sanitizeText(`BONUS COMPLETE: ${pve.sideObjective.title}!`, ANNOUNCE_MAX_LEN),
      textZh: sanitizeText(`支线目标达成：${pve.sideObjective.titleZh}！`, ANNOUNCE_MAX_LEN),
      tone: 'hype',
      icon: '⭐',
    },
  );
}

/**
 * Generates up to 3 deterministic unowned standard Squad Relics for `CHAPTER_COMPLETE` draft.
 */
export function rollChapterRelicChoices(world: WorldState): CampaignRelicId[] {
  const pve = world.pve;
  if (!pve) {
    return [];
  }
  const owned = new Set<CampaignRelicId>(pve.activeRelicIds);
  const pool = STANDARD_RELIC_IDS.filter((id) => !owned.has(id));
  const candidates: CampaignRelicId[] = pool.length > 0 ? [...pool] : [...STANDARD_RELIC_IDS];
  const choices: CampaignRelicId[] = [];
  while (choices.length < 3 && candidates.length > 0) {
    const idx = Math.floor(world.pveRng() * candidates.length) % candidates.length;
    const picked = candidates.splice(idx, 1)[0];
    if (picked) {
      choices.push(picked);
    }
  }
  return choices;
}

/**
 * Records mission completion rewards (completed chapters/side quests, guaranteed legendary relic,
 * optional unlocked side-quest detour, relic draft choices, true ending status).
 */
export function recordPveMissionComplete(world: WorldState): void {
  const pve = world.pve;
  if (!pve) {
    return;
  }
  const mission = getCampaignMission(pve.missionId);

  if (mission.isSideQuest) {
    const sqId = mission.id as SideQuestId;
    if (!pve.completedSideQuests.includes(sqId)) {
      pve.completedSideQuests.push(sqId);
    }
    if (mission.guaranteedRelicId && !pve.activeRelicIds.includes(mission.guaranteedRelicId)) {
      pve.activeRelicIds.push(mission.guaranteedRelicId);
      pve.relicBonuses = computeSquadRelicBonuses(pve.activeRelicIds);
    }
    pve.unlockedSideQuestId = null;
    pve.relicChoices = [];
    pve.relicPickedId = mission.guaranteedRelicId ?? null;
    pve.nextMissionId = pve.returnChapterAfterSideQuest;
  } else {
    const chId = mission.id as MainChapterId;
    if (!pve.completedChapters.includes(chId)) {
      pve.completedChapters.push(chId);
    }
    pve.unlockedSideQuestId = mission.unlocksSideQuestId ?? null;
    pve.relicChoices = rollChapterRelicChoices(world);
    pve.relicPickedId = null;
    pve.nextMissionId = mission.nextChapterId ?? null;
  }

  const clearedNodeId = findWorldMapNodeForMission(pve.missionId);
  if (!pve.completedNodeIds.includes(clearedNodeId)) {
    pve.completedNodeIds.push(clearedNodeId);
  }
  const cycleRank =
    pve.epochState.cycle === 'convergence_act5'
      ? 2
      : pve.epochState.cycle === 'chronicle_2'
        ? 1
        : 0;
  for (const node of PVE_WORLD_MAP_NODES) {
    const reqRank =
      node.requiredCycle === 'convergence_act5' ? 2 : node.requiredCycle === 'chronicle_2' ? 1 : 0;
    if (
      reqRank <= cycleRank &&
      node.parentIds.includes(clearedNodeId) &&
      !pve.unlockedNodeIds.includes(node.id)
    ) {
      pve.unlockedNodeIds.push(node.id);
    }
  }
  pve.chronicleEvents.push(`Cleared ${mission.title}`);
  if (pve.chronicleEvents.length > 8) {
    pve.chronicleEvents.splice(0, pve.chronicleEvents.length - 8);
  }
  recordBountyProgress(world, 'clear_kingdom_stage', 1, resolveMissionKingdomId(pve.missionId));
  pve.trueEndingUnlocked = isTrueEndingEligible(pve.completedSideQuests, pve.discoveredSecrets);

  recomputeAllModifiers(world);
}
