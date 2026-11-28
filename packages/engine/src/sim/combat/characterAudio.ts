import { clamp, type FighterId } from '@monkeys-law/shared';
import type { PlayerState, WorldState } from '../world.js';

export type CharacterVocalCueId =
  | 'char_effort'
  | 'char_hop'
  | 'char_hurt'
  | 'char_focus'
  | 'char_ko';

const CHARACTER_VOCAL_CUE_SET: ReadonlySet<string> = new Set<CharacterVocalCueId>([
  'char_effort',
  'char_hop',
  'char_hurt',
  'char_focus',
  'char_ko',
]);

/**
 * Per-fighter vocal pitch register:
 * - Agile / light archetypes (`voltbean`, `peachy`) sit slightly brighter.
 * - Balanced / crisp archetypes (`bramble`, `gilded`, `zestlock`) sit in the mid register.
 * - Heavy brawler (`aubergoliath`) sits in a warm deeper register.
 */
export const FIGHTER_VOICE_PITCH: Readonly<Record<FighterId, number>> = {
  bramble: 1.0,
  voltbean: 1.22,
  aubergoliath: 0.78,
  peachy: 1.18,
  zestlock: 0.95,
  gilded: 1.04,
  aeris_playable: 1.12,
  glitch_playable: 1.15,
  solenne_playable: 0.92,
  vesper_playable: 1.16,
};

/**
 * Deterministically computes a fighter's pitch with subtle tick/slot micro-detune (`±0.035`)
 * so repeated cues never sound robotic while preserving bit-exact engine determinism.
 */
export function computeFighterVoicePitch(
  fighterId: FighterId,
  matchTick: number,
  joinedOrder: number,
  pitchScale = 1,
): number {
  const base = FIGHTER_VOICE_PITCH[fighterId] ?? 1.0;
  const hash =
    (Math.imul((matchTick | 0) + 1, 2654435761) ^ Math.imul((joinedOrder | 0) + 1, 2246822519)) >>>
    0;
  const detune = ((hash % 15) - 7) * 0.005; // [-0.035, +0.035]
  return Math.round(clamp(base * pitchScale + detune, 0.5, 2.0) * 1000) / 1000;
}

export interface EmitCharacterVocalOptions {
  readonly x?: number;
  readonly y?: number;
  readonly pitchScale?: number;
  readonly volScale?: number;
}

/**
 * Emits a restrained non-verbal character micro-SFX event for fighter/hero actors (`role === 'hero'`)
 * with same-tick deduplication so simultaneous multi-bot brawls never spam overlapping vocal cues.
 */
export function emitCharacterVocalSfx(
  world: WorldState,
  player: PlayerState,
  id: CharacterVocalCueId,
  opts: EmitCharacterVocalOptions = {},
): boolean {
  if (player.role !== 'hero') {
    return false;
  }

  for (let i = 0; i < world.events.length; i++) {
    const ev = world.events[i];
    if (!ev || ev.k !== 'sfx') {
      continue;
    }
    if (id === 'char_ko') {
      if (ev.id === 'char_ko') {
        return false;
      }
    } else if (CHARACTER_VOCAL_CUE_SET.has(ev.id)) {
      return false;
    }
  }

  const x = opts.x ?? player.x;
  const y = opts.y ?? player.y + (world.arena.beltPlane ? player.z : 0);
  const pitch = computeFighterVoicePitch(
    player.fighterId,
    world.matchTick,
    player.joinedOrder,
    opts.pitchScale ?? 1,
  );
  const baseVol = player.isBot ? 0.72 : 0.96;
  const vol = Math.round(clamp(baseVol * (opts.volScale ?? 1), 0, 1) * 100) / 100;

  world.events.push({
    k: 'sfx',
    id,
    x,
    y,
    pitch,
    vol,
  });
  return true;
}
