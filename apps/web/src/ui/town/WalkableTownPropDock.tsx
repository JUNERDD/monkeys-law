import type { TownInteractivePropDef } from '@monkeys-law/shared';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { useTouchControlsSettings } from '../../input/touchSettings.js';
import { ArenaIcon } from '../icons.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { JOYSTICK_BASE_DIAMETER_PX } from '../touch/VirtualJoystick.js';

export interface WalkableTownPropDockProps {
  readonly visibleProps: readonly TownInteractivePropDef[];
  readonly nearbyProp: TownInteractivePropDef | null;
  readonly pendingPropId: string | null;
  readonly heroLevel: number;
  readonly unspentStatPoints?: number;
  readonly compact?: boolean;
  readonly isTouchMode?: boolean;
  readonly hasBottomUtilityRail?: boolean;
  readonly onActivateInRangeProp: (prop: TownInteractivePropDef) => void;
  readonly onSelectPropChip: (prop: TownInteractivePropDef) => void;
  readonly onToggleStats: () => void;
}

function resolveScrollFadeMaskStyle(
  fadeLeft: boolean,
  fadeRight: boolean,
): CSSProperties | undefined {
  if (!fadeLeft && !fadeRight) return undefined;
  const gradient =
    fadeLeft && fadeRight
      ? 'linear-gradient(to right, transparent 0px, transparent 4px, black 30px, black calc(100% - 38px), transparent calc(100% - 4px), transparent 100%)'
      : fadeLeft
        ? 'linear-gradient(to right, transparent 0px, transparent 4px, black 30px, black 100%)'
        : 'linear-gradient(to right, black 0px, black calc(100% - 38px), transparent calc(100% - 4px), transparent 100%)';
  return {
    maskImage: gradient,
    WebkitMaskImage: gradient,
  };
}

export function WalkableTownPropDock({
  visibleProps,
  nearbyProp,
  pendingPropId,
  heroLevel,
  unspentStatPoints = 0,
  compact = false,
  isTouchMode = false,
  hasBottomUtilityRail = !compact,
  onActivateInRangeProp,
  onSelectPropChip,
  onToggleStats,
}: WalkableTownPropDockProps): JSX.Element {
  const { locale, messages } = useI18n();
  const { settings } = useTouchControlsSettings();
  const { viewportWidth } = useDeviceCapabilities();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollEdges, setScrollEdges] = useState<{
    readonly left: boolean;
    readonly right: boolean;
  }>(() => ({ left: false, right: visibleProps.length > 4 }));
  const wtText = messages.loreExpansion.walkableTown;

  const updateScrollEdges = useCallback(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const maxScrollLeft = Math.max(0, el.scrollWidth - el.clientWidth);
    const nextLeft = el.scrollLeft > 4;
    const nextRight = maxScrollLeft > 4 && el.scrollLeft < maxScrollLeft - 4;
    setScrollEdges((prev) =>
      prev.left === nextLeft && prev.right === nextRight
        ? prev
        : { left: nextLeft, right: nextRight },
    );
  }, []);

  useEffect(() => {
    updateScrollEdges();
    const el = scrollerRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(updateScrollEdges);
    observer.observe(el);
    return () => observer.disconnect();
  }, [updateScrollEdges, visibleProps.length, viewportWidth]);

  const scrollTrack = useCallback((direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const stepPx = Math.max(180, Math.round(el.clientWidth * 0.72));
    const deltaX = direction * stepPx;
    if (typeof el.scrollBy === 'function') {
      el.scrollBy({ left: deltaX, behavior: 'smooth' });
    } else {
      el.scrollLeft += deltaX;
    }
  }, []);

  // Reserve horizontal space strictly outside the fixed VirtualJoystick footprint on touch
  // (`left: max(20px, sal + 12px)`, `diameter: 122 * scale`, mirrored when `leftHandedMirror`),
  // and guarantee clean clearance from BottomUtilityRail on desktop & short non-touch windows.
  const joystickOffsetPx = Math.max(
    158,
    Math.round(JOYSTICK_BASE_DIAMETER_PX * settings.buttonScale) + 36,
  );
  const regionStyle: CSSProperties | undefined = isTouchMode
    ? settings.leftHandedMirror
      ? { paddingRight: `${joystickOffsetPx}px` }
      : { paddingLeft: `${joystickOffsetPx}px` }
    : hasBottomUtilityRail && viewportWidth >= 1024
      ? { paddingLeft: '216px', paddingRight: '216px' }
      : hasBottomUtilityRail
        ? { paddingBottom: '44px' }
        : undefined;

  const nearbyLabel = nearbyProp
    ? pickBilingualText(nearbyProp.label, nearbyProp.labelZh, locale)
    : '';
  const nearbyPromptText = isTouchMode ? nearbyLabel : wtText.promptInteract(nearbyLabel);
  const scrollLeftAria = pickBilingualText('Scroll landmarks left', '向左滚动城镇地标', locale);
  const scrollRightAria = pickBilingualText('Scroll landmarks right', '向右滚动城镇地标', locale);

  return (
    <div
      data-testid="walkable-town-prop-dock-region"
      data-compact-dock={compact ? 'true' : 'false'}
      data-touch-mode={isTouchMode ? 'true' : 'false'}
      style={regionStyle}
      className={
        isTouchMode
          ? `flex w-full flex-col gap-2 ${settings.leftHandedMirror ? 'items-start' : 'items-end'}`
          : 'va-desktop-scale flex w-full flex-col items-center gap-2.5'
      }
    >
      {nearbyProp && (
        <button
          type="button"
          data-testid="walkable-town-nearby-prompt"
          onClick={() => onActivateInRangeProp(nearbyProp)}
          className={`va-btn-brawler-gold pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 rounded-2xl border-[2.5px] border-[#181412] font-black shadow-[0_4px_0_#12100e] ${
            compact ? 'min-h-9 px-3.5 py-1.5 text-[12px]' : 'px-4 py-2 text-[13px]'
          }`}
        >
          <ArenaIcon name="spark" size={14} />
          <span className="whitespace-nowrap">{nearbyPromptText}</span>
        </button>
      )}

      <div
        data-testid="walkable-town-prop-dock"
        className={`pointer-events-auto flex max-w-full items-center gap-1 rounded-2xl border-[2.5px] border-[#181412] bg-[#0e1712]/94 shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/38 ${
          compact ? 'px-1.5 py-1' : 'px-2 py-1.5'
        }`}
      >
        {!compact && (
          <button
            type="button"
            data-testid="walkable-town-dock-scroll-left"
            aria-label={scrollLeftAria}
            title={scrollLeftAria}
            onClick={(ev) => {
              scrollTrack(-1);
              ev.currentTarget.blur();
            }}
            className={`va-hardware-switch inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#F4C430] transition-opacity ${
              scrollEdges.left ? 'opacity-100' : 'opacity-45'
            }`}
          >
            <ArenaIcon name="chevronRight" size={13} className="rotate-180" />
          </button>
        )}

        <div
          ref={scrollerRef}
          data-testid="walkable-town-prop-scroll-track"
          data-fade-left={scrollEdges.left ? 'true' : 'false'}
          data-fade-right={scrollEdges.right ? 'true' : 'false'}
          onScroll={updateScrollEdges}
          style={resolveScrollFadeMaskStyle(scrollEdges.left, scrollEdges.right)}
          className="flex min-w-0 flex-1 snap-x snap-proximity flex-nowrap items-center gap-1.5 overflow-x-auto px-1.5 pr-7 scroll-px-1.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          {visibleProps.map((prop) => {
            const label = pickBilingualText(prop.label, prop.labelZh, locale);
            const isNear = nearbyProp?.propId === prop.propId;
            const isPending = pendingPropId === prop.propId;
            return (
              <button
                key={prop.propId}
                type="button"
                data-testid={`town-prop-chip-${prop.kind}`}
                onClick={() => onSelectPropChip(prop)}
                className={`shrink-0 snap-start cursor-pointer whitespace-nowrap rounded-lg border font-extrabold transition-colors ${
                  compact ? 'min-h-9 px-2.5 py-1 text-[11px]' : 'h-7 px-2.5 text-[11px]'
                } ${
                  isNear
                    ? 'border-[#f4c430] bg-[#2a210a] text-[#fde047] shadow-[inset_0_1px_0_rgba(254,240,138,0.28)]'
                    : isPending
                      ? 'border-[#38bdf8] bg-[#0c2738] text-[#7dd3fc]'
                      : 'border-[#181412] bg-[#16221b] text-[#d7cab4] hover:border-[#d4a44a] hover:bg-[#1e2e24] hover:text-[#fffdf5]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>

        {!compact && (
          <button
            type="button"
            data-testid="walkable-town-dock-scroll-right"
            aria-label={scrollRightAria}
            title={scrollRightAria}
            onClick={(ev) => {
              scrollTrack(1);
              ev.currentTarget.blur();
            }}
            className={`va-hardware-switch inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#F4C430] transition-opacity ${
              scrollEdges.right ? 'opacity-100' : 'opacity-45'
            }`}
          >
            <ArenaIcon name="chevronRight" size={13} />
          </button>
        )}

        <span
          aria-hidden="true"
          className="mx-0.5 h-5 w-px shrink-0 rounded-full bg-[#d4a44a]/40"
        />

        <button
          type="button"
          data-testid="walkable-town-level-btn"
          onClick={onToggleStats}
          title={messages.town.heroStatsButton}
          aria-label={`${messages.town.heroStatsButton} ${messages.pve.levelShort(heroLevel)}`}
          className={`inline-flex shrink-0 cursor-pointer items-center gap-1 whitespace-nowrap rounded-xl border-[2px] border-[#181412] bg-gradient-to-b from-[#1e3829] to-[#12241a] font-black tabular-nums text-[#6EE7B7] shadow-[0_2px_0_#12100e] ring-1 ring-inset ring-[#5ee08d]/45 transition-colors hover:from-[#264634] hover:text-[#A7F3D0] ${
            compact ? 'min-h-9 px-2.5 py-1 text-[11px]' : 'h-7 px-2.5 text-[11px]'
          }`}
        >
          <ArenaIcon name="shield" size={11} className="shrink-0 text-[#F4C430]" />
          <span>{messages.pve.levelShort(heroLevel)}</span>
          {unspentStatPoints > 0 && (
            <span className="rounded-full border border-[#181412] bg-[#F4C430] px-1 text-[9px] font-black leading-tight text-[#181412]">
              +{unspentStatPoints}
            </span>
          )}
        </button>
      </div>
    </div>
  );
}
