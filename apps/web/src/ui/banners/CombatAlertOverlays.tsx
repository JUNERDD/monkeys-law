import { ARENA_EVENT_BY_ID, PVE_ROAD_ACTION_LABELS } from '@monkeys-law/shared';
import type {
  GamePhase,
  PackedArenaEvent,
  PackedPlayer,
  PackedPveState,
  PveObjectiveSnapshot,
} from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import type { ConnectionState } from '../../transport/GameTransport.js';
import { ArenaIcon } from '../icons.js';
import { ArenaEventFallbackGlyph, ToastGlyph } from '../icons/hudEmblems.js';
import {
  SHORT_LANDSCAPE_MAX_HEIGHT_PX,
  useDeviceCapabilities,
} from '../mobile/useDeviceCapabilities.js';
import { ArtImage } from '../primitives.js';
import { ArcadeComboBadge } from './ArcadeComboBadge.js';
import { CombatAlertCompactTicker } from './CombatAlertCompactTicker.js';
import { ArenaEventProgress } from './ArenaEventProgress.js';
import { GoArrowBanner } from './GoArrowBanner.js';
import type { RoadObjectiveDirection } from './GoArrowBanner.js';
import { PveEventNotice } from './PveEventNotice.js';
import { TONE_META, computeTopAlertOffsetClass, pickVisibleToast } from './combatAlertHelpers.js';
import type { AnnouncementToast } from './combatAlertHelpers.js';

export type { AnnouncementToast };

function getRoadObjectiveDirection(
  objective: PveObjectiveSnapshot,
  localPlayer: PackedPlayer | null,
): RoadObjectiveDirection | undefined {
  if (!localPlayer || objective.focusX === undefined) return undefined;
  const dx = objective.focusX - localPlayer.x;
  const dz = objective.focusZ === undefined ? 0 : objective.focusZ - (localPlayer.z ?? 0);
  if (Math.abs(dx) < 120 && Math.abs(dz) > 32) return dz < 0 ? 'up' : 'down';
  if (Math.abs(dx) > 65) return dx < 0 ? 'left' : 'right';
  return undefined;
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
  readonly touchHudActive?: boolean;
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
  touchHudActive = false,
}: CombatAlertOverlaysProps): JSX.Element {
  const { locale, messages } = useI18n();
  const { viewportHeight, isCompactViewport } = useDeviceCapabilities();

  const isGoArrowVisible = Boolean(
    isPveActive && isMatchActivePhase && pveState?.scrollBounds?.goArrow,
  );
  const objective = pveState?.objective;
  const roadAction = isPveActive && isMatchActivePhase ? objective?.roadAction : undefined;
  const actionLabels = roadAction ? PVE_ROAD_ACTION_LABELS[roadAction] : undefined;
  const actionDirection =
    roadAction && objective && getRoadObjectiveDirection(objective, localPlayer);
  const directionCue = (isGoArrowVisible || actionLabels) && pveState?.scrollBounds && (
    <GoArrowBanner
      scrollBounds={pveState.scrollBounds}
      {...(actionLabels
        ? { actionLabel: pickBilingualText(actionLabels.label, actionLabels.labelZh, locale) }
        : {})}
      {...(actionDirection ? { actionDirection } : {})}
      pointLeft={Boolean(
        localPlayer &&
        pveState.objective?.focusX !== undefined &&
        pveState.objective.focusX < localPlayer.x,
      )}
    />
  );
  const latestToast = pickVisibleToast(toasts, isGoArrowVisible || Boolean(roadAction));
  const hasOracleProphecy = Boolean(isPveActive && pveState?.oracleProphecy && isMatchActivePhase);
  const hasTopBossBar = hasActiveBoss && !isBeltScrollHud;
  const useCompactTicker =
    touchHudActive ||
    viewportHeight < SHORT_LANDSCAPE_MAX_HEIGHT_PX ||
    (isBeltScrollHud && isCompactViewport);

  if (useCompactTicker) {
    return (
      <>
        {directionCue}
        <ArcadeComboBadge
          isPveActive={isPveActive}
          isBeltScrollHud={isBeltScrollHud}
          isMatchActivePhase={isMatchActivePhase}
          hasOracleProphecy={false}
          pveState={pveState}
          localPlayer={localPlayer}
          {...(heroDockPlayers ? { heroDockPlayers } : {})}
        />
        <CombatAlertCompactTicker
          isBeltScrollHud={isBeltScrollHud}
          phase={phase}
          hasActiveBoss={hasActiveBoss}
          suddenDeath={suddenDeath}
          hasOracleProphecy={hasOracleProphecy}
          pveState={pveState}
          arenaEvents={arenaEvents}
          latestToast={latestToast}
          connectionState={connectionState}
          errorBanner={errorBanner}
          onDismissError={onDismissError}
        />
      </>
    );
  }

  const topAlertOffsetClass = computeTopAlertOffsetClass({
    phase,
    isPveActive,
    hasTopBossBar,
    suddenDeath,
    hasArenaEvents: arenaEvents.length > 0,
  });

  return (
    <>
      <div className={isBeltScrollHud ? 'va-belt-notices' : 'contents'}>
        {suddenDeath && phase === 'ROUND_ACTIVE' && (
          <div
            className={`va-combat-sudden pointer-events-none fixed inset-x-0 z-35 flex justify-center px-4 ${
              isBeltScrollHud ? 'top-[96px]' : hasTopBossBar ? 'top-[130px]' : 'top-[62px]'
            }`}
          >
            <div className="va-crest-plaque-danger flex items-center gap-2.5 rounded-xl px-4 py-1.5">
              <ArenaIcon name="bolt" size={16} className="animate-pulse text-[#ffd15c]" />
              <span className="va-text-sm va-cel-ink-text-sm font-extrabold tracking-wide text-[#ffd15c]">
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
            className={
              isBeltScrollHud
                ? 'va-belt-events'
                : `pointer-events-none fixed inset-x-0 z-35 flex flex-col items-center gap-1.5 px-4 ${
                    hasTopBossBar ? 'top-[132px]' : suddenDeath ? 'top-[108px]' : 'top-[62px]'
                  }`
            }
          >
            {arenaEvents.map((ev) => {
              if (isBeltScrollHud) return <PveEventNotice key={ev.id} event={ev} />;
              const def = ARENA_EVENT_BY_ID[ev.kind];
              const eventText = messages.arenaEvents[ev.kind];
              const isTelegraph = ev.phase === 'telegraph';
              const remainingSec = Math.max(0, Math.ceil(ev.timeLeftSec));

              return (
                <div
                  key={ev.id}
                  role="group"
                  aria-label={eventText.name}
                  style={{ borderLeftColor: def.color }}
                  className="va-crest-plaque relative flex w-full max-w-md items-center gap-3 rounded-xl border-l-4 px-3 py-2"
                >
                  <ArtImage
                    src={def.artPath}
                    alt={eventText.name}
                    aspectClassName="h-10 w-10 shrink-0 aspect-square rounded-lg"
                    className="border-2 border-[#181412] bg-[#121915] shadow-[0_2px_0_#12100e]"
                    fallback={<ArenaEventFallbackGlyph kind={ev.kind} color={def.accentColor} />}
                  />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <span className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                          {eventText.name}
                        </span>
                        <span
                          style={{
                            borderColor: '#181412',
                            color: isTelegraph ? def.accentColor : '#fffdf5',
                            backgroundColor: isTelegraph ? '#141d17' : def.color,
                          }}
                          className={`shrink-0 rounded-[5px] border-[1.5px] px-1.5 py-0.5 text-[10px] font-extrabold leading-none tracking-wide shadow-[0_1px_0_#12100e] ${
                            isTelegraph ? 'animate-pulse' : ''
                          }`}
                        >
                          {isTelegraph
                            ? messages.phaseBanners.eventIncoming
                            : messages.phaseBanners.eventActive}
                        </span>
                      </div>
                      <span className="shrink-0 rounded-[5px] border border-[#181412] bg-[#121a15] px-1.5 py-0.5 text-[11px] font-extrabold tabular-nums text-[#f4c430]">
                        {messages.common.secondsShort(remainingSec)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                      {eventText.subtitle}
                    </p>
                  </div>

                  <ArenaEventProgress event={ev} layout="plaque" />
                </div>
              );
            })}
          </div>
        )}

        {directionCue}
        {hasOracleProphecy && pveState?.oracleProphecy && (
          <div className="va-combat-prophecy pointer-events-none fixed right-3 top-[116px] z-35 max-w-sm">
            <div className="relative rounded-xl border-[2.5px] border-[#181412] bg-[#0e2230] px-3.5 py-2.5 shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#38BDF8]/65">
              <div
                aria-hidden="true"
                className="absolute inset-x-2 top-0 h-[3px] rounded-full bg-gradient-to-r from-[#0284C7] via-[#7DD3FC] to-[#0284C7]"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-extrabold text-[#7dd3fc]">
                  <ArenaIcon name="spark" size={13} />
                  <span>
                    {pickBilingualText(
                      pveState.oracleProphecy.title,
                      pveState.oracleProphecy.titleZh,
                      locale,
                    )}
                  </span>
                </span>
                {pveState.oracleProphecy.source === 'gemini' && (
                  <span className="rounded-[5px] border-[1.5px] border-[#181412] bg-[#16364d] px-1.5 py-0.5 text-[9px] font-extrabold text-[#bae6fd] shadow-[0_1px_0_#12100e]">
                    {messages.pve.oracleGeminiBadge}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[12px] leading-snug font-semibold text-[#e0f2fe]">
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
      </div>

      {(latestToast !== null || connectionState === 'reconnecting' || errorBanner !== null) && (
        <div
          className={
            isBeltScrollHud
              ? 'va-party-messages'
              : `pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4 ${topAlertOffsetClass}`
          }
        >
          {connectionState === 'reconnecting' && (
            <div className="va-crest-plaque va-text-sm inline-flex items-center gap-2 rounded-xl border-l-4 border-l-[var(--tone-warning)] px-3.5 py-2 font-bold text-[var(--ink-primary)]">
              <ArenaIcon name="bolt" size={15} className="shrink-0 text-[var(--tone-warning)]" />
              <span>{messages.phaseBanners.reconnecting}</span>
            </div>
          )}

          {errorBanner && (
            <div className="va-crest-plaque-danger va-text-sm pointer-events-auto flex items-center gap-2.5 rounded-xl border-l-4 border-l-[var(--tone-danger)] px-3.5 py-2 font-bold text-[var(--ink-primary)]">
              <ArenaIcon name="alert" size={15} className="shrink-0 text-[var(--tone-danger)]" />
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={onDismissError}
                aria-label={messages.app.dismissErrorAria}
                className="va-hardware-switch inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
              >
                <ArenaIcon name="close" size={13} />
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
                  className={`va-toast-banner va-crest-plaque va-text-sm flex max-w-lg items-center gap-2.5 rounded-xl border-l-4 px-3.5 py-1.5 font-extrabold text-[var(--ink-primary)] ${toneStyle.railClass}`}
                >
                  <ToastGlyph
                    {...(latestToast.icon ? { icon: latestToast.icon } : {})}
                    fallbackIcon={toneStyle.iconName}
                    fallbackClassName={toneStyle.iconClass}
                  />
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
