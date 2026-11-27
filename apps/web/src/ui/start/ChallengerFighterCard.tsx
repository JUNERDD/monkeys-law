import {
  DEFAULT_FIGHTER_ID,
  FIGHTER_BY_ID,
  FIGHTER_CATALOG,
  PLAYER_NAME_MAX_LEN,
} from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';

export interface ChallengerFighterCardProps {
  readonly playerName: string;
  readonly onChangePlayerName: (name: string) => void;
  readonly onRandomizePlayerName: () => void;
  readonly selectedFighterId: FighterId;
  readonly onSelectFighter: (fighterId: FighterId) => void;
}

export function ChallengerFighterCard({
  playerName,
  onChangePlayerName,
  onRandomizePlayerName,
  selectedFighterId,
  onSelectFighter,
}: ChallengerFighterCardProps): JSX.Element {
  const { messages } = useI18n();
  const activeFighterId: FighterId = FIGHTER_BY_ID[selectedFighterId]
    ? selectedFighterId
    : DEFAULT_FIGHTER_ID;
  const activeFighterDef = FIGHTER_BY_ID[activeFighterId];
  const activeFighterText = messages.fighters[activeFighterId];
  const { weightPct, speedPct, totalJumps } = computeFighterStatBars(activeFighterDef);

  return (
    <section
      aria-label={messages.startScreen.fighterCardAria}
      className="pointer-events-auto mt-1 flex w-full flex-col justify-end lg:mt-0 lg:w-[348px] lg:shrink-0 xl:w-[372px]"
    >
      <div className="va-challenger-card va-pop-in overflow-hidden rounded-2xl border-[2.5px] border-[#09120c]">
        <div
          aria-hidden="true"
          className="h-2 w-full border-b-2 border-[#09120c] transition-[background-color] duration-200"
          style={{ backgroundColor: activeFighterDef.color }}
        />

        <div className="space-y-2.5 p-3.5">
          <div className="flex items-center gap-2 rounded-xl border-2 border-[#09120c] bg-[var(--surface-input)] px-3 py-1 focus-within:border-[var(--accent-bright)]">
            <ArenaIcon name="edit" size={15} className="shrink-0 text-[var(--ink-muted)]" />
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
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-muted)] transition-[color,border-color,transform] duration-150 hover:border-[var(--accent-bright)] hover:text-[var(--ink-primary)] active:scale-95"
            >
              <ArenaIcon name="shuffle" size={14} />
            </button>
          </div>

          <div key={activeFighterId} className="va-pop-in flex items-center gap-3.5">
            <div
              className="h-[86px] w-[86px] shrink-0 overflow-hidden rounded-2xl border-[3px] border-[#09120c]"
              style={{
                background: `radial-gradient(circle at 38% 28%, ${activeFighterDef.color}66 0%, #1c3124 62%, #0b1610 100%)`,
                boxShadow: `0 0 0 2px #d4a44a, 0 5px 0 #09120c, inset 0 1px 0 rgba(255,253,244,0.28)`,
              }}
            >
              <ArtImage
                src={activeFighterDef.portraitPath}
                alt={activeFighterText.name}
                aspectClassName="h-full w-full"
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
              <h2 className="va-text-heading truncate text-[var(--ink-primary)]">
                {activeFighterText.name}
              </h2>
              <p className="va-text-sm truncate font-semibold text-[var(--ink-muted)]">
                {activeFighterText.title}
              </p>

              <div className="mt-1.5 space-y-1">
                <div className="va-text-sm flex items-center gap-2 font-semibold text-[var(--ink-muted)]">
                  <span className="w-11 shrink-0">{messages.lobby.weightStat}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#09120c] bg-[var(--surface-input)]">
                    <div
                      className="h-full rounded-full transition-[width,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{
                        width: `${weightPct}%`,
                        backgroundColor: activeFighterDef.color,
                      }}
                    />
                  </div>
                </div>

                <div className="va-text-sm flex items-center gap-2 font-semibold text-[var(--ink-muted)]">
                  <span className="w-11 shrink-0">{messages.lobby.speedStat}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full border border-[#09120c] bg-[var(--surface-input)]">
                    <div
                      className="h-full rounded-full bg-[var(--tone-info)] transition-[width] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]"
                      style={{ width: `${speedPct}%` }}
                    />
                  </div>
                </div>

                <div className="va-text-sm flex items-center justify-between gap-2 font-semibold text-[var(--ink-muted)]">
                  <span>{messages.lobby.jumpsStat}</span>
                  <span className="flex items-center gap-1 font-extrabold tabular-nums text-[#f4c430]">
                    {Array.from({ length: totalJumps }, (_, idx) => (
                      <span
                        key={idx}
                        aria-hidden="true"
                        className="inline-block h-2 w-3.5 rounded-xs border border-[#09120c] bg-[#f4c430]"
                      />
                    ))}
                    <span className="ml-1">×{totalJumps}</span>
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-1 border-t border-[var(--border-hairline)] pt-2">
            <div className="va-text-sm flex items-center gap-2">
              <ArenaIcon name="spark" size={14} className="shrink-0 text-[#f4c430]" />
              <span className="shrink-0 font-semibold text-[var(--ink-muted)]">
                {messages.startScreen.ultimateShortLabel}
              </span>
              <span className="truncate font-extrabold text-[#f4c430]">
                {activeFighterText.ultimateName}
              </span>
            </div>
            <div className="va-text-sm flex items-center gap-2">
              <ArenaIcon name="bolt" size={14} className="shrink-0 text-[var(--tone-info)]" />
              <span className="shrink-0 font-semibold text-[var(--ink-muted)]">
                {messages.startScreen.specialShortLabel}
              </span>
              <span className="truncate font-bold text-[var(--ink-primary)]">
                {activeFighterText.specialName}
              </span>
            </div>
          </div>

          <div className="border-t border-[var(--border-hairline)] pt-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <span className="va-text-sm font-bold text-[var(--ink-muted)]">
                {messages.startScreen.fighterSelectHeading}
              </span>
              <span className="va-text-sm font-bold tabular-nums text-[var(--ink-primary)]">
                {FIGHTER_CATALOG.findIndex((f) => f.id === activeFighterId) + 1}/
                {FIGHTER_CATALOG.length}
              </span>
            </div>

            <div
              role="radiogroup"
              aria-label={messages.lobby.fighterRosterAria}
              className="grid grid-cols-6 gap-2 px-1 py-1"
            >
              {FIGHTER_CATALOG.map((fighter) => {
                const selected = fighter.id === activeFighterId;
                const fText = messages.fighters[fighter.id];
                return (
                  <button
                    key={fighter.id}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    aria-label={fText.name}
                    title={`${fText.name} · ${fText.title}`}
                    onClick={(ev) => {
                      onSelectFighter(fighter.id);
                      ev.currentTarget.blur();
                    }}
                    style={
                      selected
                        ? {
                            background: `radial-gradient(circle at 40% 30%, ${fighter.color}66 0%, #1a2e22 65%, #0c1710 100%)`,
                            boxShadow: `0 0 0 2px #f5f7f0, 0 0 0 4px ${fighter.color}, 0 4px 0 #09120c`,
                          }
                        : {
                            background: `radial-gradient(circle at 40% 30%, ${fighter.color}38 0%, #15251c 68%, #0b150f 100%)`,
                          }
                    }
                    className={`group relative aspect-square cursor-pointer overflow-hidden rounded-xl border-2 border-[#09120c] transition-[transform,opacity,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430] ${
                      selected
                        ? '-translate-y-1 opacity-100'
                        : 'opacity-80 shadow-[0_2px_0_#09120c] hover:-translate-y-0.5 hover:opacity-100'
                    }`}
                  >
                    <ArtImage
                      src={fighter.portraitPath}
                      alt={fText.name}
                      aspectClassName="h-full w-full"
                      fallback={
                        <div
                          className="flex h-full w-full items-center justify-center text-sm font-extrabold text-[#111c15]"
                          style={{ backgroundColor: fighter.color }}
                        >
                          {fText.name.slice(0, 1)}
                        </div>
                      }
                    />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
