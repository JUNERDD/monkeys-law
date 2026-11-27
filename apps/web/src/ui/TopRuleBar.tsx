import { MAX_ACTIVE_RULES } from '@monkeys-law/shared';
import type { ActiveRuleSlot } from '@monkeys-law/shared';
import { memo, useMemo, useState } from 'react';
import { localizeRuleCard, useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { ArenaIcon, CategoryGlyph } from './icons.js';
import { CATEGORY_META, formatFairnessLabel, getCategoryLabel } from './primitives.js';

export interface TopRuleBarProps {
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly isPve?: boolean;
  readonly isBeltScrollCombat?: boolean;
}

function TopRuleBarInner({
  activeRules,
  isPve = false,
  isBeltScrollCombat = false,
}: TopRuleBarProps) {
  const { locale, messages } = useI18n();
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);

  const slotsByIndex = useMemo(() => {
    const map = new Map<number, ActiveRuleSlot>();
    for (const slot of activeRules) {
      map.set(slot.slotIndex, slot);
    }
    return map;
  }, [activeRules]);

  const inspectedIndex = selectedSlot ?? hoveredSlot;
  const inspectedSlot = inspectedIndex !== null ? (slotsByIndex.get(inspectedIndex) ?? null) : null;
  const inspectedRule = inspectedSlot ? localizeRuleCard(inspectedSlot.rule, locale) : null;
  const inspectedMeta = inspectedRule ? CATEGORY_META[inspectedRule.category] : null;

  if (isBeltScrollCombat && activeRules.length === 0) {
    return null;
  }

  if (isPve && activeRules.length === 0) {
    return (
      <div className="pointer-events-none fixed inset-x-0 top-2 z-30 flex flex-col items-center px-2 sm:px-3">
        <div
          data-testid="top-rule-bar-pve-clear"
          className="pointer-events-auto inline-flex h-8 items-center gap-2 rounded-full border border-[#d4a44a]/55 bg-[var(--surface-panel-glass)] px-3.5 text-[12px] font-extrabold text-[#f4d474] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]"
        >
          <ArenaIcon name="paw" size={14} className="shrink-0 text-[#f4c430]" />
          <span>{pickBilingualText("Monkey's Paw Laws: Clear", '猴爪法则：平静', locale)}</span>
        </div>
      </div>
    );
  }

  const slotIndices =
    isPve || isBeltScrollCombat
      ? activeRules.map((s) => s.slotIndex)
      : Array.from({ length: MAX_ACTIVE_RULES }, (_, idx) => idx);

  return (
    <div
      className={`pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center px-2 sm:px-3 ${
        isBeltScrollCombat ? 'top-[88px]' : 'top-2'
      }`}
    >
      <div
        data-testid={isBeltScrollCombat ? 'top-rule-bar-belt-medallions' : undefined}
        className={
          isBeltScrollCombat
            ? 'pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : `pointer-events-auto flex h-11 max-w-full items-center gap-1.5 overflow-x-auto rounded-xl border px-1.5 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                isPve
                  ? 'border-[#d4a44a]/75 bg-[#201627]/95'
                  : 'border-[var(--border-strong)] bg-[var(--surface-panel-glass)]'
              }`
        }
      >
        {slotIndices.map((idx) => {
          const slot = slotsByIndex.get(idx);
          if (!slot) {
            return (
              <div
                key={idx}
                className="va-text-sm flex h-8 w-[84px] shrink-0 items-center justify-center rounded-lg border border-dashed border-[var(--border-hairline)] bg-[var(--surface-tint)] font-semibold text-[var(--ink-muted)]/75 sm:w-[96px] xl:w-[104px]"
              >
                {messages.topRuleBar.slotLabel(idx + 1)}
              </div>
            );
          }

          const localizedRule = localizeRuleCard(slot.rule, locale);
          const meta = CATEGORY_META[localizedRule.category];
          const isTripped = slot.status === 'DISABLED_BY_BREAKER';
          const isDegraded = slot.status === 'DEGRADED';
          const isSelected = selectedSlot === idx;

          return (
            <button
              key={slot.rule.id}
              type="button"
              onMouseEnter={() => setHoveredSlot(idx)}
              onMouseLeave={() => setHoveredSlot((prev) => (prev === idx ? null : prev))}
              onClick={(ev) => {
                setSelectedSlot((prev) => (prev === idx ? null : idx));
                ev.currentTarget.blur();
              }}
              aria-pressed={isSelected}
              className={
                isBeltScrollCombat
                  ? `relative flex h-7 max-w-[164px] shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-full border-[2.5px] border-[#181412] px-2.5 text-left text-[11px] font-black shadow-[0_2.5px_0_#141110] transition-transform duration-150 hover:-translate-y-0.5 ${
                      isTripped
                        ? 'va-zap-flicker bg-[#3b1214] text-[#FCA5A5] line-through'
                        : 'bg-[#2a1d34]/92 text-[#FEF3C7]'
                    } ${isSelected ? 'ring-2 ring-[#FFD54F]' : ''}`
                  : `va-text-sm relative flex h-8 shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-lg border pl-2.5 pr-2 text-left font-bold transition-[background-color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                      isPve ? 'max-w-[172px]' : 'max-w-[112px]'
                    } ${
                      isTripped
                        ? 'va-zap-flicker border-[var(--tone-danger)]/75 bg-[var(--surface-danger-bg)] text-[var(--tone-danger)] line-through'
                        : isPve
                          ? 'border-[#d4a44a]/70 bg-[#2d1e38] text-[#fef3c7] hover:border-[#f4c430] hover:bg-[#3a2748]'
                          : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated-hover)]'
                    } ${isSelected ? 'ring-2 ring-[var(--accent-bright)]' : ''}`
              }
            >
              {!isBeltScrollCombat && (
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-0 left-0 w-[3px] ${
                    isTripped ? 'bg-[var(--tone-danger)]' : meta.railClass
                  }`}
                />
              )}
              {isTripped ? (
                <ArenaIcon name="bolt" size={14} className="shrink-0 text-[var(--tone-danger)]" />
              ) : (
                <CategoryGlyph
                  category={localizedRule.category}
                  size={14}
                  className={`shrink-0 ${meta.inkOnPanelClass}`}
                />
              )}
              <span className="truncate">{localizedRule.title}</span>
              {isDegraded && !isTripped && (
                <span
                  className="shrink-0 text-[var(--tone-warning)]"
                  title={messages.topRuleBar.degradedTooltip}
                >
                  <ArenaIcon name="alert" size={14} />
                </span>
              )}
              {slot.evictVotes > 0 && (
                <span
                  className="shrink-0 tabular-nums font-bold text-[var(--tone-danger)]"
                  title={messages.topRuleBar.evictionVotesTooltip(slot.evictVotes)}
                >
                  {slot.evictVotes}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {inspectedSlot && inspectedRule && inspectedMeta && (
        <div
          className="pointer-events-auto va-pop-in mt-2 w-full max-w-md overflow-hidden rounded-2xl border-2 border-[var(--card-border)] bg-[var(--card-surface)] text-[var(--card-ink)] shadow-[var(--shadow-card-tactile)]"
          onMouseEnter={() => setHoveredSlot(inspectedSlot.slotIndex)}
          onMouseLeave={() => setHoveredSlot(null)}
        >
          <div
            className="flex items-center justify-between gap-2 px-4 py-2 text-white"
            style={{ backgroundColor: inspectedMeta.bandHex }}
          >
            <div className="va-text-sm flex items-center gap-1.5 font-bold">
              <CategoryGlyph
                category={inspectedRule.category}
                size={15}
                className="shrink-0 text-white"
              />
              <span>{getCategoryLabel(inspectedRule.category, locale)}</span>
            </div>

            <div className="flex items-center gap-2">
              <span className="va-text-sm tabular-nums font-semibold text-white/90">
                {messages.topRuleBar.slotLabel(inspectedSlot.slotIndex + 1)}
              </span>
              {selectedSlot !== null && (
                <button
                  type="button"
                  onClick={() => setSelectedSlot(null)}
                  aria-label={messages.topRuleBar.closeRuleCardAria}
                  className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-lg bg-black/20 text-white transition-[background-color] duration-150 hover:bg-black/35"
                >
                  <ArenaIcon name="close" size={14} />
                </button>
              )}
            </div>
          </div>

          <div className="p-4">
            <div className="flex items-start gap-3">
              <div
                aria-hidden="true"
                className="va-text-heading flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--card-hairline)] bg-[var(--card-subtle)]"
              >
                {inspectedRule.iconEmoji}
              </div>
              <div className="min-w-0">
                <h3 className="va-text-heading text-[var(--card-ink)]">{inspectedRule.title}</h3>
                <p className="va-text-sm mt-0.5 tabular-nums font-semibold text-[var(--card-muted)]">
                  {formatFairnessLabel(inspectedRule.fairnessMode, locale)} ·{' '}
                  {messages.topRuleBar.roundLabel(inspectedSlot.activatedAtRound)}
                </p>
              </div>
            </div>

            <div className="my-3 border-t border-[var(--card-hairline)]" />

            <p className="va-text-body max-w-[65ch] font-medium text-[var(--card-ink)]">
              &ldquo;{inspectedRule.monkeyPawNote}&rdquo;
            </p>

            <div className="va-text-sm mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--card-hairline)] pt-2.5 text-[var(--card-muted)]">
              <span className="font-semibold">
                {inspectedRule.authorName
                  ? messages.topRuleBar.wishedBy(inspectedRule.authorName)
                  : messages.topRuleBar.refereeChaosRule}
              </span>

              {inspectedSlot.status === 'DISABLED_BY_BREAKER' && (
                <span className="inline-flex items-center gap-1 font-bold text-[var(--accent-on-card)]">
                  <ArenaIcon name="bolt" size={14} />
                  <span>{messages.topRuleBar.circuitBreakerTripped}</span>
                </span>
              )}

              {inspectedSlot.status === 'DEGRADED' && (
                <span className="inline-flex items-center gap-1 font-bold text-[#a64b00]">
                  <ArenaIcon name="alert" size={14} />
                  <span>{messages.topRuleBar.performanceDegraded}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export const TopRuleBar = memo(TopRuleBarInner);
