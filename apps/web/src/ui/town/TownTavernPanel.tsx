import { PVE_TOWN_BUFF_CATALOG, getPveNpcDef } from '@monkeys-law/shared';
import type { PveTownBuffDef, PveTownBuffId, PveTownDef } from '@monkeys-law/shared';
import { memo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { TranslationMessages } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import { TownMealGlyph } from '../icons/townEmblems.js';

export interface TownTavernPanelProps {
  readonly townDef: PveTownDef;
  readonly partyGold: number;
  readonly activeTownBuff?: PveTownBuffId;
  readonly isHost: boolean;
  readonly onOrderMeal: (buffId: PveTownBuffId) => void;
}

function collectBuffTags(
  buff: PveTownBuffDef,
  townMsg: TranslationMessages['town'],
): readonly string[] {
  const tags: string[] = [];
  if (buff.maxHpPctBonus) tags.push(townMsg.mealBuffHp(buff.maxHpPctBonus));
  if (buff.moveSpeedPctBonus) tags.push(townMsg.mealBuffSpeed(buff.moveSpeedPctBonus));
  if (buff.manaRegenPctBonus) tags.push(townMsg.mealBuffMana(buff.manaRegenPctBonus));
  if (buff.attackDamagePctBonus) tags.push(townMsg.mealBuffAtk(buff.attackDamagePctBonus));
  if (buff.goldDropPctBonus) tags.push(townMsg.mealBuffGold(buff.goldDropPctBonus));
  return tags;
}

function TownTavernPanelInner({
  townDef,
  partyGold,
  activeTownBuff,
  isHost,
  onOrderMeal,
}: TownTavernPanelProps): JSX.Element {
  const { locale, messages } = useI18n();
  const mira = getPveNpcDef('innkeeper_mira');
  const availableSet = new Set<PveTownBuffId>(townDef.availableBuffIds);

  return (
    <div data-testid="town-inn-panel" className="flex flex-col gap-3">
      {/* Innkeeper Mira Tavern Crest Banner */}
      <div className="va-overworld-scroll-plaque relative flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3">
        <PlaqueCornerRivets gilded />
        <div
          className="relative z-10 flex h-16 w-16 shrink-0 items-end justify-center overflow-hidden rounded-xl border-2 border-[#181412] shadow-[0_2.5px_0_#12100e]"
          style={{
            background:
              'radial-gradient(circle at 50% 35%, #FB718555 0%, #241518 68%, #100c0d 100%)',
          }}
        >
          <img
            {...resolveAssetImgProps(mira.portraitPath)}
            alt={pickBilingualText(mira.name, mira.nameZh, locale)}
            className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] select-none"
          />
        </div>
        <div className="relative z-10 min-w-0 flex-1">
          <h3
            className="va-cel-ink-text-sm text-[16px] font-black text-[#FEF08A]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {messages.town.innHeading}
          </h3>
          <p className="mt-0.5 text-[12px] font-semibold text-[#D7CAB4]">
            {messages.town.innSubtitle}
          </p>
        </div>
        {!isHost && (
          <span className="relative z-10 rounded-lg border-2 border-[#181412] bg-[#14100c] px-2.5 py-1 text-[11px] font-bold text-[#D7CAB4]">
            {messages.town.hostControlsTown}
          </span>
        )}
      </div>

      {/* 4 Dark-Lacquer Tavern Meal Plaques */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        {PVE_TOWN_BUFF_CATALOG.map((buff) => {
          const availableHere = availableSet.has(buff.id);
          const isActive = activeTownBuff === buff.id;
          const canOrder = isHost && availableHere && !isActive && partyGold >= buff.goldCost;
          const buffTags = collectBuffTags(buff, messages.town);

          return (
            <article
              key={buff.id}
              className={`relative flex flex-col justify-between gap-3 overflow-hidden rounded-2xl border-[2.5px] border-[#181412] p-4 shadow-[0_4px_0_#12100e] ${
                isActive
                  ? 'bg-gradient-to-b from-[#2f230e] to-[#1a1409] ring-2 ring-inset ring-[#F4C430]/75'
                  : availableHere
                    ? 'bg-gradient-to-b from-[#221d17] to-[#13110e] ring-1 ring-inset ring-[#d4a44a]/40'
                    : 'bg-[#121614] opacity-70 ring-1 ring-inset ring-white/10'
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3.5px]"
                style={{ backgroundColor: buff.accentHex }}
              />
              <div>
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] bg-[#12100d] shadow-[0_2px_0_#0b0907] ring-1 ring-inset ring-[#d4a44a]/40">
                      <TownMealGlyph buffId={buff.id} size={30} />
                    </span>
                    <div className="min-w-0">
                      <h4 className="text-[14.5px] font-black text-[#FFFDF5]">
                        {pickBilingualText(buff.name, buff.nameZh, locale)}
                      </h4>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {buffTags.map((tag) => (
                          <span
                            key={tag}
                            style={{ color: buff.accentHex }}
                            className="rounded-[5px] border border-[#181412] bg-[#101613] px-1.5 py-[1px] text-[10px] font-black shadow-[0_1px_0_#0b0907]"
                          >
                            {tag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border-2 border-[#181412] bg-[#2a200b] px-2 py-0.5 text-[11.5px] font-black tabular-nums text-[#F4C430]">
                    <ArenaIcon name="coin" size={12} />
                    <span>{buff.goldCost}G</span>
                  </span>
                </div>

                <p className="mt-2.5 text-[12px] leading-snug font-medium text-[#D7CAB4]">
                  {pickBilingualText(buff.description, buff.descriptionZh, locale)}
                </p>
              </div>

              <div className="flex items-center justify-end pt-1">
                {isActive ? (
                  <span
                    data-testid={`town-meal-active-${buff.id}`}
                    className="inline-flex items-center gap-1.5 rounded-xl border-2 border-[#181412] bg-[#0e3322] px-3 py-1.5 text-[11.5px] font-black text-[#5ee08d] shadow-[0_2px_0_#12100e]"
                  >
                    <ArenaIcon name="check" size={13} />
                    <span>{messages.town.mealActiveBadge}</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    data-testid={`town-meal-${buff.id}`}
                    disabled={!canOrder}
                    onClick={() => onOrderMeal(buff.id)}
                    className={`${
                      availableHere ? 'va-btn-brawler-gold' : 'va-btn-brawler-utility'
                    } inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-black disabled:cursor-default disabled:opacity-45`}
                  >
                    <ArenaIcon name={availableHere ? 'flame' : 'lock'} size={13} />
                    <span>
                      {availableHere
                        ? messages.town.mealOrderAction(buff.goldCost)
                        : messages.town.mealSpecialtyElsewhere}
                    </span>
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

export const TownTavernPanel = memo(TownTavernPanelInner);
