import {
  DT,
  STAGE_BEAT_ACTOR_POSES,
  clamp,
  sanitizeText,
  type SpeechBubbleTone,
  type StageBeatCue,
  type StageBeatEmote,
  type StoryDialogueLine,
} from '@monkeys-law/shared';
import { pushCoalescedShake } from '../combat/combatTypes.js';
import {
  isPveSquadHero,
  recomputePlayerModifiers,
  type PlayerState,
  type WorldState,
} from '../world.js';
import { resolveMissionKingdomId } from './pveTownBuffsAndBounties.js';

const EMOTE_DISPLAY: Readonly<Record<StageBeatEmote, string>> = {
  '!': '!',
  '?': '?',
  sweat: '💦',
  spark: '✨',
  crown_fracture: '👑',
  tea_steam: '🍵',
};

export function resolveCutsceneActor(world: WorldState, actorId: string): PlayerState | null {
  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (p && (p.id === actorId || p.fighterId === actorId || p.enemyKind === actorId)) {
      return p;
    }
  }
  return null;
}

/**
 * Emits non-blocking in-stage `speech_bubble` sensory events for wave intro or
 * wayfarer camp dialogue arrays (M0 F5 & M0 F6) without freezing simulation.
 * Deduplicates same-speaker/identical lines and caps simultaneous emissions so
 * entering a wave or camp never overwrites a speaker or slams 3 bubbles onto one spot.
 */
export function emitStoryDialogueBubbles(
  world: WorldState,
  lines: readonly StoryDialogueLine[] | undefined,
  fallbackSpeakerId: string,
  tone: SpeechBubbleTone = 'chronicler',
): void {
  if (!lines || lines.length === 0) {
    return;
  }
  const aliveHeroes = world.players.filter((p) => isPveSquadHero(p) && p.lifecycle === 'ALIVE');
  const seenSpeakers = new Set<string>();
  const seenPortraits = new Set<string>();
  const seenTexts = new Set<string>();
  for (let i = 0; i < world.events.length; i++) {
    const existing = world.events[i];
    if (existing?.k === 'speech_bubble') {
      seenSpeakers.add(existing.speakerId);
      seenTexts.add(existing.text);
    }
  }

  const maxSimultaneous = 2;
  let emitted = 0;
  for (let i = 0; i < lines.length && emitted < maxSimultaneous; i++) {
    const line = lines[i];
    if (!line) continue;
    const text = sanitizeText(line.text, 160) || '...';
    const textZh = sanitizeText(line.textZh, 160) || '…';
    if (seenTexts.has(text)) continue;
    if (line.portraitId && seenPortraits.has(line.portraitId)) continue;

    const matched = resolveCutsceneActor(world, line.portraitId);
    let rawSpeaker = matched?.id;
    if (!rawSpeaker) {
      if (emitted === 0) {
        rawSpeaker = aliveHeroes[0]?.id ?? (line.portraitId || fallbackSpeakerId);
      } else {
        const altHero = aliveHeroes.find((h) => !seenSpeakers.has(h.id));
        const portraitFallback = line.portraitId || fallbackSpeakerId;
        rawSpeaker = !seenSpeakers.has(portraitFallback)
          ? portraitFallback
          : (altHero?.id ?? portraitFallback);
      }
    }

    const speakerId = rawSpeaker.slice(0, 64) || 'narrator';
    if (seenSpeakers.has(speakerId)) {
      continue;
    }

    seenSpeakers.add(speakerId);
    if (line.portraitId) seenPortraits.add(line.portraitId);
    seenTexts.add(text);
    world.events.push({
      k: 'speech_bubble',
      speakerId,
      text,
      textZh,
      tone,
      durationMs: clamp(3200 + emitted * 1400, 1500, 9500),
    });
    emitted += 1;
  }
}

function applyStageTransformCue(
  world: WorldState,
  cue: NonNullable<StageBeatCue['stageTransform']>,
  isSkip: boolean,
): void {
  const pve = world.pve;
  if (!pve) return;

  if (!pve.committedStageTransforms.includes(cue.kind)) {
    pve.committedStageTransforms.push(cue.kind);
  }
  const kingdomId = resolveMissionKingdomId(pve.missionId);
  if (
    cue.kind === 'veil_strip_wipe' ||
    cue.kind === 'epochal_rewind_field' ||
    cue.kind === 'worldline_seam_glitch'
  ) {
    const prev = pve.epochState.realmVeilIntegrity[kingdomId] ?? 1;
    pve.epochState.realmVeilIntegrity[kingdomId] = clamp(Number((prev * 0.6).toFixed(2)), 0.15, 1);
  }

  if (isSkip || !pve.activeCutscene) {
    return;
  }
  pve.activeCutscene.activeTransformKind = cue.kind;
  pve.activeCutscene.transformEndTick = pve.activeCutscene.elapsedTicks + cue.durationTicks;

  const fxX = cue.originX ?? world.players[0]?.x ?? 0;
  const fxY = world.arena.beltPlane?.groundY ?? 0;
  world.events.push(
    {
      k: 'sfx',
      id: cue.kind === 'epochal_rewind_field' ? 'ultimate_burst' : 'event_alert',
      x: fxX,
      y: fxY,
    },
    {
      k: 'fx',
      preset: cue.kind === 'epochal_rewind_field' ? 'ultimate_aura' : 'shockwave',
      x: fxX,
      y: fxY,
      color: cue.kind === 'epochal_rewind_field' ? '#22D3EE' : '#FACC15',
      count: 6,
    },
  );
}

/**
 * Executes a single `StageBeatCue`, applying persistent end-state mutations even when skipped.
 */
export function executeStageBeatCue(world: WorldState, cue: StageBeatCue, isSkip: boolean): void {
  const pve = world.pve;
  if (!pve) return;

  if (cue.actor) {
    const target = resolveCutsceneActor(world, cue.actor.actorId);
    if (target) {
      if (cue.actor.op === 'moveTo') {
        if (cue.actor.x !== undefined) {
          target.x = clamp(
            cue.actor.x,
            world.arena.playableBounds.left + target.radius,
            world.arena.playableBounds.right - target.radius,
          );
        }
        if (cue.actor.z !== undefined && world.arena.beltPlane) {
          target.z = clamp(
            cue.actor.z,
            world.arena.beltPlane.minZ + 16,
            world.arena.beltPlane.maxZ - 16,
          );
        }
      } else if (cue.actor.op === 'face' && cue.actor.x !== undefined) {
        target.facing = cue.actor.x >= target.x ? 1 : -1;
      }

      if (!isSkip && cue.actor.pose) {
        const poseIdx = STAGE_BEAT_ACTOR_POSES.indexOf(cue.actor.pose);
        if (poseIdx >= 0) target.cutscenePose = poseIdx;
      } else if (!isSkip && cue.actor.op === 'clashLock') {
        target.cutscenePose = STAGE_BEAT_ACTOR_POSES.indexOf('clash_lock');
      }

      if (cue.actor.op === 'awakenBurst') {
        if (
          isPveSquadHero(target) &&
          !pve.epochState.awakenedFighterIds.includes(target.fighterId)
        ) {
          pve.epochState.awakenedFighterIds.push(target.fighterId);
          recomputePlayerModifiers(world, target);
        }
        if (!isSkip) {
          const ty = target.y + (world.arena.beltPlane ? target.z : 0);
          world.events.push(
            { k: 'sfx', id: 'ultimate_ready', x: target.x, y: ty },
            { k: 'fx', preset: 'ultimate_aura', x: target.x, y: ty, color: '#FACC15', count: 7 },
          );
        }
      } else if (cue.actor.op === 'convictionCrack' && !isSkip) {
        const ty = target.y + (world.arena.beltPlane ? target.z : 0);
        world.events.push(
          { k: 'sfx', id: 'parry_clang', x: target.x, y: ty, pitch: 0.9 },
          { k: 'fx', preset: 'star_burst', x: target.x, y: ty, color: '#F59E0B', count: 6 },
        );
        pushCoalescedShake(world, 0.35, 140);
      }

      if (!isSkip && cue.actor.emote) {
        const ty = target.y + (world.arena.beltPlane ? target.z : 0);
        world.events.push({
          k: 'float',
          text: EMOTE_DISPLAY[cue.actor.emote],
          x: target.x,
          y: ty - target.radius - 18,
          color: '#FDE047',
        });
      }
    }
  }

  if (cue.stageTransform) {
    applyStageTransformCue(world, cue.stageTransform, isSkip);
  }

  if (!isSkip && cue.camera && cue.camera.op === 'shake') {
    const intensity = clamp((cue.camera.intensity ?? 4) / 10, 0.15, 0.9);
    const ms = clamp(Math.round((cue.camera.durationTicks ?? 24) * DT * 1000), 80, 1200);
    pushCoalescedShake(world, intensity, ms);
  }
}
