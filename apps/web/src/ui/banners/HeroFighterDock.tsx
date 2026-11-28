import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { HeroDockCard } from './HeroDockCard.js';
import { PvePartyHudCards } from './PvePartyHudCards.js';

/**
 * Strictly excludes PvE enemies and neutral couriers from the Hero Fighter Dock.
 */
export function filterHeroDockPlayers(
  packedPlayers: readonly PackedPlayer[],
): readonly PackedPlayer[] {
  return packedPlayers.filter((p) => p.team !== 'enemies' && p.team !== 'neutral');
}

export interface HeroFighterDockProps {
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly resolvedLocalId: string | null;
  readonly isPveActive: boolean;
  readonly isBeltScrollHud?: boolean;
  readonly hasActiveBoss?: boolean;
  readonly pveState?: PackedPveState | null;
  readonly isLobbyPhase: boolean;
  readonly hasDownedAlly: boolean;
  readonly topScore: number;
  readonly maxStocks: number;
  readonly touchHudActive?: boolean;
}

function HeroFighterDockInner({
  heroDockPlayers,
  resolvedLocalId,
  isPveActive,
  isBeltScrollHud = false,
  hasActiveBoss = false,
  pveState = null,
  isLobbyPhase,
  hasDownedAlly,
  topScore,
  maxStocks,
  touchHudActive = false,
}: HeroFighterDockProps): JSX.Element | null {
  const { messages } = useI18n();
  const { isCompactViewport } = useDeviceCapabilities();
  const hideCompactLobbyDock = isLobbyPhase && !isBeltScrollHud && isCompactViewport;

  // During active touch combat, `TouchHudHeader` renders the compact top status strip & revive cue
  // so bottom corners remain 100% clear for virtual joystick & action buttons.
  if (touchHudActive && !isLobbyPhase) {
    return null;
  }

  return (
    <>
      {hasDownedAlly && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4 ${
            isBeltScrollHud ? (hasActiveBoss ? 'bottom-[82px]' : 'bottom-5') : 'bottom-[114px]'
          }`}
        >
          <div className="va-pop-in inline-flex items-center gap-2 rounded-full border-2 border-[#181412] bg-[#0a291d]/95 px-3.5 py-1 text-[12px] font-bold text-[#6EE7B7] shadow-[0_3px_0_#141110]">
            <ArenaIcon name="shield" size={14} className="animate-pulse text-[#34D399]" />
            <span>{messages.pve.revivePrompt}</span>
          </div>
        </div>
      )}

      {isBeltScrollHud ? (
        <>
          {/* Matte top canopy shields PvE Party HUD from sky-reaching vertical lightning/beam VFX */}
          <div
            aria-hidden="true"
            data-testid="pve-party-hud-canopy"
            className="pointer-events-none fixed inset-x-0 top-0 z-[29] h-[94px]"
            style={{
              background:
                'linear-gradient(180deg, rgba(11, 18, 14, 0.96) 0%, rgba(11, 18, 14, 0.88) 54%, rgba(11, 18, 14, 0.42) 80%, rgba(11, 18, 14, 0) 100%)',
            }}
          />
          <section
            aria-label={messages.phaseBanners.fighterDockAria}
            data-testid="pve-party-top-hud"
            style={{
              paddingTop: 'env(safe-area-inset-top, 0px)',
              paddingLeft: 'env(safe-area-inset-left, 0px)',
              paddingRight: 'env(safe-area-inset-right, 0px)',
            }}
            className="va-hud-contain pointer-events-none fixed left-3 right-3 top-2.5 z-30 sm:left-6 sm:right-6"
          >
            <PvePartyHudCards
              heroDockPlayers={heroDockPlayers}
              pveState={pveState}
              resolvedLocalId={resolvedLocalId}
            />
          </section>
        </>
      ) : !hideCompactLobbyDock ? (
        <section
          aria-label={messages.phaseBanners.fighterDockAria}
          data-testid="pvp-fighter-dock"
          style={{
            paddingBottom: 'env(safe-area-inset-bottom, 0px)',
            paddingLeft: 'max(8px, env(safe-area-inset-left, 0px))',
            paddingRight: 'max(8px, env(safe-area-inset-right, 0px))',
          }}
          className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center ${
            isLobbyPhase ? 'bottom-[74px]' : 'bottom-2'
          }`}
        >
          <div className="flex max-w-full items-end gap-2 overflow-x-auto px-3 pb-2 pt-7 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden 2xl:gap-2.5">
            {heroDockPlayers.map((player) => (
              <HeroDockCard
                key={player.id}
                player={player}
                resolvedLocalId={resolvedLocalId}
                isPveActive={isPveActive}
                topScore={topScore}
                maxStocks={maxStocks}
              />
            ))}
          </div>
        </section>
      ) : null}
    </>
  );
}

export const HeroFighterDock = memo(HeroFighterDockInner);
