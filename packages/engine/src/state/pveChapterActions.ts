import { isPveMatchMode, type CampaignMissionId, type CampaignRelicId } from '@monkeys-law/shared';
import {
  grantSquadRelic,
  resolveNextChapterMission,
  type PersistentCampaignTrackers,
} from './pveProgressSync.js';
import { enterPveCampaignVictory, type PveTransitionContext } from './pveTransitions.js';
import type { PveActionResult } from './types.js';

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
  autoGrantFirstRelic: () => void,
  enterStoryBriefing: (missionId: CampaignMissionId) => void,
  missionId?: CampaignMissionId,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'CHAPTER_COMPLETE');
  if (err) return err;
  const resolved = resolveNextChapterMission(
    ctx.world.pve!,
    trackers.returnChapterAfterSideQuest,
    missionId,
  );
  if (!resolved.ok) return { ok: false, reason: 'INVALID_MISSION' };
  trackers.returnChapterAfterSideQuest = resolved.updatedReturnChapter;
  autoGrantFirstRelic();
  if (!resolved.targetMissionId) {
    enterPveCampaignVictory(ctx);
    return { ok: true };
  }
  enterStoryBriefing(resolved.targetMissionId);
  return { ok: true };
}

export function retryChapterAction(
  ctx: PveTransitionContext,
  playerId: string,
  enterStoryBriefing: (missionId: CampaignMissionId) => void,
): PveActionResult {
  const err = guardChapterPhase(ctx, playerId, 'CAMPAIGN_DEFEAT');
  if (err) return err;
  ctx.syncPersistentFromWorld();
  enterStoryBriefing(ctx.world.pve!.missionId);
  return { ok: true };
}
