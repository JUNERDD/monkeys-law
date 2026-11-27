import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { ArenaIconName } from '../icons.js';

export interface LobbySettingsSectionHeaderProps {
  readonly icon: ArenaIconName;
  readonly title: string;
  readonly subtitle: string;
  readonly onClose: () => void;
}

export function LobbySettingsSectionHeader({
  icon,
  title,
  subtitle,
  onClose,
}: LobbySettingsSectionHeaderProps): JSX.Element {
  const { messages } = useI18n();

  return (
    <header className="flex shrink-0 items-center justify-between gap-4 border-b border-[var(--border-hairline)] bg-[var(--surface-panel)] px-5 py-3.5 sm:px-6 md:h-[88px] md:py-0">
      <div className="flex min-w-0 items-center gap-3">
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-[var(--accent-text)] sm:inline-flex">
          <ArenaIcon name={icon} size={18} />
        </span>
        <div className="min-w-0">
          <h3 className="va-text-heading truncate text-[var(--ink-primary)]">{title}</h3>
          <p className="va-text-sm mt-0.5 truncate text-[var(--ink-muted)]">{subtitle}</p>
        </div>
      </div>

      <button
        type="button"
        aria-label={messages.lobby.closeMatchSetupAria}
        onClick={(ev) => {
          ev.currentTarget.blur();
          onClose();
        }}
        className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 text-[13px] font-bold text-[var(--ink-muted)] transition-[border-color,color,background-color] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] hover:text-[var(--ink-primary)]"
      >
        <ArenaIcon name="close" size={16} />
        <span className="hidden sm:inline">{messages.common.close}</span>
      </button>
    </header>
  );
}
