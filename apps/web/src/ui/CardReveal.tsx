import type { ActiveRuleSlot, RuleEvictedMessage } from '@monkeys-law/shared';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_LOCALE,
  getMessages,
  localizeEvictedRule,
  localizeRuleCard,
  useI18n,
} from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import { ArenaIcon, CategoryGlyph } from './icons.js';
import { ArtImage, CATEGORY_META, formatFairnessLabel, getCategoryLabel } from './primitives.js';

export interface CardRevealProps {
  readonly round: number;
  readonly cards: readonly ActiveRuleSlot[];
  readonly evictedRules: readonly RuleEvictedMessage[];
  readonly onCardFlipSfx?: (legendary: boolean) => void;
  readonly onEvictShredSfx?: () => void;
}

export function buildCardRevealSignature(cards: readonly ActiveRuleSlot[]): string {
  return cards
    .slice(0, 2)
    .map((slot) => `${slot.rule.id}:${slot.rule.fairnessMode}`)
    .join('|');
}

export function isLegendaryRevealFairness(mode: ActiveRuleSlot['rule']['fairnessMode']): boolean {
  return mode === 'karma_reversal' || mode === 'monkey_paw_twist';
}

export function formatRuleOrigin(
  origin: ActiveRuleSlot['rule']['origin'],
  locale: Locale = DEFAULT_LOCALE,
): string {
  const labels = getMessages(locale).ruleOrigin;
  switch (origin) {
    case 'compiled':
      return labels.compiled;
    case 'healed':
      return labels.healed;
    case 'fallback':
      return labels.fallback;
    case 'deck':
      return labels.deck;
    default:
      return labels.default;
  }
}

export function CardReveal({
  round,
  cards,
  evictedRules,
  onCardFlipSfx,
  onEvictShredSfx,
}: CardRevealProps) {
  const { locale, messages } = useI18n();
  const [flippedState, setFlippedState] = useState<{ round: number; count: number }>({
    round,
    count: 0,
  });
  const flippedCount = flippedState.round === round ? flippedState.count : 0;

  const onCardFlipSfxRef = useRef(onCardFlipSfx);
  const onEvictShredSfxRef = useRef(onEvictShredSfx);
  useEffect(() => {
    onCardFlipSfxRef.current = onCardFlipSfx;
    onEvictShredSfxRef.current = onEvictShredSfx;
  });

  const cardsSignature = buildCardRevealSignature(cards);
  const evictedSignature = evictedRules.map((e) => `${e.ruleId}:${e.slotIndex}`).join('|');

  useEffect(() => {
    if (!cardsSignature) {
      return;
    }
    const entries = cardsSignature.split('|').map((entry) => {
      const mode = entry.split(':')[1] as ActiveRuleSlot['rule']['fairnessMode'] | undefined;
      return mode ?? 'symmetric';
    });

    const timers: ReturnType<typeof setTimeout>[] = [];
    entries.forEach((mode, idx) => {
      const delayMs = 350 + idx * 1850;
      timers.push(
        setTimeout(() => {
          setFlippedState((prev) => ({
            round,
            count: prev.round === round ? Math.max(prev.count, idx + 1) : idx + 1,
          }));
          onCardFlipSfxRef.current?.(isLegendaryRevealFairness(mode));
        }, delayMs),
      );
    });

    return () => {
      timers.forEach((t) => clearTimeout(t));
    };
  }, [round, cardsSignature]);

  useEffect(() => {
    if (!evictedSignature) {
      return;
    }
    const timer = setTimeout(() => {
      onEvictShredSfxRef.current?.();
    }, 550);
    return () => {
      clearTimeout(timer);
    };
  }, [round, evictedSignature]);

  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center overflow-y-auto bg-[var(--surface-scrim)] p-4 pt-16">
      <div className="mb-6 text-center">
        <h2 className="va-text-heading text-[var(--ink-primary)]">{messages.cardReveal.heading}</h2>
        <p className="va-text-sm mt-1 text-[var(--ink-muted)]">
          {messages.cardReveal.roundUpdate(round)}
        </p>
      </div>

      {/* Up to 2 tactile 3D flipping rule cards */}
      <div className="flex flex-wrap items-center justify-center gap-6">
        {cards.slice(0, 2).map((slot, idx) => {
          const localizedRule = localizeRuleCard(slot.rule, locale);
          const isFlipped = flippedCount > idx;
          const legendary = isLegendaryRevealFairness(localizedRule.fairnessMode);
          const categoryMeta = CATEGORY_META[localizedRule.category];

          return (
            <div key={slot.rule.id} className="va-card-perspective aspect-[4/5] w-72 sm:w-80">
              <div
                className={`va-card-inner relative h-full w-full ${isFlipped ? 'va-card-flipped' : ''}`}
              >
                {/* Card Back */}
                <div
                  className={`va-card-face absolute inset-0 overflow-hidden rounded-[22px] border-2 bg-[var(--bg-stage)] shadow-[var(--shadow-card-tactile)] ${
                    legendary ? 'border-[#f4c430]' : 'border-[var(--border-strong)]'
                  }`}
                >
                  <ArtImage
                    src={legendary ? '/art/card-back-legendary.jpg' : '/art/card-back-sigil.jpg'}
                    alt={
                      legendary
                        ? messages.cardReveal.legendaryBackAlt
                        : messages.cardReveal.standardBackAlt
                    }
                    aspectClassName="h-full w-full"
                    fallback={
                      <div
                        className={`flex h-full w-full flex-col items-center justify-center p-6 ${
                          legendary
                            ? 'bg-gradient-to-b from-[#2b2413] via-[#101d15] to-[#1f130e]'
                            : 'bg-gradient-to-b from-[#1b3b28] via-[#101d15] to-[#09120c]'
                        }`}
                      >
                        <div
                          className={`flex h-24 w-24 items-center justify-center rounded-full border-2 ${
                            legendary
                              ? 'border-[#f4c430]/80 bg-[#f4c430]/12 text-[#f4c430]'
                              : 'border-[#5ee08d]/60 bg-[#5ee08d]/12 text-[#5ee08d]'
                          }`}
                        >
                          <ArenaIcon name={legendary ? 'spark' : 'paw'} size={42} />
                        </div>
                      </div>
                    }
                  />

                  <div className="absolute inset-x-0 bottom-0 border-t border-[var(--border-hairline)] bg-[#101d15]/96 px-4 py-3 text-center">
                    <p className="va-text-sm tabular-nums font-bold text-[var(--ink-primary)]">
                      {messages.cardReveal.unsealingSlot(slot.slotIndex + 1)}
                    </p>
                  </div>
                </div>

                {/* Card Front: Porcelain Print Stock with Engraved Hairline & Wax-Seal Badge */}
                <div
                  className={`va-card-face va-card-front absolute inset-0 flex flex-col overflow-hidden rounded-[22px] border-[2.5px] bg-[var(--card-surface)] text-[var(--card-ink)] shadow-[var(--shadow-card-tactile)] ${
                    legendary ? 'border-[#181412] ring-2 ring-[#f4c430]' : 'border-[#181412]'
                  }`}
                >
                  {legendary && (
                    <div
                      aria-hidden="true"
                      className="va-foil-sheen pointer-events-none absolute inset-0 z-10"
                    />
                  )}

                  {/* Full-width solid chromatic category top band */}
                  <div
                    className="flex items-center justify-between gap-2 border-b-2 border-[#181412] px-4 py-2.5 text-white"
                    style={{ backgroundColor: categoryMeta.bandHex }}
                  >
                    <span className="va-text-sm inline-flex items-center gap-1.5 font-extrabold">
                      <CategoryGlyph category={localizedRule.category} size={15} />
                      <span>{getCategoryLabel(localizedRule.category, locale)}</span>
                    </span>
                    <span className="inline-flex items-center rounded-full border-[1.5px] border-[#181412] bg-[#181412]/35 px-2 py-0.5 text-[11px] tabular-nums font-extrabold text-[#fef08a]">
                      {messages.topRuleBar.slotLabel(slot.slotIndex + 1)}
                    </span>
                  </div>

                  {/* Engraved Inner Porcelain Frame */}
                  <div className="flex flex-1 flex-col p-3">
                    <div className="flex flex-1 flex-col justify-between rounded-[14px] border border-[#181412]/20 px-4 py-3.5">
                      <div className="flex flex-col items-center text-center">
                        <div
                          className="flex h-16 w-16 items-center justify-center rounded-2xl border-[2.5px] border-[#181412] text-white shadow-[0_3px_0_#12100e]"
                          style={{ backgroundColor: categoryMeta.bandHex }}
                        >
                          <CategoryGlyph category={localizedRule.category} size={32} />
                        </div>
                        <h3 className="va-text-heading mt-3 text-[var(--card-ink)]">
                          {localizedRule.title}
                        </h3>
                        <p
                          className={`va-text-sm mt-1 font-bold ${
                            legendary ? 'text-[var(--accent-on-card)]' : 'text-[var(--card-muted)]'
                          }`}
                        >
                          {formatFairnessLabel(localizedRule.fairnessMode, locale)}
                        </p>
                      </div>

                      <div className="my-2.5 border-t border-[var(--card-hairline)] pt-2.5">
                        <p className="va-text-body line-clamp-4 text-center text-[var(--card-ink)]">
                          &ldquo;{localizedRule.monkeyPawNote}&rdquo;
                        </p>
                      </div>

                      <div className="va-text-sm flex items-center justify-between gap-2 border-t border-[var(--card-hairline)] pt-2 text-[var(--card-muted)]">
                        <span className="truncate font-semibold">
                          {localizedRule.authorName
                            ? messages.topRuleBar.wishedBy(localizedRule.authorName)
                            : messages.cardReveal.arenaReferee}
                        </span>
                        <span className="shrink-0 font-semibold">
                          {formatRuleOrigin(localizedRule.origin, locale)}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Shredded porcelain rule strip when older slots were evicted */}
      {evictedRules.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {evictedRules.map((ev) => (
            <div
              key={`${ev.ruleId}-${ev.slotIndex}`}
              className="va-shred-evict flex items-center gap-2 rounded-lg border-2 border-dashed border-[var(--card-border)] bg-[var(--card-surface)] px-4 py-2 text-[var(--card-ink)] shadow-[var(--shadow-panel)]"
            >
              <ArenaIcon name="shred" size={16} className="shrink-0 text-[var(--accent-on-card)]" />
              <span className="va-text-sm tabular-nums font-bold text-[var(--accent-on-card)]">
                {messages.cardReveal.slotShredded(ev.slotIndex + 1)}
              </span>
              <span className="va-text-sm text-[var(--card-muted)]" aria-hidden="true">
                ·
              </span>
              <span className="va-text-sm font-bold text-[var(--card-muted)] line-through">
                {localizeEvictedRule(ev, locale).title}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
