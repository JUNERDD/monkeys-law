import {
  LOCAL_TOWN_RESIDENT_BY_ID,
  PVE_BOUNTY_BY_ID,
  PVE_CURIO_BY_ID,
  PVE_NPC_BY_ID,
  PVE_TOWN_BUFF_BY_ID,
  clamp,
  type MainChapterId,
  type SideQuestId,
} from '@monkeys-law/shared';
import { cloneHeroProgress } from '../sim/pve/rpgStats.js';
import { mergeEpochState, syncDerivedChallengerUnlocks } from './epochTransition.js';
import {
  isValidWorldMapNodeId,
  recomputeUnlockedMapNodes,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';
import type { CampaignProgressSyncInput } from './types.js';

/**
 * Merges v2/v3/v4 World Map, RPG hero/gear, Epoch, and Sanctuary Town persistence fields into `store`.
 */
export function mergeSyncedStoreProgress(
  store: PersistentWorldMapStore,
  completedChapters: readonly MainChapterId[],
  completedSideQuests: readonly SideQuestId[],
  progress: CampaignProgressSyncInput,
  syncPlayerId?: string,
): void {
  if (progress.partyGold !== undefined) {
    store.partyGold = Math.max(store.partyGold, clamp(Math.trunc(progress.partyGold), 0, 999999));
  }
  if (progress.completedNodeIds) {
    for (const nid of progress.completedNodeIds) {
      if (isValidWorldMapNodeId(nid) && !store.completedNodeIds.includes(nid)) {
        store.completedNodeIds.push(nid);
      }
    }
  }
  if (progress.unlockedNodeIds) {
    for (const nid of progress.unlockedNodeIds) {
      if (isValidWorldMapNodeId(nid) && !store.unlockedNodeIds.includes(nid)) {
        store.unlockedNodeIds.push(nid);
      }
    }
  }
  if (progress.epochState) {
    store.epochState = mergeEpochState(store.epochState, progress.epochState);
    store.pvpSketchBrawlMatches = clamp(
      Math.max(store.pvpSketchBrawlMatches, store.epochState.sketchBrawlMatches ?? 0),
      0,
      9999,
    );
    if (store.pvpSketchBrawlMatches > 0) {
      store.epochState.sketchBrawlMatches = store.pvpSketchBrawlMatches;
    }
    syncDerivedChallengerUnlocks(
      store.epochState,
      completedSideQuests,
      store.pvpSketchBrawlMatches,
    );
  }
  const recomputed = recomputeUnlockedMapNodes(
    store.completedNodeIds,
    completedChapters,
    completedSideQuests,
    store.unlockedNodeIds,
    store.epochState.cycle,
  );
  store.completedNodeIds = recomputed.completedNodeIds;
  store.unlockedNodeIds = recomputed.unlockedNodeIds;

  if (progress.heroProgress && syncPlayerId) {
    store.heroProgress[syncPlayerId] = cloneHeroProgress(progress.heroProgress);
  }
  if (progress.forgedGear) {
    for (const gear of progress.forgedGear) {
      if (!store.forgedGear.some((g) => g.id === gear.id) && store.forgedGear.length < 24) {
        store.forgedGear.push({ ...gear });
      }
    }
  }
  mergeSyncedTownProgress(store, progress);
}

/**
 * Merges v3 Sanctuary Town persistence fields (`talkedNpcIds`, `activeTownBuff`,
 * `activeBounties`, `completedBountyIds`, `purchasedCurioIds`) into `store`.
 */
export function mergeSyncedTownProgress(
  store: PersistentWorldMapStore,
  progress: CampaignProgressSyncInput,
): void {
  if (progress.talkedNpcIds) {
    for (const npcId of progress.talkedNpcIds) {
      const isKnownNpc =
        Object.prototype.hasOwnProperty.call(PVE_NPC_BY_ID, npcId) ||
        Object.prototype.hasOwnProperty.call(LOCAL_TOWN_RESIDENT_BY_ID, npcId);
      if (isKnownNpc && !store.talkedNpcIds.includes(npcId) && store.talkedNpcIds.length < 24) {
        store.talkedNpcIds.push(npcId);
      }
    }
  }
  if (
    progress.activeTownBuff &&
    Object.prototype.hasOwnProperty.call(PVE_TOWN_BUFF_BY_ID, progress.activeTownBuff)
  ) {
    store.activeTownBuff = progress.activeTownBuff;
  }
  if (progress.completedBountyIds) {
    for (const bid of progress.completedBountyIds) {
      if (
        Object.prototype.hasOwnProperty.call(PVE_BOUNTY_BY_ID, bid) &&
        !store.completedBountyIds.includes(bid) &&
        store.completedBountyIds.length < 24
      ) {
        store.completedBountyIds.push(bid);
      }
    }
  }
  if (progress.activeBounties) {
    for (const entry of progress.activeBounties) {
      if (
        !Object.prototype.hasOwnProperty.call(PVE_BOUNTY_BY_ID, entry.bountyId) ||
        store.completedBountyIds.includes(entry.bountyId)
      ) {
        continue;
      }
      const def = PVE_BOUNTY_BY_ID[entry.bountyId];
      const clampedProgress = clamp(Math.trunc(entry.progress), 0, def.targetCount);
      const completed = entry.completed || clampedProgress >= def.targetCount;
      const existing = store.activeBounties.find((b) => b.bountyId === entry.bountyId);
      if (existing) {
        existing.progress = Math.max(existing.progress, clampedProgress);
        existing.completed = existing.completed || completed;
      } else if (store.activeBounties.length < 4) {
        store.activeBounties.push({
          bountyId: entry.bountyId,
          progress: clampedProgress,
          completed,
        });
      }
    }
  }
  store.activeBounties = store.activeBounties.filter(
    (b) => !store.completedBountyIds.includes(b.bountyId),
  );
  if (progress.purchasedCurioIds) {
    for (const offerId of progress.purchasedCurioIds) {
      if (
        Object.prototype.hasOwnProperty.call(PVE_CURIO_BY_ID, offerId) &&
        !store.purchasedCurioIds.includes(offerId) &&
        store.purchasedCurioIds.length < 16
      ) {
        store.purchasedCurioIds.push(offerId);
      }
    }
  }
}
