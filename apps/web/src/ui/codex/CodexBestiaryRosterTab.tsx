import { ENEMY_ARCHETYPE_CATALOG, FIGHTER_CATALOG } from '@monkeys-law/shared';
import type { ConservedEpochState, SideQuestId } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';
import {
  buildChallengerUnlockProgress,
  getFighterRosterStatus,
} from '../shared/fighterUnlockHelpers.js';

export interface CodexBestiaryRosterTabProps {
  readonly completedSideQuests: readonly SideQuestId[];
  readonly epochState?: ConservedEpochState;
  readonly sketchBrawlMatches?: number;
}

export function CodexBestiaryRosterTab({
  completedSideQuests,
  epochState,
  sketchBrawlMatches,
}: CodexBestiaryRosterTabProps): JSX.Element {
  const { locale, messages } = useI18n();
  const unlockProgress = buildChallengerUnlockProgress(
    { completedChapters: [], completedSideQuests, discoveredSecrets: [] },
    epochState,
    sketchBrawlMatches,
  );
  const codexText = messages.loreExpansion.codexLore;

  return (
    <div data-testid="codex-bestiary-tab" className="mt-4 space-y-5">
      <section>
        <h3 className="va-text-body font-black text-[var(--ink-primary)]">
          {codexText.fightersSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {FIGHTER_CATALOG.map((fighter) => {
            const fText = messages.fighters[fighter.id];
            const status = getFighterRosterStatus(fighter.id, locale, unlockProgress, epochState);
            return (
              <article
                key={fighter.id}
                className="flex items-start gap-2.5 rounded-xl border-2 border-[#181412] bg-[#141d17] p-2.5 shadow-[0_3px_0_#12100e]"
              >
                <div
                  className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border-2 border-[#181412]"
                  style={{
                    background: `radial-gradient(circle at 45% 30%, ${fighter.color}55 0%, #15211a 70%, #0b120e 100%)`,
                  }}
                >
                  <ArtImage
                    src={fighter.portraitPath}
                    alt={fText.name}
                    aspectClassName="h-full w-full"
                    fallback={
                      <span className="text-xs font-black text-[#fffdf5]">
                        {fText.name.slice(0, 2)}
                      </span>
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="va-text-sm truncate font-black text-[var(--ink-primary)]">
                      {fText.name}
                    </span>
                    <span
                      className={`inline-flex items-center gap-0.5 rounded border border-[#181412] px-1.5 py-[1px] text-[9.5px] font-black ${
                        status.unlocked
                          ? 'bg-[#123322] text-[#5ee08d]'
                          : 'bg-[#2a1d0b] text-[#f4c430]'
                      }`}
                    >
                      <ArenaIcon name={status.unlocked ? 'check' : 'lock'} size={9} />
                      <span>
                        {status.isChallenger
                          ? status.unlocked
                            ? messages.loreExpansion.challengers.unlockedBadge
                            : messages.loreExpansion.challengers.lockedBadge
                          : messages.loreExpansion.challengers.coreBadge}
                      </span>
                    </span>
                  </div>
                  <div className="text-[10.5px] font-bold text-[#f4d474]">
                    {status.resonanceTitle} · {status.passiveName}
                  </div>
                  <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--ink-muted)]">
                    {status.unlockSummary ?? status.creed}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section className="border-t-2 border-[#181412] pt-4">
        <h3 className="va-text-body font-black text-[var(--ink-primary)]">
          {codexText.enemiesSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {ENEMY_ARCHETYPE_CATALOG.map((enemy) => {
            const name = pickBilingualText(enemy.name, enemy.nameZh, locale);
            const tierLabel = codexText.visualTierLabels[enemy.visualRig.tier];
            return (
              <article
                key={enemy.id}
                className="flex items-center gap-2.5 rounded-xl border-2 border-[#181412] bg-[#17151a] p-2 shadow-[0_2.5px_0_#12100e]"
              >
                <div
                  className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-[#181412]"
                  style={{
                    background: `radial-gradient(circle at 45% 30%, ${enemy.primaryColor}55 0%, #191622 70%, #0d0b12 100%)`,
                  }}
                >
                  <ArtImage
                    src={enemy.portraitPath}
                    alt={name}
                    aspectClassName="h-full w-full"
                    fallback={
                      <span className="text-xs font-black text-[#fffdf5]">{name.slice(0, 2)}</span>
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="truncate text-[12px] font-black text-[#fffdf5]">{name}</span>
                    {enemy.defaultRole === 'boss' && (
                      <span className="shrink-0 rounded bg-[#3b1520] px-1.5 py-0.5 text-[9.5px] font-black text-[#fda4af]">
                        {messages.pve.bossLabel} · P{enemy.bossPhases ?? 1}
                      </span>
                    )}
                  </div>
                  <div className="mt-0.5 text-[10px] font-bold text-[#c4b5fd]">{tierLabel}</div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
