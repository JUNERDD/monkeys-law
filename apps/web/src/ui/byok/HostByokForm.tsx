import { isAnthropicOAuthToken } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { ProviderModelSelector } from '../providers/ProviderModelSelector.js';
import { ProviderPlanSwitcher } from '../providers/ProviderPlanSwitcher.js';
import { ProviderVerifyStatus } from '../providers/ProviderVerifyStatus.js';
import type { HostByokModalController } from './useHostByokModal.js';

export interface HostByokFormProps {
  readonly controller: HostByokModalController;
  readonly hasHostKey: boolean;
}

export function HostByokForm({ controller, hasHostKey }: HostByokFormProps): JSX.Element {
  const { locale, messages } = useI18n();
  const {
    setShowCatalog,
    selectedService,
    selectedPreset,
    provider,
    apiKey,
    setApiKey,
    model,
    setModel,
    baseUrl,
    setBaseUrl,
    discoveredModels,
    busy,
    error,
    verifying,
    verifyResult,
    verifyError,
    refreshing,
    refreshError,
    refreshNotice,
    isLocalKeyless,
    canUseActiveRoomKey,
    canRunVerifyOrRefresh,
    canActivate,
    handleSelectPlan,
    handleVerify,
    handleRefreshModels,
    handleSubmit,
    handleRevoke,
  } = controller;

  return (
    <form onSubmit={handleSubmit} className="mt-4 space-y-4" autoComplete="off">
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-elevated)] p-3">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-[var(--ink-muted)]">
            {messages.byokModal.selectedServiceLabel}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="va-text-body font-bold text-[var(--ink-primary)]">
              {selectedService.name[locale]}
            </span>
            <span className="rounded-md border border-[var(--border-hairline)] bg-[var(--surface-panel)] px-1.5 py-0.5 text-[11px] font-semibold text-[var(--ink-muted)]">
              {messages.providers.protocolNames[provider]}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => setShowCatalog(true)}
          className="va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel)] px-3 py-1.5 font-bold text-[var(--ink-primary)] transition-[border-color,background-color] duration-150 hover:border-[var(--accent-bright)]"
        >
          <ArenaIcon name="search" size={14} />
          <span>{messages.byokModal.changeProvider}</span>
        </button>
      </div>

      <ProviderPlanSwitcher
        service={selectedService}
        selectedPresetId={selectedPreset.presetId}
        onSelectPreset={handleSelectPlan}
        disabled={busy}
      />

      <div>
        <label
          htmlFor="byok-api-key"
          className="va-text-sm block font-bold text-[var(--ink-primary)]"
        >
          {isLocalKeyless
            ? messages.byokModal.apiKeyOptionalLocalLabel
            : messages.byokModal.apiKeyLabel}
        </label>
        <input
          id="byok-api-key"
          type="password"
          value={apiKey}
          onChange={(ev) => setApiKey(ev.target.value)}
          placeholder={selectedPreset.apiKeyPlaceholder}
          autoComplete="off"
          spellCheck={false}
          required={!isLocalKeyless}
          className="va-text-body mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3.5 py-2.5 text-[var(--ink-primary)] placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[var(--accent-bright)] focus:outline-none"
        />
        {provider === 'anthropic' && isAnthropicOAuthToken(apiKey) && (
          <p className="va-text-sm mt-1.5 font-semibold text-[var(--tone-danger)]">
            {messages.providers.anthropicOAuthForbidden}
          </p>
        )}
        {isLocalKeyless && (
          <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
            {messages.byokModal.localKeylessHint}
          </p>
        )}
        {canUseActiveRoomKey && (
          <p className="mt-1 text-[12px] text-[var(--tone-info)]">
            {messages.byokModal.activeRoomKeyHint}
          </p>
        )}
      </div>

      {provider !== 'gemini' && (
        <div>
          <label
            htmlFor="byok-base-url"
            className="va-text-sm block font-bold text-[var(--ink-primary)]"
          >
            {selectedPreset.baseUrlEditable
              ? messages.byokModal.baseUrlLabel
              : messages.byokModal.baseUrlFixedLabel}
          </label>
          <input
            id="byok-base-url"
            type="url"
            value={baseUrl}
            disabled={busy || !selectedPreset.baseUrlEditable}
            onChange={(ev) => setBaseUrl(ev.target.value)}
            placeholder={selectedPreset.baseUrlPlaceholder}
            autoComplete="off"
            spellCheck={false}
            className="va-text-body mt-1.5 w-full rounded-xl border border-[var(--border-strong)] bg-[var(--surface-input)] px-3.5 py-2.5 font-mono text-[var(--ink-primary)] placeholder:font-sans placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[var(--accent-bright)] focus:outline-none disabled:cursor-not-allowed disabled:opacity-65"
          />
        </div>
      )}

      <ProviderModelSelector
        protocol={provider}
        value={model}
        onChange={setModel}
        curatedModels={selectedPreset.curatedModels}
        discoveredModels={discoveredModels}
        label={messages.byokModal.modelLabel}
        placeholder={selectedPreset.defaultModel || messages.providers.modelPlaceholder}
        supportsDiscovery={selectedPreset.supportsModelDiscovery}
        onRefresh={handleRefreshModels}
        refreshing={refreshing}
        refreshError={refreshError}
        refreshNotice={refreshNotice}
        refreshDisabled={!canRunVerifyOrRefresh}
        disabled={busy}
        inputId="byok-model"
      />

      <div className="border-t border-[var(--border-hairline)] pt-3">
        <ProviderVerifyStatus
          onVerify={handleVerify}
          verifying={verifying}
          result={verifyResult}
          error={verifyError}
          disabled={!canRunVerifyOrRefresh}
          hint={canUseActiveRoomKey ? messages.providers.verifyUseActiveKeyHint : undefined}
        />
      </div>

      {error && (
        <div className="va-text-sm border-l-2 border-[var(--tone-danger)] bg-[var(--surface-tint)] px-3 py-2 font-semibold text-[var(--tone-danger)]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-hairline)] pt-4">
        {hasHostKey ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRevoke()}
            className="va-text-sm cursor-pointer rounded-xl border border-[var(--tone-danger)]/60 bg-[var(--surface-input)] px-3.5 py-2 font-bold text-[var(--tone-danger)] transition-[border-color,background-color,opacity] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--tone-danger)] hover:bg-[var(--surface-elevated)] disabled:cursor-not-allowed disabled:opacity-45"
          >
            {messages.byokModal.revokeKey}
          </button>
        ) : (
          <span className="va-text-sm text-[var(--ink-muted)]">
            {messages.byokModal.sharedWithRoom}
          </span>
        )}

        <button
          type="submit"
          disabled={!canActivate}
          className="va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--accent-primary)] px-4 py-2.5 font-bold text-[var(--accent-ink)] shadow-[var(--shadow-cta)] transition-[transform,background-color,opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:bg-[var(--accent-hover)] active:translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name="key" size={16} />
          <span>
            {busy
              ? messages.byokModal.activating
              : hasHostKey
                ? messages.byokModal.rotateKey
                : messages.byokModal.activateKey}
          </span>
        </button>
      </div>
    </form>
  );
}
