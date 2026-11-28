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
import { EdictCardFront } from './cards/EdictCardFace.js';
import { ArenaIcon } from './icons.js';
import { useDeviceCapabilities } from './mobile/useDeviceCapabilities.js';
import { ArtImage } from './primitives.js';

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
  const { isShortLandscape } = useDeviceCapabilities();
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
    <div
      data-testid="card-reveal-overlay"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(16px, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(16px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(16px, env(safe-area-inset-right, 0px))',
      }}
      className="va-scrollbar fixed inset-0 z-40 flex flex-col items-center overflow-y-auto bg-[var(--surface-scrim-matte)]"
    >
      <div
        data-testid="card-reveal-content"
        className="my-auto flex w-full flex-col items-center py-4 sm:py-6"
      >
        {/* Ornamental Forged Brass Header Banner */}
        <div
          className={`flex flex-col items-center text-center ${isShortLandscape ? 'mb-3' : 'mb-6'}`}
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="hidden h-[2px] w-12 bg-gradient-to-r from-transparent via-[#d4a44a] to-[#f4c430] sm:block"
            />
            <span className="va-stamped-tag inline-flex items-center gap-1.5 rounded-[7px] px-3 py-1 text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#fde68a]">
              <ArenaIcon name="paw" size={13} className="shrink-0 text-[#f4c430]" />
              <span>{messages.cardReveal.roundUpdate(round)}</span>
            </span>
            <span
              aria-hidden="true"
              className="hidden h-[2px] w-12 bg-gradient-to-l from-transparent via-[#d4a44a] to-[#f4c430] sm:block"
            />
          </div>
          <h2
            className="va-cel-ink-text mt-2 text-2xl font-black tracking-tight sm:text-3xl"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {messages.cardReveal.heading}
          </h2>
        </div>

        {/* Up to 2 tactile 3D flipping forged arcane edict tablets */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6">
          {cards.slice(0, 2).map((slot, idx) => {
            const localizedRule = localizeRuleCard(slot.rule, locale);
            const isFlipped = flippedCount > idx;
            const legendary = isLegendaryRevealFairness(localizedRule.fairnessMode);

            return (
              <div
                key={slot.rule.id}
                className={`va-card-perspective aspect-[4/5] ${
                  isShortLandscape ? 'w-60 sm:w-68' : 'w-72 sm:w-80'
                }`}
              >
                <div
                  className={`va-card-inner relative h-full w-full ${isFlipped ? 'va-card-flipped' : ''}`}
                >
                  {/* Card Back */}
                  <div
                    className={`va-card-face absolute inset-0 overflow-hidden rounded-[22px] border-[3px] border-[#181412] bg-[#130f0b] shadow-[0_6px_0_#0d0a08,0_18px_36px_rgba(4,8,6,0.72)] ${
                      legendary
                        ? 'ring-2 ring-inset ring-[#f4c430]/80'
                        : 'ring-1 ring-inset ring-[#d4a44a]/50'
                    }`}
                  >
                    <ArtImage
                      src={
                        legendary ? '/art/card-back-legendary.webp' : '/art/card-back-sigil.webp'
                      }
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
                              ? 'bg-gradient-to-b from-[#2f220d] via-[#17120c] to-[#100b08]'
                              : 'bg-gradient-to-b from-[#1f2e22] via-[#131a15] to-[#0c110d]'
                          }`}
                        >
                          <div
                            className={`flex h-24 w-24 items-center justify-center rounded-full border-[2.5px] border-[#181412] shadow-[0_4px_0_#0d0a08] ${
                              legendary
                                ? 'bg-gradient-to-b from-[#4f3912] to-[#261b08] text-[#f4c430] ring-2 ring-[#f4c430]/75'
                                : 'bg-gradient-to-b from-[#213b2a] to-[#132219] text-[#5ee08d] ring-1 ring-[#d4a44a]/55'
                            }`}
                          >
                            <ArenaIcon name={legendary ? 'spark' : 'paw'} size={42} />
                          </div>
                        </div>
                      }
                    />

                    <div className="absolute inset-x-0 bottom-0 border-t-[2.5px] border-[#181412] bg-gradient-to-b from-[#251d15]/96 to-[#130f0b]/98 px-4 py-3 text-center shadow-[inset_0_1.5px_0_rgba(254,240,138,0.22)]">
                      <p className="va-text-sm tabular-nums font-extrabold tracking-wide text-[#fde68a]">
                        {messages.cardReveal.unsealingSlot(slot.slotIndex + 1)}
                      </p>
                    </div>
                  </div>

                  <EdictCardFront
                    slot={slot}
                    legendary={legendary}
                    originLabel={formatRuleOrigin(localizedRule.origin, locale)}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Charred broken-seal edict strip when older slots were evicted */}
        {evictedRules.length > 0 && (
          <div
            className={`flex flex-wrap items-center justify-center gap-3 ${isShortLandscape ? 'mt-3' : 'mt-6'}`}
          >
            {evictedRules.map((ev) => (
              <div
                key={`${ev.ruleId}-${ev.slotIndex}`}
                className="va-shred-evict va-edict-shred-strip flex items-center gap-2 rounded-xl px-4 py-2"
              >
                <ArenaIcon name="shred" size={16} className="shrink-0 text-[#ff8b70]" />
                <span className="va-text-sm tabular-nums font-extrabold text-[#ff9c82]">
                  {messages.cardReveal.slotShredded(ev.slotIndex + 1)}
                </span>
                <span className="va-text-sm text-[#c9b998]" aria-hidden="true">
                  ·
                </span>
                <span className="va-text-sm font-bold text-[#d5c3a8] line-through">
                  {localizeEvictedRule(ev, locale).title}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
