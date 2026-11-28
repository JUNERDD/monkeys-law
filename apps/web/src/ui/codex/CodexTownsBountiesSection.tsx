import {
  LOCAL_TOWN_RESIDENT_DEFS,
  PVE_BOUNTY_CATALOG,
  PVE_NPC_CATALOG,
  PVE_TOWN_CATALOG,
} from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { BountySealGlyph } from '../icons/townEmblems.js';
import { ArtImage } from '../primitives.js';

export function CodexTownsBountiesSection(): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <>
      <section data-testid="codex-towns-section" className="border-t-2 border-[#181412] pt-4">
        <h3 className="va-text-body font-extrabold text-[var(--ink-primary)]">
          {messages.town.codexTownsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {PVE_TOWN_CATALOG.map((town) => {
            const townName = pickBilingualText(town.name, town.nameZh, locale);
            return (
              <div
                key={town.id}
                className="relative flex items-start gap-2.5 overflow-hidden rounded-xl border-2 border-[#181412] bg-[#161e19] p-2.5 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30"
              >
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 top-0 h-[3px]"
                  style={{ backgroundColor: town.accentHex }}
                />
                <div className="mt-0.5 h-12 w-16 shrink-0 overflow-hidden rounded-lg border-2 border-[#181412] bg-[#0e1511]">
                  <ArtImage
                    src={town.artPath}
                    alt={townName}
                    aspectClassName="h-full w-full"
                    fallback={
                      <span className="text-xs font-black text-[#fef08a]">
                        {townName.slice(0, 2)}
                      </span>
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="va-text-sm truncate font-extrabold text-[var(--ink-primary)]">
                      {townName}
                    </span>
                    <span
                      style={{ color: town.accentHex }}
                      className="shrink-0 rounded-[5px] border border-[#181412] bg-[#101512] px-1.5 py-[1px] text-[10px] font-black"
                    >
                      {messages.town.townResidentsCount(town.npcIds.length + 1)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-[var(--ink-muted)]">
                    {pickBilingualText(town.description, town.descriptionZh, locale)}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section data-testid="codex-npcs-section" className="border-t-2 border-[#181412] pt-4">
        <h3 className="va-text-body font-extrabold text-[var(--ink-primary)]">
          {messages.loreExpansion.codexLore.npcsSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {PVE_NPC_CATALOG.map((npc) => {
            const name = pickBilingualText(npc.name, npc.nameZh, locale);
            return (
              <div
                key={npc.id}
                className="flex items-center gap-2.5 rounded-xl border-2 border-[#181412] bg-[#141d17] p-2 shadow-[0_2px_0_#12100e]"
              >
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#181412] bg-[#0b120e]">
                  <ArtImage
                    src={npc.portraitPath}
                    alt={name}
                    aspectClassName="h-full w-full"
                    fallback={
                      <span className="text-xs font-black text-[#fef08a]">{name.slice(0, 2)}</span>
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-black text-[#fef08a]">{name}</div>
                  <div style={{ color: npc.accentHex }} className="truncate text-[10px] font-bold">
                    {messages.loreExpansion.walkableTown.guildMemberBadge} ·{' '}
                    {messages.town.npcRoleLabels[npc.role]}
                  </div>
                </div>
              </div>
            );
          })}
          {LOCAL_TOWN_RESIDENT_DEFS.map((res) => {
            const name = pickBilingualText(res.name, res.nameZh, locale);
            return (
              <div
                key={res.id}
                className="flex items-center gap-2.5 rounded-xl border-2 border-[#181412] bg-[#131a1d] p-2 shadow-[0_2px_0_#12100e]"
              >
                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#181412] bg-[#0b1014]">
                  <ArtImage
                    src={res.portraitPath}
                    alt={name}
                    aspectClassName="h-full w-full"
                    fallback={
                      <span className="text-xs font-black text-[#e0f2fe]">{name.slice(0, 2)}</span>
                    }
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[12px] font-black text-[#e0f2fe]">{name}</div>
                  <div style={{ color: res.accentHex }} className="truncate text-[10px] font-bold">
                    {messages.loreExpansion.walkableTown.localResidentBadge} ·{' '}
                    {pickBilingualText(res.role, res.roleZh, locale)}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <section className="border-t-2 border-[#181412] pt-4">
        <h3 className="va-text-body font-extrabold text-[var(--ink-primary)]">
          {messages.town.codexBountiesSubheading}
        </h3>
        <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PVE_BOUNTY_CATALOG.map((bounty) => (
            <div
              key={bounty.id}
              className="flex items-start gap-2.5 rounded-xl border-2 border-[#181412] bg-[#17140f] p-2.5 shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/25"
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-[#181412] bg-[#100e0a]">
                <BountySealGlyph kind={bounty.objectiveKind} size={20} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-[12px] font-extrabold text-[var(--ink-primary)]">
                    {pickBilingualText(bounty.title, bounty.titleZh, locale)}
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-0.5 text-[10px] font-black tabular-nums text-[#F4C430]">
                    <ArenaIcon name="coin" size={10} />
                    <span>{bounty.rewardGold}G</span>
                  </span>
                </div>
                <p className="mt-0.5 text-[10.5px] leading-snug text-[var(--ink-muted)]">
                  {pickBilingualText(bounty.description, bounty.descriptionZh, locale)}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
