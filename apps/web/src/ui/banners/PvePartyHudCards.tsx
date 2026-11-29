import type { PackedPlayer, PackedPveState } from '@monkeys-law/shared';
import { memo } from 'react';
import type { CSSProperties, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import {
  ActiveItemMedallion,
  CompactItemMedallion,
  GoldCoinPouchIcon,
  PveHeroPortrait,
} from './PvePartyHudParts.js';
import { PvePartyVitals } from './PvePartyVitals.js';
import {
  SLOT_ACCENT_FALLBACKS,
  pveHeroCardSignature,
  resolveHeroMedallion,
} from './pvePartyHudHelpers.js';
import './partyHud.css';

function PartyGold({ gold }: { readonly gold: number }): JSX.Element {
  const { messages } = useI18n();
  const label = `${messages.pve.partyGoldLabel}: ${gold}G`;
  return (
    <span
      data-testid="pve-hero-gold-row"
      role="img"
      className="va-party-gold"
      title={label}
      aria-label={label}
    >
      <GoldCoinPouchIcon />
      {gold}
    </span>
  );
}

export interface PvePartyHeroCardProps {
  readonly player: PackedPlayer;
  readonly slotNumber: number;
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
  readonly showGold?: boolean;
  readonly compact?: boolean;
}

function PvePartyHeroCardInner({
  player: p,
  slotNumber,
  pveState,
  resolvedLocalId,
  showGold = true,
  compact = false,
}: PvePartyHeroCardProps): JSX.Element {
  const { locale, messages } = useI18n();
  const isLocal = p.id === resolvedLocalId;
  const heroProg = pveState?.heroProgress?.[p.id];
  const level = messages.pve.levelShort(p.level ?? heroProg?.level ?? 1);
  const potions = p.potions ?? heroProg?.potions ?? 0;
  const tonics = p.tonics ?? heroProg?.tonics ?? 0;
  const isTitan = (p.titanTicks ?? 0) > 0;
  const downed = p.lifecycle === 'ELIMINATED' || (p.downedReviveProgress ?? 0) > 0;
  const spectating = p.lifecycle === 'SPECTATOR_QUEUED';
  const slotAccent =
    p.color || SLOT_ACCENT_FALLBACKS[(slotNumber - 1) % SLOT_ACCENT_FALLBACKS.length] || '#C99B59';
  const medallion = resolveHeroMedallion(p, pveState, locale, potions, tonics, isTitan);
  const slotName = `${p.name} <${slotNumber}>`;
  const levelBadge = (
    <span data-testid="pve-hero-level-badge" className="va-party-level" title={level}>
      {level}
    </span>
  );
  const localBadge = isLocal && (
    <span className="va-party-local">{messages.phaseBanners.youBadge}</span>
  );

  return (
    <li
      data-testid={`pve-hero-card-${p.id}`}
      aria-current={isLocal ? 'true' : undefined}
      aria-label={isLocal ? `${slotName} · ${messages.phaseBanners.youBadge}` : slotName}
      className="va-party-member"
      data-spectating={spectating || undefined}
      style={{ '--slot-color': slotAccent } as CSSProperties}
    >
      <div className="va-party-portrait">
        <div data-testid="pve-hero-portrait-frame" className="va-party-portrait-frame">
          <PveHeroPortrait
            fighterId={p.fighterId}
            {...(p.enemyKind ? { enemyKind: p.enemyKind } : {})}
            accentColor={slotAccent}
            name={p.name}
            eliminated={downed || spectating}
          />
        </div>
        {compact ? (
          levelBadge
        ) : (
          <ActiveItemMedallion
            kind={medallion.kind}
            count={medallion.count}
            companionId={medallion.companionId}
            companionEmoji={medallion.companionEmoji}
            label={medallion.summaryLabel}
          />
        )}
      </div>
      <div className="va-party-record">
        {!compact && (
          <div className="va-party-meta">
            <span className="va-party-slot">{slotNumber}</span>
            {localBadge}
            {levelBadge}
            {showGold && <PartyGold gold={pveState?.partyGold ?? 0} />}
          </div>
        )}
        <div className="va-party-header">
          {compact && localBadge}
          <b className="va-party-name" title={slotName}>
            {p.name}
          </b>
          {isTitan && (
            <span className="va-party-titan">
              <ArenaIcon name="tonic" size={10} />
              {messages.pve.titanActiveBadge}
            </span>
          )}
          {compact && (
            <CompactItemMedallion
              playerId={p.id}
              potions={potions}
              tonics={tonics}
              companionId={medallion.companionId}
              companionEmoji={medallion.companionEmoji}
              label={medallion.summaryLabel}
            />
          )}
        </div>
        <PvePartyVitals player={p} heroProgress={heroProg} compact={compact} />
      </div>
    </li>
  );
}

export const PvePartyHeroCard = memo(
  PvePartyHeroCardInner,
  (prev, next) =>
    prev.resolvedLocalId === next.resolvedLocalId &&
    prev.slotNumber === next.slotNumber &&
    prev.compact === next.compact &&
    prev.showGold === next.showGold &&
    pveHeroCardSignature(prev.player, prev.pveState) ===
      pveHeroCardSignature(next.player, next.pveState),
);

export interface PvePartyHudCardsProps {
  readonly heroDockPlayers: readonly PackedPlayer[];
  readonly pveState: PackedPveState | null;
  readonly resolvedLocalId: string | null;
  readonly compact?: boolean;
}

export const PvePartyHudCards = memo(function PvePartyHudCards({
  heroDockPlayers,
  pveState,
  resolvedLocalId,
  compact = false,
}: PvePartyHudCardsProps): JSX.Element {
  const { messages } = useI18n();
  const localIndex = heroDockPlayers.findIndex((p) => p.id === resolvedLocalId);
  const localPlayer = heroDockPlayers[localIndex];

  function renderHero(player: PackedPlayer, index: number): JSX.Element {
    return (
      <PvePartyHeroCard
        key={player.id}
        player={player}
        slotNumber={index + 1}
        pveState={pveState}
        resolvedLocalId={resolvedLocalId}
        compact={compact}
        showGold={!compact && index === Math.max(0, localIndex)}
      />
    );
  }

  const roster = (
    <ul
      data-testid={compact ? 'pve-party-compact-strip' : 'pve-party-hud-cards'}
      data-game-screen="party-roster"
      aria-label={messages.phaseBanners.fighterDockAria}
      tabIndex={0}
      className={compact ? 'va-party-roster va-party-compact' : 'va-party-roster'}
    >
      {localPlayer && renderHero(localPlayer, localIndex)}
      {heroDockPlayers.map((player, index) =>
        index === localIndex ? null : renderHero(player, index),
      )}
    </ul>
  );
  return compact ? (
    <div className="va-party-compact-shell">
      {roster}
      <div className="va-party-purse">
        <PartyGold gold={pveState?.partyGold ?? 0} />
      </div>
    </div>
  ) : (
    roster
  );
});
