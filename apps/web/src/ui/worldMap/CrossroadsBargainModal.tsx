import { gameMenuScope } from '../shared/gameKeyboard.js';
import { WISH_WIRE_MAX_LEN, getSovereignSealDef } from '@monkeys-law/shared';
import type { PackedCrossroadsState, PackedPveState } from '@monkeys-law/shared';
import { memo, useState } from 'react';
import type { FormEvent, JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { useDeviceCapabilities } from '../mobile/useDeviceCapabilities.js';
import { ArtImage } from '../primitives.js';
import { CrossroadsResolutionCard } from './CrossroadsResolutionCard.js';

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

export function resolveChroniclerPortrait(status: PackedCrossroadsState['status']): string {
  if (status === 'forging') return '/art/story/chronicler-shocked.webp';
  if (status === 'resolved') return '/art/story/chronicler-cackle.webp';
  return '/art/story/chronicler-smug.webp';
}

function CrossroadsBargainModalInner({
  pveState,
  timeLeftSec,
  isHost,
  onSubmitBargain,
  onContinueFromCrossroads,
}: CrossroadsBargainModalProps): JSX.Element | null {
  const { locale, messages } = useI18n();
  const { isShortLandscape } = useDeviceCapabilities();
  const [wishText, setWishText] = useState('');
  const crossroads = pveState.crossroads;
  if (!crossroads) return null;

  const clampedTime = Math.max(0, Math.ceil(timeLeftSec));
  const portraitSrc = resolveChroniclerPortrait(crossroads.status);
  const npcName = pickBilingualText(crossroads.npcName, crossroads.npcNameZh, locale);
  const promptText = pickBilingualText(crossroads.prompt, crossroads.promptZh, locale);
  const wishHint = pickBilingualText(crossroads.wishHint, crossroads.wishHintZh, locale);
  const resolution = crossroads.resolution;
  const paradoxText = messages.loreExpansion.crossroadsParadox;
  const choiceGridClass = crossroads.choices.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';

  const handleSubmitWish = (ev: FormEvent) => {
    ev.preventDefault();
    const trimmed = wishText.trim();
    if (!isHost || crossroads.status !== 'choosing' || trimmed.length === 0) return;
    onSubmitBargain({ customWishText: trimmed });
  };

  return (
    <div
      ref={gameMenuScope}
      role="dialog"
      aria-modal="true"
      aria-label={messages.pve.crossroadsTitle}
      data-testid="crossroads-bargain-overlay"
      style={{
        paddingTop: 'max(12px, env(safe-area-inset-top, 0px))',
        paddingBottom: 'max(12px, env(safe-area-inset-bottom, 0px))',
        paddingLeft: 'max(12px, env(safe-area-inset-left, 0px))',
        paddingRight: 'max(12px, env(safe-area-inset-right, 0px))',
      }}
      className="va-scrollbar fixed inset-0 z-[49] flex flex-col items-center overflow-y-auto bg-[var(--surface-scrim-matte)] p-3 sm:p-4"
    >
      <div
        data-testid="crossroads-bargain-card"
        className="va-pop-in relative my-auto w-full max-w-4xl shrink-0 overflow-hidden rounded-3xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#a855f7]/60"
      >
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-[#7e22ce] via-[#f4c430] to-[#38bdf8]"
        />

        {/* Header */}
        <div
          className={`flex flex-wrap items-center justify-between gap-3 border-b-2 border-[#181412] bg-gradient-to-r from-[#1c102b] via-[#221633] to-[#1a1324] px-4 sm:px-6 ${
            isShortLandscape ? 'py-2.5' : 'py-3.5'
          }`}
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex items-center gap-1 rounded-full border-2 border-[#181412] bg-[#2a210a] px-2.5 py-0.5 text-[11px] font-extrabold text-[#f4c430]">
              <ArenaIcon name="flame" size={12} className="shrink-0 text-[#fb923c]" />
              <span>{messages.pve.crossroadsTitle}</span>
            </span>
            <span className="truncate text-[13px] font-extrabold text-[#e9d5ff]">{npcName}</span>
          </div>

          <div className="flex items-center gap-2 text-[12px] font-extrabold tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-lg border-2 border-[#181412] bg-[#2a210a] px-2.5 py-0.5 text-[#f4c430]">
              <ArenaIcon name="coin" size={12} />
              <span>{pveState.partyGold ?? 0}G</span>
            </span>
            <span className="rounded-lg border-2 border-[#181412] bg-[var(--surface-input)] px-2.5 py-0.5 text-[var(--tone-warning)]">
              {messages.common.secondsShort(clampedTime)}
            </span>
          </div>
        </div>

        {/* Chronicler Portrait + NPC Prompt */}
        <div
          className={`grid grid-cols-1 gap-4 px-4 sm:grid-cols-[148px_1fr] sm:items-center sm:px-6 ${
            isShortLandscape ? 'py-3' : 'py-5'
          }`}
        >
          <div className="mx-auto flex flex-col items-center sm:mx-0">
            <div
              className={`relative overflow-hidden rounded-2xl border-[2.5px] border-[#181412] shadow-[0_4px_0_#12100e] ring-1 ring-inset ring-[#a855f7]/60 ${
                isShortLandscape ? 'h-24 w-24' : 'h-36 w-36'
              }`}
              style={{
                background:
                  'radial-gradient(circle at 50% 34%, #581c8755 0%, #1c102b 65%, #0e0916 100%)',
              }}
            >
              <ArtImage
                src={portraitSrc}
                alt={npcName}
                aspectClassName="h-full w-full aspect-square"
                fallback={
                  <div className="flex h-full w-full items-center justify-center text-[#f4c430]">
                    <ArenaIcon name="paw" size={44} />
                  </div>
                }
              />
            </div>
            <span className="mt-2 inline-flex items-center gap-1.5 rounded-full border-2 border-[#181412] bg-[#211233] px-2.5 py-0.5 text-[11px] font-extrabold text-[#d8b4fe]">
              <ArenaIcon name="paw" size={11} className="shrink-0 text-[#f4c430]" />
              <span>{npcName}</span>
            </span>
          </div>

          <div className="min-w-0">
            <p className="rounded-2xl border-2 border-[#181412] bg-[var(--surface-input)]/95 px-4 py-3 text-[15px] leading-relaxed font-medium text-[var(--ink-primary)] shadow-[0_3px_0_#12100e]">
              {promptText}
            </p>
            <p className="va-text-sm mt-2 font-semibold text-[#d8b4fe]/90">
              {messages.pve.crossroadsChoosePrompt}
            </p>
          </div>
        </div>

        {/* Status Body */}
        <div className="border-t-2 border-[#181412] px-6 py-5">
          {crossroads.status === 'choosing' && (
            <div className="flex flex-col gap-4">
              {/* 2 or 3 Preset Bargain Cards (3rd Paradox Insight styled distinctly for Chronicle II) */}
              <div className={`grid grid-cols-1 gap-3 ${choiceGridClass}`}>
                {crossroads.choices.map((choice, idx) => {
                  const isParadox = choice.tone === 'paradox_insight';
                  const sealDef = choice.grantsSealId
                    ? getSovereignSealDef(choice.grantsSealId)
                    : null;
                  const blindSpotLabel = choice.grantsBlindSpotFlag
                    ? paradoxText.blindSpotLabels[choice.grantsBlindSpotFlag]
                    : null;
                  const reqInsightLabel = choice.requiresCycle2Insight
                    ? paradoxText.blindSpotLabels[choice.requiresCycle2Insight]
                    : null;

                  return (
                    <button
                      key={choice.id}
                      type="button"
                      data-testid={`crossroads-choice-${choice.id}`}
                      data-choice-tone={choice.tone ?? 'slapstick'}
                      disabled={!isHost}
                      onClick={() => onSubmitBargain({ choiceId: choice.id })}
                      className={`group flex cursor-pointer flex-col justify-between gap-2 rounded-2xl border-[2.5px] p-4 text-left shadow-[0_3px_0_#12100e] transition-[transform,border-color,background-color] duration-150 hover:-translate-y-0.5 disabled:cursor-default disabled:opacity-70 ${
                        isParadox
                          ? 'border-[#38bdf8] bg-gradient-to-b from-[#0e2436] to-[#111927] ring-1 ring-inset ring-[#f4c430]/55 hover:border-[#fde047] hover:from-[#123149]'
                          : 'border-[#181412] bg-[var(--surface-input)] hover:border-[#f4c430] hover:bg-[var(--surface-elevated)]'
                      }`}
                    >
                      <div className="space-y-1.5">
                        {isParadox && (
                          <span
                            data-testid={`crossroads-paradox-badge-${choice.id}`}
                            className="inline-flex items-center gap-1 rounded-full border border-[#38bdf8]/60 bg-[#082f49] px-2 py-0.5 text-[10px] font-black text-[#7dd3fc]"
                          >
                            <ArenaIcon name="spark" size={11} className="shrink-0 text-[#fde047]" />
                            <span>{paradoxText.insightBadge}</span>
                          </span>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`inline-flex items-center gap-2 text-[14px] font-extrabold ${
                              isParadox
                                ? 'text-[#e0f2fe] group-hover:text-[#fde047]'
                                : 'text-[var(--ink-primary)] group-hover:text-[#f4c430]'
                            }`}
                          >
                            <ArenaIcon
                              name={isParadox ? 'star' : idx === 0 ? 'scales' : 'dice'}
                              size={16}
                              className={`shrink-0 ${isParadox ? 'text-[#38bdf8]' : 'text-[#f4c430]'}`}
                            />
                            <span>{pickBilingualText(choice.label, choice.labelZh, locale)}</span>
                          </span>
                          <ArenaIcon
                            name="chevronRight"
                            size={15}
                            className="shrink-0 text-[var(--ink-muted)]"
                          />
                        </div>
                        <p
                          className={`va-text-sm ${
                            isParadox ? 'text-[#bae6fd]/90' : 'text-[var(--ink-muted)]'
                          }`}
                        >
                          {pickBilingualText(choice.description, choice.descriptionZh, locale)}
                        </p>
                      </div>

                      {(sealDef || blindSpotLabel || reqInsightLabel) && (
                        <div className="flex flex-wrap gap-1.5 border-t border-white/10 pt-2 text-[10px] font-extrabold">
                          {sealDef && (
                            <span
                              data-testid={`crossroads-seal-tag-${choice.grantsSealId}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#f4c430]/55 bg-[#2a210a] px-2 py-0.5 text-[#fde047]"
                            >
                              <ArenaIcon name="crown" size={10} />
                              <span>
                                {paradoxText.grantsSealPrefix}{' '}
                                {pickBilingualText(sealDef.name, sealDef.nameZh, locale)}
                              </span>
                            </span>
                          )}
                          {blindSpotLabel && (
                            <span
                              data-testid={`crossroads-blindspot-tag-${choice.grantsBlindSpotFlag}`}
                              className="inline-flex items-center gap-1 rounded-md border border-[#38bdf8]/45 bg-[#0c2738] px-2 py-0.5 text-[#7dd3fc]"
                            >
                              <span>
                                {paradoxText.grantsBlindSpotPrefix} {blindSpotLabel}
                              </span>
                            </span>
                          )}
                          {reqInsightLabel && (
                            <span className="inline-flex items-center gap-1 rounded-md border border-[#a855f7]/45 bg-[#221433] px-2 py-0.5 text-[#e9d5ff]">
                              <span>
                                {paradoxText.requiresInsightPrefix} {reqInsightLabel}
                              </span>
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Free-Text Monkey's Paw Bargain Wish Input */}
              <form
                onSubmit={handleSubmitWish}
                className="rounded-2xl border-[2.5px] border-[#181412] bg-[#20190a]/92 p-4 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#f4c430]/40"
              >
                <div className="flex items-center gap-1.5 text-[12px] font-extrabold uppercase tracking-wider text-[#f4c430]">
                  <ArenaIcon name="paw" size={14} />
                  <span>{messages.pve.crossroadsCustomHeading}</span>
                </div>
                <p className="mt-1 text-[11px] text-[#f5e7b8]/85">{wishHint}</p>
                <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    data-testid="crossroads-custom-wish-input"
                    value={wishText}
                    maxLength={WISH_WIRE_MAX_LEN}
                    disabled={!isHost}
                    onChange={(ev) => setWishText(ev.target.value)}
                    placeholder={messages.pve.crossroadsWishPlaceholder}
                    className="min-w-0 flex-1 rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] px-3.5 py-2 text-[13px] font-medium text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)] focus:border-[#f4c430] focus:outline-none disabled:opacity-60"
                  />
                  <button
                    type="submit"
                    data-testid="crossroads-strike-deal-btn"
                    disabled={!isHost || wishText.trim().length === 0}
                    className="va-btn-brawler-gold va-text-sm inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-4 py-2 font-extrabold disabled:cursor-default disabled:opacity-45"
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
                <ArenaIcon name="paw" size={30} className="text-[#f4c430]" />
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
            <CrossroadsResolutionCard
              resolution={resolution}
              isHost={isHost}
              onContinueFromCrossroads={onContinueFromCrossroads}
            />
          )}
        </div>
      </div>
    </div>
  );
}

export const CrossroadsBargainModal = memo(CrossroadsBargainModalInner);
