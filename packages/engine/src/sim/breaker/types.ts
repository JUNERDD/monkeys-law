import { ANNOUNCE_MAX_LEN, sanitizeText } from '@monkeys-law/shared';
import type { SensoryEvent } from '@monkeys-law/shared';

export type BreakerState = 'ACTIVE' | 'DEGRADED' | 'TRIPPED_DISABLED';

export type BreakerTripReason =
  | 'CONSECUTIVE_ERRORS'
  | 'CPU_TIMEOUTS'
  | 'EXTREME_STALL'
  | 'INVALID_COMMANDS';

export interface BreakerTripEvent {
  readonly modId: string;
  readonly reason: BreakerTripReason;
  readonly matchTick: number;
  readonly detail: string;
  readonly removedEntities: number;
  readonly removedZones: number;
}

export interface ModBreakerSnapshot {
  readonly modId: string;
  readonly state: BreakerState;
  readonly consecutiveErrors: number;
  readonly timeoutsInWindow: number;
  readonly violationsInWindow: number;
  readonly tripReason: BreakerTripReason | null;
}

export interface InternalModBreakerRecord {
  state: BreakerState;
  consecutiveErrors: number;
  currentTick: number;
  ranThisTick: boolean;
  hadErrorThisTick: boolean;
  lastTimeoutTick: number;
  readonly timeoutTicks: number[];
  readonly violationEvents: Array<{ matchTick: number; count: number }>;
  tripReason: BreakerTripReason | null;
}

export function createBreakerRecord(): InternalModBreakerRecord {
  return {
    state: 'ACTIVE',
    consecutiveErrors: 0,
    currentTick: -1,
    ranThisTick: false,
    hadErrorThisTick: false,
    lastTimeoutTick: -1,
    timeoutTicks: [],
    violationEvents: [],
    tripReason: null,
  };
}

export function describeTripReason(reason: BreakerTripReason): string {
  switch (reason) {
    case 'CONSECUTIVE_ERRORS':
      return 'runtime errors';
    case 'CPU_TIMEOUTS':
      return 'CPU timeouts';
    case 'EXTREME_STALL':
      return 'extreme stall';
    case 'INVALID_COMMANDS':
      return 'invalid commands';
  }
}

export function describeTripReasonZh(reason: BreakerTripReason): string {
  switch (reason) {
    case 'CONSECUTIVE_ERRORS':
      return '运行时错误';
    case 'CPU_TIMEOUTS':
      return 'CPU 超时';
    case 'EXTREME_STALL':
      return '严重卡顿';
    case 'INVALID_COMMANDS':
      return '非法指令';
  }
}

export function buildBreakerTripSensoryEvents(
  modId: string,
  reason: BreakerTripReason,
  displayTitle?: string,
  displayTitleZh?: string,
): { readonly detail: string; readonly events: readonly SensoryEvent[] } {
  const safeTitle = sanitizeText(displayTitle ?? modId, 28) || 'Rule';
  const detail = describeTripReason(reason);
  const announceText = sanitizeText(`⚡ ${safeTitle} tripped (${detail})!`, ANNOUNCE_MAX_LEN);
  const safeTitleZh = displayTitleZh ? sanitizeText(displayTitleZh, 28) : '';
  const detailZh = describeTripReasonZh(reason);
  const announceTextZh =
    safeTitleZh.length > 0
      ? sanitizeText(`⚡ ${safeTitleZh} 触发熔断（${detailZh}）！`, ANNOUNCE_MAX_LEN)
      : undefined;

  return {
    detail,
    events: [
      { k: 'sfx', id: 'zap' },
      { k: 'fx', preset: 'confetti', x: 0, y: 0, count: 20 },
      {
        k: 'announce',
        text: announceText,
        ...(announceTextZh ? { textZh: announceTextZh } : {}),
        tone: 'referee',
        icon: '⚡',
      },
    ],
  };
}
