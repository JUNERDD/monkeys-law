import type { ActiveRuleSlot, ModCategory } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { localizeRuleCard, useI18n } from '../../i18n/index.js';
import { ArenaIcon, CategoryGlyph } from '../icons.js';
import { CATEGORY_META, formatFairnessLabel, getCategoryLabel } from '../primitives.js';
import type { CategoryMeta } from '../primitives.js';

export interface EdictCategoryMedallionProps {
  readonly category: ModCategory;
  readonly meta: CategoryMeta;
  readonly legendary?: boolean;
  readonly size?: 'md' | 'lg';
}

/**
 * Embossed octagonal-ring forged brass & enamel wax-seal medallion for rule categories.
 */
export function EdictCategoryMedallion({
  category,
  meta,
  legendary = false,
  size = 'lg',
}: EdictCategoryMedallionProps): JSX.Element {
  const isLg = size === 'lg';
  const outerBox = isLg ? 'h-[78px] w-[78px]' : 'h-12 w-12';
  const innerBox = isLg ? 'h-[60px] w-[60px]' : 'h-9 w-9';
  const glyphSize = isLg ? 30 : 20;

  return (
    <div className={`relative flex shrink-0 items-center justify-center ${outerBox}`}>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -inset-2.5 rounded-full"
        style={{
          background: `radial-gradient(circle, ${meta.sealGlow} 0%, transparent 70%)`,
        }}
      />
      <div
        aria-hidden="true"
        className={`relative flex items-center justify-center rounded-full border-[2.5px] border-[#181412] shadow-[0_4px_0_#0d0a08,inset_0_1.5px_0_rgba(255,250,224,0.45)] ${outerBox} ${
          legendary
            ? 'bg-gradient-to-b from-[#fef08a] via-[#d4961d] to-[#6e460c]'
            : 'bg-gradient-to-b from-[#dfb561] via-[#99702f] to-[#4e3716]'
        }`}
      >
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[3px] rounded-full border border-[#181412]/55"
        />
        <div
          className={`relative flex items-center justify-center overflow-hidden rounded-full border-2 border-[#181412] shadow-[inset_0_2px_4px_rgba(0,0,0,0.55)] ${innerBox}`}
          style={{
            background: `radial-gradient(circle at 32% 28%, ${meta.enamelFrom} 0%, ${meta.enamelTo} 84%)`,
          }}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-2 top-0.5 h-3 rounded-full bg-gradient-to-b from-white/30 to-transparent"
          />
          <CategoryGlyph
            category={category}
            size={glyphSize}
            className="relative z-10 text-[#fffdf5] drop-shadow-[0_2px_0_#181412]"
          />
        </div>
      </div>
    </div>
  );
}

function EdictCornerStuds({ legendary }: { readonly legendary: boolean }): JSX.Element {
  const studTone = legendary
    ? 'bg-gradient-to-br from-[#fffbeb] via-[#f4c430] to-[#9a630d]'
    : 'bg-gradient-to-br from-[#fde68a] via-[#c69745] to-[#684b1d]';
  const corners = ['left-2 top-2', 'right-2 top-2', 'left-2 bottom-2', 'right-2 bottom-2'] as const;

  return (
    <>
      {corners.map((pos) => (
        <span
          key={pos}
          aria-hidden="true"
          className={`pointer-events-none absolute ${pos} z-10 h-1.5 w-1.5 rounded-full border border-[#181412] ${studTone}`}
        />
      ))}
    </>
  );
}

export interface EdictCardFrontProps {
  readonly slot: ActiveRuleSlot;
  readonly legendary: boolean;
  readonly originLabel: string;
}

/**
 * Forged Obsidian-Lacquer & Gilded-Brass Arcane Edict front face used by CardReveal.
 */
export function EdictCardFront({ slot, legendary, originLabel }: EdictCardFrontProps): JSX.Element {
  const { locale, messages } = useI18n();
  const localizedRule = localizeRuleCard(slot.rule, locale);
  const categoryMeta = CATEGORY_META[localizedRule.category];

  return (
    <div
      className={`va-card-face va-card-front absolute inset-0 flex flex-col overflow-hidden rounded-[22px] text-[var(--card-ink)] ${
        legendary ? 'va-edict-tablet-legendary' : 'va-edict-tablet'
      }`}
    >
      {legendary && (
        <div
          aria-hidden="true"
          className="va-foil-sheen pointer-events-none absolute inset-0 z-20"
        />
      )}

      {/* Sculpted Enamel Category Crest Banner */}
      <div
        className="relative flex items-center justify-between gap-2 border-b-[2.5px] border-[#181412] px-3.5 py-2.5 text-[#fffdf5] shadow-[inset_0_1.5px_0_rgba(255,250,224,0.34),0_2px_0_rgba(13,10,8,0.55)]"
        style={{
          background: `linear-gradient(180deg, ${categoryMeta.enamelFrom} 0%, ${categoryMeta.enamelTo} 100%)`,
        }}
      >
        <span className="va-text-sm inline-flex items-center gap-1.5 font-extrabold tracking-wide [text-shadow:0_1.5px_0_#181412]">
          <span
            aria-hidden="true"
            className="h-2 w-2 rotate-45 border border-[#181412] bg-[#fde68a]"
          />
          <CategoryGlyph category={localizedRule.category} size={15} className="shrink-0" />
          <span>{getCategoryLabel(localizedRule.category, locale)}</span>
        </span>
        <span className="va-stamped-tag inline-flex items-center rounded-[7px] px-2 py-0.5 text-[11px] tabular-nums font-extrabold text-[#fde68a]">
          {messages.topRuleBar.slotLabel(slot.slotIndex + 1)}
        </span>
      </div>

      {/* Inner Forged Brass Filigree Tablet Body */}
      <div className="flex flex-1 flex-col p-2.5">
        <div
          className={`relative flex flex-1 flex-col justify-between rounded-[15px] border-[1.5px] px-3.5 py-3 ${
            legendary
              ? 'border-[#f4c430]/60 bg-gradient-to-b from-[#2b1f0d]/70 via-[#1a130b]/60 to-[#120d08]/80'
              : 'border-[#d4a44a]/35 bg-gradient-to-b from-[#211912]/65 via-[#16110d]/55 to-[#100c09]/75'
          }`}
        >
          <EdictCornerStuds legendary={legendary} />

          {/* Wax-Seal Medallion + Title + Fairness Crest */}
          <div className="flex flex-col items-center pt-1 text-center">
            <EdictCategoryMedallion
              category={localizedRule.category}
              meta={categoryMeta}
              legendary={legendary}
              size="lg"
            />
            <h3 className="va-text-heading mt-3 text-[#fff8e6] [text-shadow:0_2px_0_#120d0a]">
              {localizedRule.title}
            </h3>
            <div className="mt-1 flex items-center justify-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rotate-45 ${legendary ? 'bg-[#f4c430]' : 'bg-[#b3955d]'}`}
              />
              <p
                className={`va-text-sm font-extrabold tracking-wide ${
                  legendary ? 'text-[#ffd15c]' : 'text-[#d3c19f]'
                }`}
              >
                {formatFairnessLabel(localizedRule.fairnessMode, locale)}
              </p>
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rotate-45 ${legendary ? 'bg-[#f4c430]' : 'bg-[#b3955d]'}`}
              />
            </div>
          </div>

          {/* Carved Dark-Parchment Decree Scroll Plaque */}
          <div className="va-edict-scroll-well relative my-2.5 rounded-xl px-3.5 py-2.5">
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -top-1 left-1/2 h-1.5 w-10 -translate-x-1/2 rounded-full border border-[#181412] bg-gradient-to-r from-[#8f6828] via-[#f4c430] to-[#8f6828]"
            />
            <p className="va-text-body line-clamp-4 text-center font-medium text-[#f6ecd6]">
              &ldquo;{localizedRule.monkeyPawNote}&rdquo;
            </p>
          </div>

          {/* Stamped Brass & Iron Colophon Seal Footer */}
          <div className="flex items-center justify-between gap-2 border-t border-[#d4a44a]/28 pt-2">
            <span className="va-text-sm truncate font-semibold text-[#cbb996]">
              {localizedRule.authorName
                ? messages.topRuleBar.wishedBy(localizedRule.authorName)
                : messages.cardReveal.arenaReferee}
            </span>
            <span className="va-stamped-tag shrink-0 rounded-[7px] px-2 py-0.5 text-[11px] font-extrabold text-[#fde68a]">
              {originLabel}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

export interface EdictInspectorCardProps {
  readonly slot: ActiveRuleSlot;
  readonly isPinned: boolean;
  readonly onClose: () => void;
  readonly onMouseEnter: () => void;
  readonly onMouseLeave: () => void;
}

/**
 * Forged Obsidian-Lacquer & Gilded-Brass Inspector Popover for TopRuleBar.
 */
export function EdictInspectorCard({
  slot,
  isPinned,
  onClose,
  onMouseEnter,
  onMouseLeave,
}: EdictInspectorCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const rule = localizeRuleCard(slot.rule, locale);
  const meta = CATEGORY_META[rule.category];
  const legendary =
    rule.fairnessMode === 'karma_reversal' || rule.fairnessMode === 'monkey_paw_twist';

  return (
    <div
      className={`pointer-events-auto va-pop-in mt-2 w-full max-w-md overflow-hidden rounded-2xl text-[var(--card-ink)] ${
        legendary ? 'va-edict-tablet-legendary' : 'va-edict-tablet'
      }`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
    >
      <div
        className="flex items-center justify-between gap-2 border-b-[2.5px] border-[#181412] px-4 py-2 text-[#fffdf5] shadow-[inset_0_1.5px_0_rgba(255,250,224,0.34)]"
        style={{
          background: `linear-gradient(180deg, ${meta.enamelFrom} 0%, ${meta.enamelTo} 100%)`,
        }}
      >
        <div className="va-text-sm flex items-center gap-1.5 font-extrabold [text-shadow:0_1.5px_0_#181412]">
          <CategoryGlyph category={rule.category} size={15} className="shrink-0 text-[#fffdf5]" />
          <span>{getCategoryLabel(rule.category, locale)}</span>
        </div>

        <div className="flex items-center gap-2">
          <span className="va-stamped-tag inline-flex items-center rounded-[7px] px-2 py-0.5 text-[11px] tabular-nums font-extrabold text-[#fde68a]">
            {messages.topRuleBar.slotLabel(slot.slotIndex + 1)}
          </span>
          {isPinned && (
            <button
              type="button"
              onClick={onClose}
              aria-label={messages.topRuleBar.closeRuleCardAria}
              className="va-overworld-close-seal inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg"
            >
              <ArenaIcon name="close" size={13} />
            </button>
          )}
        </div>
      </div>

      <div className="p-3">
        <div
          className={`relative rounded-[14px] border-[1.5px] p-3.5 ${
            legendary
              ? 'border-[#f4c430]/55 bg-gradient-to-b from-[#2b1f0d]/70 to-[#130e09]/85'
              : 'border-[#d4a44a]/34 bg-gradient-to-b from-[#211912]/65 to-[#120e0a]/85'
          }`}
        >
          <EdictCornerStuds legendary={legendary} />

          <div className="flex items-center gap-3">
            <EdictCategoryMedallion
              category={rule.category}
              meta={meta}
              legendary={legendary}
              size="md"
            />
            <div className="min-w-0">
              <h3 className="va-text-heading text-[#fff8e6] [text-shadow:0_1.5px_0_#120d0a]">
                {rule.title}
              </h3>
              <p
                className={`va-text-sm mt-0.5 tabular-nums font-bold ${
                  legendary ? 'text-[#ffd15c]' : 'text-[#cbb996]'
                }`}
              >
                {formatFairnessLabel(rule.fairnessMode, locale)} ·{' '}
                {messages.topRuleBar.roundLabel(slot.activatedAtRound)}
              </p>
            </div>
          </div>

          <div className="va-edict-scroll-well mt-3 rounded-xl px-3.5 py-2.5">
            <p className="va-text-body max-w-[65ch] font-medium text-[#f6ecd6]">
              &ldquo;{rule.monkeyPawNote}&rdquo;
            </p>
          </div>

          <div className="va-text-sm mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#d4a44a]/28 pt-2.5 text-[#cbb996]">
            <span className="font-semibold">
              {rule.authorName
                ? messages.topRuleBar.wishedBy(rule.authorName)
                : messages.topRuleBar.refereeChaosRule}
            </span>

            {slot.status === 'DISABLED_BY_BREAKER' && (
              <span className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#451415] px-2 py-0.5 text-[11px] font-extrabold text-[#ff9d9d] shadow-[0_2px_0_#0d0a08]">
                <ArenaIcon name="bolt" size={13} />
                <span>{messages.topRuleBar.circuitBreakerTripped}</span>
              </span>
            )}

            {slot.status === 'DEGRADED' && (
              <span className="inline-flex items-center gap-1 rounded-[6px] border-[1.5px] border-[#181412] bg-[#422809] px-2 py-0.5 text-[11px] font-extrabold text-[#ffd15c] shadow-[0_2px_0_#0d0a08]">
                <ArenaIcon name="alert" size={13} />
                <span>{messages.topRuleBar.performanceDegraded}</span>
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
