import type { GamePhase } from '@monkeys-law/shared';
import { useEffect, useRef } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { GameTransport } from '../../transport/GameTransport.js';
import { globalModalEscapeStack } from '../shared/modalStack.js';
import { isModalBlockingPhase, isMatchActivePhase } from './phaseFlags.js';
import { useMatchMenuEscape } from './useMatchMenuEscape.js';

export const SOLO_BACKGROUND_AUTO_PAUSE_MS = 3000;

export interface SoloMenuPauseCapableTransport {
  setSoloMenuPaused?: (paused: boolean) => void;
}

export interface SoloAutoPauseReturnCheck {
  readonly isLocalSolo: boolean;
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly matchMenuOpen: boolean;
  readonly hasOpenEscapeModal: boolean;
  readonly hiddenDurationMs: number;
  readonly thresholdMs?: number;
}

export function computeSoloMenuPaused(
  isLocalSolo: boolean,
  matchMenuOpen: boolean,
  activePhase: GamePhase,
): boolean {
  return Boolean(isLocalSolo && matchMenuOpen && activePhase !== 'LOBBY_WARMUP');
}

export function shouldAutoOpenSoloMatchMenuOnReturn(params: SoloAutoPauseReturnCheck): boolean {
  const threshold = params.thresholdMs ?? SOLO_BACKGROUND_AUTO_PAUSE_MS;
  if (!params.isLocalSolo || !params.isInRoom || params.matchMenuOpen) {
    return false;
  }
  if (params.activePhase === 'LOBBY_WARMUP') {
    return false;
  }
  if (!isMatchActivePhase(params.activePhase) || isModalBlockingPhase(params.activePhase)) {
    return false;
  }
  if (params.hasOpenEscapeModal) {
    return false;
  }
  return params.hiddenDurationMs > threshold;
}

export interface UseSoloPauseSyncParams {
  readonly transport: GameTransport | SoloMenuPauseCapableTransport;
  readonly isLocalSolo: boolean;
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly matchMenuOpen: boolean;
  readonly setMatchMenuOpen: Dispatch<SetStateAction<boolean>>;
  readonly hasOpenOverlayModal?: boolean;
  readonly nowMs?: () => number;
}

export function useSoloPauseSync({
  transport,
  isLocalSolo,
  isInRoom,
  activePhase,
  matchMenuOpen,
  setMatchMenuOpen,
  hasOpenOverlayModal = false,
  nowMs = () => Date.now(),
}: UseSoloPauseSyncParams): void {
  useMatchMenuEscape({
    isInRoom,
    activePhase,
    matchMenuOpen,
    setMatchMenuOpen,
    hasExternalBlockingModal: hasOpenOverlayModal,
  });

  const soloMenuPaused = computeSoloMenuPaused(isLocalSolo, matchMenuOpen, activePhase);

  useEffect(() => {
    (transport as SoloMenuPauseCapableTransport).setSoloMenuPaused?.(soloMenuPaused);
  }, [transport, soloMenuPaused]);

  useEffect(() => {
    return () => {
      (transport as SoloMenuPauseCapableTransport).setSoloMenuPaused?.(false);
    };
  }, [transport]);

  const hiddenSinceMsRef = useRef<number | null>(null);
  const latestStateRef = useRef({
    isLocalSolo,
    isInRoom,
    activePhase,
    matchMenuOpen,
    hasOpenOverlayModal,
    setMatchMenuOpen,
    nowMs,
  });

  useEffect(() => {
    latestStateRef.current = {
      isLocalSolo,
      isInRoom,
      activePhase,
      matchMenuOpen,
      hasOpenOverlayModal,
      setMatchMenuOpen,
      nowMs,
    };
  });

  useEffect(() => {
    if (!isLocalSolo || !isInRoom || typeof document === 'undefined') {
      hiddenSinceMsRef.current = null;
      return undefined;
    }

    if (document.hidden && hiddenSinceMsRef.current === null) {
      hiddenSinceMsRef.current = latestStateRef.current.nowMs();
    }

    const handleVisibilityChange = () => {
      const current = latestStateRef.current;
      if (document.hidden) {
        if (hiddenSinceMsRef.current === null) {
          hiddenSinceMsRef.current = current.nowMs();
        }
        return;
      }

      const hiddenSince = hiddenSinceMsRef.current;
      hiddenSinceMsRef.current = null;
      if (hiddenSince === null) {
        return;
      }

      const hiddenDurationMs = current.nowMs() - hiddenSince;
      if (
        shouldAutoOpenSoloMatchMenuOnReturn({
          isLocalSolo: current.isLocalSolo,
          isInRoom: current.isInRoom,
          activePhase: current.activePhase,
          matchMenuOpen: current.matchMenuOpen,
          hasOpenEscapeModal: current.hasOpenOverlayModal || globalModalEscapeStack.hasAny(),
          hiddenDurationMs,
        })
      ) {
        current.setMatchMenuOpen(true);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      hiddenSinceMsRef.current = null;
    };
  }, [isInRoom, isLocalSolo]);
}
