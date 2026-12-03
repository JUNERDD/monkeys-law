import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';
import { useClipboardCopy } from '../shared/timeoutRegistry.js';
import { StartNetworkModeSwitch } from './StartNetworkModeSwitch.js';
import { StartP2pHostControls } from './StartP2pHostControls.js';

export interface StartOnlineHostControlsProps {
  readonly playNetworkMode: PlayNetworkMode;
  readonly onChangePlayNetworkMode: (next: PlayNetworkMode) => void;
  readonly desktopHostAvailable?: boolean;
  readonly hostAsSpectator: boolean;
  readonly onToggleHostAsSpectator: () => void;
  readonly roomCodePreview?: string;
  readonly disabled?: boolean;
  readonly compactLandscape?: boolean;
}

export function buildSpectatorShareUrl(roomCode: string, origin?: string): string {
  const safeCode = encodeURIComponent(roomCode.trim().toUpperCase());
  const baseOrigin = origin ?? (typeof window === 'undefined' ? '' : window.location.origin);
  return `${baseOrigin}/room/${safeCode}?spectate=1`;
}

export function StartOnlineHostControls({
  playNetworkMode,
  onChangePlayNetworkMode,
  desktopHostAvailable,
  hostAsSpectator,
  onToggleHostAsSpectator,
  roomCodePreview = '',
  disabled = false,
  compactLandscape = false,
}: StartOnlineHostControlsProps): JSX.Element {
  const { messages } = useI18n();
  const ag = messages.agentSpectator;
  const { copied: codeCopied, copy: copyCode } = useClipboardCopy(1600);
  const { copied: linkCopied, copy: copyLink } = useClipboardCopy(1600);
  const normalizedCode = roomCodePreview.trim().toUpperCase();

  return (
    <div className="flex flex-col gap-1.5">
      <StartNetworkModeSwitch
        mode={playNetworkMode}
        onChangeMode={onChangePlayNetworkMode}
        {...(desktopHostAvailable !== undefined ? { desktopHostAvailable } : {})}
        disabled={disabled}
        compactLandscape={compactLandscape}
      />

      {playNetworkMode === 'p2p_host' && (
        <StartP2pHostControls compactLandscape={compactLandscape} />
      )}

      {playNetworkMode === 'online' && (
        <div className="px-1">
          <button
            type="button"
            disabled={disabled}
            aria-pressed={hostAsSpectator}
            data-testid="host-as-spectator-toggle"
            onClick={(ev) => {
              onToggleHostAsSpectator();
              ev.currentTarget.blur();
            }}
            className={`flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border-2 border-[#181412] text-left shadow-[0_2.5px_0_#12100e] transition-[background-color,color,border-color] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7dd3fc] disabled:cursor-not-allowed disabled:opacity-55 ${
              compactLandscape ? 'px-2.5 py-1.5' : 'px-3 py-2'
            } ${
              hostAsSpectator
                ? 'bg-[#122a36] text-[#e0f2fe] ring-1 ring-inset ring-[#38bdf8]/55'
                : 'bg-[#15211b]/92 text-[#c8dacd] hover:bg-[#1b2b22]'
            }`}
          >
            <span className="flex min-w-0 items-center gap-2">
              <span
                className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border-[1.5px] border-[#181412] ${
                  hostAsSpectator ? 'bg-[#38bdf8] text-[#0b1922]' : 'bg-[#223228] text-[#7dd3fc]'
                }`}
              >
                <ArenaIcon name="eye" size={14} />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5">
                  <span className="va-text-sm truncate font-extrabold">
                    {ag.hostAsSpectatorTitle}
                  </span>
                  {hostAsSpectator && (
                    <span className="shrink-0 rounded border border-[#181412] bg-[#0b1922] px-1.5 py-0.5 text-[9px] font-black tracking-wider text-[#7dd3fc]">
                      {ag.hostAsSpectatorBadge}
                    </span>
                  )}
                </span>
                {!compactLandscape && (
                  <span className="block truncate text-[11px] font-semibold text-[var(--ink-muted)]">
                    {ag.hostAsSpectatorDesc}
                  </span>
                )}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full border-[1.5px] border-[#181412] p-0.5 transition-colors ${
                hostAsSpectator ? 'justify-end bg-[#38bdf8]' : 'justify-start bg-[#0f1712]'
              }`}
            >
              <span className="h-3.5 w-3.5 rounded-full border border-[#181412] bg-[#fffdf5]" />
            </span>
          </button>

          {hostAsSpectator && normalizedCode.length > 0 && (
            <div className="mt-1.5 flex items-center gap-1.5">
              <button
                type="button"
                data-testid="start-copy-room-code-btn"
                onClick={(ev) => {
                  void copyCode(normalizedCode);
                  ev.currentTarget.blur();
                }}
                className="inline-flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-[#181412] bg-[#1a2620] px-2 text-[11px] font-extrabold text-[#f4d474] shadow-[0_2px_0_#12100e] hover:bg-[#22332a]"
              >
                <ArenaIcon name={codeCopied ? 'check' : 'copy'} size={13} />
                <span className="truncate">{codeCopied ? ag.roomCodeCopied : ag.copyRoomCode}</span>
              </button>
              <button
                type="button"
                data-testid="start-copy-spectate-link-btn"
                onClick={(ev) => {
                  void copyLink(buildSpectatorShareUrl(normalizedCode));
                  ev.currentTarget.blur();
                }}
                className="inline-flex min-h-8 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg border-2 border-[#181412] bg-[#122634] px-2 text-[11px] font-extrabold text-[#7dd3fc] shadow-[0_2px_0_#12100e] hover:bg-[#193447]"
              >
                <ArenaIcon name={linkCopied ? 'check' : 'share'} size={13} />
                <span className="truncate">
                  {linkCopied ? ag.spectatorLinkCopied : ag.copySpectatorLink}
                </span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
