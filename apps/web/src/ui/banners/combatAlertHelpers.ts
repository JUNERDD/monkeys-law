import type {
  EngineAnnounceTone,
  GamePhase,
  PackedPlayer,
  PveObjectiveSnapshot,
} from '@monkeys-law/shared';
import type { ArenaIconName } from '../icons.js';
import type { RoadObjectiveDirection } from './GoArrowBanner.js';

export interface AnnouncementToast {
  readonly id: number;
  readonly text: string;
  readonly tone: EngineAnnounceTone;
  readonly icon?: string;
}

export const TONE_META: Readonly<
  Record<
    EngineAnnounceTone,
    { readonly railClass: string; readonly iconClass: string; readonly iconName: ArenaIconName }
  >
> = {
  referee: {
    railClass: 'border-l-[#d19eff]',
    iconClass: 'text-[#d19eff]',
    iconName: 'paw',
  },
  karma: {
    railClass: 'border-l-[#5ee08d]',
    iconClass: 'text-[#5ee08d]',
    iconName: 'shield',
  },
  hype: {
    railClass: 'border-l-[#ffd15c]',
    iconClass: 'text-[#ffd15c]',
    iconName: 'spark',
  },
  warning: {
    railClass: 'border-l-[#ff8c8c]',
    iconClass: 'text-[#ff8c8c]',
    iconName: 'alert',
  },
  ko: {
    railClass: 'border-l-[#ff6e4a]',
    iconClass: 'text-[#ff6e4a]',
    iconName: 'bolt',
  },
};

const DUPLICATE_GO_ADVANCE_TOAST_RE =
  /(?:GO!\s*(?:➔|←|->|<-)|ADVANCE!|全军突击|向前推进|向[左右]推进)/i;

export function pickVisibleToast(
  toasts: readonly AnnouncementToast[],
  suppressGoAdvance: boolean,
): AnnouncementToast | null {
  for (let i = toasts.length - 1; i >= 0; i--) {
    const t = toasts[i]!;
    if (suppressGoAdvance && DUPLICATE_GO_ADVANCE_TOAST_RE.test(t.text)) {
      continue;
    }
    return t;
  }
  return null;
}

export function getRoadObjectiveDirection(
  objective: PveObjectiveSnapshot,
  localPlayer: PackedPlayer | null,
): RoadObjectiveDirection | undefined {
  if (!localPlayer || objective.focusX === undefined) return undefined;
  const dx = objective.focusX - localPlayer.x;
  const dz = objective.focusZ === undefined ? 0 : objective.focusZ - (localPlayer.z ?? 0);
  if (Math.abs(dx) < 120 && Math.abs(dz) > 32) return dz < 0 ? 'up' : 'down';
  if (Math.abs(dx) > 65) return dx < 0 ? 'left' : 'right';
  return undefined;
}

export function formatCollapsePct(progress: number | undefined): number {
  if (progress === undefined || !Number.isFinite(progress) || progress <= 0) return 0;
  return Math.min(100, Math.max(1, Math.round(progress * 100)));
}

export function computeTopAlertOffsetClass(params: {
  readonly phase: GamePhase;
  readonly isPveActive: boolean;
  readonly hasTopBossBar: boolean;
  readonly suddenDeath: boolean;
  readonly collapseActive?: boolean;
  readonly hasArenaEvents: boolean;
}): string {
  const {
    phase,
    isPveActive,
    hasTopBossBar,
    suddenDeath,
    collapseActive = false,
    hasArenaEvents,
  } = params;
  const hasDangerBanner = suddenDeath || collapseActive;
  if (hasTopBossBar) {
    return 'top-[136px]';
  }
  if (hasDangerBanner && phase === 'ROUND_ACTIVE' && hasArenaEvents) {
    return 'top-[178px]';
  }
  if (phase === 'ROUND_ACTIVE' && hasArenaEvents) {
    return 'top-[132px]';
  }
  if (hasDangerBanner) {
    return 'top-[106px]';
  }
  if (isPveActive) {
    return 'top-[48px]';
  }
  return 'top-[104px] md:top-[64px]';
}
