import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { Locale, TranslationMessages } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';

export interface StartP2pHostControlsProps {
  readonly compactLandscape?: boolean;
}

export interface StartMenuModeCopy {
  readonly tagline: string;
  readonly arenaTitle: string;
  readonly arenaDesc: string;
  readonly arenaBadge: string;
  readonly storyTitle: string;
  readonly storySubline: string;
}

export function resolveStartMenuModeCopy(
  playNetworkMode: PlayNetworkMode,
  completedChaptersCount: number,
  totalChaptersCount: number,
  connectingAction: boolean,
  locale: Locale,
  messages: TranslationMessages,
): StartMenuModeCopy {
  const localSolo = playNetworkMode === 'local_solo';
  const p2pHost = playNetworkMode === 'p2p_host';

  const tagline = localSolo
    ? messages.startScreen.soloTagline
    : p2pHost
      ? messages.p2pHost.tagline
      : messages.startScreen.tagline;

  const arenaTitle = connectingAction
    ? p2pHost
      ? messages.p2pHost.startingHostServer
      : messages.app.enteringArena
    : messages.startScreen.arenaModeTitle;

  const arenaDesc = localSolo
    ? messages.startScreen.soloArenaDesc
    : p2pHost
      ? messages.p2pHost.arenaModeDesc
      : messages.startScreen.arenaModeDesc;

  const arenaBadge = localSolo
    ? pickBilingualText('VS BOTS', '对战电脑', locale)
    : p2pHost
      ? pickBilingualText('P2P HOST', 'P2P 主机', locale)
      : pickBilingualText('PVP CHAOS', '乱斗竞技', locale);

  const storyTitle = localSolo
    ? messages.startScreen.soloStoryTitle
    : messages.startScreen.storyModeTitle;

  const storySubline =
    completedChaptersCount > 0
      ? messages.startScreen.storyModeProgress(completedChaptersCount, totalChaptersCount)
      : localSolo
        ? messages.startScreen.soloStoryDesc(totalChaptersCount)
        : p2pHost
          ? messages.p2pHost.storyModeDesc(totalChaptersCount)
          : messages.startScreen.storyModeDesc(totalChaptersCount);

  return {
    tagline,
    arenaTitle,
    arenaDesc,
    arenaBadge,
    storyTitle,
    storySubline,
  };
}

export function StartP2pHostControls({
  compactLandscape = false,
}: StartP2pHostControlsProps): JSX.Element {
  const { messages } = useI18n();
  const p2p = messages.p2pHost;

  return (
    <div className="px-1">
      <div
        data-testid="p2p-host-info-card"
        className={`rounded-xl border-2 border-[#181412] bg-[#12241c]/95 text-left shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#5ee08d]/35 ${
          compactLandscape ? 'px-2.5 py-1.5' : 'px-3 py-2'
        }`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex min-w-0 items-center gap-1.5">
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-md border-[1.5px] border-[#181412] bg-[#1d4230] text-[#5ee08d]">
              <ArenaIcon name="server" size={12} />
            </span>
            <span className="va-text-sm truncate font-extrabold text-[#ecfdf5]">
              {p2p.hintTitle}
            </span>
          </span>
          <span className="shrink-0 rounded border border-[#181412] bg-[#0a2117] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#5ee08d]">
            {p2p.hintBadge}
          </span>
        </div>
        <p
          className={`mt-1 text-pretty font-semibold text-[#c5dfd0] ${
            compactLandscape
              ? 'line-clamp-1 text-[10.5px] leading-snug'
              : 'text-[11px] leading-snug'
          }`}
        >
          {p2p.hintFallbackAndByok}
        </p>
      </div>
    </div>
  );
}
