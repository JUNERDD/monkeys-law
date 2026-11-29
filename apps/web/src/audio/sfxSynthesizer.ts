import { clamp } from '@monkeys-law/shared';
import type { SfxId } from '@monkeys-law/shared';
import {
  isArcadeExtendedSfxId,
  synthesizeArcadeExtendedSfx,
  type ArcadeExtendedSfxId,
} from './synthArcadeExtended.js';
import { isCharacterVocalSfxId, synthesizeCharacterVocalSfx } from './synthCharacterVocals.js';
import { isCombatSfxId, synthesizeCombatSfx } from './synthCombat.js';
import { isCoreSfxId, synthesizeCoreSfx } from './synthCore.js';
import { reserveFirstOscillator, type SynthContext } from './synthPrimitives.js';
import { isWorldAndActionSfxId, synthesizeWorldAndActionSfx } from './synthWorldAndAction.js';
import { GLOBAL_NON_SPATIAL_SFX_IDS } from './types.js';
import type { AudioBufferLike, AudioContextLike } from './types.js';

export type PlayableSfxId = SfxId | ArcadeExtendedSfxId;

const SPATIAL_ATTENUATION_RANGE = 1800;
const SPATIAL_MIN_GAIN = 0.35;

export function computeSpatialAttenuation(
  id: PlayableSfxId,
  listenerX: number | null,
  listenerY: number | null,
  x?: number,
  y?: number,
): number {
  if (
    listenerX === null ||
    listenerY === null ||
    GLOBAL_NON_SPATIAL_SFX_IDS.has(id) ||
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof y !== 'number' ||
    !Number.isFinite(y)
  ) {
    return 1.0;
  }
  const dist = Math.hypot(x - listenerX, y - listenerY);
  return clamp(1 - dist / SPATIAL_ATTENUATION_RANGE, SPATIAL_MIN_GAIN, 1.0);
}

export function createNoiseBuffer(ctx: AudioContextLike, rng: () => number): AudioBufferLike {
  const length = Math.max(1024, Math.floor(ctx.sampleRate * 0.6));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = rng() * 2 - 1;
  }
  return buffer;
}

export function prepareSynthAudio(
  ctx: AudioContextLike | undefined,
  rng: () => number,
): AudioBufferLike | null {
  if (ctx?.state !== 'running') return null;
  try {
    reserveFirstOscillator(ctx);
    return createNoiseBuffer(ctx, rng);
  } catch {
    // Individual sounds can still use the available nodes on a partially supported context.
    return null;
  }
}

export function synthesizeSfx(
  synth: SynthContext,
  id: PlayableSfxId,
  t: number,
  pitch: number,
  gainScale: number,
): void {
  if (isCharacterVocalSfxId(id)) {
    synthesizeCharacterVocalSfx(synth, id, t, pitch, gainScale);
    return;
  }
  if (isArcadeExtendedSfxId(id)) {
    synthesizeArcadeExtendedSfx(synth, id, t, pitch, gainScale);
    return;
  }
  if (isCoreSfxId(id as SfxId)) {
    synthesizeCoreSfx(synth, id as Parameters<typeof synthesizeCoreSfx>[1], t, pitch, gainScale);
    return;
  }
  if (isCombatSfxId(id as SfxId)) {
    synthesizeCombatSfx(
      synth,
      id as Parameters<typeof synthesizeCombatSfx>[1],
      t,
      pitch,
      gainScale,
    );
    return;
  }
  if (isWorldAndActionSfxId(id)) {
    synthesizeWorldAndActionSfx(synth, id, t, pitch, gainScale);
  }
}
