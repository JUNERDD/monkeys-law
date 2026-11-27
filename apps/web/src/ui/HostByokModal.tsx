import type {
  HostByokRefreshRequest,
  HostByokVerifyRequest,
  HostLlmConfigRequest,
  LlmStatusSummary,
  ProviderRefreshResponse,
  ProviderVerifyResponse,
} from '@monkeys-law/shared';
import { useI18n } from '../i18n/index.js';
import { HostByokForm } from './byok/HostByokForm.js';
import { useHostByokModal } from './byok/useHostByokModal.js';
import { ArenaIcon } from './icons.js';
import { ModalFrame } from './primitives.js';
import { ProviderCatalogPicker } from './providers/ProviderCatalogPicker.js';

export interface HostByokModalProps {
  readonly llmStatus: LlmStatusSummary;
  readonly onSubmit: (payload: HostLlmConfigRequest) => Promise<void>;
  readonly onRevoke: () => Promise<void>;
  readonly onVerify: (payload: HostByokVerifyRequest) => Promise<ProviderVerifyResponse>;
  readonly onRefresh: (payload: HostByokRefreshRequest) => Promise<ProviderRefreshResponse>;
  readonly onClose: () => void;
}

export function HostByokModal({
  llmStatus,
  onSubmit,
  onRevoke,
  onVerify,
  onRefresh,
  onClose,
}: HostByokModalProps) {
  const { messages } = useI18n();
  const controller = useHostByokModal({
    llmStatus,
    onSubmit,
    onRevoke,
    onVerify,
    onRefresh,
    onClose,
  });

  return (
    <ModalFrame
      zIndex="top"
      onClose={controller.handleClose}
      maxWidth="xl"
      titleId="byok-modal-title"
      title={messages.byokModal.title}
      subtitle={messages.byokModal.subtitle}
      headerRight={
        <button
          type="button"
          onClick={controller.handleClose}
          className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1.5 font-semibold text-[var(--ink-muted)] transition-[border-color,color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
        >
          <ArenaIcon name="close" size={15} />
          <span>{messages.common.close}</span>
        </button>
      }
    >
      {/* Preserved Green RAM-Only Zero-Persistence Security Guarantee Banner */}
      <div className="border-l-2 border-[var(--tone-success)] bg-[var(--surface-tint)] py-2.5 pl-3.5 pr-3">
        <div className="va-text-sm flex items-center gap-1.5 font-bold text-[var(--tone-success)]">
          <ArenaIcon name="shield" size={15} />
          <span>{messages.byokModal.securityTitle}</span>
        </div>
        <p className="va-text-sm mt-1 text-[var(--ink-muted)]">{messages.byokModal.securityBody}</p>
      </div>

      {controller.showCatalog ? (
        <div className="mt-4 space-y-3">
          <button
            type="button"
            onClick={() => controller.setShowCatalog(false)}
            className="va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-input)] px-2.5 py-1 font-semibold text-[var(--ink-muted)] hover:border-[var(--border-strong)] hover:text-[var(--ink-primary)]"
          >
            <ArenaIcon name="arrowLeft" size={14} />
            <span>{messages.byokModal.backToConfig}</span>
          </button>

          <ProviderCatalogPicker
            selectedServiceId={controller.selectedService.serviceId}
            onSelectService={controller.handleSelectService}
            compact
          />
        </div>
      ) : (
        <HostByokForm controller={controller} hasHostKey={llmStatus.hasHostKey} />
      )}
    </ModalFrame>
  );
}
