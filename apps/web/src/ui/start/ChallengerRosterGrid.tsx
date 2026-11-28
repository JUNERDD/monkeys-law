import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { ConservedEpochState, FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { getFighterRosterStatus } from '../shared/fighterUnlockHelpers.js';
import type { ChallengerUnlockProgress } from '@monkeys-law/shared';

export interface ChallengerRosterGridProps {
  readonly activeFighterId: FighterId;
  readonly shownFighterId: FighterId;
  readonly unlockProgress: ChallengerUnlockProgress;
  readonly epochState?: ConservedEpochState;
  readonly compactLandscape: boolean;
  readonly onSelectUnlocked: (fighterId: FighterId) => void;
  readonly onPreviewLocked: (fighterId: FighterId) => void;
}

export function ChallengerRosterGrid({
  activeFighterId,
  shownFighterId,
  unlockProgress,
  epochState,
  compactLandscape,
  onSelectUnlocked,
  onPreviewLocked,
}: ChallengerRosterGridProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div
      className={`border-t border-[var(--border-hairline)] ${
        compactLandscape ? 'pt-1.5' : 'pt-2.5'
      }`}
    >
      <div
        className={`flex items-center justify-between gap-2 ${
          compactLandscape ? 'mb-1' : 'mb-1.5'
        }`}
      >
        <span
          className={`font-bold text-[var(--ink-muted)] ${
            compactLandscape ? 'text-[11px]' : 'va-text-sm'
          }`}
        >
          {messages.startScreen.fighterSelectHeading}
        </span>
        <span
          className={`font-bold tabular-nums text-[var(--ink-primary)] ${
            compactLandscape ? 'text-[11px]' : 'va-text-sm'
          }`}
        >
          {FIGHTER_CATALOG.findIndex((f) => f.id === shownFighterId) + 1}/{FIGHTER_CATALOG.length}
        </span>
      </div>

      <div
        role="radiogroup"
        aria-label={messages.lobby.fighterRosterAria}
        className={`grid grid-cols-5 ${
          compactLandscape ? 'gap-1 px-0.5 py-0.5' : 'gap-1.5 px-0.5 py-1'
        }`}
      >
        {FIGHTER_CATALOG.map((fighter) => {
          const selected = fighter.id === activeFighterId;
          const fText = messages.fighters[fighter.id];
          const status = getFighterRosterStatus(fighter.id, locale, unlockProgress, epochState);
          return (
            <button
              key={fighter.id}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={fText.name}
              title={
                status.unlocked
                  ? `${fText.name} · ${fText.title}`
                  : `${fText.name} (${messages.loreExpansion.challengers.lockedBadge}) — ${status.unlockSummary ?? ''}`
              }
              onClick={(ev) => {
                if (status.unlocked) {
                  onSelectUnlocked(fighter.id);
                } else {
                  onPreviewLocked(fighter.id);
                }
                ev.currentTarget.blur();
              }}
              style={
                selected
                  ? {
                      background: `radial-gradient(circle at 46% 32%, ${fighter.color}48 0%, #203326 62%, #0e1812 100%)`,
                      boxShadow: `0 0 0 2px #f4c430, 0 4px 0 #12100e, inset 0 1px 0 rgba(255,253,244,0.32)`,
                    }
                  : {
                      background: `radial-gradient(circle at 46% 32%, ${fighter.color}26 0%, #17271e 66%, #0c1610 100%)`,
                      boxShadow: '0 2.5px 0 #12100e, inset 0 1px 0 rgba(255,253,244,0.12)',
                    }
              }
              className={`group relative cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#181412] transition-[transform,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430] ${
                compactLandscape ? 'h-[48px] w-full' : 'aspect-square'
              } ${
                selected
                  ? '-translate-y-0.5 opacity-100'
                  : 'opacity-85 hover:-translate-y-0.5 hover:opacity-100'
              }`}
            >
              <ArtImage
                src={fighter.portraitPath}
                alt={fText.name}
                aspectClassName={`h-full w-full ${!status.unlocked ? 'grayscale-[55%]' : ''}`}
                imgClassName={compactLandscape ? '!object-contain' : undefined}
                fallback={
                  <div
                    className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#111c15]"
                    style={{ backgroundColor: fighter.color }}
                  >
                    {fText.name.slice(0, 1)}
                  </div>
                }
              />
              {!status.unlocked && (
                <span
                  aria-hidden="true"
                  className="absolute right-1 top-1 flex h-4 w-4 items-center justify-center rounded-full border border-[#181412] bg-[#1a1308]/95 text-[#f4c430]"
                >
                  <ArenaIcon name="lock" size={9} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
