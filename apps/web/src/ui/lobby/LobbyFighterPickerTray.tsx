import { FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { FighterId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { computeFighterStatBars } from '../shared/fighterStats.js';
import { useModalEscape } from '../shared/modalStack.js';

export interface LobbyFighterPickerTrayProps {
  readonly activeFighterId: FighterId;
  readonly onSelectFighter: (fighterId: FighterId) => void;
  readonly onClose: () => void;
}

export function LobbyFighterPickerTray({
  activeFighterId,
  onSelectFighter,
  onClose,
}: LobbyFighterPickerTrayProps): JSX.Element {
  const { messages } = useI18n();
  const activeFighterText = messages.fighters[activeFighterId];

  useModalEscape(true, 'modal', onClose);

  return (
    <>
      <div aria-hidden="true" onClick={onClose} className="fixed inset-0 z-35 bg-[#09120c]/50" />
      <section
        aria-label={messages.lobby.fighterRosterAria}
        className="va-medieval-panel va-pop-in va-scrollbar pointer-events-auto fixed inset-x-3 bottom-[74px] z-40 mx-auto max-h-[calc(100dvh-140px)] max-w-4xl overflow-y-auto rounded-2xl border border-[#d4a44a]/60 bg-[var(--surface-panel)] p-4 shadow-[var(--shadow-modal)] ring-1 ring-[var(--border-ink)]"
      >
        <div className="flex items-center justify-between gap-3">
          <div>
            <h3 className="va-text-heading text-[var(--ink-primary)]">
              {messages.lobby.chooseFighter}
            </h3>
            <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
              {activeFighterText.name} · {activeFighterText.title} — {activeFighterText.specialDesc}
            </p>
          </div>
          <button
            type="button"
            aria-label={messages.common.close}
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={16} />
          </button>
        </div>

        <div
          role="radiogroup"
          aria-label={messages.lobby.fighterRosterAria}
          className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6"
        >
          {FIGHTER_CATALOG.map((fighter) => {
            const selected = fighter.id === activeFighterId;
            const fText = messages.fighters[fighter.id];
            const { weightPct, speedPct, totalJumps } = computeFighterStatBars(fighter);

            return (
              <button
                key={fighter.id}
                type="button"
                role="radio"
                aria-checked={selected}
                onClick={(ev) => {
                  onSelectFighter(fighter.id);
                  ev.currentTarget.blur();
                }}
                className={`group flex cursor-pointer flex-col overflow-hidden rounded-xl border-2 p-2 text-left transition-[transform,border-color,background-color,box-shadow] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                  selected
                    ? 'border-[#f4c430] bg-[var(--surface-elevated)] shadow-[0_4px_0_#09120c] ring-1 ring-[#f4c430]/75'
                    : 'border-[#09120c] bg-[var(--surface-input)]/95 hover:border-[#5ee08d]/65 hover:bg-[var(--surface-elevated)]'
                }`}
              >
                <div
                  className="w-full overflow-hidden rounded-lg border-2 border-[#09120c]"
                  style={{
                    background: `radial-gradient(circle at 50% 30%, ${fighter.color}62 0%, #192d22 62%, #0c1710 100%)`,
                    boxShadow: selected
                      ? `inset 0 1px 0 rgba(255,253,244,0.32), 0 0 12px ${fighter.color}44`
                      : 'inset 0 1px 0 rgba(255,253,244,0.16)',
                  }}
                >
                  <ArtImage
                    src={fighter.portraitPath}
                    alt={fText.name}
                    aspectClassName="w-full aspect-square"
                    fallback={
                      <div
                        className="flex h-full w-full items-center justify-center text-lg font-extrabold text-[#111c15]"
                        style={{ backgroundColor: fighter.color }}
                      >
                        {fText.name.slice(0, 2)}
                      </div>
                    }
                  />
                </div>
                <div className="mt-2 min-w-0">
                  <div className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                    {fText.name}
                  </div>
                  <div className="truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                    {fText.specialName}
                  </div>
                </div>

                <div className="mt-2 space-y-1 text-[10px] font-bold text-[var(--ink-muted)]">
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.weightStat}</span>
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--surface-panel)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${weightPct}%`,
                          backgroundColor: fighter.color,
                        }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.speedStat}</span>
                    <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[var(--surface-panel)]">
                      <div
                        className="h-full rounded-full bg-[var(--tone-info)]"
                        style={{ width: `${speedPct}%` }}
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-1.5">
                    <span>{messages.lobby.jumpsStat}</span>
                    <span className="tabular-nums text-[var(--tone-warning)]">×{totalJumps}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 border-t border-[var(--border-hairline)] pt-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-2.5">
            <div className="text-[11px] font-bold text-[var(--tone-info)]">
              {messages.lobby.specialStatLabel}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.specialName}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.specialDesc}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-2.5">
            <div className="text-[11px] font-bold text-[var(--tone-success)]">
              {messages.lobby.recoveryStatLabel}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.upSpecialName}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.title}
            </p>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] p-2.5">
            <div className="text-[11px] font-bold text-[var(--cat-chaos)]">
              {messages.lobby.downSpecialStatLabel}
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.downSpecialName}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
              {activeFighterText.downSpecialDesc}
            </p>
          </div>

          <div className="rounded-xl border border-[#f4c430]/55 bg-[#2a210c]/75 p-2.5">
            <div className="flex items-center gap-1 text-[11px] font-extrabold text-[#f4c430]">
              <ArenaIcon name="spark" size={12} className="shrink-0" />
              <span>{messages.lobby.ultimateStatLabel}</span>
            </div>
            <div className="va-text-sm mt-0.5 font-extrabold text-[var(--ink-primary)]">
              {activeFighterText.ultimateName}
            </div>
            <p className="mt-0.5 text-[11px] leading-snug text-[#f5e7b8]/90">
              {activeFighterText.ultimateDesc}
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
