import type { ResourceQuotaTracker } from '../quotaTracker.js';
import type { WorldState } from '../world.js';

export interface CommandApplyReport {
  readonly total: number;
  readonly applied: number;
  readonly rejected: number;
  readonly rateLimited: number;
  readonly quotaCapped: number;
  readonly invalidViolations: number;
  readonly observedEffects: number;
}

export type CommandOutcome =
  | 'applied'
  | 'violation'
  | 'rate_limited'
  | 'quota_capped'
  | 'benign_drop';

export interface CommandApplyContext {
  readonly world: WorldState;
  readonly modId: string;
  readonly quotaTracker: ResourceQuotaTracker;
  readonly matchTick: number;
  readonly nowSec: number;
}

export type CommandHandler = (
  ctx: CommandApplyContext,
  cmd: Record<string, unknown>,
) => CommandOutcome;
