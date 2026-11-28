import type { FormEvent, JSX, RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { ArtImage } from '../primitives.js';
import { StartNetworkModeSwitch } from './StartNetworkModeSwitch.js';

export interface StartMenuColumnProps {
  readonly joinCodeInput: string;
  readonly onChangeJoinCode: (code: string) => void;
  readonly joinExpanded: boolean;
  readonly onSetJoinExpanded: (expanded: boolean) => void;
  readonly joinInputRef: RefObject<HTMLInputElement | null>;
  readonly onLaunchArena: () => void;
  readonly onLaunchCoopStory: () => void;
  readonly onJoinByCode: (ev: FormEvent) => void;
  readonly onOpenCodex: () => void;
  readonly onOpenControls: () => void;
  readonly connectingAction: boolean;
  readonly errorBanner: string | null;
  readonly onDismissError: () => void;
  readonly completedChaptersCount: number;
  readonly totalChaptersCount: number;
  readonly playNetworkMode?: PlayNetworkMode;
  readonly onChangePlayNetworkMode?: (mode: PlayNetworkMode) => void;
}

export function StartMenuColumn({
  joinCodeInput,
  onChangeJoinCode,
  joinExpanded,
  onSetJoinExpanded,
  joinInputRef,
  onLaunchArena,
  onLaunchCoopStory,
  onJoinByCode,
  onOpenCodex,
  onOpenControls,
  connectingAction,
  errorBanner,
  onDismissError,
  completedChaptersCount,
  totalChaptersCount,
  playNetworkMode = 'online',
  onChangePlayNetworkMode,
}: StartMenuColumnProps): JSX.Element {
  const { locale, messages } = useI18n();
  const storySubline =
    completedChaptersCount > 0
      ? messages.startScreen.storyModeProgress(completedChaptersCount, totalChaptersCount)
      : messages.startScreen.storyModeDesc;

  return (
    <div className="pointer-events-none mt-3 flex w-full flex-col justify-between lg:mt-0 lg:w-[408px] lg:shrink-0 xl:w-[432px]">
      <header className="va-pop-in pointer-events-auto lg:pt-2">
        <div className="flex items-center gap-3 sm:gap-4">
          <div className="h-14 w-14 shrink-0 -rotate-6 overflow-hidden rounded-full border-[3px] border-[#181412] bg-[#14231a] shadow-[0_5px_0_#12100e,0_12px_24px_rgba(4,10,6,0.55)] ring-2 ring-[#f4c430] sm:h-[72px] sm:w-[72px]">
            <ArtImage
              src="/art/referee-forge-medallion.webp"
              alt={messages.startScreen.refereeMedallionAlt}
              aspectClassName="h-full w-full"
              fallback={
                <div className="flex h-full w-full items-center justify-center bg-[#18291f] text-[#f4c430]">
                  <ArenaIcon name="paw" size={28} />
                </div>
              }
            />
          </div>
          <div className="min-w-0">
            <h1 className="va-title-wordmark -skew-x-6">{messages.app.brandTitle}</h1>
            <div
              aria-hidden="true"
              className="mt-1.5 flex h-2 w-32 -skew-x-12 overflow-hidden rounded-xs border-2 border-[#09120c] shadow-[0_3px_0_#09120c] sm:mt-2 sm:w-36"
            >
              <span className="w-2/3 bg-[var(--accent-primary)]" />
              <span className="w-1/3 bg-[#f4c430]" />
            </div>
          </div>
        </div>

        <p className="va-text-body mt-2.5 max-w-[44ch] text-pretty font-bold text-[#f5f7f0] [text-shadow:0_2px_0_#09120c,0_4px_14px_rgba(4,10,6,0.78)] lg:w-[460px]">
          {messages.startScreen.tagline}
        </p>
      </header>

      <div className="min-h-[84px] flex-1 sm:min-h-[128px] lg:hidden" aria-hidden="true" />

      <section
        aria-label={messages.startScreen.mainMenuAria}
        className="pointer-events-auto my-auto flex flex-col gap-3 py-4 lg:py-6"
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
              className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] transition-[color,border-color] duration-150 hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
            >
              <ArenaIcon name="close" size={14} />
            </button>
          </div>
        )}

        <StartNetworkModeSwitch
          mode={playNetworkMode}
          onChangeMode={(next) => onChangePlayNetworkMode?.(next)}
          disabled={connectingAction}
        />

        <div className="px-1">
          <button
            type="button"
            disabled={connectingAction}
            onClick={(ev) => {
              onLaunchArena();
              ev.currentTarget.blur();
            }}
            className="va-arcade-slab va-arcade-btn-primary group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#09120c] px-4 py-3.5 text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <span
              aria-hidden="true"
              className="va-comic-burst pointer-events-none absolute inset-y-0 right-0 w-2/5 opacity-60 transition-[opacity] duration-200 group-hover:opacity-95"
            />
            <span className="va-arcade-slab-content relative flex items-center gap-3.5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border-2 border-[#09120c] bg-[#09120c]/25 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.22)]">
                <ArenaIcon name="play" size={20} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="va-text-heading truncate text-white [text-shadow:0_2px_0_rgba(9,18,12,0.55)]">
                    {connectingAction
                      ? messages.app.enteringArena
                      : messages.startScreen.arenaModeTitle}
                  </span>
                  <span className="shrink-0 rounded-md border border-[#09120c] bg-[#09120c]/35 px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#fef08a]">
                    {pickBilingualText('PVP CHAOS', '乱斗竞技', locale)}
                  </span>
                </span>
                <span className="va-text-sm mt-0.5 block truncate font-semibold text-[#ffe8df]">
                  {messages.startScreen.arenaModeDesc}
                </span>
              </span>
              <ArenaIcon
                name="chevronRight"
                size={22}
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
            className="va-arcade-slab va-arcade-btn-story group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#09120c] px-4 py-3 text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <span
              aria-hidden="true"
              className="absolute inset-y-0 left-0 w-2 bg-[#f4c430] shadow-[1px_0_0_#09120c]"
            />
            <span className="va-arcade-slab-content relative flex items-center gap-3.5 pl-1.5">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#09120c] bg-[#30240a] text-[#f4c430]">
                <ArenaIcon name="crown" size={19} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <span className="va-text-heading truncate text-[#f5f7f0]">
                    {messages.startScreen.storyModeTitle}
                  </span>
                  <span className="shrink-0 rounded-md border border-[#f4c430]/70 bg-[#2a210a] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#f4c430]">
                    {pickBilingualText('EXPEDITION', '远征战役', locale)}
                  </span>
                </span>
                <span className="va-text-sm mt-0.5 block truncate font-semibold text-[#f4d474]">
                  {storySubline}
                </span>
              </span>
              <ArenaIcon
                name="chevronRight"
                size={20}
                className="shrink-0 text-[#f4c430] transition-[transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-1"
              />
            </span>
          </button>
        </div>

        <div className="px-1">
          {!joinExpanded ? (
            <button
              type="button"
              aria-expanded={false}
              onClick={() => onSetJoinExpanded(true)}
              className="va-arcade-slab va-arcade-btn-secondary group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#181412] px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--tone-info)]"
            >
              <span
                aria-hidden="true"
                className="absolute inset-y-0 left-0 w-1.5 bg-[var(--tone-info)] opacity-85 transition-[opacity] duration-150 group-hover:opacity-100"
              />
              <span className="va-arcade-slab-content relative flex items-center gap-3 pl-1">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--tone-info)]">
                  <ArenaIcon name="users" size={17} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="va-text-body truncate font-extrabold text-[var(--ink-primary)]">
                      {messages.startScreen.joinRoomTitle}
                    </span>
                    <span className="shrink-0 rounded-md border border-[var(--tone-info)]/55 bg-[#0c2620] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[var(--tone-info)]">
                      {pickBilingualText('CO-OP / DECK', '联机 / 卡组', locale)}
                    </span>
                  </span>
                  <span className="va-text-sm block truncate text-[var(--ink-muted)]">
                    {messages.startScreen.joinRoomDesc}
                  </span>
                </span>
                <ArenaIcon
                  name="chevronRight"
                  size={18}
                  className="shrink-0 text-[var(--ink-muted)] transition-[transform,color] duration-150 group-hover:translate-x-1 group-hover:text-[var(--tone-info)]"
                />
              </span>
            </button>
          ) : (
            <form
              onSubmit={onJoinByCode}
              className="va-pop-in rounded-xl border-2 border-[#09120c] border-l-[6px] border-l-[var(--tone-info)] bg-[#15251c]/98 p-3 shadow-[0_5px_0_#09120c,0_14px_26px_rgba(4,10,6,0.48)]"
            >
              <div className="mb-2 flex items-center justify-between gap-2">
                <label
                  htmlFor="room-code-input"
                  className="va-text-sm inline-flex items-center gap-1.5 font-extrabold text-[var(--tone-info)]"
                >
                  <ArenaIcon name="users" size={15} />
                  <span>{messages.startScreen.joinRoomTitle}</span>
                </label>
                <button
                  type="button"
                  onClick={() => onSetJoinExpanded(false)}
                  className="va-text-sm cursor-pointer font-semibold text-[var(--ink-muted)] transition-[color] duration-150 hover:text-[var(--ink-primary)]"
                >
                  {messages.startScreen.joinRoomCancel}
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  ref={joinInputRef}
                  id="room-code-input"
                  type="text"
                  maxLength={16}
                  value={joinCodeInput}
                  onChange={(ev) => onChangeJoinCode(ev.target.value.toUpperCase())}
                  placeholder={messages.app.roomCodePlaceholder}
                  className="va-text-body min-w-0 flex-1 rounded-lg border-2 border-[#09120c] bg-[var(--surface-input)] px-3 py-2 font-extrabold tracking-[0.14em] tabular-nums text-[var(--ink-primary)] placeholder:font-medium placeholder:tracking-normal placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--tone-info)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={connectingAction || joinCodeInput.trim().length === 0}
                  className="va-text-body shrink-0 cursor-pointer rounded-lg border-2 border-[#09120c] bg-[var(--tone-info)] px-4 py-2 font-extrabold text-[#09120c] shadow-[0_3px_0_#09120c] transition-[transform,background-color] duration-150 hover:bg-[#6ee4c6] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  {messages.app.join}
                </button>
              </div>
            </form>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5 px-1">
          <button
            type="button"
            onClick={(ev) => {
              onOpenCodex();
              ev.currentTarget.blur();
            }}
            className="va-arcade-tile flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430]"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ArenaIcon name="star" size={16} className="shrink-0 text-[#f4c430]" />
              <span className="va-text-body truncate font-extrabold text-[var(--ink-primary)]">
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
            className="va-arcade-tile flex cursor-pointer items-center justify-between gap-2 rounded-xl border-[2.5px] border-[#181412] px-3.5 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tone-info)]"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ArenaIcon name="keyboard" size={16} className="shrink-0 text-[var(--tone-info)]" />
              <span className="va-text-body truncate font-extrabold text-[var(--ink-primary)]">
                {messages.startScreen.controlsButton}
              </span>
            </span>
            <ArenaIcon name="chevronRight" size={16} className="shrink-0 text-[var(--ink-muted)]" />
          </button>
        </div>
      </section>

      <footer className="hidden lg:block">
        <p className="va-text-sm font-semibold text-[#dceade]/90 [text-shadow:0_2px_0_#09120c]">
          {messages.startScreen.footerHint}
        </p>
      </footer>
    </div>
  );
}
