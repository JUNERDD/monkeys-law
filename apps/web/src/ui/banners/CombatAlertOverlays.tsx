import { ARENA_EVENT_BY_ID } from '@monkeys-law/shared';
import type {
  EngineAnnounceTone,
  GamePhase,
  PackedArenaEvent,
  PackedPlayer,
  PackedPveState,
} from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';
import { ArtImage } from '../primitives.js';
import { ArcadeComboBadge } from './ArcadeComboBadge.js';

export interface AnnouncementToast {
  readonly id: number;
  readonly text: string;
  readonly tone: EngineAnnounceTone;
  readonly icon?: string;
}

const TONE_META: Readonly<
  Record<
    EngineAnnounceTone,
    { readonly railClass: string; readonly iconClass: string; readonly iconName: ArenaIconName }
  >
> = {
  referee: {
    railClass: 'border-l-[#d19eff]',
    iconClass: 'text-[#d19eff]',
    iconName: 'paw',
  },
  karma: {
    railClass: 'border-l-[#5ee08d]',
    iconClass: 'text-[#5ee08d]',
    iconName: 'shield',
  },
  hype: {
    railClass: 'border-l-[#ffd15c]',
    iconClass: 'text-[#ffd15c]',
    iconName: 'spark',
  },
  warning: {
    railClass: 'border-l-[#ff8c8c]',
    iconClass: 'text-[#ff8c8c]',
    iconName: 'alert',
  },
  ko: {
    railClass: 'border-l-[#ff6e4a]',
    iconClass: 'text-[#ff6e4a]',
    iconName: 'bolt',
  },
};

const DUPLICATE_GO_ADVANCE_TOAST_RE = /(?:GO!\s*(?:➔|->)|ADVANCE!|全军突击|向前推进|向右推进)/i;

function pickVisibleToast(
  toasts: readonly AnnouncementToast[],
  suppressGoAdvance: boolean,
): AnnouncementToast | null {
  for (let i = toasts.length - 1; i >= 0; i--) {
    const t = toasts[i]!;
    if (suppressGoAdvance && DUPLICATE_GO_ADVANCE_TOAST_RE.test(t.text)) {
      continue;
    }
    return t;
  }
  return null;
}

export interface CombatAlertOverlaysProps {
  readonly phase: GamePhase;
  readonly isPveActive: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly isMatchActivePhase: boolean;
  readonly hasActiveBoss: boolean;
  readonly suddenDeath: boolean;
  readonly pveState: PackedPveState | null;
  readonly localPlayer?: PackedPlayer | null;
  readonly heroDockPlayers?: readonly PackedPlayer[];
  readonly arenaEvents: readonly PackedArenaEvent[];
  readonly toasts: readonly AnnouncementToast[];
  readonly connectionState: ConnectionState;
  readonly errorBanner: string | null;
  readonly onDismissError: () => void;
}

function CombatAlertOverlaysInner({
  phase,
  isPveActive,
  isBeltScrollHud = false,
  isMatchActivePhase,
  hasActiveBoss,
  suddenDeath,
  pveState,
  localPlayer = null,
  heroDockPlayers,
  arenaEvents,
  toasts,
  connectionState,
  errorBanner,
  onDismissError,
}: CombatAlertOverlaysProps): JSX.Element {
  const { locale, messages } = useI18n();

  const isGoArrowVisible = Boolean(
    isPveActive && isMatchActivePhase && pveState?.scrollBounds?.goArrow,
  );
  const latestToast = pickVisibleToast(toasts, isGoArrowVisible);
  const hasOracleProphecy = Boolean(isPveActive && pveState?.oracleProphecy && isMatchActivePhase);
  const hasTopBossBar = hasActiveBoss && !isBeltScrollHud;

  const topAlertOffsetClass = isBeltScrollHud
    ? phase === 'ROUND_ACTIVE' && arenaEvents.length > 0
      ? 'top-[164px]'
      : 'top-[96px]'
    : hasTopBossBar
      ? 'top-[136px]'
      : suddenDeath && phase === 'ROUND_ACTIVE' && arenaEvents.length > 0
        ? 'top-[178px]'
        : phase === 'ROUND_ACTIVE' && arenaEvents.length > 0
          ? 'top-[132px]'
          : suddenDeath
            ? 'top-[106px]'
            : isPveActive
              ? 'top-[48px]'
              : 'top-[104px] md:top-[64px]';

  return (
    <>
      {hasOracleProphecy && pveState?.oracleProphecy && (
        <div className="pointer-events-none fixed right-3 top-[116px] z-35 max-w-sm">
          <div className="va-pop-in rounded-2xl border-2 border-[#38BDF8]/75 bg-[#0a2232]/92 px-3.5 py-2.5 shadow-[var(--shadow-modal)] ring-1 ring-[#09120c]">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-[#7dd3fc]">
                <ArenaIcon name="spark" size={12} />
                <span>
                  {pickBilingualText(
                    pveState.oracleProphecy.title,
                    pveState.oracleProphecy.titleZh,
                    locale,
                  )}
                </span>
              </span>
              {pveState.oracleProphecy.source === 'gemini' && (
                <span className="rounded-full bg-[#38BDF8]/20 px-1.5 py-0.5 text-[9px] font-extrabold text-[#bae6fd]">
                  {messages.pve.oracleGeminiBadge}
                </span>
              )}
            </div>
            <p className="mt-1 text-[12px] leading-snug font-medium text-[#e0f2fe]">
              {pickBilingualText(
                pveState.oracleProphecy.text,
                pveState.oracleProphecy.textZh,
                locale,
              )}
            </p>
          </div>
        </div>
      )}

      <ArcadeComboBadge
        isPveActive={isPveActive}
        isBeltScrollHud={isBeltScrollHud}
        isMatchActivePhase={isMatchActivePhase}
        hasOracleProphecy={hasOracleProphecy}
        pveState={pveState}
        localPlayer={localPlayer}
        {...(heroDockPlayers ? { heroDockPlayers } : {})}
      />

      {suddenDeath && phase === 'ROUND_ACTIVE' && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-35 flex justify-center px-4 ${
            isBeltScrollHud ? 'top-[96px]' : hasTopBossBar ? 'top-[130px]' : 'top-[62px]'
          }`}
        >
          <div className="va-pop-in flex items-center gap-2.5 rounded-xl border-2 border-[#ff4d4f] bg-[#3b0b0c]/95 px-4 py-1.5 shadow-[var(--shadow-panel)] ring-1 ring-[#09120c]">
            <ArenaIcon name="bolt" size={16} className="animate-pulse text-[#ff6e4a]" />
            <span className="va-text-sm font-extrabold tracking-wide text-[#ffd15c]">
              {messages.phaseBanners.suddenDeath}
            </span>
            <span className="hidden text-[12px] font-bold text-[#ffcccc] sm:inline">
              {messages.phaseBanners.suddenDeathSub}
            </span>
          </div>
        </div>
      )}

      {phase === 'ROUND_ACTIVE' && arenaEvents.length > 0 && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-35 flex flex-col items-center gap-1.5 px-4 ${
            isBeltScrollHud
              ? 'top-[96px]'
              : hasTopBossBar
                ? 'top-[132px]'
                : suddenDeath
                  ? 'top-[108px]'
                  : 'top-[62px]'
          }`}
        >
          {arenaEvents.map((ev) => {
            const def = ARENA_EVENT_BY_ID[ev.kind];
            const eventText = messages.arenaEvents[ev.kind];
            const isTelegraph = ev.phase === 'telegraph';
            const clampedProgress = Math.min(1, Math.max(0, ev.progress));
            const remainingSec = Math.max(0, Math.ceil(ev.timeLeftSec));

            return (
              <div
                key={ev.id}
                style={{ borderColor: def.color }}
                className="va-pop-in relative flex w-full max-w-md items-center gap-3 overflow-hidden rounded-xl border-2 bg-[var(--surface-panel-glass)] px-3 py-2 shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]"
              >
                <ArtImage
                  src={def.artPath}
                  alt={eventText.name}
                  aspectClassName="h-10 w-10 shrink-0 aspect-square rounded-lg"
                  className="border-2 bg-[#101d15] ring-1 ring-[#09120c]"
                  fallback={
                    <span
                      aria-hidden="true"
                      className="flex h-full w-full items-center justify-center bg-[#101d15] text-lg leading-none"
                    >
                      {def.emoji}
                    </span>
                  }
                />

                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-1.5">
                      <span className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                        {eventText.name}
                      </span>
                      <span
                        style={{
                          borderColor: isTelegraph ? def.accentColor : def.color,
                          color: isTelegraph ? def.accentColor : '#f5f7f0',
                          backgroundColor: isTelegraph ? 'rgba(16, 29, 21, 0.92)' : def.color,
                        }}
                        className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-wide ${
                          isTelegraph ? 'animate-pulse' : ''
                        }`}
                      >
                        {isTelegraph
                          ? messages.phaseBanners.eventIncoming
                          : messages.phaseBanners.eventActive}
                      </span>
                    </div>
                    <span className="shrink-0 text-[11px] font-bold tabular-nums text-[var(--ink-muted)]">
                      {messages.common.secondsShort(remainingSec)}
                    </span>
                  </div>
                  <p className="truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                    {eventText.subtitle}
                  </p>
                </div>

                <div className="absolute inset-x-0 bottom-0 h-1 bg-[#09120c]/75">
                  <div
                    className="h-full w-full origin-left transition-transform duration-150 ease-linear"
                    style={{
                      transform: `scaleX(${clampedProgress})`,
                      background: `linear-gradient(90deg, ${def.color}, ${def.accentColor})`,
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(latestToast !== null || connectionState === 'reconnecting' || errorBanner !== null) && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4 ${topAlertOffsetClass}`}
        >
          {connectionState === 'reconnecting' && (
            <div className="va-text-sm inline-flex items-center gap-2 rounded-xl border border-[var(--border-strong)] border-l-4 border-l-[var(--tone-warning)] bg-[var(--surface-panel-glass)] px-3.5 py-2 font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]">
              <ArenaIcon name="bolt" size={15} className="shrink-0 text-[var(--tone-warning)]" />
              <span>{messages.phaseBanners.reconnecting}</span>
            </div>
          )}

          {errorBanner && (
            <div className="va-text-sm pointer-events-auto flex items-center gap-2.5 rounded-xl border border-[var(--border-strong)] border-l-4 border-l-[var(--tone-danger)] bg-[var(--surface-panel-glass)] px-3.5 py-2 font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)]">
              <ArenaIcon name="alert" size={15} className="shrink-0 text-[var(--tone-danger)]" />
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={onDismissError}
                aria-label={messages.app.dismissErrorAria}
                className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-[var(--surface-elevated)] text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <ArenaIcon name="close" size={14} />
              </button>
            </div>
          )}

          {latestToast &&
            (() => {
              const toneStyle = TONE_META[latestToast.tone];
              return (
                <div
                  key={latestToast.id}
                  data-testid="combat-toast-banner"
                  className={`va-toast-banner va-text-sm flex max-w-lg items-center gap-2.5 rounded-full border border-[#d4a44a]/65 border-l-4 bg-[var(--surface-panel-glass)] px-4 py-1.5 font-bold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] ${toneStyle.railClass}`}
                >
                  {latestToast.icon ? (
                    <span aria-hidden="true" className="shrink-0">
                      {latestToast.icon}
                    </span>
                  ) : (
                    <ArenaIcon
                      name={toneStyle.iconName}
                      size={15}
                      className={`shrink-0 ${toneStyle.iconClass}`}
                    />
                  )}
                  <span className="truncate">{latestToast.text}</span>
                </div>
              );
            })()}
        </div>
      )}
    </>
  );
}

export const CombatAlertOverlays = memo(CombatAlertOverlaysInner);
