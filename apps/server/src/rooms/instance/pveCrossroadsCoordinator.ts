import {
  generateBossBanter,
  generateCrossroadsBargain,
  redactSecrets,
  type LlmProviderAdapter,
} from '@monkeys-law/compiler';
import type { CompiledRuleInput } from '@monkeys-law/engine';
import { readMachineEpochState } from './epochPersistenceBridge.js';
import type { PveDirectorHost } from './pveDirectorCoordinator.js';
import {
  bridgeApplyBossBanter,
  bridgeApplyCrossroadsResolution,
  type PveBossBanterRequestedEffect,
  type PveCrossroadsBargainRequestedEffect,
} from './pveMachineBridge.js';
import { compiledModToRuleMeta } from './types.js';

export interface CrossroadsAndBanterRuntime {
  readonly host: PveDirectorHost;
  readonly hostSessionSignal: AbortSignal;
  readonly usedMutatorFallbackIds: Set<string>;
  readonly resolveNarrativeProvider: () => {
    readonly provider?: LlmProviderAdapter;
    readonly byokSignal?: AbortSignal;
    readonly hostSessionSignal: AbortSignal;
    readonly consumedQuotaAttempt: boolean;
  };
  readonly createTrackedController: (signals: readonly (AbortSignal | undefined)[]) => {
    readonly controller: AbortController;
    readonly cleanup: () => void;
  };
}

/**
 * Executes an async Cursed Crossroads bargain resolution (preset choice OR free-text
 * Monkey's Paw wish + optional verified QuickJS Stage Mutator through the `{ env: {} }`
 * worker pool) with full AbortController / BYOK zero-leak cancellation guarantees.
 */
export function launchCrossroadsBargain(
  runtime: CrossroadsAndBanterRuntime,
  effect: PveCrossroadsBargainRequestedEffect,
): void {
  const { host } = runtime;
  const matchId = host.machine.getMatchId();
  if (
    host.isDisposed() ||
    host.machine.getPhase() !== 'PVE_CROSSROADS' ||
    !effect.epoch.startsWith(`${matchId}:`)
  ) {
    return;
  }

  const narrativeAuth = runtime.resolveNarrativeProvider();
  const hasCustomWish =
    typeof effect.customWishText === 'string' && effect.customWishText.trim().length > 0;
  const initialHostIp = host.getHostIp();
  const forgeAuthorizer = hasCustomWish
    ? host.quotaManager.createCompileAuthorizer(
        {
          roomId: host.roomId,
          matchId,
          getHostIp: () => initialHostIp,
          isHostConnected: () => host.isHostConnected(),
          vault: host.llmKeyVault,
        },
        { category: 'forge' },
      )
    : undefined;

  const { controller, cleanup } = runtime.createTrackedController([
    narrativeAuth.byokSignal,
    forgeAuthorizer?.byokSignal,
    narrativeAuth.hostSessionSignal,
  ]);

  let consumedForgeAttempt = false;
  const wrappedBeforeMutator = forgeAuthorizer?.beforeAttempt
    ? (attempt: 1 | 2) => {
        const res = forgeAuthorizer.beforeAttempt!(attempt);
        if (res.ok) {
          consumedForgeAttempt = true;
        }
        return res;
      }
    : undefined;

  const epochState = readMachineEpochState(host.machine);
  const jobPromise = (async () => {
    try {
      const existingRuleTitles = host.machine.getActiveRules().map((s) => s.rule.title);
      const outcome = await generateCrossroadsBargain(
        {
          nodeId: effect.nodeId,
          encounterId: effect.encounterId,
          ...(effect.choiceId !== undefined ? { choiceId: effect.choiceId } : {}),
          ...(effect.customWishText !== undefined ? { customWishText: effect.customWishText } : {}),
          difficulty: effect.difficulty,
          partyGold: effect.partyGold,
          squadNames: effect.squadNames,
          squadFighters: effect.squadFighters,
          ...(effect.chronicleSummary ? { chronicleSummary: effect.chronicleSummary } : {}),
          ...(epochState ? { cycle: epochState.cycle, epochState } : {}),
          seed: `${host.roomId}:${host.machine.world.matchSeed}:${effect.epoch}`,
          existingRuleTitles,
          round: Math.max(1, host.machine.world.round),
        },
        {
          ...(narrativeAuth.provider ? { provider: narrativeAuth.provider } : {}),
          signal: controller.signal,
          compileMutator: hasCustomWish,
          ...(wrappedBeforeMutator ? { beforeMutatorAttempt: wrappedBeforeMutator } : {}),
          verifyCandidate: (candidate, opts, attemptSignal) =>
            host.compileQueue.verifyCandidate(candidate, opts, attemptSignal ?? controller.signal),
          dryRunSeed: host.machine.world.matchSeed + 79,
          excludeMutatorFallbackIds: runtime.usedMutatorFallbackIds,
        },
      );

      if (host.isDisposed()) {
        return;
      }
      if (narrativeAuth.consumedQuotaAttempt || consumedForgeAttempt) {
        host.broadcastUpdatedLlmStatusAfterCompile();
      }
      if (controller.signal.aborted || host.machine.getPhase() !== 'PVE_CROSSROADS') {
        return;
      }

      if (outcome.mutatorFallbackId) {
        runtime.usedMutatorFallbackIds.add(outcome.mutatorFallbackId);
      }

      let compiledMutator: CompiledRuleInput | undefined;
      if (outcome.compiledMutator) {
        const modId = host.nextModId('crossroads_mut');
        compiledMutator = {
          meta: compiledModToRuleMeta(
            modId,
            outcome.compiledMutator,
            outcome.mutatorStatus ?? 'fallback',
            host.machine.getHostPlayerId() ?? 'chronicler',
            'Cursed Paw Chronicler',
            effect.customWishText,
          ),
          code: outcome.compiledMutator.code,
        };
      }

      const applied = bridgeApplyCrossroadsResolution(host.machine, effect.epoch, {
        resolution: outcome.resolution,
        ...(compiledMutator ? { compiledMutator } : {}),
        ...(outcome.potionsDelta !== undefined ? { potionsDelta: outcome.potionsDelta } : {}),
        ...(outcome.tonicsDelta !== undefined ? { tonicsDelta: outcome.tonicsDelta } : {}),
      });
      if (applied) {
        const pendingEffects = host.machine.drainPendingSideEffects();
        if (pendingEffects.length > 0) {
          host.dispatchSideEffects(pendingEffects);
        }
        host.broadcastSnapshotAndRoomState();
      }
    } catch (err: unknown) {
      const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
      host.log(`[room:${host.roomCode}] crossroads bargain error: ${cleanMsg}`);
    } finally {
      cleanup();
    }
  })();

  host.trackInFlight(jobPromise);
}

/**
 * Executes a non-blocking mid-battle Boss speech-bubble banter request using the
 * lightweight `narrative` quota budget (`taskTier: 'banter'` -> `gemini-3.5-flash-lite`)
 * with full AbortController / BYOK zero-leak cancellation guarantees.
 */
export function launchBossBanter(
  runtime: CrossroadsAndBanterRuntime,
  effect: PveBossBanterRequestedEffect,
): void {
  const { host } = runtime;
  const pve = host.machine.world.pve;
  const matchId = host.machine.getMatchId();
  if (
    host.isDisposed() ||
    host.machine.getPhase() !== 'ROUND_ACTIVE' ||
    !pve ||
    pve.missionId !== effect.missionId ||
    !effect.epoch.startsWith(`${matchId}:`)
  ) {
    return;
  }

  const auth = runtime.resolveNarrativeProvider();
  const { controller, cleanup } = runtime.createTrackedController([
    auth.byokSignal,
    auth.hostSessionSignal,
  ]);
  const squadNames = host.machine.world.players
    .filter((p) => p.team === 'heroes')
    .map((p) => p.name);
  const epochState = readMachineEpochState(host.machine);

  const jobPromise = (async () => {
    try {
      const banter = await generateBossBanter(
        {
          missionId: effect.missionId,
          bossId: effect.bossId,
          bossName: effect.bossName,
          trigger: effect.trigger,
          bossHpPct: effect.bossHpPct,
          squadNames,
          ...(effect.chronicleSummary ? { chronicleSummary: effect.chronicleSummary } : {}),
          ...(epochState ? { cycle: epochState.cycle, epochState } : {}),
          seed: `${host.roomId}:${host.machine.world.matchSeed}:${effect.epoch}`,
        },
        {
          ...(auth.provider ? { provider: auth.provider } : {}),
          signal: controller.signal,
        },
      );

      if (host.isDisposed()) {
        return;
      }
      if (auth.consumedQuotaAttempt) {
        host.broadcastUpdatedLlmStatusAfterCompile();
      }
      if (controller.signal.aborted || host.machine.getPhase() !== 'ROUND_ACTIVE') {
        return;
      }

      if (
        bridgeApplyBossBanter(host.machine, effect.epoch, {
          bossActorId: effect.bossActorId,
          text: banter.text,
          textZh: banter.textZh,
          tone: banter.tone,
          source: banter.source,
        })
      ) {
        host.broadcastSnapshotAndRoomState();
      }
    } catch (err: unknown) {
      const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
      host.log(`[room:${host.roomCode}] boss banter error: ${cleanMsg}`);
    } finally {
      cleanup();
    }
  })();

  host.trackInFlight(jobPromise);
}
