import { WISH_WIRE_MAX_LEN } from '@monkeys-law/shared';
import type { PackedCrossroadsState, PackedPveState } from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { ArtImage } from '../primitives.js';

export interface CrossroadsBargainModalProps {
  readonly pveState: PackedPveState;
  readonly timeLeftSec: number;
  readonly isHost: boolean;
  readonly onSubmitBargain: (payload: {
    readonly choiceId?: string;
    readonly customWishText?: string;
  }) => void;
  readonly onContinueFromCrossroads: () => void;
}

const WAVE_TWIST_LABELS: Readonly<Record<string, { readonly en: string; readonly zh: string }>> = {
  goblin_ambush: { en: 'Goblin Ambush Wave', zh: '哥布林伏击增援' },
  barrel_bonanza: { en: 'Explosive Barrel Bonanza', zh: '爆裂火药桶狂欢' },
  golden_chicken_stampede: { en: 'Golden Chicken Stampede', zh: '黄金烤鸡大暴走' },
  mini_boss_brawl: { en: 'Surprise Mini-Boss Brawl', zh: '突袭精英头目战' },
  cursed_loot_rain: { en: 'Cursed Loot Rain', zh: '诅咒宝物天降' },
  titan_feast_frenzy: { en: 'Titan Tonic Frenzy', zh: '巨神狂暴饮狂潮' },
  tax_collector_raid: { en: 'Tax Duck Collector Raid', zh: '税务鸭突击查账' },
};

export function resolveChroniclerPortrait(status: PackedCrossroadsState['status']): string {
  if (status === 'forging') return '/art/story/chronicler-shocked.png';
  if (status === 'resolved') return '/art/story/chronicler-cackle.png';
  return '/art/story/chronicler-smug.png';
}

function CrossroadsBargainModalInner({
  pveState,
  timeLeftSec,
  isHost,
  onSubmitBargain,
  onContinueFromCrossroads,
}: CrossroadsBargainModalProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  const [wishText, setWishText] = useState('');
  const crossroads = pveState.crossroads;
  if (!crossroads) return null;

  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));
  const portraitSrc = resolveChroniclerPortrait(crossroads.status);
  const npcName = pickBilingualText(crossroads.npcName, crossroads.npcNameZh, locale);
  const promptText = pickBilingualText(crossroads.prompt, crossroads.promptZh, locale);
  const wishHint = pickBilingualText(crossroads.wishHint, crossroads.wishHintZh, locale);
  const resolution = crossroads.resolution;

  const handleSubmitWish = (ev: FormEvent) => {
    ev.preventDefault();
    const trimmed = wishText.trim();
    if (!isHost || crossroads.status !== 'choosing' || trimmed.length === 0) return;
    onSubmitBargain({ customWishText: trimmed });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.crossroadsTitle}
      className="fixed inset-0 z-45 flex items-center justify-center overflow-y-auto bg-[#07100a]/86 p-4 backdrop-blur-xs"
    >
      <div className="va-pop-in relative w-full max-w-3xl overflow-hidden rounded-3xl border-2 border-[#a855f7]/70 bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-[#f4c430]/45">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] bg-gradient-to-r from-[#1c102b] via-[#221633] to-[#1a1324] px-6 py-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border border-[#f4c430]/60 bg-[#2a210a] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f4c430]">
              <span aria-hidden="true">🔥</span>
              <span>{messages.pve.crossroadsTitle}</span>
            </span>
            <span className="truncate text-[13px] font-extrabold text-[#e9d5ff]">
              {crossroads.npcEmoji} {npcName}
            </span>
          </div>

          <div className="flex items-center gap-2 text-[12px] font-extrabold tabular-nums">
            <span className="rounded-lg border border-[#f4c430]/55 bg-[#2a210a] px-2.5 py-0.5 text-[#f4c430]">
              🪙 {pveState.partyGold ?? 0}G
            </span>
            <span className="rounded-lg border border-[var(--border-strong)] bg-[var(--surface-input)] px-2.5 py-0.5 text-[var(--tone-warning)]">
              {messages.common.secondsShort(clampedTime)}
            </span>
          </div>
        </div>

        {/* Chronicler Portrait + NPC Prompt */}
        <div className="grid grid-cols-1 gap-5 px-6 py-5 sm:grid-cols-[148px_1fr] sm:items-center">
          <div className="mx-auto flex flex-col items-center sm:mx-0">
            <div className="relative h-36 w-36 overflow-hidden rounded-2xl border-2 border-[#a855f7] bg-[#140d1e] shadow-[0_0_24px_rgba(168,85,247,0.35)]">
              <ArtImage
                src={portraitSrc}
                alt={npcName}
                aspectClassName="h-full w-full aspect-square"
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-4xl">
                    {crossroads.npcEmoji}
                  </div>
                }
              />
            </div>
            <span className="mt-2 inline-flex items-center gap-1 rounded-full border border-[#a855f7]/55 bg-[#211233] px-2.5 py-0.5 text-[11px] font-extrabold text-[#d8b4fe]">
              <span aria-hidden="true">{crossroads.npcEmoji}</span>
              <span>{npcName}</span>
            </span>
          </div>

          <div className="min-w-0">
            <p className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-input)]/90 px-4 py-3 text-[15px] leading-relaxed font-medium text-[var(--ink-primary)]">
              {promptText}
            </p>
            <p className="va-text-sm mt-2 font-semibold text-[#d8b4fe]/90">
              {messages.pve.crossroadsChoosePrompt}
            </p>
          </div>
        </div>

        {/* Status Body */}
        <div className="border-t border-[var(--border-hairline)] px-6 py-5">
          {crossroads.status === 'choosing' && (
            <div className="flex flex-col gap-4">
              {/* 2 Illustrated Preset Bargain Cards */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {crossroads.choices.map((choice, idx) => (
                  <button
                    key={choice.id}
                    type="button"
                    data-testid={`crossroads-choice-${choice.id}`}
                    disabled={!isHost}
                    onClick={() => onSubmitBargain({ choiceId: choice.id })}
                    className="group flex cursor-pointer flex-col justify-between gap-2 rounded-2xl border-2 border-[#a855f7]/45 bg-[var(--surface-input)] p-4 text-left transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 hover:border-[#f4c430] hover:bg-[var(--surface-elevated)] disabled:cursor-default disabled:opacity-70"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[14px] font-extrabold text-[var(--ink-primary)] group-hover:text-[#f4c430]">
                        {idx === 0 ? '⚖️' : '🎲'}{' '}
                        {pickBilingualText(choice.label, choice.labelZh, locale)}
                      </span>
                      <ArenaIcon
                        name="chevronRight"
                        size={15}
                        className="shrink-0 text-[var(--ink-muted)]"
                      />
                    </div>
                    <p className="va-text-sm text-[var(--ink-muted)]">
                      {pickBilingualText(choice.description, choice.descriptionZh, locale)}
                    </p>
                  </button>
                ))}
              </div>

              {/* Free-Text Monkey's Paw Bargain Wish Input */}
              <form
                onSubmit={handleSubmitWish}
                className="rounded-2xl border border-[#f4c430]/55 bg-[#20190a]/80 p-4"
              >
                <div className="flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-[#f4c430]">
                  <ArenaIcon name="paw" size={14} />
                  <span>{messages.pve.crossroadsCustomHeading}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#f5e7b8]/80">{wishHint}</p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    data-testid="crossroads-custom-wish-input"
                    value={wishText}
                    maxLength={WISH_WIRE_MAX_LEN}
                    disabled={!isHost}
                    onChange={(ev) => setWishText(ev.target.value)}
                    placeholder={messages.pve.crossroadsWishPlaceholder}
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3.5 py-2 text-[13px] font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#f4c430] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    data-testid="crossroads-strike-deal-btn"
                    disabled={!isHost || wishText.trim().length === 0}
                    className="va-text-sm inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#f4c430] px-4 py-2 font-extrabold text-[#111c15] shadow-[var(--shadow-cta)] hover:bg-[#fde047] disabled:cursor-default disabled:opacity-45"
                  >
                    <ArenaIcon name="spark" size={14} />
                    <span>{messages.pve.crossroadsStrikeDeal}</span>
                  </button>
                </div>
                {!isHost && (
                  <p className="mt-2 text-[11px] font-semibold text-[var(--ink-muted)]">
                    {messages.pve.crossroadsHostOnly}
                  </p>
                )}
              </form>
            </div>
          )}

          {crossroads.status === 'forging' && (
            <div
              data-testid="crossroads-forging-state"
              className="flex flex-col items-center justify-center gap-3 py-6 text-center"
            >
              <div className="relative flex h-16 w-16 items-center justify-center">
                <div
                  aria-hidden="true"
                  className="va-orbit-spin absolute inset-0 rounded-full border-2 border-dashed border-[#f4c430]"
                />
                <span aria-hidden="true" className="text-3xl">
                  🐾
                </span>
              </div>
              <h3 className="va-text-heading text-[#f4c430]">
                {messages.pve.crossroadsForgingTitle}
              </h3>
              <p className="va-text-sm text-[var(--ink-muted)]">
                {messages.pve.crossroadsForgingSubtitle}
              </p>
            </div>
          )}

          {crossroads.status === 'resolved' && resolution && (
            <div data-testid="crossroads-resolution-card" className="flex flex-col gap-4">
              <div className="rounded-2xl border border-[#f4c430]/65 bg-[#1e170a]/90 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[12px] font-extrabold uppercase tracking-wider text-[#f4c430]">
                    {messages.pve.crossroadsVerdictTitle}
                  </span>
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold tabular-nums ${
                        resolution.goldDelta >= 0
                          ? 'bg-[#10b981]/20 text-[#34d399]'
                          : 'bg-[#ef4444]/20 text-[#fca5a5]'
                      }`}
                    >
                      🪙 {messages.pve.crossroadsGoldDelta(resolution.goldDelta)}
                    </span>
                    {resolution.waveTwist && resolution.waveTwist !== 'none' && (
                      <span className="rounded-full border border-[#a855f7]/65 bg-[#2a1542] px-2.5 py-0.5 text-[11px] font-extrabold text-[#e9d5ff]">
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
                <div className="rounded-2xl border-2 border-[#a855f7] bg-gradient-to-br from-[#241338] to-[#150d21] p-4 shadow-[0_0_24px_rgba(168,85,247,0.3)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#f4c430]">
                      ✨ {messages.pve.crossroadsForgedRewardLabel}
                    </span>
                    <span className="rounded-full bg-[#581c87] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-[#f5d0fe]">
                      {resolution.forgedGear.slot} · {resolution.forgedGear.element}
                    </span>
                  </div>
                  <div className="mt-1.5 text-[16px] font-extrabold text-white">
                    🐾{' '}
                    {pickBilingualText(
                      resolution.forgedGear.name,
                      resolution.forgedGear.nameZh,
                      locale,
                    )}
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
                    className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-5 py-2.5 font-extrabold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] hover:bg-[var(--accent-hover)]"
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
          )}
        </div>
      </div>
    </div>
  );
}

export const CrossroadsBargainModal = memo(CrossroadsBargainModalInner);
