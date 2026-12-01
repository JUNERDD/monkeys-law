import {
  getWorldMapNode,
  isPveMatchMode,
  resolveWorldMapNavigationTarget,
  type CampaignMissionId,
  type CampaignRelicId,
} from '@monkeys-law/shared';
import {
  grantSquadRelic,
  resolveNextChapterMission,
  type PersistentCampaignTrackers,
} from './pveProgressSync.js';
import { enterPveCampaignVictory, type PveTransitionContext } from './pveTransitions.js';
import {
  enterPveWorldMap,
  setPveWorldMapSelection,
  type PersistentWorldMapStore,
} from './pveWorldMap.js';
import type { PveActionResult } from './types.js';

interface ChapterContinuation {
  readonly autoGrantFirstRelic: () => void;
  readonly enterStoryBriefing: (missionId: CampaignMissionId) => void;
  readonly returnToMapAfterShrine: boolean;
}

function guardChapterPhase(
  ctx: PveTransitionContext,
  playerId: string,
  expectedPhase: 'STORY_BRIEFING' | 'CHAPTER_COMPLETE' | 'CAMPAIGN_DEFEAT',
): PveActionResult | null {
  if (!ctx.world.pve || !isPveMatchMode(ctx.getConfig().matchMode)) {
    return { ok: false, reason: 'INVALID_MODE' };
  }
  if (ctx.world.phase !== expectedPhase) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  return ctx.roster.isAuthorizedPveActor(playerId) ? null : { ok: false, reason: 'UNAUTHORIZED' };
}

export function advanceStoryAction(
  ctx: PveTransitionContext,
  playerId: string,
  enterWaveIntro: (waveIndex: number) => void,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'STORY_BRIEFING');
  if (err) return err;
  const pve = ctx.world.pve!;
  if (pve.dialogueIndex + 1 < pve.dialogueLines.length) {
    pve.dialogueIndex += 1;
    ctx.world.phaseTimeLeftSec = Math.max(ctx.world.phaseTimeLeftSec, 15);
    ctx.markRoomStateDirty();
    return { ok: true };
  }
  enterWaveIntro(1);
  return { ok: true };
}

export function skipStoryAction(
  ctx: PveTransitionContext,
  playerId: string,
  enterWaveIntro: (waveIndex: number) => void,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'STORY_BRIEFING');
  if (err) return err;
  enterWaveIntro(1);
  return { ok: true };
}

export function pickRelicAction(
  ctx: PveTransitionContext,
  playerId: string,
  relicId: CampaignRelicId,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'CHAPTER_COMPLETE');
  if (err) return err;
  const pve = ctx.world.pve!;
  if (pve.relicPickedId !== null) return { ok: false, reason: 'ALREADY_PICKED' };
  if (!pve.relicChoices.includes(relicId)) return { ok: false, reason: 'INVALID_RELIC' };
  if (grantSquadRelic(ctx.world, relicId)) {
    ctx.syncPersistentFromWorld();
  }
  ctx.pendingSensoryEvents.push({ k: 'sfx', id: 'card_legendary' });
  ctx.markRoomStateDirty();
  return { ok: true };
}

export function nextChapterAction(
  ctx: PveTransitionContext,
  trackers: PersistentCampaignTrackers,
  playerId: string,
  continueChapter: (missionId: CampaignMissionId | null) => void,
  missionId?: CampaignMissionId,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'CHAPTER_COMPLETE');
  if (err) return err;
  if (ctx.world.pve?.dmState?.duelSingleChapter) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  const resolved = resolveNextChapterMission(
    ctx.world.pve!,
    trackers.returnChapterAfterSideQuest,
    missionId,
  );
  if (!resolved.ok) return { ok: false, reason: 'INVALID_MISSION' };
  trackers.returnChapterAfterSideQuest = resolved.updatedReturnChapter;
  continueChapter(resolved.targetMissionId);
  return { ok: true };
}

export function continueFromPveChapterComplete(
  ctx: PveTransitionContext,
  store: PersistentWorldMapStore,
  nextMissionId: CampaignMissionId | null,
  continuation: ChapterContinuation,
): void {
  const pve = ctx.world.pve;
  if (!pve) return;
  continuation.autoGrantFirstRelic();
  if (pve.isSideQuest && pve.returnChapterAfterSideQuest !== null) {
    pve.returnChapterAfterSideQuest = null;
    ctx.syncPersistentFromWorld();
  }
  if (!nextMissionId && !continuation.returnToMapAfterShrine) {
    enterPveCampaignVictory(ctx);
    return;
  }
  const nodeId = resolveWorldMapNavigationTarget({
    nextMissionId,
    currentNodeId: pve.currentNodeId,
    unlockedNodeIds: pve.unlockedNodeIds,
  });
  if (!nodeId) return;
  setPveWorldMapSelection(ctx, store, nodeId);
  if (nextMissionId && getWorldMapNode(nodeId).missionId === nextMissionId) {
    continuation.enterStoryBriefing(nextMissionId);
  } else {
    enterPveWorldMap(ctx);
  }
}

export function retryChapterAction(
  ctx: PveTransitionContext,
  playerId: string,
  enterStoryBriefing: (missionId: CampaignMissionId) => void,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'CAMPAIGN_DEFEAT');
  if (err) return err;
  if (ctx.world.pve?.dmState?.duelSingleChapter) {
    return { ok: false, reason: 'INVALID_PHASE' };
  }
  ctx.syncPersistentFromWorld();
  enterStoryBriefing(ctx.world.pve!.missionId);
  return { ok: true };
}
