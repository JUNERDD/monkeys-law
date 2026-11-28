import { getPveCurioOfferDef, getPveNpcDef } from '@monkeys-law/shared';
import type {
  HeroPveProgress,
  PveCurioOfferDef,
  PveCurioOfferId,
  PveTownDef,
} from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { TranslationMessages } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import { CurioSatchelGlyph } from '../icons/townEmblems.js';
import { OverworldSpGemIcon } from '../worldMap/WorldMapArtwork.js';

export interface TownMarketForgePanelProps {
  readonly townDef: PveTownDef;
  readonly partyGold: number;
  readonly heroProgress: HeroPveProgress;
  readonly purchasedCurioIds: readonly PveCurioOfferId[];
  readonly isHost: boolean;
  readonly onBuyCurio: (offerId: PveCurioOfferId) => void;
  readonly onOpenArmory: () => void;
  readonly onToggleHeroStats: () => void;
}

function collectCurioTags(
  offer: PveCurioOfferDef,
  townMsg: TranslationMessages['town'],
): readonly string[] {
  const tags: string[] = [];
  if (offer.potionsDelta) tags.push(townMsg.curioPotionsTag(offer.potionsDelta));
  if (offer.tonicsDelta) tags.push(townMsg.curioTonicsTag(offer.tonicsDelta));
  if (offer.statPointsDelta) tags.push(townMsg.curioStatPointsTag(offer.statPointsDelta));
  if (offer.xpDelta) tags.push(townMsg.curioXpTag(offer.xpDelta));
  if (offer.grantRandomRelic) tags.push(townMsg.curioMysteryRelicTag);
  return tags;
}

function TownMarketForgePanelInner({
  townDef,
  partyGold,
  heroProgress,
  purchasedCurioIds,
  isHost,
  onBuyCurio,
  onOpenArmory,
  onToggleHeroStats,
}: TownMarketForgePanelProps): JSX.Element {
  const { locale, messages } = useI18n();
  const gorim = getPveNpcDef('smith_gorim');
  const pip = getPveNpcDef('peddler_pip');
  const purchasedSet = new Set<PveCurioOfferId>(purchasedCurioIds);
  const offers = townDef.availableCurioIds.map((id) => getPveCurioOfferDef(id));

  return (
    <div data-testid="town-market-panel" className="flex flex-col gap-3">
      {/* Master Gorim Forge & Hero Attributes Quick Strip */}
      <div className="va-overworld-hero-plaque relative flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <PlaqueCornerRivets gilded />
        <div className="relative z-10 flex min-w-0 flex-[1_1_18rem] items-center gap-3">
          <div
            className="flex h-14 w-14 shrink-0 items-end justify-center overflow-hidden rounded-xl border-2 border-[#181412] shadow-[0_2.5px_0_#12100e]"
            style={{
              background:
                'radial-gradient(circle at 50% 35%, #F9731655 0%, #26180f 68%, #100c09 100%)',
            }}
          >
            <img
              {...resolveAssetImgProps(gorim.portraitPath)}
              alt={pickBilingualText(gorim.name, gorim.nameZh, locale)}
              className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] select-none"
            />
          </div>
          <div className="min-w-0">
            <h3
              className="va-cel-ink-text-sm text-[15px] font-black text-[#FEF08A]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {messages.town.forgeBannerTitle}
            </h3>
            <p className="mt-0.5 text-[11.5px] font-semibold text-[#D7CAB4]">
              {messages.town.forgeBannerDesc}
            </p>
          </div>
        </div>

        <div className="relative z-10 flex max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="town-open-stats-btn"
            onClick={onToggleHeroStats}
            className="va-hardware-switch-active inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-[12px] font-black"
          >
            <OverworldSpGemIcon />
            <span>
              {messages.town.heroStatsButton}
              {heroProgress.statPoints > 0 ? ` (+${heroProgress.statPoints})` : ''}
            </span>
          </button>

          <button
            type="button"
            data-testid="town-open-armory-btn"
            onClick={onOpenArmory}
            className="va-btn-brawler-gold inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12px] font-black"
          >
            <ArenaIcon name="anvil" size={14} />
            <span>{messages.town.openArmoryButton}</span>
          </button>
        </div>
      </div>

      {/* Peddler Pip Curio Header */}
      <div className="va-overworld-scroll-plaque relative flex flex-wrap items-center gap-3 rounded-2xl px-4 py-2.5">
        <div
          className="flex h-12 w-12 shrink-0 items-end justify-center overflow-hidden rounded-xl border-2 border-[#181412]"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, #06B6D455 0%, #102428 68%, #0a1214 100%)',
          }}
        >
          <img
            {...resolveAssetImgProps(pip.portraitPath)}
            alt={pickBilingualText(pip.name, pip.nameZh, locale)}
            className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] select-none"
          />
        </div>
        <div className="min-w-0 flex-1">
          <h4 className="text-[14px] font-black text-[#FFFDF5]">{messages.town.curiosHeading}</h4>
          <p className="text-[11.5px] font-semibold text-[#D7CAB4]">
            {messages.town.marketSubtitle}
          </p>
        </div>
      </div>

      {/* Curio Offer Grid */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-3">
        {offers.map((offer) => {
          const soldOut = offer.oneTimePerRun && purchasedSet.has(offer.id);
          const canBuy = isHost && !soldOut && partyGold >= offer.goldCost;
          const tags = collectCurioTags(offer, messages.town);

          return (
            <article
              key={offer.id}
              data-testid={`town-curio-card-${offer.id}`}
              className={`relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border-[2.5px] border-[#181412] p-4 shadow-[0_4px_0_#12100e] ${
                soldOut
                  ? 'bg-[#121614] opacity-75 ring-1 ring-inset ring-white/10'
                  : 'bg-gradient-to-b from-[#1e2620] to-[#111713] ring-1 ring-inset ring-[#d4a44a]/40'
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3.5px]"
                style={{ backgroundColor: offer.accentHex }}
              />
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] bg-[#101412] shadow-[0_2px_0_#0b0907]">
                      <CurioSatchelGlyph kind={offer.kind} size={26} />
                    </span>
                    <div className="min-w-0">
                      <h5 className="text-[14px] font-black text-[#FFFDF5]">
                        {pickBilingualText(offer.name, offer.nameZh, locale)}
                      </h5>
                      <span className="text-[10px] font-extrabold text-[#D7CAB4]">
                        {offer.oneTimePerRun
                          ? messages.town.curioOneTimeBadge
                          : messages.town.curioRepeatableBadge}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#181412] bg-[#2a200b] px-2 py-0.5 text-[11.5px] font-black tabular-nums text-[#F4C430]">
                    <ArenaIcon name="coin" size={12} />
                    <span>{offer.goldCost}G</span>
                  </span>
                </div>

                <p className="mt-2 text-[12px] leading-snug font-medium text-[#D7CAB4]">
                  {pickBilingualText(offer.description, offer.descriptionZh, locale)}
                </p>

                <div className="mt-2 flex flex-wrap gap-1.5">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      style={{ color: offer.accentHex }}
                      className="rounded-[5px] border border-[#181412] bg-[#0e1511] px-2 py-0.5 text-[10px] font-black"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end pt-1">
                {soldOut ? (
                  <span className="inline-flex items-center gap-1 rounded-xl border-2 border-[#181412] bg-[#1b221e] px-3 py-1.5 text-[11.5px] font-black text-[#94A3B8]">
                    <ArenaIcon name="check" size={12} />
                    <span>{messages.town.curioSoldOutBadge}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid={`town-buy-curio-${offer.id}`}
                    disabled={!canBuy}
                    onClick={() => onBuyCurio(offer.id)}
                    className="va-btn-brawler-gold inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-black disabled:cursor-default disabled:opacity-45"
                  >
                    <ArenaIcon name="spark" size={12} />
                    <span>{messages.town.curioBuyAction(offer.goldCost)}</span>
                  </button>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

export const TownMarketForgePanel = memo(TownMarketForgePanelInner);
