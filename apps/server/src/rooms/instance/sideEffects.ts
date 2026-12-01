import type { MatchSideEffect } from '@monkeys-law/engine';
import type { LlmStatusSummary, ServerMessage } from '@monkeys-law/shared';
import type { RoomAgentBridge } from '../../agent/roomAgentBridge.js';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { RoomLlmKeyVault } from '../../api/llmQuota.js';
import type { RoomClientRegistry } from './clientRegistry.js';
import type { PveDirectorCoordinator } from './pveDirectorCoordinator.js';
import { isBossBanterEffect, isCrossroadsBargainEffect } from './pveMachineBridge.js';
import type { WishCompileCoordinator } from './wishCoordinator.js';

export interface SideEffectDispatchContext {
  readonly roomId: string;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly compileQueue: CompileQueue;
  readonly clients: RoomClientRegistry;
  readonly pveDirector: PveDirectorCoordinator;
  readonly wishCoordinator: WishCompileCoordinator;
  readonly agentBridge?: RoomAgentBridge;
  readonly getLlmStatusSummary: () => LlmStatusSummary;
  readonly setLastBroadcastLlmMode: (mode: LlmStatusSummary['llmMode']) => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastRoomState: () => void;
  readonly checkZeroHumanIdleState: () => void;
  readonly onMatchAwardsReached?: () => void;
  readonly persistEpochState?: () => void;
}

export function dispatchRoomSideEffects(
  ctx: SideEffectDispatchContext,
  sideEffects: readonly MatchSideEffect[],
): void {
  for (const effect of sideEffects) {
    switch (effect.type) {
      case 'HOST_MIGRATED': {
        // STRICT SECURITY INVARIANT: Immediately abort in-flight BYOK requests,
        // abort Host A's Story/Oracle PvE async jobs, rotate the host-session
        // AbortController (aborting Host A's platform_free/BYOK Boss Mutator HTTP
        // calls while letting ongoing co-op Boss waves install a fallback mutator),
        // wipe RAM key vault, update hostIp, recompute LlmStatusSummary, and broadcast.
        const hadKey = ctx.llmKeyVault.wipe('host_migrated');
        ctx.pveDirector.onHostMigrated();
        const nextHostIp = effect.newHostId ? ctx.clients.getClientIp(effect.newHostId) : null;
        ctx.clients.setHostIp(nextHostIp);

        const llmStatus = ctx.getLlmStatusSummary();
        ctx.setLastBroadcastLlmMode(llmStatus.llmMode);

        const fallbackLabel =
          llmStatus.llmMode === 'platform_free'
            ? 'Platform Free Pool'
            : 'Comedy Fallback Demo Mode';
        const notice = hadKey
          ? `Host migrated — previous host BYOK key wiped from memory. Switched to ${fallbackLabel}.`
          : effect.newHostId
            ? 'Host migrated to the next connected player.'
            : 'Host left the room.';

        ctx.broadcast({ type: 'LLM_STATUS', llmStatus, notice });
        ctx.broadcastRoomState();
        break;
      }

      case 'PLAYER_REMOVED': {
        ctx.agentBridge?.removeSession(effect.playerId, effect.reason);
        ctx.clients.cleanupPlayerRecord(effect.playerId, effect.reason);
        ctx.checkZeroHumanIdleState();
        break;
      }

      case 'WISH_PHASE_STARTED': {
        ctx.broadcast({
          type: 'WISH_PROGRESS',
          wishEpoch: effect.wishEpoch,
          slots: [...effect.slots],
        });
        ctx.wishCoordinator.triggerChaosBotWishes(effect.wishEpoch, effect.slots);
        break;
      }

      case 'WISH_LOCKED': {
        ctx.wishCoordinator.startWishCompilation(effect);
        break;
      }

      case 'WISH_PROGRESS': {
        ctx.broadcast({
          type: 'WISH_PROGRESS',
          wishEpoch: effect.wishEpoch,
          slots: [...effect.slots],
        });
        break;
      }

      case 'COMPILE_BUDGET_EXPIRED': {
        ctx.compileQueue.abortEpochJobs(ctx.roomId, effect.wishEpoch, 'compile_budget_expired');
        break;
      }

      case 'RULE_REVEAL': {
        ctx.wishCoordinator.archiveCurrentMatchRules();
        ctx.broadcast({
          type: 'RULE_REVEAL',
          round: effect.round,
          cards: [...effect.cards],
          evictedRuleIds: [...effect.evictedRuleIds],
        });
        break;
      }

      case 'RULE_EVICTED': {
        ctx.broadcast({
          type: 'RULE_EVICTED',
          ruleId: effect.ruleId,
          slotIndex: effect.slotIndex,
          reason: effect.reason,
          title: effect.title,
          ...(effect.titleZh !== undefined ? { titleZh: effect.titleZh } : {}),
          ...(effect.monkeyPawNote !== undefined ? { monkeyPawNote: effect.monkeyPawNote } : {}),
          ...(effect.monkeyPawNoteZh !== undefined
            ? { monkeyPawNoteZh: effect.monkeyPawNoteZh }
            : {}),
        });
        break;
      }

      case 'PHASE_CHANGED': {
        if (effect.to === 'MATCH_AWARDS') {
          ctx.wishCoordinator.archiveCurrentMatchRules();
          ctx.onMatchAwardsReached?.();
        } else if (effect.to === 'LOBBY_WARMUP') {
          ctx.compileQueue.abortRoomJobs(ctx.roomId, 'returned_to_lobby');
          ctx.pveDirector.abortJobs('returned_to_lobby');
          ctx.wishCoordinator.resetMatchState();
          ctx.pveDirector.resetMatchState();
        } else if (
          effect.from === 'STORY_BRIEFING' ||
          effect.from === 'PVE_CROSSROADS' ||
          effect.from === 'PVE_TOWN' ||
          effect.to === 'WORLD_MAP' ||
          effect.to === 'PVE_TOWN' ||
          effect.to === 'PVE_CROSSROADS' ||
          effect.to === 'WAVE_CLEAR' ||
          effect.to === 'CHAPTER_COMPLETE' ||
          effect.to === 'CAMPAIGN_VICTORY' ||
          effect.to === 'CAMPAIGN_DEFEAT' ||
          effect.to === 'STORY_BRIEFING'
        ) {
          if (effect.to === 'CHAPTER_COMPLETE' || effect.to === 'CAMPAIGN_VICTORY') {
            ctx.persistEpochState?.();
          }
          const abortReason = `phase_${effect.to.toLowerCase()}`;
          ctx.pveDirector.abortJobs(abortReason);
          ctx.compileQueue.abortRoomBossJobs(ctx.roomId, abortReason);
        }
        break;
      }

      case 'PVE_WAVE_ADVANCED': {
        ctx.pveDirector.abortJobs('wave_advanced');
        ctx.compileQueue.abortRoomBossJobs(ctx.roomId, 'wave_advanced');
        break;
      }

      case 'BREAKER_TRIPPED': {
        // RULE_EVICTED side effect is emitted alongside BREAKER_TRIPPED
        break;
      }

      case 'SKETCH_DEFINED': {
        ctx.broadcast({
          type: 'SKETCH_DEFINED',
          sketch: effect.sketch,
          ...(effect.peelX !== undefined ? { peelX: effect.peelX } : {}),
          ...(effect.peelY !== undefined ? { peelY: effect.peelY } : {}),
        });
        break;
      }

      case 'PVE_STORY_BRIEFING_REQUESTED': {
        ctx.pveDirector.startStoryBriefing(effect);
        break;
      }

      case 'PVE_ORACLE_TRIGGERED': {
        ctx.pveDirector.startOracleProphecy(effect);
        break;
      }

      case 'PVE_BOSS_MUTATOR_REQUESTED': {
        ctx.pveDirector.startBossMutatorCompile(effect);
        break;
      }

      case 'PVE_DM_CURSE_WINDOW_OPENED': {
        ctx.pveDirector.dm.onCurseWindowOpened(effect);
        break;
      }

      case 'PVE_DM_THREAT_READY': {
        ctx.pveDirector.dm.onThreatReady(effect);
        break;
      }

      case 'PVE_DM_MATCH_CONCLUDED': {
        ctx.pveDirector.dm.onMatchConcluded(effect);
        break;
      }

      default: {
        if (isCrossroadsBargainEffect(effect)) {
          ctx.pveDirector.startCrossroadsBargain(effect);
        } else if (isBossBanterEffect(effect)) {
          ctx.pveDirector.startBossBanter(effect);
        }
        break;
      }
    }
  }
  ctx.agentBridge?.onSideEffects(sideEffects);
}
