import type { PackedCrossroadsState } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

type CrossroadsResolution = NonNullable<PackedCrossroadsState['resolution']>;

const WAVE_TWIST_LABELS: Readonly<Record<string, { readonly en: string; readonly zh: string }>> = {
  goblin_ambush: { en: 'Goblin Ambush Wave', zh: '哥布林伏击增援' },
  barrel_bonanza: { en: 'Explosive Barrel Bonanza', zh: '爆裂火药桶狂欢' },
  golden_chicken_stampede: { en: 'Golden Chicken Stampede', zh: '黄金烤鸡大暴走' },
  mini_boss_brawl: { en: 'Surprise Mini-Boss Brawl', zh: '突袭精英头目战' },
  cursed_loot_rain: { en: 'Cursed Loot Rain', zh: '诅咒宝物天降' },
  titan_feast_frenzy: { en: 'Titan Tonic Frenzy', zh: '巨神狂暴饮狂潮' },
  tax_collector_raid: { en: 'Tax Duck Collector Raid', zh: '税务鸭突击查账' },
};

export interface CrossroadsResolutionCardProps {
  readonly resolution: CrossroadsResolution;
  readonly isHost: boolean;
  readonly onContinueFromCrossroads: () => void;
}

export function CrossroadsResolutionCard({
  resolution,
  isHost,
  onContinueFromCrossroads,
}: CrossroadsResolutionCardProps): JSX.Element {
  const { locale, messages } = useI18n();

  return (
    <div data-testid="crossroads-resolution-card" className="flex flex-col gap-4">
      <div className="rounded-2xl border-2 border-[#181412] bg-[#1e170a]/95 p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/45">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[12px] font-extrabold uppercase tracking-wider text-[#f4c430]">
            {messages.pve.crossroadsVerdictTitle}
          </span>
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border border-[#181412] px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                resolution.goldDelta >= 0
                  ? 'bg-[#0e3322] text-[#5ee08d]'
                  : 'bg-[#3b1214] text-[#fca5a5]'
              }`}
            >
              <ArenaIcon name="coin" size={12} />
              <span>{messages.pve.crossroadsGoldDelta(resolution.goldDelta)}</span>
            </span>
            {resolution.waveTwist && resolution.waveTwist !== 'none' && (
              <span className="rounded-full border border-[#181412] bg-[#2a1542] px-2.5 py-0.5 text-[11px] font-extrabold text-[#e9d5ff]">
                {messages.pve.crossroadsWaveTwistLabel}:{' '}
                {WAVE_TWIST_LABELS[resolution.waveTwist]
                  ? locale === 'zh-CN'
                    ? WAVE_TWIST_LABELS[resolution.waveTwist]!.zh
                    : WAVE_TWIST_LABELS[resolution.waveTwist]!.en
                  : resolution.waveTwist}
              </span>
            )}
          </div>
        </div>
        <p className="mt-2 text-[14px] leading-relaxed font-semibold text-[var(--ink-primary)]">
          {pickBilingualText(resolution.summary, resolution.summaryZh, locale)}
        </p>
      </div>

      {resolution.forgedGear && (
        <div className="rounded-2xl border-[2.5px] border-[#181412] bg-gradient-to-br from-[#241338] to-[#150d21] p-4 shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#a855f7]/70">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 text-[11px] font-extrabold uppercase tracking-wider text-[#f4c430]">
              <ArenaIcon name="spark" size={12} />
              <span>{messages.pve.crossroadsForgedRewardLabel}</span>
            </span>
            <span className="rounded-full border border-[#181412] bg-[#581c87] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#f5d0fe]">
              {resolution.forgedGear.slot} · {resolution.forgedGear.element}
            </span>
          </div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[16px] font-extrabold text-white">
            <ArenaIcon name="paw" size={16} className="shrink-0 text-[#f4c430]" />
            <span>
              {pickBilingualText(resolution.forgedGear.name, resolution.forgedGear.nameZh, locale)}
            </span>
          </div>
          <p className="mt-1 text-[12px] text-[#e9d5ff]/90">
            {pickBilingualText(
              resolution.forgedGear.flavor,
              resolution.forgedGear.flavorZh,
              locale,
            )}
          </p>
          <p className="mt-1.5 text-[11px] font-bold text-[#fca5a5]">
            {messages.pve.crossroadsCurseLabel}:{' '}
            {pickBilingualText(
              resolution.forgedGear.curseSummary,
              resolution.forgedGear.curseSummaryZh,
              locale,
            )}
          </p>
        </div>
      )}

      <div className="flex justify-end">
        {isHost ? (
          <button
            type="button"
            data-testid="crossroads-return-map-btn"
            onClick={onContinueFromCrossroads}
            className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-5 py-2.5 font-extrabold"
          >
            <ArenaIcon name="map" size={16} />
            <span>{messages.pve.crossroadsReturnMap}</span>
          </button>
        ) : (
          <span className="va-text-sm font-semibold text-[var(--ink-muted)]">
            {messages.pve.crossroadsHostOnly}
          </span>
        )}
      </div>
    </div>
  );
}
