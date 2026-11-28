import type { GamePhase } from '@monkeys-law/shared';
import { useEffect } from 'react';
import type { MutableRefObject } from 'react';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';

export interface ArenaSafeInsets {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
}

export function computeArenaSafeInsets(params: {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly hasBossBar: boolean;
  readonly isBeltScrollCombat: boolean;
  readonly viewportWidth: number;
}): ArenaSafeInsets {
  if (!params.isInRoom) {
    return { top: 0, bottom: 0, left: 0, right: 0 };
  }
  const wide = params.viewportWidth >= 768;
  if (params.isBeltScrollCombat) {
    return { top: wide ? 108 : 114, bottom: params.hasBossBar ? 76 : 24, left: 16, right: 16 };
  }
  if (wide) {
    return {
      top: params.hasBossBar ? 116 : 62,
      bottom: params.activePhase === 'LOBBY_WARMUP' ? 148 : 96,
      left: 16,
      right: 16,
    };
  }
  return { top: params.hasBossBar ? 132 : 108, bottom: 96, left: 8, right: 8 };
}

export function useArenaSafeInsets(
  rendererRef: MutableRefObject<ArenaRenderer | null>,
  isInRoom: boolean,
  activePhase: GamePhase,
  hasBossBar: boolean,
  isBeltScrollCombat: boolean,
): void {
  useEffect(() => {
    const syncSafeInsets = () => {
      const renderer = rendererRef.current;
      if (!renderer?.setSafeInsets) return;
      renderer.setSafeInsets(
        computeArenaSafeInsets({
          isInRoom,
          activePhase,
          hasBossBar,
          isBeltScrollCombat,
          viewportWidth: window.innerWidth,
        }),
      );
    };
    syncSafeInsets();
    window.addEventListener('resize', syncSafeInsets);
    return () => {
      window.removeEventListener('resize', syncSafeInsets);
    };
  }, [isInRoom, activePhase, hasBossBar, isBeltScrollCombat, rendererRef]);
}
