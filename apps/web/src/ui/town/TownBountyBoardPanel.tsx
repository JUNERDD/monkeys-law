import { getPveBountyDef, getPveNpcDef } from '@monkeys-law/shared';
import type { PackedPveBountyProgress, PveBountyId, PveTownDef } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import { BountySealGlyph } from '../icons/townEmblems.js';

const MAX_ACTIVE_BOUNTIES = 4;

export interface TownBountyBoardPanelProps {
  readonly townDef: PveTownDef;
  readonly activeBounties: readonly PackedPveBountyProgress[];
  readonly completedBountyIds: readonly PveBountyId[];
  readonly isHost: boolean;
  readonly onAcceptBounty: (bountyId: PveBountyId) => void;
  readonly onClaimBounty: (bountyId: PveBountyId) => void;
}

function TownBountyBoardPanelInner({
  townDef,
  activeBounties,
  completedBountyIds,
  isHost,
  onAcceptBounty,
  onClaimBounty,
}: TownBountyBoardPanelProps): JSX.Element {
  const { locale, messages } = useI18n();
  const kael = getPveNpcDef('warden_kael');
  const activeById = new Map<PveBountyId, PackedPveBountyProgress>(
    activeBounties.map((entry) => [entry.bountyId, entry]),
  );
  const completedSet = new Set<PveBountyId>(completedBountyIds);

  const visibleIds: PveBountyId[] = [];
  const seen = new Set<PveBountyId>();
  for (const active of activeBounties) {
    if (!seen.has(active.bountyId)) {
      seen.add(active.bountyId);
      visibleIds.push(active.bountyId);
    }
  }
  for (const id of townDef.availableBountyIds) {
    if (!seen.has(id)) {
      seen.add(id);
      visibleIds.push(id);
    }
  }

  const boardFull = activeBounties.length >= MAX_ACTIVE_BOUNTIES;

  return (
    <div data-testid="town-bounties-panel" className="flex flex-col gap-3">
      {/* Warden Kael Guild Bounty Header */}
      <div className="va-overworld-scroll-plaque relative flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
        <PlaqueCornerRivets gilded />
        <div
          className="relative z-10 flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-xl border-2 border-[#181412] shadow-[0_2.5px_0_#12100e]"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, #D9770655 0%, #241b10 68%, #100d09 100%)',
          }}
        >
          <img
            {...resolveAssetImgProps(kael.portraitPath)}
            alt={pickBilingualText(kael.name, kael.nameZh, locale)}
            className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] select-none"
          />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <h3
            className="va-cel-ink-text-sm text-[16px] font-black text-[#FEF08A]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {messages.town.bountiesHeading}
          </h3>
          <p className="mt-0.5 text-[12px] font-semibold text-[#D7CAB4]">
            {messages.town.bountiesSubtitle}
          </p>
        </div>

        <span
          data-testid="town-bounty-slots-badge"
          className="relative z-10 inline-flex items-center gap-1.5 rounded-xl border-2 border-[#181412] bg-[#2a200b] px-3 py-1 text-[12px] font-black tabular-nums text-[#F4C430] shadow-[0_2px_0_#12100e]"
        >
          <BountySealGlyph size={16} />
          <span>{messages.town.activeSlotsBadge(activeBounties.length, MAX_ACTIVE_BOUNTIES)}</span>
        </span>
      </div>

      {/* Wax-Sealed Bounty Decree Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {visibleIds.map((bountyId) => {
          const def = getPveBountyDef(bountyId);
          const activeEntry = activeById.get(bountyId);
          const isClaimed = completedSet.has(bountyId);
          const isReady = Boolean(activeEntry?.completed);
          const progress = activeEntry ? activeEntry.progress : isClaimed ? def.targetCount : 0;
          const ratio = Math.min(1, Math.max(0, progress / Math.max(1, def.targetCount)));
          const issuer = getPveNpcDef(def.issuerNpcId);
          const issuerName = pickBilingualText(issuer.name, issuer.nameZh, locale);

          return (
            <article
              key={def.id}
              data-testid={`town-bounty-card-${def.id}`}
              className={`relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border-[2.5px] border-[#181412] p-4 shadow-[0_4px_0_#12100e] ${
                isReady
                  ? 'bg-gradient-to-b from-[#33260f] to-[#1a1408] ring-2 ring-inset ring-[#F4C430]/80'
                  : isClaimed
                    ? 'bg-[#121e17] ring-1 ring-inset ring-[#34D399]/40'
                    : activeEntry
                      ? 'bg-gradient-to-b from-[#1e2c23] to-[#121b15] ring-1 ring-inset ring-[#38BDF8]/50'
                      : 'bg-gradient-to-b from-[#262018] to-[#15120e] ring-1 ring-inset ring-[#d4a44a]/40'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] bg-[#14110d] shadow-[0_2px_0_#0b0907]">
                      <BountySealGlyph kind={def.objectiveKind} size={24} />
                    </span>
                    <div className="min-w-0">
                      <span className="inline-block rounded-[5px] border border-[#181412] bg-[#16130e] px-1.5 py-[1px] text-[9.5px] font-black uppercase tracking-[0.04em] text-[#FDE68A]">
                        {messages.town.bountyObjectiveLabels[def.objectiveKind]}
                      </span>
                      <h4 className="mt-0.5 text-[14px] font-black text-[#FFFDF5]">
                        {pickBilingualText(def.title, def.titleZh, locale)}
                      </h4>
                    </div>
                  </div>

                  {isClaimed ? (
                    <span className="shrink-0 rounded-[6px] border border-[#181412] bg-[#0e3322] px-2 py-0.5 text-[10px] font-black text-[#5ee08d]">
                      {messages.town.bountyClaimedBadge}
                    </span>
                  ) : isReady ? (
                    <span className="shrink-0 rounded-[6px] border border-[#181412] bg-[#5c3c09] px-2 py-0.5 text-[10px] font-black text-[#FEF08A]">
                      {messages.town.bountyReadyBadge}
                    </span>
                  ) : activeEntry ? (
                    <span className="shrink-0 rounded-[6px] border border-[#181412] bg-[#0f293a] px-2 py-0.5 text-[10px] font-black text-[#7DD3FC]">
                      {messages.town.bountyInProgressBadge}
                    </span>
                  ) : null}
                </div>

                <p className="mt-2 text-[12px] leading-snug font-medium text-[#D7CAB4]">
                  {pickBilingualText(def.description, def.descriptionZh, locale)}
                </p>

                {/* Progress Bar */}
                <div className="mt-2.5 rounded-lg border-2 border-[#181412] bg-[#0d120f] p-2 shadow-[inset_0_2px_3px_rgba(0,0,0,0.6)]">
                  <div className="flex items-center justify-between text-[10.5px] font-extrabold">
                    <span className="text-[#D7CAB4]">
                      {messages.town.bountyIssuedBy(issuerName)}
                    </span>
                    <span className="tabular-nums text-[#FEF08A]">
                      {messages.town.bountyProgressLabel(progress, def.targetCount)}
                    </span>
                  </div>
                  <div className="relative mt-1 h-2 w-full overflow-hidden rounded-[3px] border border-[#181412] bg-[#070b09]">
                    <div
                      className={`h-full origin-left transition-transform duration-200 ${
                        isReady || isClaimed
                          ? 'bg-gradient-to-r from-[#F59E0B] to-[#FDE047]'
                          : 'bg-gradient-to-r from-[#0284C7] to-[#38BDF8]'
                      }`}
                      style={{ transform: `scaleX(${ratio})` }}
                    />
                  </div>
                </div>
              </div>

              {/* Rewards & CTA */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] font-black tabular-nums">
                  <span className="inline-flex items-center gap-1 rounded-[6px] border border-[#181412] bg-[#2a200b] px-2 py-0.5 text-[#F4C430]">
                    <ArenaIcon name="coin" size={11} />
                    <span>{messages.town.bountyRewardGold(def.rewardGold)}</span>
                  </span>
                  <span className="rounded-[6px] border border-[#181412] bg-[#162736] px-2 py-0.5 text-[#7DD3FC]">
                    {messages.town.bountyRewardXp(def.rewardXp)}
                  </span>
                  {def.rewardStatPoints && (
                    <span className="rounded-[6px] border border-[#181412] bg-[#113322] px-2 py-0.5 text-[#5ee08d]">
                      {messages.town.bountyRewardSp(def.rewardStatPoints)}
                    </span>
                  )}
                </div>

                {isReady ? (
                  <button
                    type="button"
                    data-testid={`town-claim-bounty-${def.id}`}
                    disabled={!isHost}
                    onClick={() => onClaimBounty(def.id)}
                    className="va-btn-start-brawl inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11.5px] font-black disabled:cursor-default disabled:opacity-45"
                  >
                    <ArenaIcon name="trophy" size={13} />
                    <span className="va-cel-ink-text-sm">{messages.town.bountyClaimAction}</span>
                  </button>
                ) : !activeEntry && !isClaimed ? (
                  <button
                    type="button"
                    data-testid={`town-accept-bounty-${def.id}`}
                    disabled={!isHost || boardFull}
                    onClick={() => onAcceptBounty(def.id)}
                    className="va-btn-brawler-gold inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11.5px] font-black disabled:cursor-default disabled:opacity-45"
                  >
                    <ArenaIcon name="flag" size={12} />
                    <span>
                      {boardFull ? messages.town.bountyBoardFull : messages.town.bountyAcceptAction}
                    </span>
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export const TownBountyBoardPanel = memo(TownBountyBoardPanelInner);
