import { Worker } from 'node:worker_threads';
import type {
  CandidateVerificationResult,
  DryRunVerifyOptions,
  StaticGateResult,
} from '@monkeys-law/compiler';
import { clamp } from '@monkeys-law/shared';
import {
  DEFAULT_ORPHAN_WATCHDOG_MS,
  sanitizeCandidateForWorker,
  type WorkerEnvDiagnostics,
  type WorkerSlot,
} from './types.js';

export interface CompileWorkerPoolOptions {
  readonly workerUrl: URL;
  readonly workerCount?: number;
  readonly orphanWatchdogMs?: number;
}

/**
 * Isolated zero-key `{ env: {} }` verification worker pool with wedged-worker
 * orphan watchdogs, automatic respawn, and least-loaded slot selection.
 */
export class CompileWorkerPool {
  private readonly workerUrl: URL;
  private readonly workerCount: number;
  private readonly orphanWatchdogMs: number;

  private readonly slots: WorkerSlot[] = [];
  private nextWorkerIndex = 0;
  private nextRequestId = 1;
  private disposed = false;
  private totalRespawns = 0;
  private totalWatchdogRecycles = 0;

  constructor(options: CompileWorkerPoolOptions) {
    this.workerUrl = options.workerUrl;
    this.workerCount = clamp(Math.trunc(options.workerCount ?? 1), 1, 2);
    this.orphanWatchdogMs = Math.max(
      25,
      Math.trunc(options.orphanWatchdogMs ?? DEFAULT_ORPHAN_WATCHDOG_MS),
    );
  }

  getHealthStats(): {
    readonly activeSlots: number;
    readonly totalRespawns: number;
    readonly totalWatchdogRecycles: number;
  } {
    return {
      activeSlots: this.slots.length,
      totalRespawns: this.totalRespawns,
      totalWatchdogRecycles: this.totalWatchdogRecycles,
    };
  }

  verifyCandidate(
    candidate: unknown,
    options?: DryRunVerifyOptions,
    signal?: AbortSignal,
  ): Promise<CandidateVerificationResult> {
    const safeCandidate = sanitizeCandidateForWorker(candidate);
    return this.sendWorkerRequest<CandidateVerificationResult>(
      {
        type: 'verify_candidate',
        candidate: safeCandidate,
        ...(options ? { options } : {}),
      },
      signal,
    );
  }

  checkStaticGate(code: string, signal?: AbortSignal): Promise<StaticGateResult> {
    return this.sendWorkerRequest<StaticGateResult>({ type: 'static_gate', code }, signal);
  }

  inspectWorkerEnv(): Promise<WorkerEnvDiagnostics> {
    return this.sendWorkerRequest<WorkerEnvDiagnostics>({ type: 'inspect_env' });
  }

  async dispose(): Promise<void> {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    const terminations: Array<Promise<number>> = [];
    for (const slot of this.slots) {
      slot.draining = true;
      this.clearSlotWatchdogs(slot);
      this.failSlotPending(slot, new Error('CompileQueue disposed'));
      terminations.push(slot.worker.terminate());
    }
    this.slots.length = 0;
    await Promise.allSettled(terminations);
  }

  private ensureWorkersSpawned(): void {
    if (this.disposed) {
      throw new Error('CompileQueue has been disposed');
    }
    while (this.slots.length < this.workerCount) {
      this.slots.push(this.spawnWorkerSlot());
    }
  }

  private clearSlotWatchdogs(slot: WorkerSlot): void {
    for (const timer of slot.orphanedWatchdogs.values()) {
      clearTimeout(timer);
    }
    slot.orphanedWatchdogs.clear();
  }

  private failSlotPending(slot: WorkerSlot, reason: Error): void {
    for (const [reqId, req] of slot.pending) {
      slot.pending.delete(reqId);
      req.cleanupAbort();
      req.reject(reason);
    }
  }

  private spawnWorkerSlot(): WorkerSlot {
    // STRICT SECURITY INVARIANT: Spawn with `{ env: {} }` so Worker NEVER inherits
    // main-process `.env` (including `LLM_API_KEY` or `NODE_OPTIONS`).
    const worker = new Worker(this.workerUrl, { env: {} });
    const slot: WorkerSlot = {
      worker,
      pending: new Map(),
      orphanedWatchdogs: new Map(),
      draining: false,
    };

    worker.on('message', (msg: { id?: number; ok?: boolean; result?: unknown; error?: string }) => {
      if (typeof msg?.id !== 'number') {
        return;
      }
      const orphanTimer = slot.orphanedWatchdogs.get(msg.id);
      if (orphanTimer !== undefined) {
        clearTimeout(orphanTimer);
        slot.orphanedWatchdogs.delete(msg.id);
      }

      const req = slot.pending.get(msg.id);
      if (!req) {
        return;
      }
      slot.pending.delete(msg.id);
      req.cleanupAbort();
      if (msg.ok) {
        req.resolve(msg.result);
      } else {
        req.reject(new Error(msg.error ?? 'Compile worker failed'));
      }
    });

    worker.on('error', (err: Error) => {
      this.clearSlotWatchdogs(slot);
      this.failSlotPending(slot, err);
      this.respawnSlotIfNeeded(slot);
    });

    worker.on('exit', (code: number) => {
      this.clearSlotWatchdogs(slot);
      if (!this.disposed && !slot.draining) {
        this.failSlotPending(slot, new Error(`Compile worker exited unexpectedly (code ${code})`));
        this.respawnSlotIfNeeded(slot);
      }
    });

    return slot;
  }

  private respawnSlotIfNeeded(deadSlot: WorkerSlot): void {
    if (this.disposed) {
      return;
    }
    const idx = this.slots.indexOf(deadSlot);
    if (idx !== -1) {
      this.totalRespawns += 1;
      this.slots[idx] = this.spawnWorkerSlot();
    }
  }

  /**
   * Terminates a suspected wedged worker whose aborted request failed to settle
   * within `orphanWatchdogMs` and replaces it with a fresh isolated worker.
   */
  private recycleWedgedSlot(slot: WorkerSlot): void {
    if (this.disposed || slot.draining) {
      return;
    }
    slot.draining = true;
    this.totalWatchdogRecycles += 1;
    this.clearSlotWatchdogs(slot);
    this.failSlotPending(slot, new Error('Compile worker recycled after watchdog timeout'));
    this.respawnSlotIfNeeded(slot);
    void slot.worker.terminate().catch(() => {});
  }

  private pickWorkerSlot(): WorkerSlot {
    this.ensureWorkersSpawned();
    const score = (slot: WorkerSlot): number =>
      (slot.draining ? 1_000_000 : 0) + slot.orphanedWatchdogs.size * 1000 + slot.pending.size;

    let best = this.slots[this.nextWorkerIndex % this.slots.length]!;
    for (let i = 0; i < this.slots.length; i++) {
      const candidate = this.slots[(this.nextWorkerIndex + i) % this.slots.length]!;
      if (score(candidate) < score(best)) {
        best = candidate;
      }
    }
    this.nextWorkerIndex = (this.nextWorkerIndex + 1) % this.slots.length;
    return best;
  }

  private sendWorkerRequest<T>(payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    if (this.disposed) {
      return Promise.reject(new Error('CompileQueue has been disposed'));
    }
    if (signal?.aborted) {
      return Promise.reject(new Error('Verification aborted'));
    }

    const slot = this.pickWorkerSlot();
    const id = this.nextRequestId++;

    return new Promise<T>((resolve, reject) => {
      const onAbort = (): void => {
        if (slot.pending.delete(id)) {
          // Arm wedged-worker watchdog: if worker does not acknowledge `id` within
          // `orphanWatchdogMs`, terminate and respawn it so it is never re-selected.
          if (!slot.draining && !this.disposed) {
            const watchdog = setTimeout(() => {
              slot.orphanedWatchdogs.delete(id);
              this.recycleWedgedSlot(slot);
            }, this.orphanWatchdogMs);
            slot.orphanedWatchdogs.set(id, watchdog);
          }
          reject(new Error('Verification aborted'));
        }
      };

      signal?.addEventListener('abort', onAbort, { once: true });
      const cleanupAbort = (): void => {
        signal?.removeEventListener('abort', onAbort);
      };

      slot.pending.set(id, {
        resolve: resolve as (val: unknown) => void,
        reject,
        cleanupAbort,
      });

      try {
        slot.worker.postMessage({ id, ...payload });
      } catch (err: unknown) {
        slot.pending.delete(id);
        cleanupAbort();
        reject(err instanceof Error ? err : new Error(String(err)));
      }
    });
  }
}
