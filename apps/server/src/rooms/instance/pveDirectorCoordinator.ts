import {
  generateOracleProphecy,
  generateStoryBriefing,
  redactSecrets,
  type LlmProviderAdapter,
} from '@monkeys-law/compiler';
import type { MatchMachine, MatchSideEffect } from '@monkeys-law/engine';
import type { ServerMessage } from '@monkeys-law/shared';
import type { CompileQueue } from '../../api/compileQueue.js';
import type { LlmQuotaManager, RoomLlmKeyVault } from '../../api/llmQuota.js';
import { readMachineEpochState } from './epochPersistenceBridge.js';
import { launchBossMutatorCompile } from './pveBossMutator.js';
import { launchBossBanter, launchCrossroadsBargain } from './pveCrossroadsCoordinator.js';
import { PveDmCoordinator } from './pveDmCoordinator.js';
import {
  readOptionalChronicleSummary,
  type PveBossBanterRequestedEffect,
  type PveCrossroadsBargainRequestedEffect,
} from './pveMachineBridge.js';
import { linkAbortSignals } from './types.js';

export interface PveDirectorHost {
  readonly roomId: string;
  readonly roomCode: string;
  readonly machine: MatchMachine;
  readonly quotaManager: LlmQuotaManager;
  readonly compileQueue: CompileQueue;
  readonly llmKeyVault: RoomLlmKeyVault;
  readonly isDisposed: () => boolean;
  readonly getHostIp: () => string | null;
  readonly isHostConnected: () => boolean;
  readonly nextModId: (prefix: string) => string;
  readonly trackInFlight: (promise: Promise<void>) => void;
  readonly broadcastUpdatedLlmStatusAfterCompile: () => void;
  readonly dispatchSideEffects: (effects: readonly MatchSideEffect[]) => void;
  readonly archiveCurrentMatchRules: () => void;
  readonly broadcast: (message: ServerMessage) => void;
  readonly broadcastSnapshotAndRoomState: () => void;
  readonly log: (message: string) => void;
}

/**
 * Owns PvE async director lifecycle: abort buckets, host-session rotation, single-shot
 * provider resolution, Story Briefing, Oracle Prophecy, and Boss Mutator coordination.
 */
export class PveDirectorCoordinator {
  readonly dm: PveDmCoordinator;
  private readonly host: PveDirectorHost;
  private readonly pveAsyncControllers = new Set<AbortController>();
  private readonly pveBossTransitionControllers = new Set<AbortController>();
  private readonly usedBossMutatorFallbackIds = new Set<string>();
  private hostSessionAbortController = new AbortController();
  private bossMutatorSlotSeq = 0;
  private lastLaunchedOracleEpoch: string | null = null;
  private lastLaunchedCrossroadsEpoch: string | null = null;
  private lastLaunchedBanterEpoch: string | null = null;

  constructor(host: PveDirectorHost) {
    this.host = host;
    this.dm = new PveDmCoordinator(host);
  }

  onHostMigrated(): void {
    this.abortJobs('host_migrated', { includeBossTransitions: false });
    this.rotateHostSession('host_migrated');
  }

  rotateHostSession(reason: string): void {
    if (!this.hostSessionAbortController.signal.aborted) {
      this.hostSessionAbortController.abort(new Error(reason));
    }
    this.hostSessionAbortController = new AbortController();
  }

  abortJobs(reason: string, options?: { readonly includeBossTransitions?: boolean }): void {
    this.lastLaunchedOracleEpoch = null;
    this.lastLaunchedCrossroadsEpoch = null;
    this.lastLaunchedBanterEpoch = null;
    if (options?.includeBossTransitions !== false) {
      this.dm.reset();
    }
    for (const controller of this.pveAsyncControllers) {
      if (!controller.signal.aborted) {
        controller.abort(new Error(reason));
      }
    }
    this.pveAsyncControllers.clear();

    if (options?.includeBossTransitions !== false) {
      for (const controller of this.pveBossTransitionControllers) {
        if (!controller.signal.aborted) {
          controller.abort(new Error(reason));
        }
      }
      this.pveBossTransitionControllers.clear();
    }
  }

  resetMatchState(): void {
    this.usedBossMutatorFallbackIds.clear();
    this.bossMutatorSlotSeq = 0;
    this.lastLaunchedOracleEpoch = null;
    this.lastLaunchedCrossroadsEpoch = null;
    this.lastLaunchedBanterEpoch = null;
    this.dm.reset();
  }

  dispose(reason: string): void {
    this.abortJobs(reason);
    if (!this.hostSessionAbortController.signal.aborted) {
      this.hostSessionAbortController.abort(new Error(reason));
    }
  }

  private createTrackedController(
    signals: readonly (AbortSignal | undefined)[],
    options?: { readonly bossTransition?: boolean },
  ): { readonly controller: AbortController; readonly cleanup: () => void } {
    const bucket = options?.bossTransition
      ? this.pveBossTransitionControllers
      : this.pveAsyncControllers;
    const { controller, cleanup: unlink } = linkAbortSignals(signals, 'byok_aborted');
    bucket.add(controller);
    return {
      controller,
      cleanup: () => {
        unlink();
        bucket.delete(controller);
      },
    };
  }

  private resolveSingleShotProvider(): {
    readonly provider?: LlmProviderAdapter;
    readonly byokSignal?: AbortSignal;
    readonly hostSessionSignal: AbortSignal;
    readonly consumedQuotaAttempt: boolean;
  } {
    const initialHostIp = this.host.getHostIp();
    const hostSessionSignal = this.hostSessionAbortController.signal;
    const authorizer = this.host.quotaManager.createNarrativeAuthorizer({
      roomId: this.host.roomId,
      matchId: this.host.machine.getMatchId(),
      getHostIp: () => initialHostIp,
      isHostConnected: () => this.host.isHostConnected(),
      vault: this.host.llmKeyVault,
    });
    if (authorizer.fallbackOnly || !authorizer.beforeAttempt) {
      return { hostSessionSignal, consumedQuotaAttempt: false };
    }
    const authRes = authorizer.beforeAttempt(1);
    if (!authRes.ok || !authRes.provider) {
      return { hostSessionSignal, consumedQuotaAttempt: false };
    }
    return {
      provider: authRes.provider,
      ...(authorizer.byokSignal ? { byokSignal: authorizer.byokSignal } : {}),
      hostSessionSignal,
      consumedQuotaAttempt: true,
    };
  }

  startStoryBriefing(
    effect: Extract<MatchSideEffect, { type: 'PVE_STORY_BRIEFING_REQUESTED' }>,
  ): void {
    const pve = this.host.machine.world.pve;
    if (
      this.host.isDisposed() ||
      this.host.machine.getPhase() !== 'STORY_BRIEFING' ||
      !pve ||
      pve.missionId !== effect.missionId ||
      !effect.epoch.startsWith(`${this.host.machine.getMatchId()}:`)
    ) {
      return;
    }

    const auth = this.resolveSingleShotProvider();
    const { controller, cleanup } = this.createTrackedController([
      auth.byokSignal,
      auth.hostSessionSignal,
    ]);
    const completedChapters = [...pve.completedChapters];
    const discoveredSecrets = [...pve.discoveredSecrets];
    const chronicleSummary = readOptionalChronicleSummary(effect);
    const epochState = readMachineEpochState(this.host.machine);

    const jobPromise = (async () => {
      try {
        const briefing = await generateStoryBriefing(
          {
            missionId: effect.missionId,
            difficulty: effect.difficulty,
            squadNames: effect.squadNames,
            squadFighters: effect.squadFighters,
            activeRelicIds: effect.activeRelicIds,
            completedChapters,
            discoveredSecrets,
            ...(chronicleSummary ? { chronicleSummary } : {}),
            ...(epochState ? { cycle: epochState.cycle, epochState } : {}),
          },
          {
            ...(auth.provider ? { provider: auth.provider } : {}),
            signal: controller.signal,
          },
        );

        if (this.host.isDisposed()) {
          return;
        }
        if (auth.consumedQuotaAttempt) {
          this.host.broadcastUpdatedLlmStatusAfterCompile();
        }
        if (controller.signal.aborted) {
          return;
        }
        if (this.host.machine.applyDynamicStoryBriefing(effect.epoch, briefing)) {
          this.host.broadcastSnapshotAndRoomState();
        }
      } catch (err: unknown) {
        const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
        this.host.log(`[room:${this.host.roomCode}] story briefing error: ${cleanMsg}`);
      } finally {
        cleanup();
      }
    })();

    this.host.trackInFlight(jobPromise);
  }

  startOracleProphecy(effect: Extract<MatchSideEffect, { type: 'PVE_ORACLE_TRIGGERED' }>): void {
    const pve = this.host.machine.world.pve;
    // B15: Verify phase + active mission/epoch BEFORE reserving SQLite daily quota
    if (
      this.host.isDisposed() ||
      this.host.machine.getPhase() !== 'ROUND_ACTIVE' ||
      !pve ||
      pve.missionId !== effect.missionId ||
      !effect.epoch.startsWith(`${this.host.machine.getMatchId()}:oracle:${pve.missionId}:`) ||
      this.lastLaunchedOracleEpoch === effect.epoch
    ) {
      return;
    }
    this.lastLaunchedOracleEpoch = effect.epoch;

    const auth = this.resolveSingleShotProvider();
    const { controller, cleanup } = this.createTrackedController([
      auth.byokSignal,
      auth.hostSessionSignal,
    ]);
    const activeRelicIds = [...pve.activeRelicIds];
    const epochState = readMachineEpochState(this.host.machine);

    const jobPromise = (async () => {
      try {
        const prophecy = await generateOracleProphecy(
          {
            missionId: effect.missionId,
            difficulty: effect.difficulty,
            squadNames: effect.squadNames,
            squadFighters: effect.squadFighters,
            discoveredSecrets: effect.discoveredSecrets,
            activeRelicIds,
            ...(epochState ? { epochState } : {}),
            seed: `${this.host.roomId}:${this.host.machine.world.matchSeed}:${effect.epoch}`,
          },
          {
            ...(auth.provider ? { provider: auth.provider } : {}),
            signal: controller.signal,
          },
        );

        if (this.host.isDisposed()) {
          return;
        }
        if (auth.consumedQuotaAttempt) {
          this.host.broadcastUpdatedLlmStatusAfterCompile();
        }
        if (controller.signal.aborted) {
          return;
        }
        if (this.host.machine.applyOracleProphecy(effect.epoch, prophecy)) {
          this.host.broadcastSnapshotAndRoomState();
        }
      } catch (err: unknown) {
        const cleanMsg = redactSecrets(err instanceof Error ? err.message : String(err));
        this.host.log(`[room:${this.host.roomCode}] oracle prophecy error: ${cleanMsg}`);
      } finally {
        cleanup();
      }
    })();

    this.host.trackInFlight(jobPromise);
  }

  startBossMutatorCompile(
    effect: Extract<MatchSideEffect, { type: 'PVE_BOSS_MUTATOR_REQUESTED' }>,
  ): void {
    this.dm.onBossMutatorCompileStarted(effect.epoch);
    launchBossMutatorCompile(
      {
        host: this.host,
        hostSessionSignal: this.hostSessionAbortController.signal,
        usedFallbackIds: this.usedBossMutatorFallbackIds,
        nextSlotSeq: () => ++this.bossMutatorSlotSeq,
        createBossTransitionController: () =>
          this.createTrackedController([], { bossTransition: true }),
      },
      effect,
    );
  }

  startCrossroadsBargain(effect: PveCrossroadsBargainRequestedEffect): void {
    if (this.lastLaunchedCrossroadsEpoch === effect.epoch) {
      return;
    }
    this.lastLaunchedCrossroadsEpoch = effect.epoch;
    launchCrossroadsBargain(
      {
        host: this.host,
        hostSessionSignal: this.hostSessionAbortController.signal,
        usedMutatorFallbackIds: this.usedBossMutatorFallbackIds,
        resolveNarrativeProvider: () => this.resolveSingleShotProvider(),
        createTrackedController: (signals) => this.createTrackedController(signals),
      },
      effect,
    );
  }

  startBossBanter(effect: PveBossBanterRequestedEffect): void {
    if (this.lastLaunchedBanterEpoch === effect.epoch) {
      return;
    }
    this.lastLaunchedBanterEpoch = effect.epoch;
    launchBossBanter(
      {
        host: this.host,
        hostSessionSignal: this.hostSessionAbortController.signal,
        usedMutatorFallbackIds: this.usedBossMutatorFallbackIds,
        resolveNarrativeProvider: () => this.resolveSingleShotProvider(),
        createTrackedController: (signals) => this.createTrackedController(signals),
      },
      effect,
    );
  }
}
