import {
  inferBossCounterStyle,
  redactSecrets,
  selectBossFallbackMutator,
} from '@monkeys-law/compiler';
import type { CompiledRuleInput, MatchSideEffect } from '@monkeys-law/engine';
import { getCampaignMission } from '@monkeys-law/shared';
import type { PveDirectorHost } from './pveDirectorCoordinator.js';
import {
  readOptionalChronicleSummary,
  readOptionalCombatTelemetry,
  readOptionalDmCurseWishText,
} from './pveMachineBridge.js';
import { compiledModToRuleMeta, linkAbortSignals } from './types.js';

export interface BossMutatorCompileRuntime {
  readonly host: PveDirectorHost;
  readonly hostSessionSignal: AbortSignal;
  readonly usedFallbackIds: Set<string>;
  readonly nextSlotSeq: () => number;
  readonly createBossTransitionController: () => {
    readonly controller: AbortController;
    readonly cleanup: () => void;
  };
}

/**
 * Executes a single PvE Boss Chaos Mutator compilation with:
 * - B15 guard: checks active `ROUND_ACTIVE` phase & matching mission/wave epoch BEFORE reserving quota.
 * - B14 fix: broadcasts updated `LLM_STATUS` before returning when aborted mid-flight.
 * - B3 fix: assigns distinct per-slot seeds and performs synchronous post-settle fallback
 *   collision checks & claims against `usedFallbackIds` before calling `installBossMutator`.
 */
export function launchBossMutatorCompile(
  runtime: BossMutatorCompileRuntime,
  effect: Extract<MatchSideEffect, { type: 'PVE_BOSS_MUTATOR_REQUESTED' }>,
): void {
  const { host } = runtime;
  const pve = host.machine.world.pve;
  const matchId = host.machine.getMatchId();

  // B15: Verify phase and active wave epoch BEFORE creating authorizer / reserving SQLite quota
  if (
    host.isDisposed() ||
    host.machine.getPhase() !== 'ROUND_ACTIVE' ||
    !pve ||
    pve.missionId !== effect.missionId ||
    !effect.epoch.startsWith(`${matchId}:bossmut:${pve.missionId}:w${pve.waveIndex}:`)
  ) {
    return;
  }

  const slotSeq = runtime.nextSlotSeq();
  const mission = getCampaignMission(effect.missionId);
  const existingRuleTitles = host.machine.getActiveRules().map((slot) => slot.rule.title);
  const initialHostIp = host.getHostIp();
  const authorizer = host.quotaManager.createCompileAuthorizer({
    roomId: host.roomId,
    matchId,
    getHostIp: () => initialHostIp,
    isHostConnected: () => host.isHostConnected(),
    vault: host.llmKeyVault,
  });

  const { controller: bossByokController, cleanup: cleanupBossByokSignal } = linkAbortSignals([
    authorizer.byokSignal,
    runtime.hostSessionSignal,
  ]);
  const { controller: transitionController, cleanup: cleanupTransition } =
    runtime.createBossTransitionController();

  const chronicleSummary = readOptionalChronicleSummary(effect);
  const combatTelemetry = readOptionalCombatTelemetry(effect);
  const dmCurseWishText = readOptionalDmCurseWishText(effect);
  const preferredCounterStyle = inferBossCounterStyle(combatTelemetry);

  const jobPromise = (async () => {
    try {
      const outcome = await host.compileQueue.enqueueBossMutatorCompile({
        roomId: host.roomId,
        matchId,
        round: Math.max(1, effect.round),
        epoch: effect.epoch,
        missionId: effect.missionId,
        bossId: effect.bossId,
        bossName: effect.bossName,
        chapterTitle: mission.title,
        difficulty: effect.difficulty,
        mapId: host.machine.world.arena.mapId,
        ...(chronicleSummary ? { chronicleSummary } : {}),
        ...(combatTelemetry ? { combatTelemetry } : {}),
        ...(dmCurseWishText ? { customCurseWish: dmCurseWishText } : {}),
        existingRuleTitles,
        excludeFallbackIds: runtime.usedFallbackIds,
        fallbackOnly: authorizer.fallbackOnly,
        ...(authorizer.beforeAttempt ? { beforeAttempt: authorizer.beforeAttempt } : {}),
        byokSignal: bossByokController.signal,
        signal: transitionController.signal,
        dryRunSeed: host.machine.world.matchSeed + Math.max(1, effect.round) * 31 + slotSeq,
      });

      if (host.isDisposed()) {
        return;
      }

      // B14: Always broadcast updated LLM quota status even when transitionController aborted
      if (!authorizer.fallbackOnly) {
        host.broadcastUpdatedLlmStatusAfterCompile();
      }
      if (transitionController.signal.aborted || host.machine.getPhase() !== 'ROUND_ACTIVE') {
        return;
      }

      // B3: Synchronous post-settle collision check & atomic claim against live exclusion set
      let finalMod = outcome.mod;
      let finalFallbackId = outcome.fallbackId;
      if (outcome.status === 'fallback') {
        if (!finalFallbackId || runtime.usedFallbackIds.has(finalFallbackId)) {
          const replacement = selectBossFallbackMutator(
            effect.bossId,
            `${host.roomId}:${effect.epoch}:slot${slotSeq}`,
            runtime.usedFallbackIds,
            preferredCounterStyle,
          );
          const {
            id: replacementId,
            flavor: _flavor,
            counterStyle: _counterStyle,
            bossAffinities: _affinities,
            ...replacementMod
          } = replacement;
          finalFallbackId = replacementId;
          finalMod = replacementMod;
        }
        runtime.usedFallbackIds.add(finalFallbackId);
      } else if (finalFallbackId) {
        runtime.usedFallbackIds.add(finalFallbackId);
      }

      const modId = host.nextModId(`bossmut_r${Math.max(1, effect.round)}`);
      const compiledRule: CompiledRuleInput = {
        meta: compiledModToRuleMeta(
          modId,
          finalMod,
          outcome.status,
          `boss_${effect.bossId}`,
          effect.bossName,
        ),
        code: finalMod.code,
      };

      const installed = host.machine.installBossMutator(effect.epoch, compiledRule);
      if (installed) {
        const pendingEffects = host.machine.drainPendingSideEffects();
        const evictedRuleIds = pendingEffects
          .filter(
            (ef): ef is Extract<MatchSideEffect, { type: 'RULE_EVICTED' }> =>
              ef.type === 'RULE_EVICTED',
          )
          .map((ef) => ef.ruleId);
        if (pendingEffects.length > 0) {
          host.dispatchSideEffects(pendingEffects);
        }
        host.archiveCurrentMatchRules();
        host.broadcast({
          type: 'RULE_REVEAL',
          round: Math.max(1, effect.round),
          cards: host.machine.getActiveRules(),
          evictedRuleIds,
        });
        host.broadcastSnapshotAndRoomState();
      }
    } catch (err: unknown) {
      const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
      host.log(`[room:${host.roomCode}] boss mutator compile error: ${cleanMsg}`);
    } finally {
      cleanupBossByokSignal();
      cleanupTransition();
    }
  })();

  host.trackInFlight(jobPromise);
}
