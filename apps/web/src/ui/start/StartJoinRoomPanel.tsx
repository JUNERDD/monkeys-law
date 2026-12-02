import type { FormEvent, JSX, RefObject } from 'react';
import { useI18n } from '../../i18n/index.js';
import { pickBilingualText } from '../../i18n/serverText.js';
import { ArenaIcon } from '../icons.js';

export interface StartJoinRoomPanelProps {
  readonly joinCodeInput: string;
  readonly onChangeJoinCode: (code: string) => void;
  readonly joinExpanded: boolean;
  readonly onSetJoinExpanded: (expanded: boolean) => void;
  readonly joinInputRef: RefObject<HTMLInputElement | null>;
  readonly onJoinByCode: (ev: FormEvent) => void;
  readonly onSpectateByCode?: () => void;
  readonly connectingAction: boolean;
  readonly compactLandscape?: boolean;
}

export function StartJoinRoomPanel({
  joinCodeInput,
  onChangeJoinCode,
  joinExpanded,
  onSetJoinExpanded,
  joinInputRef,
  onJoinByCode,
  onSpectateByCode,
  connectingAction,
  compactLandscape = false,
}: StartJoinRoomPanelProps): JSX.Element {
  const { locale, messages } = useI18n();

  if (!joinExpanded) {
    return (
      <button
        type="button"
        id="join-room-trigger"
        aria-expanded={false}
        onClick={() => onSetJoinExpanded(true)}
        className={`va-arcade-slab va-arcade-btn-secondary group relative w-full cursor-pointer overflow-hidden rounded-xl border-[2.5px] border-[#181412] text-left focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[var(--tone-info)] ${
          compactLandscape ? 'min-h-9 px-2.5 py-1.5' : 'px-4 py-2.5'
        }`}
      >
        <span
          aria-hidden="true"
          className="absolute inset-y-0 left-0 w-1.5 bg-[var(--tone-info)] opacity-85 transition-[opacity] duration-150 group-hover:opacity-100"
        />
        <span className={`relative flex items-center pl-1 ${compactLandscape ? 'gap-2' : 'gap-3'}`}>
          <span
            className={`flex shrink-0 items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--tone-info)] ${
              compactLandscape ? 'h-7 w-7' : 'h-9 w-9'
            }`}
          >
            <ArenaIcon name="users" size={compactLandscape ? 15 : 17} />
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
            {!compactLandscape && (
              <span className="va-text-sm block truncate text-[var(--ink-muted)]">
                {messages.startScreen.joinRoomDesc}
              </span>
            )}
          </span>
          <ArenaIcon
            name="chevronRight"
            size={18}
            className="shrink-0 text-[var(--ink-muted)] transition-[transform,color] duration-150 group-hover:translate-x-1 group-hover:text-[var(--tone-info)]"
          />
        </span>
      </button>
    );
  }

  return (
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
          className="va-text-sm min-h-8 cursor-pointer px-1.5 font-semibold text-[var(--ink-muted)] transition-[color] duration-150 hover:text-[var(--ink-primary)]"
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
          className="va-text-body min-h-10 min-w-0 flex-1 rounded-lg border-2 border-[#09120c] bg-[var(--surface-input)] px-3 py-2 font-extrabold tracking-[0.14em] tabular-nums text-[var(--ink-primary)] placeholder:font-medium placeholder:tracking-normal placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--tone-info)] focus:outline-none"
        />
        <button
          type="submit"
          disabled={connectingAction || joinCodeInput.trim().length === 0}
          className="va-text-body min-h-10 shrink-0 cursor-pointer rounded-lg border-2 border-[#09120c] bg-[var(--tone-info)] px-4 py-2 font-extrabold text-[#09120c] shadow-[0_3px_0_#09120c] transition-[transform,background-color] duration-150 hover:bg-[#6ee4c6] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {messages.app.join}
        </button>
        {onSpectateByCode && (
          <button
            type="button"
            data-testid="join-room-spectate-btn"
            disabled={connectingAction || joinCodeInput.trim().length === 0}
            onClick={(ev) => {
              onSpectateByCode();
              ev.currentTarget.blur();
            }}
            className="va-text-sm inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-1 rounded-lg border-2 border-[#181412] bg-[#122634] px-3 py-2 font-extrabold text-[#7dd3fc] shadow-[0_3px_0_#12100e] transition-[transform,background-color] duration-150 hover:bg-[#193447] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon name="eye" size={14} />
            <span>{messages.agentSpectator.spectateByCodeButton}</span>
          </button>
        )}
      </div>
    </form>
  );
}
