import type { GamePhase } from '@monkeys-law/shared';
import { useEffect } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import { releaseFocusForDialog } from '../shared/gameKeyboard.js';
import { globalModalEscapeStack } from '../shared/modalStack.js';

export interface MatchMenuEscapeEventLike {
  readonly key: string;
  readonly defaultPrevented?: boolean;
  readonly repeat?: boolean;
}

export interface MatchMenuEscapeState {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly matchMenuOpen: boolean;
  readonly hasOpenEscapeModal: boolean;
}

export function shouldOpenMatchMenuOnEscape(
  ev: MatchMenuEscapeEventLike,
  state: MatchMenuEscapeState,
): boolean {
  if (ev.key !== 'Escape' || ev.defaultPrevented || ev.repeat) {
    return false;
  }
  if (!state.isInRoom || state.activePhase === 'LOBBY_WARMUP') {
    return false;
  }
  if (state.matchMenuOpen || state.hasOpenEscapeModal) {
    return false;
  }
  return true;
}

export interface UseMatchMenuEscapeParams {
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly matchMenuOpen: boolean;
  readonly setMatchMenuOpen: Dispatch<SetStateAction<boolean>>;
  readonly hasExternalBlockingModal?: boolean;
}

export function useMatchMenuEscape({
  isInRoom,
  activePhase,
  matchMenuOpen,
  setMatchMenuOpen,
  hasExternalBlockingModal = false,
}: UseMatchMenuEscapeParams): void {
  const canOpenMatchMenu = isInRoom && activePhase !== 'LOBBY_WARMUP';

  useEffect(() => {
    if (!canOpenMatchMenu && matchMenuOpen) {
      setMatchMenuOpen(false);
    }
  }, [canOpenMatchMenu, matchMenuOpen, setMatchMenuOpen]);

  useEffect(() => {
    if (!canOpenMatchMenu || matchMenuOpen || typeof window === 'undefined') {
      return undefined;
    }

    const onKeyDown = (ev: KeyboardEvent) => {
      if (
        !shouldOpenMatchMenuOnEscape(ev, {
          isInRoom,
          activePhase,
          matchMenuOpen,
          hasOpenEscapeModal: hasExternalBlockingModal || globalModalEscapeStack.hasAny(),
        })
      ) {
        return;
      }
      if (ev.isComposing || ev.keyCode === 229) return;
      ev.preventDefault();
      releaseFocusForDialog();
      setMatchMenuOpen(true);
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [
    activePhase,
    canOpenMatchMenu,
    hasExternalBlockingModal,
    isInRoom,
    matchMenuOpen,
    setMatchMenuOpen,
  ]);
}
