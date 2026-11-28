import type { ChallengerFighterId } from '@monkeys-law/shared';
import type { FighterTranslation } from '../../types.js';

export const EN_CHALLENGER_FIGHTERS: Readonly<Record<ChallengerFighterId, FighterTranslation>> = {
  aeris_playable: {
    name: 'Zephyr Aeris',
    title: 'Sky-Bridge Valkyrie',
    specialName: 'Gale Lance Thrust',
    upSpecialName: 'Tempest Ascend',
    upSpecialDesc:
      'Soars skyward on twin storm turbines, slicing aerial rivals along a gusting slipstream.',
    specialDesc:
      'Darts forward with a supersonic gale-lance skewer that crosses gaps and pierces shields.',
    downSpecialName: 'Sky Intercept',
    downSpecialDesc:
      'Deploys a high-altitude wind-wall barrier that deflects projectiles and launches divers.',
    ultimateName: 'Valkyrie Mach Bridge',
    ultimateDesc:
      'Weaves a luminous sky-bridge across the arena before diving in a thunderous mach strike.',
  },
  glitch_playable: {
    name: 'Patch-09',
    title: '20-Tick Survivor',
    specialName: 'Syntax Dart',
    upSpecialName: 'Rollback Blink',
    upSpecialDesc:
      'Rewinds 20 ticks upward through a cyan wireframe ghost, slipping cleanly past edgeguards.',
    specialDesc:
      'Fires crisp spirit-ink syntax darts that tag targets with brief dry-run micro-stutters.',
    downSpecialName: 'Sandbox Trap',
    downSpecialDesc:
      'Projects a bounded micro-clause frame that freezes careless rivals for a crisp punish.',
    ultimateName: 'Audit-Proof Overload',
    ultimateDesc:
      'Freezes the stage in a 20-tick audit grid and detonates every preserved echo in unison.',
  },
  solenne_playable: {
    name: 'Solenne',
    title: 'Unbound Justiciar',
    specialName: 'Sever Decree',
    upSpecialName: 'Chain Vault Cleave',
    upSpecialDesc:
      'Vaults upward off shattered obsidian chains into a decisive overhead verdict slash.',
    specialDesc:
      'Steps into a precision iaijutsu dash that cleaves through guard stances and forged edicts.',
    downSpecialName: 'Unblinking Stance',
    downSpecialDesc:
      'Open-eyed parry posture that reads incoming blows and answers with an armored counter-cut.',
    ultimateName: 'Verdict of Open Eyes',
    ultimateDesc:
      'Shatters every false seal in a golden-obsidian arc and delivers a twin-blade execution slash.',
  },
  vesper_playable: {
    name: 'Vespera',
    title: 'Lantern Ink-Scribe',
    specialName: 'Calligraphy Lash',
    upSpecialName: 'Ink Ledge Brush',
    upSpecialDesc:
      'Paints a buoyant Spirit Ink step midair and springs upward with shimmering lantern sparks.',
    specialDesc:
      'Sweeps a sweeping calligraphic ink-ribbon whip that paints rivals back and extends combos.',
    downSpecialName: 'Lantern Barrier Seal',
    downSpecialDesc:
      'Sketches an upright Spirit Ink ward that blocks hazards and grants -25% wall-peel flow.',
    ultimateName: 'Grand Ledger Rewrite',
    ultimateDesc:
      'Unfurls a giant radiant parchment wave across the stage, sweeping foes in golden Spirit Ink.',
  },
};
