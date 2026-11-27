import type { ProviderPreset, ProviderServiceCatalogEntry } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';

export interface ProviderPlanSwitcherProps {
  readonly service: ProviderServiceCatalogEntry;
  readonly selectedPresetId: string;
  readonly onSelectPreset: (preset: ProviderPreset) => void;
  readonly disabled?: boolean;
}

function extractHostHint(baseUrl: string): string {
  if (!baseUrl) {
    return '';
  }
  return baseUrl.replace(/^https?:\/\//i, '');
}

export function ProviderPlanSwitcher({
  service,
  selectedPresetId,
  onSelectPreset,
  disabled = false,
}: ProviderPlanSwitcherProps): JSX.Element | null {
  const { locale, messages } = useI18n();

  if (service.plans.length <= 1) {
    return null;
  }

  return (
    <div>
      <span className="va-text-sm block font-bold text-[var(--ink-primary)]">
        {messages.providers.planLabel}
      </span>
      <div
        role="radiogroup"
        aria-label={messages.providers.planAria}
        className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2"
      >
        {service.plans.map((plan) => {
          const selected = plan.presetId === selectedPresetId;
          const hostHint = extractHostHint(plan.baseUrl);
          return (
            <button
              key={plan.presetId}
              type="button"
              role="radio"
              aria-checked={selected}
              disabled={disabled}
              onClick={(ev) => {
                if (!disabled && !selected) {
                  onSelectPreset(plan);
                }
                ev.currentTarget.blur();
              }}
              className={`flex flex-col rounded-xl border px-3 py-2 text-left transition-[border-color,background-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                selected
                  ? 'border-[var(--accent-bright)] bg-[var(--surface-elevated)] text-[var(--ink-primary)] ring-1 ring-[var(--accent-bright)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
              } ${disabled ? 'cursor-not-allowed opacity-55' : 'cursor-pointer'}`}
            >
              <span className="va-text-sm font-bold text-[var(--ink-primary)]">
                {plan.planName[locale]}
              </span>
              <span className="mt-0.5 text-[12px] leading-snug text-[var(--ink-muted)]">
                {plan.planDescription[locale]}
              </span>
              {hostHint && (
                <span className="mt-1 truncate font-mono text-[11px] text-[var(--ink-subtle)]">
                  {hostHint}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
