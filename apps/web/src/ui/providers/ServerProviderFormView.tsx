import { isAnthropicOAuthToken } from '@monkeys-law/shared';
import type { ProviderAuthType } from '@monkeys-law/shared';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import { SegmentedControl } from '../primitives.js';
import type { SegmentedOption } from '../primitives.js';
import { ProviderModelSelector } from './ProviderModelSelector.js';
import { ProviderPlanSwitcher } from './ProviderPlanSwitcher.js';
import { ProviderVerifyStatus } from './ProviderVerifyStatus.js';
import { ServerProviderCredentialSection } from './ServerProviderCredentialSection.js';
import type { ServerProviderFormController } from './useServerProviderForm.js';

export interface ServerProviderFormViewProps {
  readonly form: ServerProviderFormController;
  readonly onBack: () => void;
  readonly onCancel: () => void;
}

export function ServerProviderFormView({
  form,
  onBack,
  onCancel,
}: ServerProviderFormViewProps): JSX.Element {
  const { messages } = useI18n();
  const {
    editingConnection,
    selectedService,
    selectedPreset,
    isEditMode,
    activeProtocol,
    baseUrlChanged,
    isEditFormDirty,
    isLocalOrCustomForm,
    canEditBaseUrl,
    name,
    setName,
    authType,
    setAuthType,
    baseUrl,
    handleBaseUrlChange,
    defaultModel,
    setDefaultModel,
    customModels,
    setCustomModels,
    apiKey,
    setApiKey,
    credentialAction,
    setCredentialAction,
    formBusy,
    formError,
    formConflict,
    formVerifying,
    formVerifyResult,
    formVerifyError,
    formRefreshing,
    formRefreshError,
    formRefreshNotice,
    handlePlanSwitch,
    handleReloadEditingConnection,
    handleFormSubmit,
    handleFormVerify,
    handleFormRefresh,
  } = form;

  const authModeOptions: readonly SegmentedOption<ProviderAuthType>[] = [
    { value: 'api_key', label: messages.providers.authApiKey },
    { value: 'none', label: messages.providers.authNone },
  ];

  return (
    <form onSubmit={handleFormSubmit} className="space-y-4" autoComplete="off">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold"
        >
          <ArenaIcon name="arrowLeft" size={14} />
          <span>
            {isEditMode ? messages.providers.backToList : messages.providers.backToCatalog}
          </span>
        </button>

        <span className="rounded-[6px] border-[1.5px] border-[#181412] bg-[#121a15] px-2 py-0.5 text-[12px] font-extrabold text-[#e2d4b7] shadow-[0_1.5px_0_#12100e]">
          {messages.providers.protocolNames[activeProtocol]}
        </span>
      </div>

      {formConflict && (
        <div className="rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-warning)] bg-[#251d0e] p-3 shadow-[0_2.5px_0_#12100e]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="va-text-sm flex items-center gap-1.5 font-extrabold text-[var(--tone-warning)]">
                <ArenaIcon name="alert" size={15} />
                <span>{messages.providers.conflictBannerTitle}</span>
              </div>
              <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">
                {messages.providers.conflictBannerBody}
              </p>
            </div>
            <button
              type="button"
              disabled={formBusy}
              onClick={() => void handleReloadEditingConnection()}
              className="va-hardware-switch-active va-text-sm inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold"
            >
              <ArenaIcon name="refresh" size={14} />
              <span>{messages.providers.reloadLatest}</span>
            </button>
          </div>
        </div>
      )}

      {!isEditMode && selectedService && selectedPreset && (
        <ProviderPlanSwitcher
          service={selectedService}
          selectedPresetId={selectedPreset.presetId}
          onSelectPreset={handlePlanSwitch}
          disabled={formBusy}
        />
      )}

      <div>
        <label
          htmlFor="provider-conn-name"
          className="va-text-sm block font-bold text-[var(--ink-primary)]"
        >
          {messages.providers.connectionNameLabel}
        </label>
        <input
          id="provider-conn-name"
          type="text"
          maxLength={80}
          value={name}
          disabled={formBusy}
          onChange={(ev) => setName(ev.target.value)}
          placeholder={messages.providers.connectionNamePlaceholder}
          required
          className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/60 focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55"
        />
      </div>

      {!isEditMode && selectedPreset && selectedPreset.authModes.length > 1 && (
        <div>
          <span className="va-text-sm block font-bold text-[var(--ink-primary)]">
            {messages.providers.authModeLabel}
          </span>
          <SegmentedControl
            options={authModeOptions}
            value={authType}
            onChange={setAuthType}
            ariaLabel={messages.providers.authModeAria}
            size="sm"
            className="mt-1.5"
          />
        </div>
      )}

      {activeProtocol !== 'gemini' ? (
        <div>
          <label
            htmlFor="provider-base-url"
            className="va-text-sm block font-bold text-[var(--ink-primary)]"
          >
            {messages.providers.baseUrlLabel}
          </label>
          <input
            id="provider-base-url"
            type="url"
            maxLength={256}
            value={baseUrl}
            disabled={formBusy || !canEditBaseUrl}
            onChange={(ev) => handleBaseUrlChange(ev.target.value)}
            placeholder={selectedPreset?.baseUrlPlaceholder ?? 'https://api.example.com/v1'}
            autoComplete="off"
            spellCheck={false}
            className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 font-mono text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:font-sans placeholder:text-[var(--ink-muted)]/60 focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55 disabled:cursor-not-allowed disabled:opacity-65"
          />
          {!canEditBaseUrl && (
            <p className="mt-1 text-[12px] text-[var(--ink-muted)]">
              {messages.providers.baseUrlFixedNote}
            </p>
          )}
        </div>
      ) : (
        <div className="rounded-xl border-2 border-[#181412] bg-[#101813] px-3.5 py-2.5 shadow-[inset_0_2px_3px_rgba(0,0,0,0.45)]">
          <div className="va-text-sm font-bold text-[var(--ink-primary)]">
            {messages.providers.baseUrlLabel}
          </div>
          <div className="mt-0.5 font-mono text-[12px] text-[var(--ink-muted)]">
            https://generativelanguage.googleapis.com ({messages.providers.baseUrlFixedNote})
          </div>
        </div>
      )}

      {baseUrlChanged && (
        <div className="va-text-sm flex items-start gap-2 rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-warning)] bg-[#251d0e] px-3.5 py-2.5 font-bold text-[var(--tone-warning)] shadow-[0_2px_0_#12100e]">
          <ArenaIcon name="alert" size={16} className="mt-0.5 shrink-0" />
          <span>{messages.providers.baseUrlChangedWarning}</span>
        </div>
      )}

      {authType === 'api_key' && (
        <ServerProviderCredentialSection
          isEditMode={isEditMode}
          editingConnection={editingConnection}
          selectedPreset={selectedPreset}
          activeProtocol={activeProtocol}
          baseUrlChanged={baseUrlChanged}
          credentialAction={credentialAction}
          onCredentialActionChange={setCredentialAction}
          apiKey={apiKey}
          onApiKeyChange={setApiKey}
          disabled={formBusy}
        />
      )}

      <ProviderModelSelector
        protocol={activeProtocol}
        value={defaultModel}
        onChange={setDefaultModel}
        curatedModels={selectedPreset?.curatedModels ?? []}
        discoveredModels={editingConnection?.discoveredModels ?? []}
        {...(isLocalOrCustomForm ? { customModels, onCustomModelsChange: setCustomModels } : {})}
        placeholder={selectedPreset?.defaultModel || messages.providers.modelPlaceholder}
        supportsDiscovery={selectedPreset?.supportsModelDiscovery ?? true}
        {...(editingConnection !== null && editingConnection.connected
          ? {
              onRefresh: handleFormRefresh,
              refreshing: formRefreshing,
              refreshError: formRefreshError,
              refreshNotice: formRefreshNotice,
              refreshDisabled: isEditFormDirty,
            }
          : {})}
        disabled={formBusy}
        inputId="provider-default-model"
      />

      <div className="border-t-2 border-[#181412] pt-3">
        {editingConnection !== null && editingConnection.connected ? (
          <div className="space-y-2">
            <ProviderVerifyStatus
              onVerify={handleFormVerify}
              verifying={formVerifying}
              result={isEditFormDirty ? null : formVerifyResult}
              error={isEditFormDirty ? null : formVerifyError}
              disabled={formBusy || isEditFormDirty}
              hint={isEditFormDirty ? messages.providers.saveBeforeVerifyDirtyHint : undefined}
            />
          </div>
        ) : (
          <p className="va-text-sm text-[var(--ink-muted)]">
            {messages.providers.saveBeforeVerifyHint}
          </p>
        )}
      </div>

      {formError && (
        <div className="va-text-sm rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-danger)] bg-[#2b1313] px-3 py-2 font-bold text-[var(--tone-danger)] shadow-[0_2px_0_#12100e]">
          {formError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2.5 border-t-2 border-[#181412] pt-4">
        <button
          type="button"
          disabled={formBusy}
          onClick={onCancel}
          className="va-hardware-switch va-text-sm cursor-pointer rounded-xl px-3.5 py-2 font-extrabold text-[var(--ink-muted)] hover:text-[var(--ink-primary)] disabled:opacity-45"
        >
          {messages.providers.cancel}
        </button>
        <button
          type="submit"
          disabled={
            formBusy ||
            name.trim().length === 0 ||
            (activeProtocol === 'anthropic' && isAnthropicOAuthToken(apiKey))
          }
          className="va-btn-brawler-primary va-text-body inline-flex cursor-pointer items-center gap-2 rounded-xl px-4 py-2 font-extrabold disabled:cursor-not-allowed disabled:opacity-45"
        >
          <ArenaIcon name="check" size={16} />
          <span>
            {formBusy
              ? isEditMode
                ? messages.providers.saving
                : messages.providers.creating
              : isEditMode
                ? messages.providers.save
                : messages.providers.create}
          </span>
        </button>
      </div>
    </form>
  );
}
