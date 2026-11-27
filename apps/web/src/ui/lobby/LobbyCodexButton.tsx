import { EASTER_EGG_IDS } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface LobbyCodexButtonProps {
  readonly discoveredSecretsCount: number;
  readonly variant: 'banner' | 'compact';
  readonly onOpenCodex: () => void;
  readonly onBeforeOpen?: () => void;
}

export function LobbyCodexButton({
  discoveredSecretsCount,
  variant,
  onOpenCodex,
  onBeforeOpen,
}: LobbyCodexButtonProps): JSX.Element {
  const { messages } = useI18n();
  const secretsText = messages.pve.codexSecretsCount(discoveredSecretsCount, EASTER_EGG_IDS.length);

  const handleClick = (target: HTMLButtonElement) => {
    target.blur();
    onBeforeOpen?.();
    onOpenCodex();
  };

  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={(ev) => handleClick(ev.currentTarget)}
        className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#f4c430]/50 bg-[#2a210c]/75 px-3 py-1 font-bold text-[#f4c430] hover:bg-[#3a2d10]"
      >
        <ArenaIcon name="star" size={13} />
        <span>{secretsText}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(ev) => handleClick(ev.currentTarget)}
      className="va-text-sm mt-3.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-[#f4c430]/55 bg-[#2a210c]/75 px-4 py-2.5 font-bold text-[#f4c430] transition-[background-color,border-color] duration-150 hover:border-[#f4c430] hover:bg-[#3a2d10]"
    >
      <span className="inline-flex items-center gap-2">
        <ArenaIcon name="star" size={15} />
        <span>{messages.pve.codexButton}</span>
      </span>
      <span className="tabular-nums">{secretsText}</span>
    </button>
  );
}
