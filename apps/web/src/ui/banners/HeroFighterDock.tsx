import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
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
}: HeroFighterDockProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <>
      {hasDownedAlly && (
        <div
          className={`pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4 ${
            isBeltScrollHud ? (hasActiveBoss ? 'bottom-[82px]' : 'bottom-5') : 'bottom-[108px]'
          }`}
        >
          <div className="va-pop-in inline-flex items-center gap-2 rounded-full border-2 border-[#181412] bg-[#0a291d]/92 px-3.5 py-1 text-[12px] font-bold text-[#6EE7B7] shadow-[0_3px_0_#141110]">
            <ArenaIcon name="shield" size={14} className="animate-pulse text-[#34D399]" />
            <span>{messages.pve.revivePrompt}</span>
          </div>
        </div>
      )}

      {isBeltScrollHud ? (
        <section
          aria-label={messages.phaseBanners.fighterDockAria}
          data-testid="pve-party-top-hud"
          className="va-hud-contain pointer-events-none fixed left-3 right-3 top-2.5 z-30 sm:left-6 sm:right-6"
        >
          <PvePartyHudCards
            heroDockPlayers={heroDockPlayers}
            pveState={pveState}
            resolvedLocalId={resolvedLocalId}
          />
        </section>
      ) : (
        <section
          aria-label={messages.phaseBanners.fighterDockAria}
          className={`va-hud-contain pointer-events-none fixed inset-x-0 z-25 flex justify-center px-3 ${
            isLobbyPhase ? 'bottom-[70px] hidden md:flex' : 'bottom-2.5'
          }`}
        >
          <div className="flex max-w-full items-end gap-2 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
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
      )}
    </>
  );
}

export const HeroFighterDock = memo(HeroFighterDockInner);
