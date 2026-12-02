import type { FormEvent, JSX, RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import { DEFAULT_PLAY_NETWORK_MODE } from '../playNetworkMode.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { ArtImage } from '../primitives.js';
import { DesktopUpdateControls } from './DesktopUpdateControls.js';
import { StartJoinRoomPanel } from './StartJoinRoomPanel.js';
import { StartOnlineHostControls } from './StartOnlineHostControls.js';
import type { DesktopUpdates } from './useDesktopUpdates.js';

export interface StartMenuColumnProps {
  readonly desktopUpdates?: DesktopUpdates | null;
  readonly joinCodeInput: string;
  readonly onChangeJoinCode: (code: string) => void;
  readonly joinExpanded: boolean;
  readonly onSetJoinExpanded: (expanded: boolean) => void;
  readonly joinInputRef: RefObject<HTMLInputElement | null>;
  readonly onLaunchArena: () => void;
  readonly onLaunchCoopStory: () => void;
  readonly onJoinByCode: (ev: FormEvent) => void;
  readonly onSpectateByCode?: () => void;
  readonly onOpenCodex: () => void;
  readonly onOpenControls: () => void;
  readonly connectingAction: boolean;
  readonly errorBanner: string | null;
  readonly onDismissError: () => void;
  readonly completedChaptersCount: number;
  readonly totalChaptersCount: number;
  readonly playNetworkMode?: PlayNetworkMode;
  readonly hostAsSpectator?: boolean;
  readonly onToggleHostAsSpectator?: () => void;
  readonly compactLandscape?: boolean;
  readonly onChangePlayNetworkMode?: (mode: PlayNetworkMode) => void;
}

export function StartMenuColumn({
  desktopUpdates,
  joinCodeInput,
  onChangeJoinCode,
  joinExpanded,
  onSetJoinExpanded,
  joinInputRef,
  onLaunchArena,
  onLaunchCoopStory,
  onJoinByCode,
  onSpectateByCode,
  onOpenCodex,
  onOpenControls,
  connectingAction,
  errorBanner,
  onDismissError,
  completedChaptersCount,
  totalChaptersCount,
  playNetworkMode = DEFAULT_PLAY_NETWORK_MODE,
  hostAsSpectator = false,
  onToggleHostAsSpectator,
  compactLandscape = false,
  onChangePlayNetworkMode,
}: StartMenuColumnProps): JSX.Element {
  const { locale, messages } = useI18n();
  const localSolo = playNetworkMode === 'local_solo';
  const storySubline =
    completedChaptersCount > 0
      ? messages.startScreen.storyModeProgress(completedChaptersCount, totalChaptersCount)
      : localSolo
        ? messages.startScreen.soloStoryDesc(totalChaptersCount)
        : messages.startScreen.storyModeDesc(totalChaptersCount);

  return (
    <div
      className={`pointer-events-auto flex w-full flex-col justify-between ${
        compactLandscape ? 'mt-0' : 'va-start-menu mt-3'
      }`}
    >
      <header className="va-pop-in pointer-events-auto lg:pt-2">
        <div className={`flex items-center ${compactLandscape ? 'gap-2' : 'gap-3 sm:gap-4'}`}>
          <div
            className={`shrink-0 overflow-hidden rounded-full border-2 border-[#d2b580] bg-[#302b24] shadow-[0_2px_0_#30241d] ${
              compactLandscape ? 'h-9 w-9' : 'h-14 w-14 sm:h-[72px] sm:w-[72px]'
            }`}
          >
            <ArtImage
              src="/art/referee-forge-medallion.webp"
              alt={messages.startScreen.refereeMedallionAlt}
              aspectClassName="h-full w-full"
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[#18291f] text-[#f4c430]">
                  <ArenaIcon name="paw" size={compactLandscape ? 18 : 28} />
                </div>
              }
            />
          </div>
          <div className="min-w-0">
            <h1
              className={`va-title-wordmark ${compactLandscape ? '!text-[1.6rem] !leading-none' : ''}`}
            >
              {messages.app.brandTitle}
            </h1>
          </div>
        </div>

        {!compactLandscape && (
          <p className="va-text-body mt-2.5 max-w-[44ch] text-pretty font-bold text-[#f5f7f0] [text-shadow:0_2px_0_#09120c,0_4px_14px_rgba(4,10,6,0.78)] lg:w-[460px]">
            {localSolo ? messages.startScreen.soloTagline : messages.startScreen.tagline}
          </p>
        )}
        {desktopUpdates && <DesktopUpdateControls updates={desktopUpdates} location="home" />}
      </header>

      {!compactLandscape && (
        <div className="min-h-[84px] flex-1 sm:min-h-[128px] lg:hidden" aria-hidden="true" />
      )}

      <section
        aria-label={messages.startScreen.mainMenuAria}
        className={`pointer-events-auto flex flex-col ${
          compactLandscape ? 'mt-1.5 gap-1.5 py-0' : 'va-start-actions my-auto gap-3 py-4'
        }`}
      >
        {errorBanner && (
          <div
            role="alert"
            className="va-pop-in va-text-sm flex items-center justify-between gap-3 rounded-xl border-2 border-[#09120c] border-l-[6px] border-l-[var(--tone-danger)] bg-[#231616]/96 px-3.5 py-2.5 font-semibold text-[var(--ink-primary)] shadow-[0_4px_0_#09120c]"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ArenaIcon name="alert" size={16} className="shrink-0 text-[var(--tone-danger)]" />
              <span className="break-words">{errorBanner}</span>
            </span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label={messages.app.dismissErrorAria}
              className="inline-flex min-h-8 min-w-8 h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] transition-[color,border-color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <ArenaIcon name="close" size={14} />
            </button>
          </div>
        )}

        <StartOnlineHostControls
          playNetworkMode={playNetworkMode}
          onChangePlayNetworkMode={(next) => onChangePlayNetworkMode?.(next)}
          hostAsSpectator={hostAsSpectator}
          onToggleHostAsSpectator={() => onToggleHostAsSpectator?.()}
          roomCodePreview={joinCodeInput}
          disabled={connectingAction}
          compactLandscape={compactLandscape}
        />

        <div className="px-1">
          <button
            type="button"
            data-game-initial
            disabled={connectingAction}
            onClick={(ev) => {
              onLaunchArena();
              ev.currentTarget.blur();
            }}
            className={`va-arcade-slab va-arcade-btn-primary group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#09120c] text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55 ${
              compactLandscape ? 'min-h-10 px-2.5 py-1.5' : 'px-4 py-3.5'
            }`}
          >
            <span className={`relative flex items-center ${compactLandscape ? 'gap-2' : 'gap-3'}`}>
              <span
                className={`flex shrink-0 items-center justify-center rounded-sm bg-[#6e3024] text-[#ffe6b8] ${
                  compactLandscape ? 'h-8 w-8' : 'h-11 w-11'
                }`}
              >
                <ArenaIcon name="play" size={compactLandscape ? 16 : 20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span
                    className={`truncate font-black text-white [text-shadow:0_2px_0_rgba(9,18,12,0.55)] ${
                      compactLandscape ? 'text-[14.5px] leading-tight' : 'va-text-heading'
                    }`}
                  >
                    {connectingAction
                      ? messages.app.enteringArena
                      : messages.startScreen.arenaModeTitle}
                  </span>
                  <span className="shrink-0 rounded-md border border-[#09120c] bg-[#09120c]/35 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#fef08a]">
                    {localSolo
                      ? pickBilingualText('VS BOTS', '对战电脑', locale)
                      : pickBilingualText('PVP CHAOS', '乱斗竞技', locale)}
                  </span>
                </span>
                <span
                  className={`mt-0.5 block truncate font-semibold text-[#ffe8df] ${
                    compactLandscape ? 'text-[11px] leading-tight' : 'va-text-sm'
                  }`}
                >
                  {localSolo
                    ? messages.startScreen.soloArenaDesc
                    : messages.startScreen.arenaModeDesc}
                </span>
              </span>
              <ArenaIcon
                name="chevronRight"
                size={compactLandscape ? 16 : 20}
                className="shrink-0 text-white transition-[transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              />
            </span>
          </button>
        </div>

        <div className="px-1">
          <button
            type="button"
            disabled={connectingAction}
            onClick={(ev) => {
              onLaunchCoopStory();
              ev.currentTarget.blur();
            }}
            className={`va-arcade-slab va-arcade-btn-story group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#09120c] text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55 ${
              compactLandscape ? 'min-h-10 px-2.5 py-1.5' : 'px-4 py-3'
            }`}
          >
            <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-[#c6a36a]" />
            <span
              className={`relative flex items-center pl-1.5 ${
                compactLandscape ? 'gap-2' : 'gap-3'
              }`}
            >
              <span
                className={`flex shrink-0 items-center justify-center rounded-sm bg-[#272d25] text-[#e2c480] ${
                  compactLandscape ? 'h-8 w-8' : 'h-10 w-10'
                }`}
              >
                <ArenaIcon name="crown" size={compactLandscape ? 16 : 19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span
                    className={`truncate font-black text-[#f5f7f0] ${
                      compactLandscape ? 'text-[14.5px] leading-tight' : 'va-text-heading'
                    }`}
                  >
                    {localSolo
                      ? messages.startScreen.soloStoryTitle
                      : messages.startScreen.storyModeTitle}
                  </span>
                  <span className="shrink-0 rounded-md border border-[#f4c430]/70 bg-[#2a210a] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#f4c430]">
                    {pickBilingualText('EXPEDITION', '远征战役', locale)}
                  </span>
                </span>
                <span
                  className={`mt-0.5 block truncate font-semibold text-[#f4d474] ${
                    compactLandscape ? 'text-[11px] leading-tight' : 'va-text-sm'
                  }`}
                >
                  {storySubline}
                </span>
              </span>
              <ArenaIcon
                name="chevronRight"
                size={compactLandscape ? 16 : 20}
                className="shrink-0 text-[#f4c430] transition-[transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              />
            </span>
          </button>
        </div>

        <div className="px-1">
          <StartJoinRoomPanel
            joinCodeInput={joinCodeInput}
            onChangeJoinCode={onChangeJoinCode}
            joinExpanded={joinExpanded}
            onSetJoinExpanded={onSetJoinExpanded}
            joinInputRef={joinInputRef}
            onJoinByCode={onJoinByCode}
            {...(onSpectateByCode ? { onSpectateByCode } : {})}
            connectingAction={connectingAction}
            compactLandscape={compactLandscape}
          />
        </div>

        <div className={`grid grid-cols-2 px-1 ${compactLandscape ? 'gap-1.5' : 'gap-2'}`}>
          <button
            type="button"
            onClick={(ev) => {
              onOpenCodex();
              ev.currentTarget.blur();
            }}
            className={`va-arcade-tile flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430] ${
              compactLandscape ? 'min-h-9 px-2.5 py-1.5' : 'min-h-10 px-3 py-2'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <ArenaIcon name="star" size={15} className="shrink-0 text-[#f4c430]" />
              <span
                className={`truncate font-extrabold text-[var(--ink-primary)] ${compactLandscape ? 'text-[12.5px]' : 'va-text-body'}`}
              >
                {messages.startScreen.codexButton}
              </span>
            </span>
            <span className="va-text-sm shrink-0 font-bold tabular-nums text-[var(--ink-muted)]">
              {messages.startScreen.codexProgress(completedChaptersCount, totalChaptersCount)}
            </span>
          </button>

          <button
            type="button"
            onClick={(ev) => {
              onOpenControls();
              ev.currentTarget.blur();
            }}
            className={`va-arcade-tile flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tone-info)] ${
              compactLandscape ? 'min-h-9 px-2.5 py-1.5' : 'min-h-10 px-3 py-2'
            }`}
          >
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <ArenaIcon name="keyboard" size={15} className="shrink-0 text-[var(--tone-info)]" />
              <span
                className={`truncate font-extrabold text-[var(--ink-primary)] ${compactLandscape ? 'text-[12.5px]' : 'va-text-body'}`}
              >
                {messages.startScreen.controlsButton}
              </span>
            </span>
            <ArenaIcon name="chevronRight" size={15} className="shrink-0 text-[var(--ink-muted)]" />
          </button>
        </div>
      </section>

      {!compactLandscape && (
        <footer className="hidden lg:block">
          <p className="va-text-sm font-semibold text-[#dceade]/90 [text-shadow:0_2px_0_#09120c]">
            {messages.startScreen.footerHint}
          </p>
        </footer>
      )}
    </div>
  );
}
