import { LOCAL_TOWN_RESIDENT_DEFS, getPveNpcDef } from '@monkeys-law/shared';
import type {
  AllTownNpcId,
  CampaignCycle,
  PveNpcId,
  PveNpcServiceKind,
  PveTownDef,
} from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { resolveAssetImgProps } from '../../render/assetUrl.js';
import { PlaqueCornerRivets } from '../banners/HeroDockArtwork.js';
import { ArenaIcon } from '../icons.js';
import { NpcRoleGlyph } from '../icons/townEmblems.js';

export type NpcDialogueTopic = 'greeting' | 'rumor' | 'lore';

export interface TownNpcPlazaPanelProps {
  readonly townDef: PveTownDef;
  readonly talkedNpcIds: readonly AllTownNpcId[];
  readonly cycle?: CampaignCycle;
  readonly isHost: boolean;
  readonly onTalkNpc: (npcId: AllTownNpcId) => void;
  readonly onNavigateService: (serviceKind: PveNpcServiceKind) => void;
}

function TownNpcPlazaPanelInner({
  townDef,
  talkedNpcIds,
  cycle = 'chronicle_1',
  isHost,
  onTalkNpc,
  onNavigateService,
}: TownNpcPlazaPanelProps): JSX.Element {
  const { locale, messages } = useI18n();
  const residents = townDef.npcIds.map((id) => getPveNpcDef(id));
  const localResident = LOCAL_TOWN_RESIDENT_DEFS.find((r) => r.townId === townDef.id) ?? null;
  const [selectedNpcId, setSelectedNpcId] = useState<PveNpcId>(residents[0]!.id);
  const [topic, setTopic] = useState<NpcDialogueTopic>('greeting');

  const activeNpc = residents.find((npc) => npc.id === selectedNpcId) ?? residents[0]!;
  const talkedSet = new Set<AllTownNpcId>(talkedNpcIds);
  const activeTalked = talkedSet.has(activeNpc.id);

  const activeName = pickBilingualText(activeNpc.name, activeNpc.nameZh, locale);
  const activeTitle = pickBilingualText(activeNpc.title, activeNpc.titleZh, locale);
  const activeGiftLabel = pickBilingualText(
    activeNpc.firstTalkGift.label,
    activeNpc.firstTalkGift.labelZh,
    locale,
  );

  const dialogueText =
    topic === 'rumor'
      ? pickBilingualText(activeNpc.dialogue.rumor, activeNpc.dialogue.rumorZh, locale)
      : topic === 'lore'
        ? pickBilingualText(activeNpc.dialogue.lore, activeNpc.dialogue.loreZh, locale)
        : pickBilingualText(activeNpc.dialogue.greeting, activeNpc.dialogue.greetingZh, locale);

  const topics: readonly { readonly id: NpcDialogueTopic; readonly label: string }[] = [
    { id: 'greeting', label: messages.town.topicGreeting },
    { id: 'rumor', label: messages.town.topicRumor },
    { id: 'lore', label: messages.town.topicLore },
  ];

  return (
    <div data-testid="town-npcs-panel" className="flex flex-col gap-3">
      {/* Resident NPC Portrait Cards */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {residents.map((npc) => {
          const selected = npc.id === activeNpc.id;
          const talked = talkedSet.has(npc.id);
          const npcName = pickBilingualText(npc.name, npc.nameZh, locale);
          const roleLabel = messages.town.npcRoleLabels[npc.role];
          return (
            <button
              key={npc.id}
              type="button"
              data-testid={`town-npc-card-${npc.id}`}
              aria-pressed={selected}
              onClick={() => {
                setSelectedNpcId(npc.id);
                setTopic('greeting');
              }}
              style={{ borderColor: selected ? '#F4C430' : undefined }}
              className={`group relative flex cursor-pointer flex-col items-center overflow-hidden rounded-xl border-[2.5px] p-2 text-center shadow-[0_3px_0_#12100e] transition-transform duration-150 hover:-translate-y-0.5 ${
                selected
                  ? 'bg-gradient-to-b from-[#332712] to-[#1a140c] ring-1 ring-inset ring-[#F4C430]/70'
                  : 'border-[#181412] bg-gradient-to-b from-[#202d25] to-[#111914] ring-1 ring-inset ring-[#d4a44a]/24 hover:border-[#d4a44a]'
              }`}
            >
              <span
                aria-hidden="true"
                className="absolute inset-x-0 top-0 h-[3px]"
                style={{ backgroundColor: npc.accentHex }}
              />
              <span
                className={`absolute right-1.5 top-2 inline-flex items-center gap-0.5 rounded-[5px] border border-[#181412] px-1.5 py-[1px] text-[9px] font-black shadow-[0_1px_0_#12100e] ${
                  talked ? 'bg-[#0f3322] text-[#5ee08d]' : 'bg-[#3f2c0c] text-[#fde047]'
                }`}
              >
                <ArenaIcon name={talked ? 'check' : 'star'} size={9} />
                <span>
                  {talked ? messages.town.giftClaimedBadge : messages.town.giftReadyBadge}
                </span>
              </span>

              <div
                className="mt-4 flex h-20 w-20 items-end justify-center overflow-hidden rounded-xl border-2 border-[#181412] shadow-[inset_0_2px_6px_rgba(0,0,0,0.65)]"
                style={{
                  background: `radial-gradient(circle at 50% 35%, ${npc.accentHex}44 0%, #171e1a 68%, #0b110d 100%)`,
                }}
              >
                <img
                  {...resolveAssetImgProps(npc.portraitPath)}
                  alt={npcName}
                  className="h-full w-full object-contain object-bottom drop-shadow-[0_3px_4px_rgba(0,0,0,0.65)] select-none"
                />
              </div>

              <div className="mt-1.5 flex items-center justify-center gap-1">
                <NpcRoleGlyph role={npc.role} size={13} className="shrink-0" />
                <span className="truncate text-[12px] font-black text-[#FFFDF5]">{npcName}</span>
              </div>
              <span
                style={{ color: npc.accentHex }}
                className="truncate text-[10px] font-extrabold uppercase tracking-[0.03em]"
              >
                {roleLabel}
              </span>
            </button>
          );
        })}
      </div>

      {/* Forged RPG Dialogue Box */}
      <section
        data-testid="town-npc-dialogue-box"
        className="va-overworld-scroll-plaque relative grid grid-cols-1 gap-4 rounded-2xl p-4 sm:grid-cols-[152px_1fr] sm:items-end"
      >
        <PlaqueCornerRivets gilded />

        <div className="relative z-10 mx-auto flex flex-col items-center sm:mx-0">
          <div
            className="flex h-36 w-36 items-end justify-center overflow-hidden rounded-2xl border-[2.5px] border-[#181412] shadow-[0_4px_0_#12100e]"
            style={{
              background: `radial-gradient(circle at 50% 30%, ${activeNpc.accentHex}55 0%, #1d1812 68%, #0e0c09 100%)`,
            }}
          >
            <img
              {...resolveAssetImgProps(activeNpc.portraitPath)}
              alt={activeName}
              className="h-full w-full object-contain object-bottom drop-shadow-[0_4px_6px_rgba(0,0,0,0.72)] select-none"
            />
          </div>
          <span
            style={{ color: activeNpc.accentHex }}
            className="mt-2 inline-flex items-center gap-1 rounded-[7px] border-2 border-[#181412] bg-[#14110c] px-2.5 py-0.5 text-[10.5px] font-black shadow-[0_2px_0_#12100e]"
          >
            <NpcRoleGlyph role={activeNpc.role} size={13} />
            <span>{messages.town.npcRoleLabels[activeNpc.role]}</span>
          </span>
        </div>

        <div className="relative z-10 flex min-w-0 flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3
                className="va-cel-ink-text-sm truncate text-[18px] font-black text-[#FEF08A]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {activeName}
              </h3>
              <p className="truncate text-[11.5px] font-bold text-[#D7CAB4]">{activeTitle}</p>
            </div>

            <div
              role="tablist"
              aria-label={activeName}
              className="flex flex-wrap gap-1 rounded-xl border-2 border-[#181412] bg-[#120f0b] p-1 shadow-[inset_0_2px_3px_rgba(0,0,0,0.65)]"
            >
              {topics.map((t) => {
                const isSelected = topic === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    role="tab"
                    data-testid={`town-npc-topic-${t.id}`}
                    aria-selected={isSelected}
                    onClick={() => setTopic(t.id)}
                    className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-extrabold transition-[background-color,color] duration-150 ${
                      isSelected
                        ? 'border border-[#181412] bg-[#D4A44A] text-[#181412] shadow-[0_2px_0_#12100e]'
                        : 'text-[#D7CAB4] hover:text-[#FFFDF5]'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>
          </div>

          <blockquote className="rounded-xl border-2 border-[#181412] bg-[#121914] px-4 py-3 text-[13.5px] leading-relaxed font-semibold text-[#FFFDF5] shadow-[inset_0_2px_4px_rgba(0,0,0,0.55)]">
            “{dialogueText}”
          </blockquote>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex items-center gap-2 rounded-lg border-2 border-[#181412] bg-[#1b150d] px-2.5 py-1 text-[11px] font-extrabold">
              <span className="text-[#D7CAB4]">{messages.town.firstTalkGiftLabel}:</span>
              <span className={activeTalked ? 'text-[#5ee08d]' : 'text-[#F4C430]'}>
                {activeGiftLabel}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid={`town-npc-service-${activeNpc.id}`}
                onClick={() => onNavigateService(activeNpc.serviceKind)}
                className="va-hardware-switch inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11.5px] font-extrabold"
              >
                <ArenaIcon name="chevronRight" size={13} className="text-[#F4C430]" />
                <span>{messages.town.npcServiceShortcut[activeNpc.serviceKind]}</span>
              </button>

              <button
                type="button"
                data-testid={`town-talk-npc-${activeNpc.id}`}
                disabled={!isHost}
                onClick={() => onTalkNpc(activeNpc.id)}
                className={`${
                  activeTalked ? 'va-btn-brawler-slate' : 'va-btn-brawler-gold'
                } inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[12px] font-black disabled:cursor-default disabled:opacity-45`}
              >
                <ArenaIcon name={activeTalked ? 'check' : 'spark'} size={13} />
                <span>
                  {activeTalked ? messages.town.talkGreetAction : messages.town.talkGiftAction}
                </span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {localResident && (
        <section
          data-testid={`town-local-resident-${localResident.id}`}
          className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#181412] bg-[#141d17] p-3 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/30"
        >
          <img
            {...resolveAssetImgProps(localResident.portraitPath)}
            alt={pickBilingualText(localResident.name, localResident.nameZh, locale)}
            className="h-14 w-14 shrink-0 rounded-xl border-2 border-[#181412] bg-[#0c140f] object-contain"
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13px] font-black text-[#fef08a]">
                {pickBilingualText(localResident.name, localResident.nameZh, locale)}
              </span>
              <span
                style={{ color: localResident.accentHex }}
                className="rounded border border-[#181412] bg-[#0e1511] px-1.5 py-0.5 text-[10px] font-extrabold"
              >
                {messages.loreExpansion.walkableTown.localResidentBadge} ·{' '}
                {pickBilingualText(localResident.role, localResident.roleZh, locale)}
              </span>
            </div>
            <p className="mt-1 text-[12px] text-[#fffdf5]/90">
              “
              {cycle === 'chronicle_1'
                ? pickBilingualText(localResident.barkCycle1, localResident.barkCycle1Zh, locale)
                : pickBilingualText(localResident.barkCycle2, localResident.barkCycle2Zh, locale)}
              ”
            </p>
          </div>
          <button
            type="button"
            data-testid={`town-talk-npc-${localResident.id}`}
            disabled={!isHost}
            onClick={() => onTalkNpc(localResident.id)}
            className="va-btn-brawler-slate inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl px-3 py-1.5 text-[11.5px] font-black disabled:cursor-default disabled:opacity-45"
          >
            <ArenaIcon name={talkedSet.has(localResident.id) ? 'check' : 'spark'} size={12} />
            <span>{messages.town.talkGreetAction}</span>
          </button>
        </section>
      )}
    </div>
  );
}

export const TownNpcPlazaPanel = memo(TownNpcPlazaPanelInner);
