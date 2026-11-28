import type { StageBeatScript } from '../stageBeatTypes.js';
import type { StoryDialogueLine } from '../types.js';

// ---------------------------------------------------------------------------
// Concise Typed Builders for Live 60fps StageBeatScript Choreography
// ---------------------------------------------------------------------------

export type StageBeatCue = StageBeatScript['cues'][number];
export type BalloonStyle = NonNullable<StageBeatCue['balloon']>['style'];

export function dlg(
  speaker: string,
  speakerZh: string,
  portraitId: string,
  text: string,
  textZh: string,
): StoryDialogueLine {
  return { speaker, speakerZh, portraitId, text, textZh };
}

export function say(
  atTick: number,
  speakerActorId: string,
  line: StoryDialogueLine,
  style: BalloonStyle = 'hero',
  holdTicks = 105,
  extras?: Omit<StageBeatCue, 'atTick' | 'balloon'>,
): StageBeatCue {
  return {
    atTick,
    ...extras,
    balloon: { speakerActorId, line, style, holdTicks },
  };
}
