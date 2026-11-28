import {
  ANNOUNCE_MAX_LEN,
  DT,
  clamp,
  getStageBeatScriptById,
  getStageBeatScriptsForMission,
  sanitizeText,
  type CampaignCycle,
  type StageBeatTrigger,
} from '@monkeys-law/shared';
import { isPveSquadHero, type WorldState } from '../world.js';
import { emitStoryDialogueBubbles, executeStageBeatCue } from './cutsceneCues.js';

export { emitStoryDialogueBubbles };

function finishStageCutscene(world: WorldState): void {
  const pve = world.pve;
  if (!pve || !pve.activeCutscene) {
    return;
  }
  const finishedId = pve.activeCutscene.scriptId;
  pve.activeCutscene = null;

  for (let i = 0; i < world.players.length; i++) {
    const p = world.players[i];
    if (!p) continue;
    delete p.cutscenePose;
    delete p.veilGlitchPct;
  }
  for (let i = world.events.length - 1; i >= 0; i--) {
    if (world.events[i]?.k === 'speech_bubble') {
      world.events.splice(i, 1);
    }
  }

  if (finishedId === 'beat_ch20_one_percent_socratic_clash') {
    pve.ch20ClashLockCompleted = true;
    const vellum = world.players.find(
      (p) => p.role === 'boss' && p.enemyKind === 'censor_vellum' && p.lifecycle === 'ALIVE',
    );
    if (vellum) {
      vellum.invulnTicks = 0;
    }
    world.events.push({
      k: 'announce',
      text: sanitizeText('FINAL BLOW! SHATTER THE BLANK CROWN!', ANNOUNCE_MAX_LEN),
      textZh: sanitizeText('终结一击！击碎无字王冠！', ANNOUNCE_MAX_LEN),
      tone: 'hype',
      icon: '⚔️',
    });
  }
}

/**
 * Starts the first unplayed `StageBeatScript` for `(missionId, cycle, trigger)` if one exists.
 */
export function startMissionCutsceneTrigger(
  world: WorldState,
  trigger: StageBeatTrigger,
  opts?: { readonly cycleOverride?: CampaignCycle; readonly forceRestart?: boolean },
): boolean {
  const pve = world.pve;
  if (!pve) {
    return false;
  }
  const cycle = opts?.cycleOverride ?? pve.epochState.cycle;
  const scripts = getStageBeatScriptsForMission(pve.missionId, cycle);
  const script = scripts.find(
    (s) => s.trigger === trigger && (opts?.forceRestart || !pve.playedCutsceneIds.includes(s.id)),
  );
  if (!script) {
    return false;
  }

  if (!pve.playedCutsceneIds.includes(script.id)) {
    pve.playedCutsceneIds.push(script.id);
  }
  pve.activeCutscene = {
    scriptId: script.id,
    mode: script.mode,
    skippable: script.skippable,
    elapsedTicks: 0,
    totalTicks: script.totalTicks,
    nextCueIdx: 0,
    activeTransformKind: null,
    transformEndTick: 0,
  };

  while (pve.activeCutscene && pve.activeCutscene.nextCueIdx < script.cues.length) {
    const cue = script.cues[pve.activeCutscene.nextCueIdx];
    if (!cue || cue.atTick > 0) break;
    pve.activeCutscene.nextCueIdx += 1;
    executeStageBeatCue(world, cue, false);
  }

  if (
    script.mode === 'playable_setpiece' &&
    (world.phase === 'CAMPAIGN_VICTORY' || world.phase === 'CHAPTER_COMPLETE')
  ) {
    world.phaseTimeLeftSec = Math.max(world.phaseTimeLeftSec, script.totalTicks * DT + 2.0);
  }
  return true;
}

/**
 * Advances the active `StageBeatScript` by 1 deterministic 30Hz tick, firing timed cues,
 * updating actor `veilGlitchPct`, and running the 450-tick playable `epochal_rewind_field`
 * time-ribbon safety net.
 */
export function stepStageCutscene(world: WorldState): void {
  const pve = world.pve;
  const active = pve?.activeCutscene;
  if (!pve || !active) {
    return;
  }
  const script = getStageBeatScriptById(active.scriptId);
  if (!script) {
    finishStageCutscene(world);
    return;
  }

  active.elapsedTicks += 1;
  while (active.nextCueIdx < script.cues.length) {
    const cue = script.cues[active.nextCueIdx];
    if (!cue || cue.atTick > active.elapsedTicks) break;
    active.nextCueIdx += 1;
    executeStageBeatCue(world, cue, false);
  }

  const kind = active.activeTransformKind;
  if (kind && active.elapsedTicks <= active.transformEndTick) {
    const isGlitchTransform =
      kind === 'worldline_seam_glitch' ||
      kind === 'veil_strip_wipe' ||
      kind === 'twenty_tick_freeze' ||
      kind === 'epochal_rewind_field';
    if (isGlitchTransform) {
      const pulse = clamp(0.25 + 0.65 * Math.abs(Math.sin(active.elapsedTicks * 0.12)), 0.15, 0.95);
      for (let i = 0; i < world.players.length; i++) {
        const p = world.players[i];
        if (p && p.lifecycle === 'ALIVE') {
          p.veilGlitchPct = pulse;
        }
      }
    }
    if (kind === 'epochal_rewind_field' && active.mode === 'playable_setpiece') {
      const floorY = world.arena.beltPlane?.groundY ?? world.arena.playableBounds.bottom - 120;
      for (let i = 0; i < world.players.length; i++) {
        const hero = world.players[i];
        if (!hero || !isPveSquadHero(hero) || hero.lifecycle !== 'ALIVE') continue;
        if (hero.y > floorY + 24) {
          hero.y = floorY - hero.radius - 32;
          hero.vy = -340;
          world.events.push(
            { k: 'sfx', id: 'zap', x: hero.x, y: hero.y, pitch: 1.3 },
            { k: 'fx', preset: 'ring', x: hero.x, y: hero.y, color: '#22D3EE', count: 3 },
          );
        }
      }
    }
  } else if (kind && active.elapsedTicks > active.transformEndTick) {
    active.activeTransformKind = null;
    for (let i = 0; i < world.players.length; i++) {
      const p = world.players[i];
      if (p) delete p.veilGlitchPct;
    }
  }

  if (active.elapsedTicks >= active.totalTicks) {
    finishStageCutscene(world);
  }
}

/**
 * Skips the currently active `StageBeatScript`, atomically committing all remaining
 * actor positions, awakenings, and stage transforms before restoring gameplay.
 */
export function skipActiveStageCutscene(world: WorldState, scriptId?: string): boolean {
  const pve = world.pve;
  const active = pve?.activeCutscene;
  if (!pve || !active || !active.skippable) {
    return false;
  }
  if (scriptId !== undefined && active.scriptId !== scriptId) {
    return false;
  }
  const script = getStageBeatScriptById(active.scriptId);
  if (script) {
    for (let i = active.nextCueIdx; i < script.cues.length; i++) {
      const cue = script.cues[i];
      if (cue) {
        executeStageBeatCue(world, cue, true);
      }
    }
  }
  finishStageCutscene(world);
  return true;
}
