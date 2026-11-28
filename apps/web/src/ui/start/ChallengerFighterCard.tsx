import { DEFAULT_FIGHTER_ID, FIGHTER_BY_ID, PLAYER_NAME_MAX_LEN } from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';
import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { LocalCampaignProgress } from '../app/campaignProgressStorage.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../shared/fighterUnlockHelpers.js';
import { ChallengerRosterGrid } from './ChallengerRosterGrid.js';

export interface ChallengerFighterCardProps {
  readonly playerName: string;
  readonly onChangePlayerName: (name: string) => void;
  readonly onRandomizePlayerName: () => void;
  readonly selectedFighterId: FighterId;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly campaignProgress?: LocalCampaignProgress;
  readonly sketchBrawlMatches?: number;
  readonly compactLandscape?: boolean;
}

export function ChallengerFighterCard({
  playerName,
  onChangePlayerName,
  onRandomizePlayerName,
  selectedFighterId,
  onSelectFighter,
  campaignProgress,
  sketchBrawlMatches,
  compactLandscape = false,
}: ChallengerFighterCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const [lockedPreviewId, setLockedPreviewId] = useState<FighterId | null>(null);
  const unlockProgress = buildChallengerUnlockProgress(
    campaignProgress,
    campaignProgress?.epochState,
    sketchBrawlMatches,
  );
  const activeFighterId: FighterId = FIGHTER_BY_ID[selectedFighterId]
    ? selectedFighterId
    : DEFAULT_FIGHTER_ID;
  const shownFighterId = lockedPreviewId ?? activeFighterId;
  const activeFighterDef = FIGHTER_BY_ID[shownFighterId];
  const activeFighterText = messages.fighters[shownFighterId];
  const shownStatus = getFighterRosterStatus(
    shownFighterId,
    locale,
    unlockProgress,
    campaignProgress?.epochState,
  );
  const { weightPct, speedPct, totalJumps } = computeFighterStatBars(activeFighterDef);

  return (
    <section
      aria-label={messages.startScreen.fighterCardAria}
      className="pointer-events-auto mt-1 flex w-full flex-col justify-end lg:mt-0 lg:w-[348px] lg:shrink-0 xl:w-[372px]"
    >
      <div className="va-challenger-card va-pop-in overflow-hidden rounded-2xl border-[2.5px] border-[#181412] ring-1 ring-inset ring-[#d4a44a]/35">
        <div
          aria-hidden="true"
          className={`w-full border-b-2 border-[#181412] transition-[background-color] duration-200 ${
            compactLandscape ? 'h-1.5' : 'h-2'
          }`}
          style={{ backgroundColor: activeFighterDef.color }}
        />

        <div className={compactLandscape ? 'space-y-1.5 p-2' : 'space-y-2.5 p-3.5'}>
          <div
            className={`flex items-center gap-2 rounded-xl border-2 border-[#09120c] bg-[var(--surface-input)] focus-within:border-[var(--accent-bright)] ${
              compactLandscape ? 'px-2.5 py-0.5' : 'px-3 py-1'
            }`}
          >
            <ArenaIcon name="edit" size={14} className="shrink-0 text-[var(--ink-muted)]" />
            <label htmlFor="player-name-input" className="sr-only">
              {messages.app.nicknameLabel}
            </label>
            <input
              id="player-name-input"
              type="text"
              maxLength={PLAYER_NAME_MAX_LEN}
              value={playerName}
              onChange={(ev) => onChangePlayerName(ev.target.value)}
              placeholder={messages.app.nicknamePlaceholder}
              className="va-text-body min-w-0 flex-1 bg-transparent font-bold text-[var(--ink-primary)] placeholder:font-medium placeholder:text-[var(--ink-muted)]/60 focus:outline-none"
            />
            <button
              type="button"
              onClick={(ev) => {
                onRandomizePlayerName();
                ev.currentTarget.blur();
              }}
              title={messages.startScreen.randomizeNameAria}
              aria-label={messages.startScreen.randomizeNameAria}
              className={`inline-flex shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] transition-[color,border-color,transform] duration-150 hover:border-[var(--accent-bright)] hover:text-[var(--ink-primary)] active:scale-95 ${
                compactLandscape ? 'h-7 w-7' : 'h-8 w-8'
              }`}
            >
              <ArenaIcon name="shuffle" size={13} />
            </button>
          </div>

          <div
            key={shownFighterId}
            className={`va-pop-in flex items-center ${compactLandscape ? 'gap-2.5' : 'gap-3.5'}`}
          >
            <div
              className={`shrink-0 overflow-hidden border-[3px] border-[#09120c] ${
                compactLandscape ? 'h-[62px] w-[62px] rounded-xl' : 'h-[86px] w-[86px] rounded-2xl'
              }`}
              style={{
                background: `radial-gradient(circle at 38% 28%, ${activeFighterDef.color}66 0%, #1c3124 62%, #0b1610 100%)`,
                boxShadow: `0 0 0 2px #d4a44a, 0 5px 0 #09120c, inset 0 1px 0 rgba(255,253,244,0.28)`,
              }}
            >
              <ArtImage
                src={activeFighterDef.portraitPath}
                alt={activeFighterText.name}
                aspectClassName={`h-full w-full ${!shownStatus.unlocked ? 'grayscale-[45%]' : ''}`}
                fallback={
                  <div
                    className="flex h-full w-full items-center justify-center text-2xl font-extrabold text-[#111c15]"
                    style={{ backgroundColor: activeFighterDef.color }}
                  >
                    {activeFighterText.name.slice(0, 2)}
                  </div>
                }
              />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <h2
                  className={`truncate font-black text-[var(--ink-primary)] ${
                    compactLandscape ? 'text-[14.5px] leading-tight' : 'va-text-heading'
                  }`}
                >
                  {activeFighterText.name}
                </h2>
                {shownStatus.isChallenger && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-[5px] border border-[#181412] bg-[#2a1d0b] px-1.5 py-[1px] text-[9px] font-black text-[#f4c430]">
                    <ArenaIcon name={shownStatus.unlocked ? 'star' : 'lock'} size={9} />
                    <span>
                      {shownStatus.unlocked
                        ? messages.loreExpansion.challengers.challengerBadge
                        : messages.loreExpansion.challengers.lockedBadge}
                    </span>
                  </span>
                )}
              </div>
              <p
                className={`truncate font-semibold text-[var(--ink-muted)] ${
                  compactLandscape ? 'text-[11px] leading-tight' : 'va-text-sm'
                }`}
              >
                {activeFighterText.title}
              </p>

              <div className={compactLandscape ? 'mt-1 space-y-0.5' : 'mt-1.5 space-y-1.5'}>
                <div
                  className={`flex items-center gap-2 font-semibold text-[var(--ink-muted)] ${
                    compactLandscape ? 'text-[10.5px] leading-tight' : 'va-text-sm'
                  }`}
                >
                  <span className="w-11 shrink-0">{messages.lobby.weightStat}</span>
                  <div
                    className={`relative flex-1 overflow-hidden rounded-[4px] border-2 border-[#181412] bg-[var(--surface-input)] ${
                      compactLandscape ? 'h-2' : 'h-2.5'
                    }`}
                  >
                    <div
                      className="h-full bg-[#e68a2e] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${weightPct}%` }}
                    >
                      <div className="h-[2.5px] w-full bg-[#ffd28a]/85" />
                    </div>
                  </div>
                </div>

                <div
                  className={`flex items-center gap-2 font-semibold text-[var(--ink-muted)] ${
                    compactLandscape ? 'text-[10.5px] leading-tight' : 'va-text-sm'
                  }`}
                >
                  <span className="w-11 shrink-0">{messages.lobby.speedStat}</span>
                  <div
                    className={`relative flex-1 overflow-hidden rounded-[4px] border-2 border-[#181412] bg-[var(--surface-input)] ${
                      compactLandscape ? 'h-2' : 'h-2.5'
                    }`}
                  >
                    <div
                      className="h-full bg-[#38c7a3] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${speedPct}%` }}
                    >
                      <div className="h-[2.5px] w-full bg-[#a7f3e0]/85" />
                    </div>
                  </div>
                </div>

                <div
                  className={`flex items-center justify-between gap-2 font-semibold text-[var(--ink-muted)] ${
                    compactLandscape ? 'text-[10.5px] leading-tight' : 'va-text-sm'
                  }`}
                >
                  <span>{messages.lobby.jumpsStat}</span>
                  <span className="flex items-center gap-1 font-extrabold tabular-nums text-[#f4c430]">
                    {Array.from({ length: totalJumps }, (_, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className={`inline-block overflow-hidden rounded-[3px] border-[1.5px] border-[#181412] bg-[#f4c430] ${
                          compactLandscape ? 'h-2 w-3.5' : 'h-2.5 w-4'
                        }`}
                      >
                        <span className="block h-[2px] w-full bg-[#fff7c2]/85" />
                      </span>
                    ))}
                    <span className="ml-1">×{totalJumps}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div
            className={`border-t border-[var(--border-hairline)] ${
              compactLandscape ? 'space-y-0.5 pt-1' : 'space-y-1 pt-2'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 ${
                compactLandscape ? 'text-[11px] leading-tight' : 'va-text-sm gap-2'
              }`}
            >
              <ArenaIcon name="spark" size={13} className="shrink-0 text-[#f4c430]" />
              <span className="shrink-0 font-semibold text-[var(--ink-muted)]">
                {messages.startScreen.ultimateShortLabel}
              </span>
              <span className="truncate font-extrabold text-[#f4c430]">
                {activeFighterText.ultimateName}
              </span>
            </div>
            <div
              className={`flex items-center gap-1.5 ${
                compactLandscape ? 'text-[11px] leading-tight' : 'va-text-sm gap-2'
              }`}
            >
              <ArenaIcon name="bolt" size={13} className="shrink-0 text-[var(--tone-info)]" />
              <span className="shrink-0 font-semibold text-[var(--ink-muted)]">
                {messages.startScreen.specialShortLabel}
              </span>
              <span className="truncate font-bold text-[var(--ink-primary)]">
                {activeFighterText.specialName}
              </span>
            </div>
            {shownStatus.isChallenger && !shownStatus.unlocked && shownStatus.unlockSummary && (
              <div
                data-testid="start-fighter-unlock-hint"
                className="mt-1 rounded-lg border border-[#d4a44a]/45 bg-[#20190a] px-2.5 py-1.5 text-[10.5px] font-semibold text-[#f5e7b8]"
              >
                <div className="flex items-center justify-between gap-1 text-[#f4c430]">
                  <span>{messages.loreExpansion.challengers.unlockHeading}</span>
                  {shownStatus.sketchBrawlRequired !== null && (
                    <span className="tabular-nums text-[#7dd3fc]">
                      {messages.loreExpansion.challengers.sketchBrawlProgress(
                        shownStatus.sketchBrawlMatches,
                        shownStatus.sketchBrawlRequired,
                      )}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 leading-snug">{shownStatus.unlockSummary}</p>
              </div>
            )}
          </div>

          <ChallengerRosterGrid
            activeFighterId={activeFighterId}
            shownFighterId={shownFighterId}
            unlockProgress={unlockProgress}
            {...(campaignProgress?.epochState ? { epochState: campaignProgress.epochState } : {})}
            compactLandscape={compactLandscape}
            onSelectUnlocked={(fighterId) => {
              setLockedPreviewId(null);
              onSelectFighter(fighterId);
            }}
            onPreviewLocked={setLockedPreviewId}
          />
        </div>
      </div>
    </section>
  );
}
