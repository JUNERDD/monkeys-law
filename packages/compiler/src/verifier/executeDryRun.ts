import { CircuitBreaker, ResourceQuotaTracker, stepSimulationCore } from '@monkeys-law/engine';
import { createQuickJsModRuntime } from '@monkeys-law/sandbox';
import {
  DRY_RUN_MAX_REJECTED_CMD_RATIO,
  DRY_RUN_MIN_RADIUS_RATIO,
  DRY_RUN_MIN_SURVIVAL_RATIO,
  DRY_RUN_TICKS,
  MOD_CPU_HARD_MS,
  MOD_HEAP_LIMIT_BYTES,
  R_BASE,
  type ModHookName,
} from '@monkeys-law/shared';
import { buildInjectedHookEventsForTick } from './injectedEvents.js';
import type { DryRunResult, DryRunVerifyOptions } from './types.js';
import {
  DEFAULT_DRY_RUN_MOD_ID,
  DEFAULT_DRY_RUN_SEED,
  DEFAULT_DRY_RUN_WISHER_ID,
  createArenaDryRunWorld,
} from './worldHarness.js';

export async function executeDryRunOnce(
  code: string,
  options: DryRunVerifyOptions,
): Promise<{ readonly result: DryRunResult; readonly cpuOnlyFailure: boolean }> {
  const modId = options.modId ?? DEFAULT_DRY_RUN_MOD_ID;
  const wisherId = options.wisherId ?? DEFAULT_DRY_RUN_WISHER_ID;
  const matchSeed = options.matchSeed ?? DEFAULT_DRY_RUN_SEED;
  const totalTicks = options.ticks ?? DRY_RUN_TICKS;
  const isPveMode = options.mode === 'pve';
  const requestedPlayers = isPveMode
    ? 5
    : Math.min(6, Math.max(2, Math.trunc(options.playerCount ?? 4)));
  const maxAllowedTickCpuMs = options.maxTickCpuMs ?? MOD_CPU_HARD_MS;
  const memoryLimitBytes = options.memoryLimitBytes ?? MOD_HEAP_LIMIT_BYTES;

  const runtime = await createQuickJsModRuntime({
    memoryLimitBytes,
    hookCpuHardMs: maxAllowedTickCpuMs,
  });

  const errors: string[] = [];
  let hasCpuFailure = false;
  let hasNonCpuFailure = false;
  let failedHook: ModHookName | 'init' | null = null;
  const triggeredHookSet = new Set<ModHookName>();

  let initCpuMs = 0;
  let maxTickCpuMs = 0;
  let totalCommands = 0;
  let appliedCommands = 0;
  let rejectedCommands = 0;
  let observedEffects = 0;
  let ticksSimulated = 0;
  let alivePlayers = requestedPlayers;
  const totalPlayers = requestedPlayers;
  const initialArenaRadius = R_BASE;
  let finalArenaRadius = R_BASE;

  try {
    const loadResult = runtime.loadMod(modId, code);
    if (!loadResult.ok) {
      initCpuMs = loadResult.cpuMs;
      failedHook = 'init';
      if (loadResult.error.code === 'TIMEOUT') {
        hasCpuFailure = true;
      } else {
        hasNonCpuFailure = true;
      }
      errors.push(`Mod failed to load (${loadResult.error.code}): ${loadResult.error.message}`);
      return { result: buildResult(), cpuOnlyFailure: hasCpuFailure && !hasNonCpuFailure };
    }

    initCpuMs = loadResult.info.initCpuMs;
    runtime.resetRound(1, matchSeed, modId);

    const world = createArenaDryRunWorld(wisherId, matchSeed, requestedPlayers, {
      ...(options.mode !== undefined ? { mode: options.mode } : {}),
      ...(options.missionId !== undefined ? { missionId: options.missionId } : {}),
      ...(options.bossId !== undefined ? { bossId: options.bossId } : {}),
      ...(options.bossPhase !== undefined ? { bossPhase: options.bossPhase } : {}),
      ...(options.fighterIds !== undefined ? { fighterIds: options.fighterIds } : {}),
      ...(options.enemyArchetypeIds !== undefined
        ? { enemyArchetypeIds: options.enemyArchetypeIds }
        : {}),
      ...(options.stageStyle !== undefined ? { stageStyle: options.stageStyle } : {}),
      ...(options.townId !== undefined ? { townId: options.townId } : {}),
    });

    world.activeModSlots.push({
      modId,
      slotIndex: 0,
      activatedAtRound: 1,
      activatedOrder: 1,
      status: 'ACTIVE',
      title: 'DryRunCandidate',
      authorId: wisherId,
    });

    const quotaTracker = new ResourceQuotaTracker(0);
    quotaTracker.resetRoundCounters(0);
    const circuitBreaker = new CircuitBreaker();

    const recordStep = (
      stepRes: ReturnType<typeof stepSimulationCore>,
      tickLabel: number,
    ): void => {
      let tickCpuSum = 0;

      for (const exec of stepRes.modExecutions) {
        if (exec.modId !== modId) {
          continue;
        }
        triggeredHookSet.add(exec.hook);
        tickCpuSum += exec.cpuMs;

        totalCommands += exec.commands.total;
        appliedCommands += exec.commands.applied;
        rejectedCommands += exec.commands.rejected;
        observedEffects += exec.commands.observedEffects;

        if (!exec.ok || exec.timedOut || exec.errorCode) {
          if (failedHook === null) {
            failedHook = exec.hook;
          }
          const codeTag = exec.errorCode ?? (exec.timedOut ? 'TIMEOUT' : 'RUNTIME_ERROR');
          if (codeTag === 'TIMEOUT') {
            hasCpuFailure = true;
          } else {
            hasNonCpuFailure = true;
          }
          const detail = exec.errorMessage ?? 'Sandbox execution failed';
          errors.push(`Hook ${exec.hook} failed at tick ${tickLabel} (${codeTag}): ${detail}`);
        }

        if (exec.cpuMs >= maxAllowedTickCpuMs) {
          if (failedHook === null) {
            failedHook = exec.hook;
          }
          hasCpuFailure = true;
          errors.push(
            `Hook ${exec.hook} exceeded CPU budget at tick ${tickLabel} (${exec.cpuMs.toFixed(2)} ms >= ${maxAllowedTickCpuMs} ms)`,
          );
        }
      }

      if (tickCpuSum > maxTickCpuMs) {
        maxTickCpuMs = tickCpuSum;
      }

      if (tickCpuSum >= maxAllowedTickCpuMs && errors.length === 0) {
        if (failedHook === null) {
          const lastExec = stepRes.modExecutions[stepRes.modExecutions.length - 1];
          failedHook = lastExec?.hook ?? 'onTick';
        }
        hasCpuFailure = true;
        errors.push(
          `Tick ${tickLabel} total mod CPU (${tickCpuSum.toFixed(2)} ms) exceeded ${maxAllowedTickCpuMs} ms limit`,
        );
      }

      for (const trip of stepRes.breakerTrips) {
        if (trip.modId === modId) {
          if (failedHook === null) {
            failedHook = 'onTick';
          }
          if (trip.reason === 'CPU_TIMEOUTS' || trip.reason === 'EXTREME_STALL') {
            hasCpuFailure = true;
          } else {
            hasNonCpuFailure = true;
          }
          errors.push(
            `Circuit breaker tripped at tick ${tickLabel}: ${trip.reason} (${trip.detail})`,
          );
        }
      }
    };

    // Tick 0: trigger onRoundStart cleanly
    const roundStartStep = stepSimulationCore(world, {
      modRuntime: runtime,
      quotaTracker,
      circuitBreaker,
      runRoundStart: true,
      skipOnTickOnRoundStart: true,
    });
    recordStep(roundStartStep, 0);

    // Ticks 1..20: trigger onTick every tick + deterministic synthetic hook events for all 8 hooks
    for (let tick = 1; tick <= totalTicks; tick++) {
      ticksSimulated = tick;
      const injectedHookEvents = buildInjectedHookEventsForTick(
        tick,
        world,
        runtime,
        modId,
        totalPlayers,
      );

      const stepRes = stepSimulationCore(world, {
        modRuntime: runtime,
        quotaTracker,
        circuitBreaker,
        runRoundStart: false,
        injectedHookEvents,
      });
      recordStep(stepRes, tick);

      if (errors.length >= 3) {
        break;
      }
    }

    // Verify finite world coordinates & combat state for every fighter
    for (const p of world.players) {
      if (
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y) ||
        !Number.isFinite(p.vx) ||
        !Number.isFinite(p.vy) ||
        !Number.isFinite(p.damagePct)
      ) {
        hasNonCpuFailure = true;
        errors.push(`Non-finite fighter state detected for ${p.id}`);
        break;
      }
    }

    alivePlayers = world.players.filter((p) => p.lifecycle === 'ALIVE' && p.stocks > 0).length;
    finalArenaRadius = world.arena.radius;

    // Evaluate aggregate pass criteria
    const rejectedRatio = totalCommands > 0 ? rejectedCommands / totalCommands : 0;
    if (totalCommands > 0 && rejectedRatio >= DRY_RUN_MAX_REJECTED_CMD_RATIO) {
      hasNonCpuFailure = true;
      errors.push(
        `Rejected command ratio too high (${(rejectedRatio * 100).toFixed(0)}% >= ${DRY_RUN_MAX_REJECTED_CMD_RATIO * 100}%: ${rejectedCommands}/${totalCommands} rejected)`,
      );
    }

    if (observedEffects < 1) {
      hasNonCpuFailure = true;
      errors.push('Mod produced 0 observable effects during 20-tick dry-run');
    }

    const survivalRatio = alivePlayers / totalPlayers;
    if (survivalRatio < DRY_RUN_MIN_SURVIVAL_RATIO) {
      hasNonCpuFailure = true;
      errors.push(
        `Anti-insta-kill gate failed: only ${alivePlayers}/${totalPlayers} contenders alive (${(survivalRatio * 100).toFixed(0)}% < ${DRY_RUN_MIN_SURVIVAL_RATIO * 100}%)`,
      );
    }

    const radiusRatio = finalArenaRadius / initialArenaRadius;
    if (radiusRatio < DRY_RUN_MIN_RADIUS_RATIO) {
      hasNonCpuFailure = true;
      errors.push(
        `Anti-insta-kill arena radius gate failed: final radius ${finalArenaRadius.toFixed(1)} < ${(initialArenaRadius * DRY_RUN_MIN_RADIUS_RATIO).toFixed(1)}`,
      );
    }

    return { result: buildResult(), cpuOnlyFailure: hasCpuFailure && !hasNonCpuFailure };
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    if (failedHook === null) {
      failedHook = 'onTick';
    }
    hasNonCpuFailure = true;
    errors.push(`Unexpected dry-run failure: ${msg}`);
    return { result: buildResult(), cpuOnlyFailure: false };
  } finally {
    runtime.disposeAll();
  }

  function buildResult(): DryRunResult {
    const rejectedRatio = totalCommands > 0 ? rejectedCommands / totalCommands : 0;
    const survivalRatio = alivePlayers / totalPlayers;
    const radiusRatio = finalArenaRadius / initialArenaRadius;
    return {
      ok: errors.length === 0,
      errors,
      failedHook,
      metrics: {
        ticksSimulated,
        initCpuMs,
        maxTickCpuMs,
        totalCommands,
        appliedCommands,
        rejectedCommands,
        rejectedRatio,
        observedEffects,
        alivePlayers,
        totalPlayers,
        survivalRatio,
        finalArenaRadius,
        initialArenaRadius,
        radiusRatio,
        hooksTriggered: Array.from(triggeredHookSet),
      },
    };
  }
}
