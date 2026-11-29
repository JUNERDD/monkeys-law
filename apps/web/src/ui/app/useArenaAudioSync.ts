import type { EnemyArchetypeId, GamePhase, PackedPveState } from '@monkeys-law/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { SfxEngine } from '../../audio/sfxEngine.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import type { ArenaRenderer } from '../../render/arenaRenderer.js';
import { getCombatPresentationPhase } from './phaseFlags.js';

export interface UseArenaAudioSyncParams {
  readonly sfx: SfxEngine;
  readonly locale: Locale;
  readonly messages: TranslationMessages;
  readonly localeRef: MutableRefObject<Locale>;
  readonly messagesRef: MutableRefObject<TranslationMessages>;
  readonly rendererRef: MutableRefObject<ArenaRenderer | null>;
  readonly lastNarrationKeyRef: MutableRefObject<string | null>;
  readonly isInRoom: boolean;
  readonly activePhase: GamePhase;
  readonly activeChapterBoss: boolean;
  readonly activeBossKind?: EnemyArchetypeId | null;
  readonly activePveState: PackedPveState | null;
}

export interface UseArenaAudioSyncResult {
  readonly muted: boolean;
  readonly musicMuted: boolean;
  readonly handleToggleMute: () => void;
  readonly handleToggleMusic: () => void;
  readonly handleCardFlipSfx: (legendary: boolean) => void;
  readonly handleEvictShredSfx: () => void;
  readonly handlePlayStoryNarration: (clipId: string) => void;
  readonly handleStopStoryNarration: () => void;
}

export function useArenaAudioSync({
  sfx,
  locale,
  messages,
  localeRef,
  messagesRef,
  rendererRef,
  lastNarrationKeyRef,
  isInRoom,
  activePhase,
  activeChapterBoss,
  activeBossKind = null,
  activePveState,
}: UseArenaAudioSyncParams): UseArenaAudioSyncResult {
  const [muted, setMuted] = useState(false);
  const [musicMuted, setMusicMuted] = useState(false);
  const prevEpochCountsRef = useRef<{
    rewindCount: number;
    sealsCount: number;
    awakenedCount: number;
  } | null>(null);

  useEffect(() => {
    localeRef.current = locale;
    messagesRef.current = messages;
    sfx.setLocale(locale);
    rendererRef.current?.setLocale?.(locale);
  }, [locale, localeRef, messages, messagesRef, rendererRef, sfx]);

  // Dedicated unmount-only disposal so reactive callback updates never dispose the SFX engine
  useEffect(() => {
    return () => {
      sfx.stopStoryNarration();
      sfx.dispose();
    };
  }, [sfx]);

  const activeMissionId = activePveState?.missionId ?? null;
  const activeCycle = activePveState?.epochState?.cycle;
  const activeTownId = activePveState?.currentTownId;
  const activeCutsceneScriptId = activePveState?.activeCutscene?.scriptId ?? null;
  const musicPhase = getCombatPresentationPhase(activePhase, activePveState);
  useEffect(() => {
    if (!isInRoom) {
      sfx.setBgmTrack('lobby');
    } else {
      sfx.setBgmForPhase(musicPhase, activeChapterBoss, activeMissionId, {
        ...(activeCycle ? { cycle: activeCycle } : {}),
        ...(activeTownId ? { currentTownId: activeTownId } : {}),
        ...(activeBossKind ? { activeBossKind } : {}),
        ...(activeCutsceneScriptId ? { activeCutsceneScriptId } : {}),
      });
    }
  }, [
    isInRoom,
    musicPhase,
    activeChapterBoss,
    activeMissionId,
    activeCycle,
    activeTownId,
    activeBossKind,
    activeCutsceneScriptId,
    sfx,
  ]);

  const epochRewindCount = activePveState?.epochState?.rewindCount ?? 0;
  const epochSealsCount = activePveState?.epochState?.plantedSeals.length ?? 0;
  const epochAwakenedCount = activePveState?.epochState?.awakenedFighterIds.length ?? 0;
  useEffect(() => {
    if (!isInRoom || !activePveState?.epochState) {
      prevEpochCountsRef.current = null;
      return;
    }
    const prev = prevEpochCountsRef.current;
    prevEpochCountsRef.current = {
      rewindCount: epochRewindCount,
      sealsCount: epochSealsCount,
      awakenedCount: epochAwakenedCount,
    };
    if (!prev) return;
    if (epochRewindCount > prev.rewindCount) {
      sfx.playAnnouncer('epochal_rewind');
    } else if (epochSealsCount > prev.sealsCount) {
      sfx.playAnnouncer('seal_resonance');
    } else if (epochAwakenedCount > prev.awakenedCount) {
      sfx.playAnnouncer('sovereign_awakening');
    }
  }, [
    isInRoom,
    activePveState?.epochState,
    epochRewindCount,
    epochSealsCount,
    epochAwakenedCount,
    sfx,
  ]);

  useEffect(() => {
    if (activePhase !== 'STORY_BRIEFING' || !activePveState) {
      if (lastNarrationKeyRef.current !== null) {
        lastNarrationKeyRef.current = null;
        sfx.stopStoryNarration();
      }
      return;
    }
    const idx = activePveState.dialogueIndex ?? 0;
    const line = activePveState.dialogueLines?.[idx];
    const clipId = line?.audioClipId;
    if (!clipId) return;

    const narrationKey = `${activePveState.missionId}:${idx}:${clipId}:${locale}`;
    if (lastNarrationKeyRef.current !== narrationKey) {
      lastNarrationKeyRef.current = narrationKey;
      sfx.playStoryNarration(clipId, locale);
    }
  }, [activePhase, activePveState, lastNarrationKeyRef, locale, sfx]);

  const handleToggleMute = useCallback(() => {
    sfx.unlock();
    setMuted(sfx.toggleMuted());
  }, [sfx]);

  const handleToggleMusic = useCallback(() => {
    sfx.unlock();
    setMusicMuted(sfx.toggleMusicMuted());
  }, [sfx]);

  const handleCardFlipSfx = useCallback(
    (legendary: boolean) => {
      sfx.play(legendary ? 'card_legendary' : 'card_flip');
    },
    [sfx],
  );

  const handleEvictShredSfx = useCallback(() => {
    sfx.play('rule_evict_shred');
  }, [sfx]);

  const handlePlayStoryNarration = useCallback(
    (clipId: string) => {
      sfx.unlock();
      sfx.playStoryNarration(clipId, localeRef.current);
    },
    [localeRef, sfx],
  );

  const handleStopStoryNarration = useCallback(() => {
    sfx.stopStoryNarration();
  }, [sfx]);

  return {
    muted,
    musicMuted,
    handleToggleMute,
    handleToggleMusic,
    handleCardFlipSfx,
    handleEvictShredSfx,
    handlePlayStoryNarration,
    handleStopStoryNarration,
  };
}
