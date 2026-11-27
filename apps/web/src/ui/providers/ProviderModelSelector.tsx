import { isValidModelId } from '@monkeys-law/shared';
import type { CuratedModelOption, DiscoveredModel, LlmProvider } from '@monkeys-law/shared';
import { useId, useMemo, useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';

export interface ProviderModelSelectorProps {
  readonly protocol: LlmProvider;
  readonly value: string;
  readonly onChange: (model: string) => void;
  readonly curatedModels: readonly CuratedModelOption[];
  readonly discoveredModels: readonly DiscoveredModel[];
  readonly customModels?: readonly string[];
  readonly onCustomModelsChange?: (models: string[]) => void;
  readonly label?: string;
  readonly placeholder?: string;
  readonly supportsDiscovery?: boolean;
  readonly onRefresh?: () => Promise<void>;
  readonly refreshing?: boolean;
  readonly refreshError?: string | null;
  readonly refreshNotice?: string | null;
  readonly refreshDisabled?: boolean;
  readonly disabled?: boolean;
  readonly inputId?: string;
}

export function ProviderModelSelector({
  protocol,
  value,
  onChange,
  curatedModels,
  discoveredModels,
  customModels,
  onCustomModelsChange,
  label,
  placeholder,
  supportsDiscovery = false,
  onRefresh,
  refreshing = false,
  refreshError = null,
  refreshNotice = null,
  refreshDisabled = false,
  disabled = false,
  inputId,
}: ProviderModelSelectorProps): JSX.Element {
  const { messages } = useI18n();
  const autoId = useId();
  const resolvedInputId = inputId ?? autoId;
  const [discoveredFilter, setDiscoveredFilter] = useState('');
  const [customDraft, setCustomDraft] = useState('');

  const trimmedValue = value.trim();
  const isInvalid = trimmedValue.length > 0 && !isValidModelId(trimmedValue, protocol);

  const curatedIds = useMemo(() => new Set(curatedModels.map((m) => m.id)), [curatedModels]);

  const extraDiscovered = useMemo(() => {
    const unique: DiscoveredModel[] = [];
    const seen = new Set<string>(curatedIds);
    for (const model of discoveredModels) {
      if (!seen.has(model.id)) {
        seen.add(model.id);
        unique.push(model);
      }
    }
    return unique;
  }, [curatedIds, discoveredModels]);

  const filteredDiscovered = useMemo(() => {
    const q = discoveredFilter.trim().toLowerCase();
    if (!q) {
      return extraDiscovered;
    }
    return extraDiscovered.filter(
      (m) => m.id.toLowerCase().includes(q) || (m.label?.toLowerCase().includes(q) ?? false),
    );
  }, [extraDiscovered, discoveredFilter]);

  const handleAddCustomModel = () => {
    if (!onCustomModelsChange) {
      return;
    }
    const candidate = customDraft.trim();
    if (!candidate || !isValidModelId(candidate, protocol)) {
      return;
    }
    const existing = customModels ?? [];
    if (!existing.includes(candidate) && existing.length < 32) {
      onCustomModelsChange([...existing, candidate]);
    }
    if (!trimmedValue) {
      onChange(candidate);
    }
    setCustomDraft('');
  };

  const handleRemoveCustomModel = (modelId: string) => {
    if (!onCustomModelsChange) {
      return;
    }
    const next = (customModels ?? []).filter((m) => m !== modelId);
    onCustomModelsChange(next);
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label
          htmlFor={resolvedInputId}
          className="va-text-sm block font-bold text-[var(--ink-primary)]"
        >
          {label ?? messages.providers.modelLabel}
        </label>

        {supportsDiscovery && onRefresh && (
          <button
            type="button"
            disabled={disabled || refreshing || refreshDisabled}
            onClick={(ev) => {
              ev.currentTarget.blur();
              void onRefresh();
            }}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-2.5 py-1 font-semibold text-[var(--ink-primary)] transition-[border-color,background-color,opacity] duration-150 hover:border-[var(--accent-bright)] hover:bg-[var(--surface-panel)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ArenaIcon
              name="refresh"
              size={13}
              className={
                refreshing ? 'animate-spin text-[var(--tone-info)]' : 'text-[var(--tone-info)]'
              }
            />
            <span>
              {refreshing ? messages.providers.refreshingModels : messages.providers.refreshModels}
            </span>
          </button>
        )}
      </div>

      <input
        id={resolvedInputId}
        type="text"
        value={value}
        disabled={disabled}
        onChange={(ev) => onChange(ev.target.value)}
        placeholder={placeholder ?? messages.providers.modelPlaceholder}
        autoComplete="off"
        spellCheck={false}
        aria-invalid={isInvalid}
        className={`va-text-body w-full rounded-xl border bg-[var(--surface-input)] px-3.5 py-2.5 font-mono text-[var(--ink-primary)] placeholder:font-sans placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 focus:outline-none disabled:cursor-not-allowed disabled:opacity-55 ${
          isInvalid
            ? 'border-[var(--tone-danger)] focus:border-[var(--tone-danger)]'
            : 'border-[var(--border-strong)] focus:border-[var(--accent-bright)]'
        }`}
      />

      {isInvalid && (
        <p className="va-text-sm font-semibold text-[var(--tone-danger)]">
          {messages.providers.invalidModel}
        </p>
      )}

      {refreshNotice && <p className="va-text-sm text-[var(--tone-info)]">{refreshNotice}</p>}

      {refreshError && (
        <div className="va-text-sm border-l-2 border-[var(--tone-danger)] bg-[var(--surface-tint)] px-3 py-1.5 font-semibold text-[var(--tone-danger)]">
          {refreshError}
        </div>
      )}

      {curatedModels.length > 0 && (
        <div>
          <span className="text-[12px] font-semibold text-[var(--ink-muted)]">
            {messages.providers.curatedModels}
          </span>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {curatedModels.map((model) => {
              const selected = trimmedValue === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  disabled={disabled}
                  onClick={(ev) => {
                    onChange(model.id);
                    ev.currentTarget.blur();
                  }}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 font-mono text-[12px] font-semibold transition-[border-color,background-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected
                      ? 'border-[var(--accent-bright)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-primary)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-elevated)]'
                  }`}
                >
                  {model.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {extraDiscovered.length > 0 && (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-tint)] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-semibold text-[var(--tone-info)]">
              {messages.providers.discoveredModels(extraDiscovered.length)}
            </span>
            {extraDiscovered.length > 10 && (
              <input
                type="search"
                value={discoveredFilter}
                onChange={(ev) => setDiscoveredFilter(ev.target.value)}
                placeholder={messages.providers.filterModelsPlaceholder}
                autoComplete="off"
                spellCheck={false}
                className="w-44 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1 text-[12px] text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--accent-bright)] focus:outline-none"
              />
            )}
          </div>
          <div className="mt-2 flex max-h-32 flex-wrap gap-1.5 overflow-y-auto pr-1">
            {filteredDiscovered.slice(0, 80).map((model) => {
              const selected = trimmedValue === model.id;
              return (
                <button
                  key={model.id}
                  type="button"
                  disabled={disabled}
                  onClick={(ev) => {
                    onChange(model.id);
                    ev.currentTarget.blur();
                  }}
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 font-mono text-[11px] font-semibold transition-[border-color,background-color,color] duration-150 disabled:cursor-not-allowed disabled:opacity-50 ${
                    selected
                      ? 'border-[var(--accent-bright)] bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                      : 'border-[var(--border-hairline)] bg-[var(--surface-input)] text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]'
                  }`}
                >
                  {model.label ?? model.id}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {onCustomModelsChange && (
        <div className="space-y-1.5 pt-1">
          <span className="text-[12px] font-semibold text-[var(--ink-muted)]">
            {messages.providers.customModelsLabel}
          </span>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={customDraft}
              disabled={disabled}
              onChange={(ev) => setCustomDraft(ev.target.value)}
              onKeyDown={(ev) => {
                if (ev.key === 'Enter') {
                  ev.preventDefault();
                  handleAddCustomModel();
                }
              }}
              placeholder={messages.providers.customModelPlaceholder}
              autoComplete="off"
              spellCheck={false}
              className="va-text-sm min-w-0 flex-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-input)] px-3 py-1.5 font-mono text-[var(--ink-primary)] placeholder:font-sans placeholder:text-[var(--ink-muted)]/60 focus:border-[var(--accent-bright)] focus:outline-none"
            />
            <button
              type="button"
              disabled={
                disabled ||
                customDraft.trim().length === 0 ||
                !isValidModelId(customDraft.trim(), protocol)
              }
              onClick={handleAddCustomModel}
              className="va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] px-3 py-1.5 font-semibold text-[var(--ink-primary)] transition-[border-color,opacity] duration-150 hover:border-[var(--accent-bright)] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <ArenaIcon name="plus" size={13} />
              <span>{messages.providers.addCustomModel}</span>
            </button>
          </div>
          {customModels && customModels.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {customModels.map((modelId) => (
                <span
                  key={modelId}
                  className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-2 py-0.5 font-mono text-[12px] text-[var(--ink-primary)]"
                >
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => onChange(modelId)}
                    className="cursor-pointer hover:text-[var(--accent-bright)]"
                  >
                    {modelId}
                  </button>
                  <button
                    type="button"
                    disabled={disabled}
                    aria-label={messages.providers.removeModelAria(modelId)}
                    onClick={() => handleRemoveCustomModel(modelId)}
                    className="cursor-pointer text-[var(--ink-muted)] hover:text-[var(--tone-danger)]"
                  >
                    <ArenaIcon name="close" size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
