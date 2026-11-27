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
        className="va-hardware-switch-active va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1 font-extrabold"
      >
        <ArenaIcon name="star" size={13} className="text-[#f4c430]" />
        <span>{secretsText}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={(ev) => handleClick(ev.currentTarget)}
      className="va-hardware-switch-active va-text-sm mt-3.5 flex w-full cursor-pointer items-center justify-between gap-2 rounded-xl px-4 py-2.5 font-extrabold"
    >
      <span className="inline-flex items-center gap-2">
        <ArenaIcon name="star" size={15} className="text-[#f4c430]" />
        <span>{messages.pve.codexButton}</span>
      </span>
      <span className="tabular-nums text-[#f4c430]">{secretsText}</span>
    </button>
  );
}
