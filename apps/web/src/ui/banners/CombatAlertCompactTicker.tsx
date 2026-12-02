import { ARENA_EVENT_BY_ID } from '@monkeys-law/shared';
import type { GamePhase, PackedArenaEvent, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { ArenaIcon } from '../icons.js';
import { ToastGlyph } from '../icons/hudEmblems.js';
import { PveEventEmblem } from './PveEventNotice.js';
import { ArenaEventProgress } from './ArenaEventProgress.js';
import { TONE_META, formatCollapsePct } from './combatAlertHelpers.js';
import type { AnnouncementToast } from './combatAlertHelpers.js';

export interface CombatAlertCompactTickerProps {
  readonly phase: GamePhase;
  readonly isPveActive?: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly hasActiveBoss: boolean;
  readonly suddenDeath?: boolean;
  readonly collapseProgress?: number;
  readonly hasOracleProphecy: boolean;
  readonly pveState: PackedPveState | null;
  readonly arenaEvents: readonly PackedArenaEvent[];
  readonly latestToast: AnnouncementToast | null;
  readonly connectionState: ConnectionState;
  readonly errorBanner: string | null;
  readonly onDismissError: () => void;
}

const NO_EVENTS: readonly PackedArenaEvent[] = [];

/**
 * Single-line compressed combat alert ticker for short viewports (`viewportHeight < 500`
 * or `TouchHudHeader` active). Collapses stage collapse hazard, active stage events, `api.announce`
 * toasts, and oracle prophecy into one slim cel-vector bar (`<= 30px` tall) below the header.
 */
export const CombatAlertCompactTicker = memo(function CombatAlertCompactTicker({
  phase,
  isPveActive = false,
  isBeltScrollHud = false,
  hasActiveBoss,
  suddenDeath = false,
  collapseProgress,
  hasOracleProphecy,
  pveState,
  arenaEvents,
  latestToast,
  connectionState,
  errorBanner,
  onDismissError,
}: CombatAlertCompactTickerProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  const collapseActive =
    !isPveActive &&
    phase === 'ROUND_ACTIVE' &&
    collapseProgress !== undefined &&
    collapseProgress > 0;
  const collapsePct = collapseActive ? formatCollapsePct(collapseProgress) : 0;
  const showSuddenDeath = !collapseActive && suddenDeath && phase === 'ROUND_ACTIVE';
  const events = phase === 'ROUND_ACTIVE' ? arenaEvents : NO_EVENTS;
  const warnings =
    events.length > 0
      ? events
          .filter((event) => event.phase === 'telegraph')
          .sort((a, b) => a.timeLeftSec - b.timeLeftSec)
      : NO_EVENTS;
  const primaryEvent = warnings[0] ?? events[0] ?? null;
  const additionalActive =
    primaryEvent && events.length > 1
      ? events.filter((event) => event.id !== primaryEvent.id && event.phase !== 'telegraph')
      : NO_EVENTS;
  const isReconnecting = connectionState === 'reconnecting';
  const prophecy = hasOracleProphecy ? (pveState?.oracleProphecy ?? null) : null;

  const hasTickerContent =
    collapseActive ||
    showSuddenDeath ||
    primaryEvent !== null ||
    latestToast !== null ||
    isReconnecting ||
    prophecy !== null;

  if (!hasTickerContent && errorBanner === null) {
    return null;
  }

  const topOffsetPx = hasActiveBoss ? 72 : 46;
  const primaryEventDef = primaryEvent ? ARENA_EVENT_BY_ID[primaryEvent.kind] : null;
  const primaryEventText = primaryEvent ? messages.arenaEvents[primaryEvent.kind] : null;
  const eventRemainingSec = primaryEvent ? Math.max(0, Math.ceil(primaryEvent.timeLeftSec)) : 0;
  const toastTone = latestToast ? TONE_META[latestToast.tone] : null;

  return (
    <div
      style={{
        top: `calc(env(safe-area-inset-top, 0px) + ${topOffsetPx}px)`,
        paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
      }}
      className="pointer-events-none fixed inset-x-0 z-[55] flex flex-col items-center gap-1"
    >
      {hasTickerContent && (
        <div
          data-testid="combat-alert-compact-ticker"
          data-belt={isBeltScrollHud || undefined}
          className="va-combat-compact-ticker relative flex h-7 max-w-[min(94vw,680px)] items-center whitespace-nowrap rounded-full border-[2px] border-[#181412] bg-[#131d17]/95 px-2.5 text-[10.5px] font-extrabold text-[#F5F7F0] shadow-[0_2px_0_#12100e]"
        >
          <div className="va-compact-ticker-line">
            {collapseActive && (
              <span
                data-testid="compact-collapse-chip"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#181412] bg-[#581C87] px-1.5 py-0.5 text-[9.5px] font-black leading-none tabular-nums text-[#FDE047]"
              >
                <ArenaIcon name="alert" size={10} className="animate-pulse text-[#FDE047]" />
                <span>{messages.phaseBanners.stageCollapse(collapsePct)}</span>
              </span>
            )}

            {showSuddenDeath && (
              <span
                data-testid="compact-sudden-death-chip"
                className="inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#181412] bg-[#7F1D1D] px-1.5 py-0.5 text-[9.5px] font-black leading-none text-[#FFD15C]"
              >
                <ArenaIcon name="bolt" size={10} className="animate-pulse text-[#FFD15C]" />
                <span>{messages.phaseBanners.suddenDeath}</span>
              </span>
            )}

            {primaryEvent && primaryEventDef && primaryEventText && (
              <span
                data-testid="compact-event-chip"
                data-belt={isBeltScrollHud || undefined}
                className="va-combat-compact-event inline-flex shrink-0 items-center gap-1 rounded-full border-[1.5px] border-[#181412] bg-[#1b2920] px-1.5 py-0.5 text-[9.5px] font-black leading-none"
              >
                {isBeltScrollHud ? (
                  <PveEventEmblem kind={primaryEvent.kind} />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-2 w-2 shrink-0 rounded-full border border-[#181412]"
                    style={{ backgroundColor: primaryEventDef.color }}
                  />
                )}
                <span className="max-w-[116px] truncate text-[#FFFDF5]">
                  {primaryEventText.name}
                </span>
                <span
                  className="text-[8.5px] font-black uppercase"
                  style={{
                    color:
                      primaryEvent.phase === 'telegraph' ? primaryEventDef.accentColor : '#FDE047',
                  }}
                >
                  {primaryEvent.phase === 'telegraph'
                    ? messages.phaseBanners.eventIncoming
                    : messages.phaseBanners.eventActive}
                </span>
                <span className="tabular-nums text-[#F4C430]">
                  {messages.common.secondsShort(eventRemainingSec)}
                </span>
                {additionalActive.length > 0 && (
                  <span
                    className="tabular-nums text-[#d5c7ab]"
                    title={additionalActive
                      .map((event) => messages.arenaEvents[event.kind].name)
                      .join(', ')}
                  >
                    +{additionalActive.length}
                  </span>
                )}
              </span>
            )}
            {warnings.length > 1 &&
              warnings.slice(1).map((event) => (
                <span
                  key={event.id}
                  className="inline-flex min-w-0 items-center gap-1 text-[#ffe0aa]"
                  title={messages.arenaEvents[event.kind].name}
                >
                  <span className="truncate">{messages.arenaEvents[event.kind].name}</span>
                  <span className="shrink-0 tabular-nums">
                    {messages.common.secondsShort(Math.max(0, Math.ceil(event.timeLeftSec)))}
                  </span>
                </span>
              ))}

            {isReconnecting && (
              <span className="inline-flex shrink-0 items-center gap-1 text-[10px] font-bold text-[var(--tone-warning)]">
                <ArenaIcon name="bolt" size={11} className="shrink-0" />
                <span>{messages.phaseBanners.reconnecting}</span>
              </span>
            )}

            {latestToast && toastTone && (
              <span
                key={latestToast.id}
                data-testid="combat-toast-banner"
                className="inline-flex min-w-0 items-center gap-1 truncate text-[10.5px] font-extrabold text-[var(--ink-primary)]"
              >
                <ToastGlyph
                  {...(latestToast.icon ? { icon: latestToast.icon } : {})}
                  fallbackIcon={toastTone.iconName}
                  fallbackClassName={toastTone.iconClass}
                />
                <span className="truncate">{latestToast.text}</span>
              </span>
            )}

            {!latestToast && prophecy && (
              <span className="inline-flex min-w-0 items-center gap-1 truncate text-[10px] font-bold text-[#7dd3fc]">
                <ArenaIcon name="spark" size={11} className="shrink-0" />
                <span className="truncate">
                  {pickBilingualText(prophecy.title, prophecy.titleZh, locale)}:{' '}
                  {pickBilingualText(prophecy.text, prophecy.textZh, locale)}
                </span>
              </span>
            )}
          </div>
          {primaryEvent && <ArenaEventProgress event={primaryEvent} layout="ticker" />}
        </div>
      )}

      {errorBanner && (
        <div className="va-crest-plaque-danger pointer-events-auto inline-flex h-7 max-w-[min(92vw,520px)] items-center gap-1.5 rounded-full border-[2px] border-[#181412] px-2.5 text-[10.5px] font-bold text-[var(--ink-primary)]">
          <ArenaIcon name="alert" size={12} className="shrink-0 text-[var(--tone-danger)]" />
          <span className="truncate">{errorBanner}</span>
          <button
            type="button"
            onClick={onDismissError}
            aria-label={messages.app.dismissErrorAria}
            className="va-hardware-switch inline-flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="close" size={10} />
          </button>
        </div>
      )}
    </div>
  );
});
