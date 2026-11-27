import { isAnthropicOAuthToken } from '@monkeys-law/shared';
import type { LlmProvider, ProviderPreset, ServerProviderConnection } from '@monkeys-law/shared';
import { useMemo } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { SegmentedControl } from '../primitives.js';
import type { SegmentedOption } from '../primitives.js';
import type { CredentialActionChoice } from './serverProviderHelpers.js';

export interface ServerProviderCredentialSectionProps {
  readonly isEditMode: boolean;
  readonly editingConnection: ServerProviderConnection | null;
  readonly selectedPreset: ProviderPreset | null;
  readonly activeProtocol: LlmProvider;
  readonly baseUrlChanged: boolean;
  readonly credentialAction: CredentialActionChoice;
  readonly onCredentialActionChange: (next: CredentialActionChoice) => void;
  readonly apiKey: string;
  readonly onApiKeyChange: (next: string) => void;
  readonly disabled: boolean;
}

export function ServerProviderCredentialSection({
  isEditMode,
  editingConnection,
  selectedPreset,
  activeProtocol,
  baseUrlChanged,
  credentialAction,
  onCredentialActionChange,
  apiKey,
  onApiKeyChange,
  disabled,
}: ServerProviderCredentialSectionProps): JSX.Element {
  const { messages } = useI18n();

  const credentialActionOptions: readonly SegmentedOption<CredentialActionChoice>[] =
    useMemo(() => {
      const opts: SegmentedOption<CredentialActionChoice>[] = [];
      if (!baseUrlChanged) {
        opts.push({ value: 'keep', label: messages.providers.credentialKeep });
      }
      opts.push({ value: 'replace', label: messages.providers.credentialReplace });
      if (editingConnection?.hasCredential) {
        opts.push({ value: 'remove', label: messages.providers.credentialRemove });
      }
      return opts;
    }, [
      baseUrlChanged,
      editingConnection?.hasCredential,
      messages.providers.credentialKeep,
      messages.providers.credentialRemove,
      messages.providers.credentialReplace,
    ]);

  return (
    <div className="space-y-2.5 rounded-xl border-2 border-[#181412] bg-[#121c16] p-3.5 shadow-[0_2.5px_0_#12100e] ring-1 ring-inset ring-[#d4a44a]/20">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="va-text-sm font-extrabold text-[var(--ink-primary)]">
          {messages.providers.credentialSectionLabel}
        </span>
        {isEditMode && (
          <SegmentedControl
            options={credentialActionOptions}
            value={credentialAction}
            onChange={onCredentialActionChange}
            ariaLabel={messages.providers.credentialActionAria}
            size="sm"
            disabled={disabled}
          />
        )}
      </div>

      {isEditMode && editingConnection && credentialAction === 'keep' && (
        <p className="va-text-sm text-[var(--ink-muted)]">
          {editingConnection.hasCredential
            ? messages.providers.credentialStoredHint
            : messages.providers.credentialMissingHint}
        </p>
      )}

      {(!isEditMode || credentialAction === 'replace') && (
        <div>
          <label
            htmlFor="provider-api-key"
            className="va-text-sm block font-semibold text-[var(--ink-primary)]"
          >
            {isEditMode && editingConnection && !editingConnection.hasCredential && !baseUrlChanged
              ? messages.providers.apiKeyOptionalLabel
              : messages.providers.apiKeyLabel}
          </label>
          <input
            id="provider-api-key"
            type="password"
            value={apiKey}
            disabled={disabled}
            onChange={(ev) => onApiKeyChange(ev.target.value)}
            placeholder={selectedPreset?.apiKeyPlaceholder ?? 'sk-...'}
            autoComplete="off"
            spellCheck={false}
            className="va-text-body mt-1.5 w-full rounded-xl border-2 border-[#181412] bg-[#0c1510] px-3.5 py-2.5 text-[var(--ink-primary)] shadow-[inset_0_2px_3px_rgba(0,0,0,0.55)] ring-1 ring-inset ring-[#d4a44a]/22 placeholder:text-[var(--ink-muted)]/60 focus:border-[#f4c430] focus:outline-none focus:ring-[#f4c430]/55"
          />
          {activeProtocol === 'anthropic' && isAnthropicOAuthToken(apiKey) && (
            <p className="va-text-sm mt-1.5 font-semibold text-[var(--tone-danger)]">
              {messages.providers.anthropicOAuthForbidden}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
