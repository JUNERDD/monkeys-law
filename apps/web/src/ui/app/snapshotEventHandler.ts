import type { GamePhase, PackedPlayer, ServerSnapshot } from '@monkeys-law/shared';
import type { MutableRefObject } from 'react';
import { localizeAnnouncementText, localizeFloatText } from '../../i18n/index.js';
import type { LocalPlayerPredictor } from '../../render/interpolator/localPredictor.js';
import { findActiveBoss } from '../banners/BossHealthBar.js';
import {
  playCombatEvent,
  playLocalCombatTransitions,
  playRoundCountdown,
  precedingCombatSnapshot,
  singleImpactIn,
} from './combatAudioFeedback.js';
import {
  collectDedupedSnapshotVoices,
  getPveCombatEvents,
  shouldClearRevealCards,
} from './pveSessionHelpers.js';
import { hasPackedPveStateChanged } from './roomSnapshotReconciler.js';
import { hasPlayerArmorHudChanged } from './sketchHudReconcile.js';
import { isThunderDischarge } from './thunderAudio.js';
import type { TransportCallbackDeps } from './transportCallbacks.js';

export type LocalSnapshotFastPathListener = (
  phase: GamePhase,
  localPlayer: PackedPlayer | null,
  snap: ServerSnapshot,
) => void;

const fastPathListenersByPlayerRef = new WeakMap<
  MutableRefObject<PackedPlayer | null>,
  Set<LocalSnapshotFastPathListener>
>();

/**
 * Subscribes to the 30Hz `handleIncomingSnapshot` fast path keyed by the session's
 * `latestLocalPlayerRef` (bypassing 10Hz React `hudSnapshot` throttling).
 */
export function subscribeLocalSnapshotFastPath(
  latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>,
  listener: LocalSnapshotFastPathListener,
): () => void {
  let set = fastPathListenersByPlayerRef.get(latestLocalPlayerRef);
  if (!set) {
    set = new Set();
    fastPathListenersByPlayerRef.set(latestLocalPlayerRef, set);
  }
  set.add(listener);
  return () => {
    const existing = fastPathListenersByPlayerRef.get(latestLocalPlayerRef);
    if (!existing) return;
    existing.delete(listener);
    if (existing.size === 0) {
      fastPathListenersByPlayerRef.delete(latestLocalPlayerRef);
    }
  };
}

function notifyLocalSnapshotFastPath(
  latestLocalPlayerRef: MutableRefObject<PackedPlayer | null>,
  phase: GamePhase,
  localPlayer: PackedPlayer | null,
  snap: ServerSnapshot,
): void {
  const listeners = fastPathListenersByPlayerRef.get(latestLocalPlayerRef);
  if (!listeners || listeners.size === 0) return;
  for (const listener of listeners) {
    listener(phase, localPlayer, snap);
  }
}

function resolveAttachedPredictor(
  interpolator: TransportCallbackDeps['interpolator'],
): LocalPlayerPredictor | null {
  const maybe = interpolator as { getLocalPredictor?: () => LocalPlayerPredictor | null };
  return typeof maybe.getLocalPredictor === 'function' ? maybe.getLocalPredictor() : null;
}

function hasCriticalPlayerHudStateChanged(
  prevPlayers: ServerSnapshot['players'],
  nextPlayers: ServerSnapshot['players'],
): boolean {
  if (prevPlayers.length !== nextPlayers.length) {
    return true;
  }
  for (let i = 0; i < nextPlayers.length; i++) {
    const prev = prevPlayers[i];
    const next = nextPlayers[i];
    if (
      !prev ||
      !next ||
      prev.id !== next.id ||
      prev.lifecycle !== next.lifecycle ||
      prev.stocks !== next.stocks ||
      prev.score !== next.score ||
      (prev.armorBroken ?? false) !== (next.armorBroken ?? false) ||
      (prev.ultimateCharge ?? 0) >= 100 !== (next.ultimateCharge ?? 0) >= 100
    ) {
      return true;
    }
  }
  return false;
}

export function hasLobbyWarmupArenaChanged(
  prevArena: ServerSnapshot['arena'],
  nextArena: ServerSnapshot['arena'],
): boolean {
  if (prevArena.mapId !== nextArena.mapId) {
    return true;
  }
  const prevPlats = prevArena.platforms;
  const nextPlats = nextArena.platforms;
  if (prevPlats.length !== nextPlats.length) {
    return true;
  }
  for (let i = 0; i < nextPlats.length; i++) {
    const prev = prevPlats[i];
    const next = nextPlats[i];
    if (
      !prev ||
      !next ||
      prev.id !== next.id ||
      prev.state !== next.state ||
      prev.styleTag !== next.styleTag ||
      prev.hp !== next.hp ||
      prev.maxHp !== next.maxHp
    ) {
      return true;
    }
  }
  return false;
}

export function hasLobbyWarmupCombatHudChanged(
  prevPlayers: ServerSnapshot['players'],
  nextPlayers: ServerSnapshot['players'],
  includeCooldownTicks: boolean,
): boolean {
  if (prevPlayers.length !== nextPlayers.length) {
    return true;
  }
  for (let i = 0; i < nextPlayers.length; i++) {
    const prev = prevPlayers[i];
    const next = nextPlayers[i];
    const prevChalk = prev?.chalk === undefined ? -1 : Math.round(prev.chalk);
    const nextChalk = next?.chalk === undefined ? -1 : Math.round(next.chalk);
    if (
      !prev ||
      !next ||
      prev.id !== next.id ||
      prev.fighterId !== next.fighterId ||
      prev.team !== next.team ||
      prev.role !== next.role ||
      prev.lifecycle !== next.lifecycle ||
      prev.stocks !== next.stocks ||
      prev.score !== next.score ||
      Math.round(prev.damagePct) !== Math.round(next.damagePct) ||
      (prev.comboCount ?? 0) !== (next.comboCount ?? 0) ||
      prev.heldItem !== next.heldItem ||
      prev.heldItemUses !== next.heldItemUses ||
      prev.heldItemMaxUses !== next.heldItemMaxUses ||
      Math.round(prev.ultimateCharge ?? 0) !== Math.round(next.ultimateCharge ?? 0) ||
      prevChalk !== nextChalk ||
      hasPlayerArmorHudChanged(prev, next) ||
      (prev.heldSketchId ?? '') !== (next.heldSketchId ?? '')
    ) {
      return true;
    }
    const prevCd1 = prev.abilityCooldownRatio;
    const nextCd1 = next.abilityCooldownRatio;
    const prevCd2 = prev.upSpecialCooldownRatio ?? 0;
    const nextCd2 = next.upSpecialCooldownRatio ?? 0;
    const prevCd3 = prev.downSpecialCooldownRatio ?? 0;
    const nextCd3 = next.downSpecialCooldownRatio ?? 0;
    if (
      prevCd1 <= 0.02 !== nextCd1 <= 0.02 ||
      prevCd2 <= 0.02 !== nextCd2 <= 0.02 ||
      prevCd3 <= 0.02 !== nextCd3 <= 0.02
    ) {
      return true;
    }
    if (
      includeCooldownTicks &&
      (Math.round(prevCd1 * 20) !== Math.round(nextCd1 * 20) ||
        Math.round(prevCd2 * 20) !== Math.round(nextCd2 * 20) ||
        Math.round(prevCd3 * 20) !== Math.round(nextCd3 * 20))
    ) {
      return true;
    }
  }
  return false;
}

export function handleIncomingSnapshot(
  deps: TransportCallbackDeps,
  incoming: ServerSnapshot,
): void {
  const { refs, sfx, interpolator, mergeServerPveProgress, pushToast } = deps;
  const lastSensory = refs.lastSensoryFrameRef.current;
  if (
    lastSensory &&
    incoming.pveState &&
    incoming.tick < lastSensory.snapshot.tick &&
    incoming.pveState.missionId === lastSensory.snapshot.pveState?.missionId
  )
    return;
  const events = getPveCombatEvents(incoming);
  const snap = events === incoming.events ? incoming : { ...incoming, events };
  const prevPhase = refs.currentPhaseRef.current;
  refs.currentPhaseRef.current = snap.phase;
  if (snap.pveState) {
    refs.isPveModeRef.current = true;
  }
  if (shouldClearRevealCards(snap.phase)) {
    deps.setRevealCards((prev) => (prev.length > 0 ? [] : prev));
  }
  const nowMs = performance.now();
  const fresh = !lastSensory || snap.tick > lastSensory.snapshot.tick;
  const previous = precedingCombatSnapshot(lastSensory?.snapshot, snap);
  interpolator.push(snap, nowMs);

  const pid = refs.localPlayerIdRef.current;
  const previousLocal = lastSensory?.localPlayer ?? null;
  if (pid) {
    refs.latestLocalPlayerRef.current = snap.players.find((p) => p.id === pid) ?? null;
  }
  const local = pid ? refs.latestLocalPlayerRef.current : null;
  if (!lastSensory) refs.lastSensoryFrameRef.current = { snapshot: snap, localPlayer: local };
  else if (fresh) {
    lastSensory.snapshot = snap;
    lastSensory.localPlayer = local;
  }
  const releaseEcho =
    previous && previousLocal && local && pid === local.id
      ? playLocalCombatTransitions(sfx, previous, snap, previousLocal, local)
      : undefined;
  notifyLocalSnapshotFastPath(
    refs.latestLocalPlayerRef,
    snap.phase,
    refs.latestLocalPlayerRef.current,
    snap,
  );
  const predictor = resolveAttachedPredictor(interpolator);
  if (predictor && pid) {
    predictor.onServerSnapshot(snap, pid, nowMs);
  }
  if (snap.pveState) {
    mergeServerPveProgress(snap.pveState, pid, snap.phase);
  } else if (
    refs.isPveModeRef.current &&
    prevPhase !== 'LOBBY_WARMUP' &&
    snap.phase === 'LOBBY_WARMUP'
  ) {
    mergeServerPveProgress(undefined, pid, 'LOBBY_WARMUP', true);
  }

  refs.lastCountdownSecRef.current = playRoundCountdown(
    sfx,
    snap,
    refs.lastCountdownSecRef.current,
  );

  if (events.length > 0 && fresh) {
    const activeLocale = refs.localeRef.current;
    const localizedEvents =
      activeLocale === 'en'
        ? events
        : events.map((ev) =>
            ev.k === 'float'
              ? { ...ev, text: localizeFloatText(ev.text, activeLocale, ev.textZh) }
              : ev,
          );
    refs.rendererRef.current?.ingestSensoryEvents(localizedEvents);
    const singleImpact = singleImpactIn(events);
    for (let i = 0; i < events.length; i++) {
      const ev = events[i]!;
      if (ev.k === 'sfx') {
        if (ev === releaseEcho) continue;
        if (isThunderDischarge(ev, i, snap, previous)) {
          sfx.play('thunder_strike', { x: ev.x, y: ev.y });
          continue;
        }
        if (
          predictor &&
          (ev.id === 'jump_whoosh' || ev.id === 'double_jump') &&
          ev.pitch === undefined &&
          predictor.consumeEchoedLocalJumpSfx(
            ev.id,
            ev.x,
            ev.y,
            nowMs,
            refs.latestLocalPlayerRef.current?.lastAckSeq,
            ev.pitch,
          )
        ) {
          continue;
        }
        playCombatEvent(sfx, ev, previous, snap, local, previousLocal, singleImpact);
      } else if (ev.k === 'announce') {
        pushToast(
          localizeAnnouncementText(ev.text, activeLocale, ev.textZh),
          ev.tone,
          ev.icon,
          ev.ms,
        );
      }
    }
    for (const voice of collectDedupedSnapshotVoices(events)) {
      sfx.playAnnouncer(voice.id, voice.vol !== undefined ? { vol: voice.vol } : undefined);
    }
  }

  deps.setHudSnapshot((prev) => {
    // In LOBBY_WARMUP, stay at 0Hz when idle while keeping HeroDockCard and sketch constructs live.
    if (snap.phase === 'LOBBY_WARMUP') {
      if (!prev || prev.phase !== 'LOBBY_WARMUP') {
        return snap;
      }
      return hasLobbyWarmupArenaChanged(prev.arena, snap.arena) ||
        hasLobbyWarmupCombatHudChanged(prev.players, snap.players, snap.tick % 3 === 0)
        ? snap
        : prev;
    }
    // 10Hz steady cadence (every 3rd server tick) + immediate dispatch on phase/PvE/KO/stock/boss milestones.
    // Smooth boss HP changes ride the 10Hz cadence instead of triggering 30Hz full-tree re-renders.
    if (!prev || prev.phase !== snap.phase || snap.tick % 3 === 0) {
      return snap;
    }
    if (hasPackedPveStateChanged(prev.pveState, snap.pveState)) {
      return snap;
    }
    if (hasCriticalPlayerHudStateChanged(prev.players, snap.players)) {
      return snap;
    }
    const prevBoss = findActiveBoss(prev.players);
    const nextBoss = findActiveBoss(snap.players);
    const bossJustDefeated = (prevBoss?.hp ?? 0) > 0 && (nextBoss?.hp ?? 0) <= 0;
    if (
      prevBoss?.id !== nextBoss?.id ||
      prevBoss?.role !== nextBoss?.role ||
      prevBoss?.bossPhase !== nextBoss?.bossPhase ||
      prevBoss?.bossEnraged !== nextBoss?.bossEnraged ||
      bossJustDefeated
    ) {
      return snap;
    }
    return prev;
  });
}
