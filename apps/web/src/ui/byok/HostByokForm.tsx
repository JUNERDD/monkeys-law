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
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border-2 border-[#181412] bg-[#1b2b21] p-3 shadow-[0_3px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/35">
        <div className="min-w-0">
          <div className="text-[12px] font-semibold text-[var(--ink-muted)]">
            {messages.byokModal.selectedServiceLabel}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2">
            <span className="va-text-body font-extrabold text-[var(--ink-primary)]">
              {selectedService.name[locale]}
            </span>
            <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-1.5 py-0.5 text-[11px] font-extrabold text-[#e2d4b7] shadow-[0_1.5px_0_#12100e]">
              {messages.providers.protocolNames[provider]}
            </span>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => setShowCatalog(true)}
          className="va-hardware-switch va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold"
        >
          <ArenaIcon name="search" size={14} className="text-[#f4c430]" />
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
          className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55"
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
            className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 font-mono text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:font-sans placeholder:text-[var(--ink-muted)]/60 transition-[border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55 disabled:cursor-not-allowed disabled:opacity-65"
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

      <div className="border-t-2 border-[#181412] pt-3">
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
        <div className="va-text-sm rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-3 py-2 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t-2 border-[#181412] pt-4">
        {hasHostKey ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRevoke()}
            className="va-text-sm cursor-pointer rounded-xl border-2 border-[#181412] bg-[#2a1414] px-3.5 py-2 font-extrabold text-[var(--tone-danger)] shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[var(--tone-danger)]/45 transition-[background-color,opacity] duration-150 hover:bg-[#3a1a19] disabled:cursor-not-allowed disabled:opacity-45"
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
          className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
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
