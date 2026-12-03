import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { isDesktopHostAvailable } from '../../transport/webrtc/desktopHostBridge.js';
import { ArenaIcon } from '../icons.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';

export interface StartNetworkModeSwitchProps {
  readonly mode: PlayNetworkMode;
  readonly onChangeMode: (next: PlayNetworkMode) => void;
  readonly desktopHostAvailable?: boolean;
  readonly disabled?: boolean;
  readonly compactLandscape?: boolean;
}

export function StartNetworkModeSwitch({
  mode,
  onChangeMode,
  desktopHostAvailable,
  disabled = false,
  compactLandscape = false,
}: StartNetworkModeSwitchProps): JSX.Element {
  const { messages } = useI18n();
  const showP2pHost = desktopHostAvailable ?? isDesktopHostAvailable();
  const isOnline = mode === 'online';
  const isP2pHost = showP2pHost && mode === 'p2p_host';
  const isLocalSolo = mode === 'local_solo';
  const btnPad = compactLandscape
    ? showP2pHost
      ? 'px-1.5 py-1'
      : 'px-2 py-1'
    : showP2pHost
      ? 'px-2 py-1.5'
      : 'px-2.5 py-2';
  const layoutClass = showP2pHost
    ? 'flex-col items-start justify-center gap-1'
    : 'items-center justify-between gap-1.5';

  return (
    <div className="px-1">
      <div
        role="group"
        aria-label={messages.startScreen.networkModeAria}
        data-testid="network-mode-switch"
        className={`grid gap-1 rounded-sm border border-[#89744d] bg-[#302c26] p-1 ${
          showP2pHost ? 'grid-cols-3' : 'grid-cols-2'
        }`}
      >
        <button
          type="button"
          disabled={disabled}
          aria-pressed={isOnline}
          data-testid="network-mode-online"
          onClick={(ev) => {
            onChangeMode('online');
            ev.currentTarget.blur();
          }}
          className={`flex cursor-pointer ${layoutClass} rounded-lg ${btnPad} text-left transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tone-info)] disabled:cursor-not-allowed disabled:opacity-55 ${
            isOnline
              ? 'border border-[#859c86] bg-[#354139] text-[#f7f2df]'
              : 'border border-transparent bg-transparent text-[#a9c2b1] hover:bg-[#1e1812] hover:text-[#f5f7f0]'
          }`}
        >
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
            <ArenaIcon
              name="globe"
              size={14}
              className={`shrink-0 ${isOnline ? 'text-[var(--tone-info)]' : 'text-[#8fa898]'}`}
            />
            <span className="va-text-sm truncate font-extrabold">
              {messages.startScreen.networkModeOnlineTitle}
            </span>
          </span>
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
              isOnline
                ? 'border-[var(--tone-info)]/65 bg-[#0b231c] text-[var(--tone-info)]'
                : 'border-[#332a20] bg-[#1a1510] text-[#9b8d74]'
            }`}
          >
            {messages.startScreen.networkModeOnlineBadge}
          </span>
        </button>

        {showP2pHost && (
          <button
            type="button"
            disabled={disabled}
            aria-pressed={isP2pHost}
            data-testid="network-mode-p2p-host"
            onClick={(ev) => {
              onChangeMode('p2p_host');
              ev.currentTarget.blur();
            }}
            className={`flex cursor-pointer ${layoutClass} rounded-lg ${btnPad} text-left transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#5ee08d] disabled:cursor-not-allowed disabled:opacity-55 ${
              isP2pHost
                ? 'border border-[#5ee08d]/75 bg-[#1b3a2c] text-[#ecfdf5]'
                : 'border border-transparent bg-transparent text-[#a9c2b1] hover:bg-[#1e1812] hover:text-[#f5f7f0]'
            }`}
          >
            <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
              <ArenaIcon
                name="server"
                size={14}
                className={`shrink-0 ${isP2pHost ? 'text-[#5ee08d]' : 'text-[#8fa898]'}`}
              />
              <span className="va-text-sm truncate font-extrabold">
                {messages.p2pHost.modeTitle}
              </span>
            </span>
            <span
              className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
                isP2pHost
                  ? 'border-[#5ee08d]/75 bg-[#0a2117] text-[#5ee08d]'
                  : 'border-[#332a20] bg-[#1a1510] text-[#9b8d74]'
              }`}
            >
              {messages.p2pHost.modeBadge}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          aria-pressed={isLocalSolo}
          data-testid="network-mode-local-solo"
          onClick={(ev) => {
            onChangeMode('local_solo');
            ev.currentTarget.blur();
          }}
          className={`flex cursor-pointer ${layoutClass} rounded-lg ${btnPad} text-left transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55 ${
            isLocalSolo
              ? 'border border-[#af935a] bg-[#4a402e] text-[#fff0d2]'
              : 'border border-transparent bg-transparent text-[#a9c2b1] hover:bg-[#1e1812] hover:text-[#f5f7f0]'
          }`}
        >
          <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
            <ArenaIcon
              name="bolt"
              size={14}
              className={`shrink-0 ${isLocalSolo ? 'text-[#f4c430]' : 'text-[#8fa898]'}`}
            />
            <span className="va-text-sm truncate font-extrabold">
              {messages.startScreen.networkModeLocalSoloTitle}
            </span>
          </span>
          <span
            className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] font-black tracking-wider ${
              isLocalSolo
                ? 'border-[#f4c430]/75 bg-[#1b1408] text-[#fef08a]'
                : 'border-[#332a20] bg-[#1a1510] text-[#9b8d74]'
            }`}
          >
            {messages.startScreen.networkModeLocalSoloBadge}
          </span>
        </button>
      </div>
    </div>
  );
}
