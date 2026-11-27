import {
  PVE_BOUNTY_BY_ID,
  PVE_CURIO_BY_ID,
  PVE_NPC_BY_ID,
  PVE_TOWN_BUFF_BY_ID,
  clamp,
} from '@monkeys-law/shared';
import type { PersistentWorldMapStore } from './pveWorldMap.js';
import type { CampaignProgressSyncInput } from './types.js';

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
      if (
        Object.prototype.hasOwnProperty.call(PVE_NPC_BY_ID, npcId) &&
        !store.talkedNpcIds.includes(npcId) &&
        store.talkedNpcIds.length < 24
      ) {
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
