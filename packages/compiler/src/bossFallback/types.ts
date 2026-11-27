import type { EnemyArchetypeId } from '@monkeys-law/shared';
import type { FallbackCard } from '../fallbackDeck.js';
import type { BossMutatorTelemetry } from '../prompts/bossMutatorPrompts.js';

export type BossMutatorCounterStyle = 'anti_air' | 'anti_magic' | 'anti_rush' | 'slapstick';

export type BossMutatorFlavor =
  | 'gravity_crush'
  | 'frostbite_drift'
  | 'molten_surge'
  | 'glitch_invert'
  | 'void_vortex'
  | 'starlight_overdrive'
  | 'sky_anvil_tax'
  | 'thorn_ceiling'
  | 'prism_mirror'
  | 'arcane_overload'
  | 'honey_moat'
  | 'shield_parade'
  | 'abyss_undertow'
  | 'drumstick_pinata'
  | 'giant_head_brawl'
  | 'cursed_tax_rain';

export interface BossFallbackMutator extends FallbackCard {
  readonly flavor: BossMutatorFlavor;
  readonly counterStyle: BossMutatorCounterStyle;
  readonly bossAffinities: readonly EnemyArchetypeId[];
}

/**
 * Infers the most reactive fallback mutator counter-style from live PvE combat telemetry.
 */
export function inferBossCounterStyle(
  telemetry?: BossMutatorTelemetry,
): BossMutatorCounterStyle | undefined {
  if (!telemetry) {
    return undefined;
  }
  if ((telemetry.heroesDownedCount ?? 0) >= 2) {
    return 'slapstick';
  }
  if ((telemetry.maxCombo ?? 0) >= 8) {
    return 'anti_air';
  }
  if ((telemetry.rangedHitRatio ?? 0) >= 0.45) {
    return 'anti_magic';
  }
  if (typeof telemetry.bossHpPct === 'number' && telemetry.bossHpPct <= 55) {
    return 'anti_rush';
  }
  return undefined;
}
