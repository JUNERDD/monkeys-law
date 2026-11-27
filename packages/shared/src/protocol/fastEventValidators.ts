import { COMBATANT_ROLES, ENEMY_ARCHETYPE_IDS } from '../campaign/types.js';
import {
  ANNOUNCE_MAX_LEN,
  HITSTOP_MAX_MS,
  HITSTOP_MIN_MS,
  PARTICLES_COUNT_MAX,
  PARTICLES_COUNT_MIN,
  SCREEN_SHAKE_INTENSITY_MAX,
  SCREEN_SHAKE_INTENSITY_MIN,
  SCREEN_SHAKE_MAX_MS,
  SCREEN_SHAKE_MIN_MS,
} from '../constants/modLimits.js';
import { ARENA_EVENT_KINDS, VISUAL_PHASES } from '../events.js';
import { FIGHTER_IDS } from '../fighters.js';
import { ANNOUNCER_VOICE_IDS, SFX_IDS } from '../sensory/audioCatalog.js';
import {
  ENGINE_ANNOUNCE_TONES,
  KO_BURST_DEATH_STYLES,
  PARTICLE_PRESETS,
  SPEECH_BUBBLE_TONES,
} from '../sensory/events.js';
import {
  hasOnlyKnownKeys,
  isFiniteInRange,
  isFiniteNum,
  isInSet,
  isIntInRange,
  isNonNegNum,
  isPlainRecord,
  isPosNum,
  isStrLen,
} from './fastPrimitives.js';
import { isValidFastPveState } from './fastPveValidators.js';

export { isValidFastPveState };

const VISUAL_PHASE_SET = new Set<string>(VISUAL_PHASES);
const ARENA_EVENT_KIND_SET = new Set<string>(ARENA_EVENT_KINDS);
const SFX_ID_SET = new Set<string>(SFX_IDS);
const ANNOUNCER_VOICE_SET = new Set<string>(ANNOUNCER_VOICE_IDS);
const PARTICLE_PRESET_SET = new Set<string>(PARTICLE_PRESETS);
const ANNOUNCE_TONE_SET = new Set<string>(ENGINE_ANNOUNCE_TONES);
const COMBATANT_ROLE_SET = new Set<string>(COMBATANT_ROLES);
const KO_BURST_STYLE_SET = new Set<string>(KO_BURST_DEATH_STYLES);
const FIGHTER_ID_SET = new Set<string>(FIGHTER_IDS);
const ENEMY_ARCHETYPE_SET = new Set<string>(ENEMY_ARCHETYPE_IDS);
const SPEECH_TONE_SET = new Set<string>(SPEECH_BUBBLE_TONES);

const ARENA_EVENT_OPT_KEYS = ['focusX', 'focusY', 'dirX'] as const;
const SFX_OPT_KEYS = ['x', 'y', 'vol', 'pitch'] as const;
const VOICE_OPT_KEYS = ['vol'] as const;
const FX_OPT_KEYS = ['color', 'count', 'emoji'] as const;
const ANNOUNCE_OPT_KEYS = ['textZh', 'icon', 'ms', 'voiceId', 'eventKind'] as const;
const FLOAT_OPT_KEYS = ['textZh', 'color'] as const;
const KO_BURST_OPT_KEYS = ['fighterId', 'enemyKind'] as const;

export function isValidFastArenaEvent(val: unknown): boolean {
  if (!isPlainRecord(val)) return false;
  return (
    isStrLen(val.id, 1, 64) &&
    isInSet(val.kind, ARENA_EVENT_KIND_SET) &&
    isInSet(val.phase, VISUAL_PHASE_SET) &&
    isFiniteInRange(val.progress, 0, 1) &&
    isNonNegNum(val.timeLeftSec) &&
    (val.focusX === undefined || isFiniteNum(val.focusX)) &&
    (val.focusY === undefined || isFiniteNum(val.focusY)) &&
    (val.dirX === undefined || isFiniteInRange(val.dirX, -1, 1)) &&
    hasOnlyKnownKeys(val, 5, ARENA_EVENT_OPT_KEYS)
  );
}

export function isValidFastSensoryEvent(val: unknown): boolean {
  if (!isPlainRecord(val) || typeof val.k !== 'string') return false;
  switch (val.k) {
    case 'sfx':
      return (
        isInSet(val.id, SFX_ID_SET) &&
        (val.x === undefined || isFiniteNum(val.x)) &&
        (val.y === undefined || isFiniteNum(val.y)) &&
        (val.vol === undefined || isFiniteInRange(val.vol, 0, 1)) &&
        (val.pitch === undefined || isFiniteInRange(val.pitch, 0.5, 2.0)) &&
        hasOnlyKnownKeys(val, 2, SFX_OPT_KEYS)
      );
    case 'voice':
      return (
        isInSet(val.id, ANNOUNCER_VOICE_SET) &&
        (val.vol === undefined || isFiniteInRange(val.vol, 0, 1)) &&
        hasOnlyKnownKeys(val, 2, VOICE_OPT_KEYS)
      );
    case 'fx':
      return (
        isInSet(val.preset, PARTICLE_PRESET_SET) &&
        isFiniteNum(val.x) &&
        isFiniteNum(val.y) &&
        (val.color === undefined || isStrLen(val.color, 0, 16)) &&
        (val.count === undefined ||
          isIntInRange(val.count, PARTICLES_COUNT_MIN, PARTICLES_COUNT_MAX)) &&
        (val.emoji === undefined || isStrLen(val.emoji, 0, 32)) &&
        hasOnlyKnownKeys(val, 4, FX_OPT_KEYS)
      );
    case 'shake':
      return (
        isFiniteInRange(val.intensity, SCREEN_SHAKE_INTENSITY_MIN, SCREEN_SHAKE_INTENSITY_MAX) &&
        isFiniteInRange(val.ms, SCREEN_SHAKE_MIN_MS, SCREEN_SHAKE_MAX_MS) &&
        hasOnlyKnownKeys(val, 3)
      );
    case 'hitstop':
      return isFiniteInRange(val.ms, HITSTOP_MIN_MS, HITSTOP_MAX_MS) && hasOnlyKnownKeys(val, 2);
    case 'announce':
      return (
        isStrLen(val.text, 1, ANNOUNCE_MAX_LEN) &&
        (val.textZh === undefined || isStrLen(val.textZh, 1, ANNOUNCE_MAX_LEN)) &&
        isInSet(val.tone, ANNOUNCE_TONE_SET) &&
        (val.icon === undefined || isStrLen(val.icon, 0, 32)) &&
        (val.ms === undefined || (isPosNum(val.ms) && val.ms <= 10000)) &&
        (val.voiceId === undefined || isInSet(val.voiceId, ANNOUNCER_VOICE_SET)) &&
        (val.eventKind === undefined || isInSet(val.eventKind, ARENA_EVENT_KIND_SET)) &&
        hasOnlyKnownKeys(val, 3, ANNOUNCE_OPT_KEYS)
      );
    case 'float':
      return (
        isStrLen(val.text, 1, 40) &&
        (val.textZh === undefined || isStrLen(val.textZh, 1, 40)) &&
        isFiniteNum(val.x) &&
        isFiniteNum(val.y) &&
        (val.color === undefined || isStrLen(val.color, 0, 16)) &&
        hasOnlyKnownKeys(val, 4, FLOAT_OPT_KEYS)
      );
    case 'ko_burst':
      return (
        isFiniteNum(val.x) &&
        isFiniteNum(val.y) &&
        isFiniteNum(val.vx) &&
        isFiniteNum(val.vy) &&
        isPosNum(val.radius) &&
        isStrLen(val.color, 4, 16) &&
        isInSet(val.role, COMBATANT_ROLE_SET) &&
        isInSet(val.deathStyle, KO_BURST_STYLE_SET) &&
        (val.fighterId === undefined || isInSet(val.fighterId, FIGHTER_ID_SET)) &&
        (val.enemyKind === undefined || isInSet(val.enemyKind, ENEMY_ARCHETYPE_SET)) &&
        hasOnlyKnownKeys(val, 9, KO_BURST_OPT_KEYS)
      );
    case 'speech_bubble':
      return (
        isStrLen(val.speakerId, 1, 64) &&
        isStrLen(val.text, 1, 160) &&
        isStrLen(val.textZh, 1, 160) &&
        isInSet(val.tone, SPEECH_TONE_SET) &&
        isPosNum(val.durationMs) &&
        val.durationMs <= 10000 &&
        hasOnlyKnownKeys(val, 6)
      );
    default:
      return false;
  }
}
