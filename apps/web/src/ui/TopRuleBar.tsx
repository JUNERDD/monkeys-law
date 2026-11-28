import { MAX_ACTIVE_RULES } from '@monkeys-law/shared';
import type { ActiveRuleSlot } from '@monkeys-law/shared';
import { memo, useEffect, useMemo, useState } from 'react';
import { localizeRuleCard, useI18n } from '../i18n/index.js';
import { pickBilingualText } from '../i18n/serverText.js';
import { WaxSealNotchIcon } from './banners/HeroDockArtwork.js';
import { EdictInspectorCard } from './cards/EdictCardFace.js';
import { ArenaIcon, CategoryGlyph } from './icons.js';
import { formatHudRulesBadge } from './mobile/mobileCopy.js';
import {
  publishTopRuleBarRules,
  useTouchHudActive,
  useTouchHudHeaderMounted,
} from './mobile/touchHudMode.js';
import { TouchRulesDrawer } from './mobile/TouchHudHeaderParts.js';
import { CATEGORY_META } from './primitives.js';

export interface TopRuleBarProps {
  readonly activeRules: readonly ActiveRuleSlot[];
  readonly isPve?: boolean;
  readonly isBeltScrollCombat?: boolean;
  readonly compactTouchMode?: boolean;
  readonly hiddenByTouchHeader?: boolean;
}

function TopRuleBarInner({
  activeRules,
  isPve = false,
  isBeltScrollCombat = false,
  compactTouchMode,
  hiddenByTouchHeader = false,
}: TopRuleBarProps) {
  const { locale, messages } = useI18n();
  const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [hoveredSlot, setHoveredSlot] = useState<number | null>(null);
  const [compactDrawerOpen, setCompactDrawerOpen] = useState(false);

  const autoTouchHudActive = useTouchHudActive();
  const touchHudHeaderMounted = useTouchHudHeaderMounted();

  useEffect(() => {
    publishTopRuleBarRules(activeRules);
  }, [activeRules]);

  useEffect(() => {
    return () => {
      publishTopRuleBarRules([]);
    };
  }, []);

  const slotsByIndex = useMemo(() => {
    const map = new Map<number, ActiveRuleSlot>();
    for (const slot of activeRules) {
      map.set(slot.slotIndex, slot);
    }
    return map;
  }, [activeRules]);

  const inspectedIndex = selectedSlot ?? hoveredSlot;
  const inspectedSlot = inspectedIndex !== null ? (slotsByIndex.get(inspectedIndex) ?? null) : null;

  if (hiddenByTouchHeader || touchHudHeaderMounted) {
    return null;
  }

  if (isBeltScrollCombat && activeRules.length === 0) {
    return null;
  }

  if (compactTouchMode ?? autoTouchHudActive) {
    const badgeLabel = formatHudRulesBadge(messages, locale, activeRules.length);
    return (
      <div className="va-hud-contain va-safe-top pointer-events-none fixed inset-x-0 top-1.5 z-30 flex flex-col items-center pl-[calc(0.5rem+var(--sal))] pr-[calc(0.5rem+var(--sar))]">
        <button
          type="button"
          data-testid="top-rule-bar-compact-badge"
          aria-expanded={compactDrawerOpen}
          onClick={(ev) => {
            setCompactDrawerOpen((open) => !open);
            ev.currentTarget.blur();
          }}
          className={`pointer-events-auto inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border-[2px] border-[#181412] px-3 text-[11px] font-black shadow-[0_2px_0_#12100e] ${
            compactDrawerOpen
              ? 'bg-[#F4C430] text-[#181412]'
              : activeRules.length > 0
                ? 'bg-[#2a1d34]/95 text-[#FEF3C7]'
                : 'bg-[#17251d]/95 text-[#f4d474]'
          }`}
        >
          <ArenaIcon
            name="paw"
            size={13}
            className={compactDrawerOpen ? 'text-[#181412]' : 'text-[#F4C430]'}
          />
          <span className="tabular-nums">{badgeLabel}</span>
        </button>
        {compactDrawerOpen && (
          <TouchRulesDrawer activeRules={activeRules} onClose={() => setCompactDrawerOpen(false)} />
        )}
      </div>
    );
  }

  if (isPve && activeRules.length === 0) {
    return (
      <div className="va-hud-contain va-safe-top pointer-events-none fixed inset-x-0 top-2 z-30 flex flex-col items-center pl-[calc(0.5rem+var(--sal))] pr-[calc(0.5rem+var(--sar))] sm:pl-[calc(0.75rem+var(--sal))] sm:pr-[calc(0.75rem+var(--sar))]">
        <div
          data-testid="top-rule-bar-pve-clear"
          className="va-tarot-tray pointer-events-auto inline-flex h-8 items-center gap-2 rounded-full px-3.5 text-[12px] font-extrabold text-[#f4d474]"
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
  const allPvpSlotsEmpty = !isPve && !isBeltScrollCombat && activeRules.length === 0;

  return (
    <div
      className={`va-hud-contain va-safe-top pointer-events-none fixed inset-x-0 z-30 flex flex-col items-center pl-[calc(0.5rem+var(--sal))] pr-[calc(0.5rem+var(--sar))] sm:pl-[calc(0.75rem+var(--sal))] sm:pr-[calc(0.75rem+var(--sar))] ${
        isBeltScrollCombat ? 'top-[88px]' : 'top-2'
      }`}
    >
      <div
        data-testid={
          isBeltScrollCombat ? 'top-rule-bar-belt-medallions' : 'top-rule-bar-tarot-tray'
        }
        className={
          isBeltScrollCombat
            ? 'pointer-events-auto flex max-w-full items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden'
            : `va-tarot-tray pointer-events-auto relative flex max-w-full items-center gap-1 overflow-x-auto rounded-[13px] px-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${
                allPvpSlotsEmpty ? 'h-9' : 'h-11'
              }`
        }
      >
        {!isBeltScrollCombat && (
          <span
            aria-hidden="true"
            className="hidden h-2 w-2 shrink-0 rotate-45 border border-[#181412] bg-[#d4a44a] sm:block"
          />
        )}

        {slotIndices.map((idx) => {
          const slot = slotsByIndex.get(idx);
          if (!slot) {
            return (
              <div
                key={idx}
                className={`va-tarot-notch flex shrink-0 items-center justify-center gap-1 rounded-[7px] font-extrabold tracking-wide text-[#c8b288]/70 ${
                  allPvpSlotsEmpty
                    ? 'h-[24px] w-[62px] text-[9.5px] sm:w-[70px]'
                    : 'h-[32px] w-[68px] text-[10px] sm:w-[78px]'
                }`}
              >
                <WaxSealNotchIcon />
                <span className="truncate">{messages.topRuleBar.slotLabel(idx + 1)}</span>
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
                        : 'bg-[#2a1d34]/95 text-[#FEF3C7]'
                    } ${isSelected ? 'ring-2 ring-[#FFD54F]' : ''}`
                  : `va-tarot-card relative flex h-[34px] shrink-0 cursor-pointer items-center gap-1.5 overflow-hidden rounded-[8px] pl-2.5 pr-2 text-left text-[11.5px] font-extrabold transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 ${
                      isPve ? 'max-w-[172px]' : 'max-w-[122px]'
                    } ${
                      isTripped
                        ? 'va-zap-flicker bg-[#3b1214]! text-[#FCA5A5] line-through'
                        : 'text-[#FEF3C7]'
                    } ${isSelected ? 'ring-2 ring-[#F4C430]' : ''}`
              }
            >
              {!isBeltScrollCombat && (
                <span
                  aria-hidden="true"
                  className="absolute inset-y-0 left-0 w-[4px] border-r border-[#181412]"
                  style={{ backgroundColor: isTripped ? '#FF4D4F' : meta.bandHex }}
                />
              )}
              {isTripped ? (
                <ArenaIcon name="bolt" size={13} className="shrink-0 text-[var(--tone-danger)]" />
              ) : (
                <CategoryGlyph
                  category={localizedRule.category}
                  size={13}
                  className={`shrink-0 ${meta.inkOnPanelClass}`}
                />
              )}
              <span className="truncate">{localizedRule.title}</span>
              {!isBeltScrollCombat && !isTripped && (
                <WaxSealNotchIcon sealed fillColor={meta.bandHex} />
              )}
              {isDegraded && !isTripped && (
                <span
                  className="shrink-0 text-[var(--tone-warning)]"
                  title={messages.topRuleBar.degradedTooltip}
                >
                  <ArenaIcon name="alert" size={13} />
                </span>
              )}
              {slot.evictVotes > 0 && (
                <span
                  className="shrink-0 tabular-nums font-black text-[var(--tone-danger)]"
                  title={messages.topRuleBar.evictionVotesTooltip(slot.evictVotes)}
                >
                  {slot.evictVotes}
                </span>
              )}
            </button>
          );
        })}

        {!isBeltScrollCombat && (
          <span
            aria-hidden="true"
            className="hidden h-2 w-2 shrink-0 rotate-45 border border-[#181412] bg-[#d4a44a] sm:block"
          />
        )}
      </div>

      {inspectedSlot && (
        <EdictInspectorCard
          slot={inspectedSlot}
          isPinned={selectedSlot !== null}
          onClose={() => setSelectedSlot(null)}
          onMouseEnter={() => setHoveredSlot(inspectedSlot.slotIndex)}
          onMouseLeave={() => setHoveredSlot(null)}
        />
      )}
    </div>
  );
}

export const TopRuleBar = memo(TopRuleBarInner);
