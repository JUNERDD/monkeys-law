import { sanitizeText } from '@monkeys-law/shared';
import type { CampaignMissionId, OracleProphecySnapshot, SensoryEvent } from '@monkeys-law/shared';
import type { WorldState } from '../sim/world.js';
import { handleDmCurseWindowIntercept } from './pveDmDirector.js';
import {
  enterPveCampaignDefeat,
  enterPveChapterCompleteOrVictory,
  startNextPveWave,
  type PveTransitionContext,
} from './pveTransitions.js';
import { buildChronicleSummary, buildPveCombatTelemetry } from './pveWorldMap.js';
import { getSquadMeta } from './rosterQueries.js';
import type { RuleSlotManager } from './ruleSlotManager.js';
import type {
  BossBanterInput,
  CompiledRuleInput,
  DynamicStoryBriefingInput,
  MatchSideEffect,
} from './types.js';

export interface PveAsyncEpochState {
  storyEpoch: string | null;
  oracleEpoch: string | null;
  oracleMissionId: CampaignMissionId | null;
  crossroadsEpoch: string | null;
  readonly pendingBossMutatorEpochs: Set<string>;
  readonly pendingBossBanterEpochs: Set<string>;
  bossMutatorSeq: number;
  bossBanterSeq: number;
}

export interface PveRuntimeHooksContext {
  readonly world: WorldState;
  readonly rules: RuleSlotManager;
  readonly pendingSideEffects: MatchSideEffect[];
  readonly pendingSensoryEvents: SensoryEvent[];
  readonly markRoomStateDirty: () => void;
}

export function applyDynamicStoryBriefingAction(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
  epoch: string,
  briefing: DynamicStoryBriefingInput,
): boolean {
  const pve = ctx.world.pve;
  if (
    !pve ||
    ctx.world.phase !== 'STORY_BRIEFING' ||
    epochs.storyEpoch === null ||
    epoch !== epochs.storyEpoch ||
    briefing.lines.length === 0
  ) {
    return false;
  }
  const incoming = briefing.lines.slice(0, 10).map((line) => ({ ...line }));
  if (pve.dialogueIndex <= 0) {
    pve.dialogueLines = incoming;
    pve.dialogueIndex = 0;
    pve.storySource = briefing.source;
    ctx.markRoomStateDirty();
    return true;
  }

  // Keep already-read lines `0..dialogueIndex` intact and patch unread lines `> dialogueIndex`!
  const readPrefix = pve.dialogueLines.slice(0, pve.dialogueIndex + 1);
  const unreadPatch = incoming.slice(pve.dialogueIndex + 1);
  if (unreadPatch.length === 0) {
    return false;
  }
  pve.dialogueLines = [...readPrefix, ...unreadPatch].slice(0, 10);
  pve.storySource = briefing.source;
  ctx.markRoomStateDirty();
  return true;
}

export function applyOracleProphecyAction(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
  epoch: string,
  prophecy: OracleProphecySnapshot,
): boolean {
  const pve = ctx.world.pve;
  if (
    !pve ||
    epochs.oracleEpoch === null ||
    epoch !== epochs.oracleEpoch ||
    epochs.oracleMissionId !== pve.missionId ||
    ctx.world.phase !== 'ROUND_ACTIVE'
  ) {
    return false;
  }
  epochs.oracleEpoch = null;
  epochs.oracleMissionId = null;
  pve.oracleProphecy = { ...prophecy };
  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'fanfare' },
    {
      k: 'announce',
      text: sanitizeText(`ORACLE: ${prophecy.title}`, 96),
      textZh: sanitizeText(`神谕：${prophecy.titleZh}`, 96),
      tone: 'hype',
      icon: '🔮',
    },
  );
  ctx.markRoomStateDirty();
  return true;
}

export function applyBossBanterAction(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
  epoch: string,
  banter: BossBanterInput,
): boolean {
  const pve = ctx.world.pve;
  if (!pve || ctx.world.phase !== 'ROUND_ACTIVE' || !epochs.pendingBossBanterEpochs.has(epoch)) {
    return false;
  }
  epochs.pendingBossBanterEpochs.delete(epoch);
  const resolvedTone =
    banter.tone === 'paradox'
      ? 'chronicler'
      : banter.tone === 'awakening'
        ? 'taunt'
        : (banter.tone ?? 'taunt');
  ctx.pendingSensoryEvents.push({
    k: 'speech_bubble',
    speakerId: banter.bossActorId.slice(0, 64),
    text: sanitizeText(banter.text, 160) || '...',
    textZh: sanitizeText(banter.textZh, 160) || '……',
    tone: resolvedTone,
    durationMs: 4200,
  });
  return true;
}

export function installBossMutatorAction(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
  epoch: string,
  compiled: CompiledRuleInput,
): boolean {
  const pve = ctx.world.pve;
  if (!pve || ctx.world.phase !== 'ROUND_ACTIVE' || !epochs.pendingBossMutatorEpochs.has(epoch)) {
    return false;
  }
  epochs.pendingBossMutatorEpochs.delete(epoch);
  ctx.rules.evictSlotsForIncoming(1);
  const freeSlot = ctx.rules.findLowestFreeSlotIndex();
  if (freeSlot === -1) {
    return false;
  }

  const activeRound = Math.max(1, ctx.world.round);
  const installed = ctx.rules.installRuleIntoSlot(freeSlot, compiled, activeRound);
  installed.roundStartFired = false;
  ctx.rules.runImmediateRoundStartHook(installed, activeRound);

  if (installed.status === 'DISABLED_BY_BREAKER') {
    ctx.markRoomStateDirty();
    return false;
  }

  if (pve.dmState?.curseWindow?.epoch === epoch) {
    pve.dmState.curseWindow.status = 'resolved';
    pve.dmState.curseWindow.remainingTicks = 0;
  }

  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'card_flip' },
    {
      k: 'announce',
      text: sanitizeText(`BOSS MUTATOR: ${installed.rule.title}!`, 96),
      textZh: sanitizeText(`首领异变：${installed.rule.titleZh ?? installed.rule.title}！`, 96),
      tone: 'warning',
      icon: '👑',
    },
  );
  ctx.markRoomStateDirty();
  return true;
}

export function installPendingCrossroadsMutator(
  ctx: PveRuntimeHooksContext,
  mutator: CompiledRuleInput | null,
  wave: number,
): boolean {
  if (wave !== 1 || !mutator) return false;
  const evictedRuleIds = ctx.rules.evictSlotsForIncoming(1);
  const slotIdx = ctx.rules.findLowestFreeSlotIndex();
  if (slotIdx === -1) return false;
  const installed = ctx.rules.installRuleIntoSlot(slotIdx, mutator, 1);
  installed.roundStartFired = false;
  ctx.rules.runImmediateRoundStartHook(installed, 1);
  if (installed.status === 'DISABLED_BY_BREAKER') {
    ctx.markRoomStateDirty();
    return false;
  }
  const activeCard = ctx.rules.getActiveRules().find((s) => s.rule.id === installed.rule.id);
  if (activeCard) {
    ctx.pendingSideEffects.push({
      type: 'RULE_REVEAL',
      round: Math.max(1, ctx.world.round),
      cards: [activeCard],
      evictedRuleIds,
    });
  }
  ctx.pendingSensoryEvents.push(
    { k: 'sfx', id: 'card_flip' },
    {
      k: 'announce',
      text: sanitizeText(`CROSSROADS CURSE: ${installed.rule.title}!`, 96),
      textZh: sanitizeText(`十字路口法则：${installed.rule.titleZh ?? installed.rule.title}！`, 96),
      tone: 'warning',
      icon: '🐾',
    },
  );
  ctx.markRoomStateDirty();
  return true;
}

export function drainPveRuntimeSideEffects(
  ctx: PveRuntimeHooksContext,
  epochs: PveAsyncEpochState,
): void {
  const world = ctx.world;
  const pve = world.pve;
  if (!pve || pve.pendingEffects.length === 0) {
    return;
  }
  const effects = pve.pendingEffects.splice(0, pve.pendingEffects.length);
  const { squadNames, squadFighters } = getSquadMeta(world);
  const chronicleSummary = buildChronicleSummary(pve.chronicleEvents);
  const combatTelemetry = buildPveCombatTelemetry(world);

  for (const ef of effects) {
    if (ef.type === 'PVE_ORACLE_TRIGGERED') {
      epochs.oracleEpoch = `${world.matchId}:oracle:${pve.missionId}:${world.matchTick}`;
      epochs.oracleMissionId = pve.missionId;
      ctx.pendingSideEffects.push({
        type: 'PVE_ORACLE_TRIGGERED',
        missionId: pve.missionId,
        difficulty: world.difficulty,
        squadNames,
        squadFighters,
        discoveredSecrets: [...pve.discoveredSecrets],
        epoch: epochs.oracleEpoch,
      });
      ctx.markRoomStateDirty();
    } else if (ef.type === 'PVE_DM_THREAT_READY') {
      ctx.pendingSideEffects.push({
        type: 'PVE_DM_THREAT_READY',
        missionId: pve.missionId,
        waveIndex: pve.waveIndex,
        threat: ef.dmThreat ?? pve.dmState?.threat ?? 0,
      });
    } else if (ef.type === 'PVE_BOSS_MUTATOR_REQUESTED' && ef.bossId) {
      let mutEpoch = ef.epoch;
      if (mutEpoch === undefined) {
        epochs.bossMutatorSeq += 1;
        mutEpoch = `${world.matchId}:bossmut:${pve.missionId}:w${pve.waveIndex}:${epochs.bossMutatorSeq}`;
        if (
          handleDmCurseWindowIntercept(
            ctx,
            epochs,
            ef.bossId,
            ef.bossName ?? ef.bossId,
            mutEpoch,
            combatTelemetry,
          )
        ) {
          continue;
        }
      }
      epochs.pendingBossMutatorEpochs.add(mutEpoch);
      ctx.pendingSideEffects.push({
        type: 'PVE_BOSS_MUTATOR_REQUESTED',
        missionId: pve.missionId,
        bossId: ef.bossId,
        bossName: ef.bossName ?? ef.bossId,
        difficulty: world.difficulty,
        round: Math.max(1, world.round),
        ...(chronicleSummary !== undefined ? { chronicleSummary } : {}),
        combatTelemetry,
        ...(ef.dmCurseWishText !== undefined ? { dmCurseWishText: ef.dmCurseWishText } : {}),
        epoch: mutEpoch,
      });
      ctx.markRoomStateDirty();
    } else if (
      ef.type === 'PVE_BOSS_BANTER_REQUESTED' &&
      ef.bossId &&
      ef.bossActorId &&
      ef.trigger
    ) {
      epochs.bossBanterSeq += 1;
      const banterEpoch = `${world.matchId}:banter:${pve.missionId}:${epochs.bossBanterSeq}`;
      epochs.pendingBossBanterEpochs.add(banterEpoch);
      ctx.pendingSideEffects.push({
        type: 'PVE_BOSS_BANTER_REQUESTED',
        missionId: pve.missionId,
        bossId: ef.bossId,
        bossActorId: ef.bossActorId,
        bossName: ef.bossName ?? ef.bossId,
        trigger: ef.trigger,
        bossHpPct: ef.bossHpPct ?? combatTelemetry.bossHpPct,
        ...(chronicleSummary !== undefined ? { chronicleSummary } : {}),
        epoch: banterEpoch,
      });
    }
  }
}

export function stepPveRoundActivePhase(
  ctx: PveTransitionContext,
  epochs: PveAsyncEpochState,
): void {
  const pve = ctx.world.pve;
  if (!pve) {
    return;
  }
  ctx.syncPersistentFromWorld();
  if (!pve.allHeroesWipedThisTick && !pve.waveClearedThisTick && ctx.world.phase !== 'WAVE_CLEAR') {
    drainPveRuntimeSideEffects(ctx, epochs);
    return;
  }
  // A request raised on the last tick belongs to the outgoing encounter.
  pve.pendingEffects.length = 0;
  pve.waveClearedThisTick = false;
  if (pve.allHeroesWipedThisTick) {
    pve.allHeroesWipedThisTick = false;
    enterPveCampaignDefeat(ctx);
  } else if (pve.stageStyle === 'belt_scroll' || pve.waveIndex >= pve.totalWaves) {
    enterPveChapterCompleteOrVictory(ctx);
  } else {
    startNextPveWave(ctx, pve.waveIndex + 1);
    drainPveRuntimeSideEffects(ctx, epochs);
  }
}
