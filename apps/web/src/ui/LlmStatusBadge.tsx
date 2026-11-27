import type { LlmStatusSummary } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { ArenaIconName } from './icons.js';
import { ArenaIcon } from './icons.js';

export interface LlmStatusBadgeProps {
  readonly llmStatus: LlmStatusSummary;
}

export function LlmStatusBadge({ llmStatus }: LlmStatusBadgeProps): JSX.Element {
  const { messages } = useI18n();

  let toneClass = 'text-[var(--tone-warning)]';
  let label = messages.llmBadge.demoRuleDeck;
  let iconName: ArenaIconName = 'vault';

  if (llmStatus.llmMode === 'byok') {
    toneClass = 'text-[var(--tone-success)]';
    iconName = 'bolt';
    label = llmStatus.model
      ? messages.llmBadge.hostKeyWithModel(llmStatus.model)
      : messages.llmBadge.hostKeyActive;
  } else if (llmStatus.llmMode === 'platform_free') {
    toneClass = 'text-[var(--tone-info)]';
    iconName = 'spark';
    const remaining = llmStatus.platformRemainingToday;
    if (llmStatus.connectionName) {
      label = messages.llmBadge.freePoolWithConnection(llmStatus.connectionName, remaining);
    } else {
      label =
        remaining !== undefined
          ? messages.llmBadge.freePoolRemaining(remaining)
          : messages.llmBadge.freePoolActive;
    }
  }

  return (
    <div
      className={`va-text-sm inline-flex min-w-0 items-center gap-1.5 font-semibold tabular-nums ${toneClass}`}
      title={llmStatus.llmMode === 'fallback_only' ? messages.llmBadge.fallbackTooltip : undefined}
    >
      <ArenaIcon name={iconName} size={15} className="shrink-0" />
      <span className="truncate">{label}</span>
    </div>
  );
}
