import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { PlayNetworkMode } from '../playNetworkMode.js';

export interface StartNetworkModeSwitchProps {
  readonly mode: PlayNetworkMode;
  readonly onChangeMode: (next: PlayNetworkMode) => void;
  readonly disabled?: boolean;
  readonly compactLandscape?: boolean;
}

export function StartNetworkModeSwitch({
  mode,
  onChangeMode,
  disabled = false,
  compactLandscape = false,
}: StartNetworkModeSwitchProps): JSX.Element {
  const { messages } = useI18n();
  const isOnline = mode === 'online';
  const isLocalSolo = mode === 'local_solo';
  const btnPad = compactLandscape ? 'px-2 py-1' : 'px-2.5 py-2';

  return (
    <div className="px-1">
      <div
        role="group"
        aria-label={messages.startScreen.networkModeAria}
        data-testid="network-mode-switch"
        className="va-arcade-slab grid grid-cols-2 gap-1.5 rounded-xl border-[2.5px] border-[#181412] bg-[#14100c]/96 p-1 shadow-[0_4px_0_#12100e,0_12px_22px_rgba(4,10,6,0.46),inset_0_1.5px_0_rgba(244,196,48,0.18)]"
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
          className={`va-arcade-slab-content flex cursor-pointer items-center justify-between gap-1.5 rounded-lg ${btnPad} text-left transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--tone-info)] disabled:cursor-not-allowed disabled:opacity-55 ${
            isOnline
              ? 'border-2 border-[#181412] bg-gradient-to-b from-[#213d32] to-[#13251e] text-[#f5f7f0] shadow-[0_2px_0_#0d0a08,inset_0_1px_0_rgba(148,242,208,0.28),inset_0_0_0_1px_rgba(84,214,180,0.52)]'
              : 'border-2 border-transparent bg-transparent text-[#a9c2b1] hover:bg-[#1e1812] hover:text-[#f5f7f0]'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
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

        <button
          type="button"
          disabled={disabled}
          aria-pressed={isLocalSolo}
          data-testid="network-mode-local-solo"
          onClick={(ev) => {
            onChangeMode('local_solo');
            ev.currentTarget.blur();
          }}
          className={`va-arcade-slab-content flex cursor-pointer items-center justify-between gap-1.5 rounded-lg ${btnPad} text-left transition-[background-color,color,box-shadow,transform] duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f4c430] disabled:cursor-not-allowed disabled:opacity-55 ${
            isLocalSolo
              ? 'border-2 border-[#181412] bg-gradient-to-b from-[#3c2d14] to-[#23190a] text-[#fffdf4] shadow-[0_2px_0_#0d0a08,inset_0_1px_0_rgba(254,240,138,0.34),inset_0_0_0_1px_rgba(244,196,48,0.62)]'
              : 'border-2 border-transparent bg-transparent text-[#a9c2b1] hover:bg-[#1e1812] hover:text-[#f5f7f0]'
          }`}
        >
          <span className="inline-flex min-w-0 items-center gap-1.5">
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
