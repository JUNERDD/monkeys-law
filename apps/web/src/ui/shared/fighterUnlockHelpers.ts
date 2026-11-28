import {
  CHALLENGER_UNLOCK_CONDITIONS,
  FIGHTER_AWAKENING_BY_ID,
  isChallengerFighterId,
  isChallengerUnlocked,
} from '@monkeys-law/shared';
import type { ChallengerUnlockProgress, ConservedEpochState, FighterId } from '@monkeys-law/shared';
import type { Locale } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { VESPER_SKETCH_BRAWL_MATCHES_REQUIRED, loadSketchBrawlMatchCount } from '../../storage.js';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';

export interface FighterRosterStatus {
  readonly fighterId: FighterId;
  readonly isChallenger: boolean;
  readonly unlocked: boolean;
  readonly awakened: boolean;
  readonly resonanceTitle: string;
  readonly passiveName: string;
  readonly creed: string;
  readonly rimStrokeHex: string;
  readonly unlockSummary: string | null;
  readonly sketchBrawlMatches: number;
  readonly sketchBrawlRequired: number | null;
}

export function buildChallengerUnlockProgress(
  campaignProgress?: LocalCampaignProgress | null,
  epochState?: ConservedEpochState | null,
  sketchBrawlMatches?: number,
): ChallengerUnlockProgress {
  const effectiveEpoch = epochState ?? campaignProgress?.epochState;
  const matches = sketchBrawlMatches ?? loadSketchBrawlMatchCount();
  return {
    unlockedChallengerIds: effectiveEpoch?.unlockedChallengerIds ?? [],
    completedSideQuests: campaignProgress?.completedSideQuests ?? [],
    plantedSeals: effectiveEpoch?.plantedSeals ?? [],
    pvpSketchBrawlMatches: matches,
  };
}

export function getFighterRosterStatus(
  fighterId: FighterId,
  locale: Locale,
  unlockProgress: ChallengerUnlockProgress,
  epochState?: ConservedEpochState | null,
): FighterRosterStatus {
  const awakening = FIGHTER_AWAKENING_BY_ID[fighterId];
  const isChallenger = isChallengerFighterId(fighterId);
  const unlocked = isChallenger ? isChallengerUnlocked(fighterId, unlockProgress) : true;
  const cond = isChallenger ? CHALLENGER_UNLOCK_CONDITIONS[fighterId] : undefined;
  const awakened = Boolean(epochState?.awakenedFighterIds.includes(fighterId));

  return {
    fighterId,
    isChallenger,
    unlocked,
    awakened,
    resonanceTitle: pickBilingualText(awakening.resonanceTitle, awakening.resonanceTitleZh, locale),
    passiveName: pickBilingualText(awakening.passiveName, awakening.passiveNameZh, locale),
    creed: pickBilingualText(awakening.creed, awakening.creedZh, locale),
    rimStrokeHex: awakening.rimStrokeHex,
    unlockSummary: cond ? pickBilingualText(cond.summary, cond.summaryZh, locale) : null,
    sketchBrawlMatches: unlockProgress.pvpSketchBrawlMatches ?? 0,
    sketchBrawlRequired:
      cond?.pvpSketchBrawlMatchesRequired ??
      (fighterId === 'vesper_playable' ? VESPER_SKETCH_BRAWL_MATCHES_REQUIRED : null),
  };
}
