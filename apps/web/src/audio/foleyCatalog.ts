export const FOLEY_BANK_PATH = '/audio/sfx/combat-foley.wav';

// Seconds in the mono PCM bank. Gaps keep pitch-shifted slice edges clean.
export const FOLEY_SLICES = {
  light1: { offset: 0, duration: 0.128 },
  light2: { offset: 0.138, duration: 0.135 },
  heavy1: { offset: 0.283, duration: 0.226 },
  heavy2: { offset: 0.519, duration: 0.23 },
  smash: { offset: 0.759, duration: 0.302 },
  swing: { offset: 1.071, duration: 0.122 },
  release: { offset: 1.203, duration: 0.257 },
  land: { offset: 1.47, duration: 0.17 },
  confirm: { offset: 1.65, duration: 0.103 },
  back: { offset: 1.763, duration: 0.085 },
  page: { offset: 1.858, duration: 0.208 },
  blade: { offset: 2.076, duration: 0.195 },
  frost: { offset: 2.281, duration: 0.243 },
  burst: { offset: 2.534, duration: 0.263 },
  windup: { offset: 2.807, duration: 0.3 },
  warning: { offset: 3.117, duration: 0.36 },
  takeoff: { offset: 3.487, duration: 0.145 },
  arc: { offset: 3.642, duration: 0.169 },
  resonantCast: { offset: 3.821, duration: 0.237 },
  ultimate: { offset: 4.068, duration: 0.348 },
  guard: { offset: 4.426, duration: 0.187 },
  pickup: { offset: 4.623, duration: 0.149 },
  breath: { offset: 4.782, duration: 0.211 },
  ready: { offset: 5.003, duration: 0.203 },
  thunder: { offset: 5.216, duration: 3 },
  thunderAlt: { offset: 8.226, duration: 3.12 },
} as const;

export type FoleySliceId = keyof typeof FOLEY_SLICES;
