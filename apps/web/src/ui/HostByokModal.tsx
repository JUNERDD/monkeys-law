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
          className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold"
        >
          <ArenaIcon name="close" size={15} />
          <span>{messages.common.close}</span>
        </button>
      }
    >
      {/* Preserved Green RAM-Only Zero-Persistence Security Guarantee Banner */}
      <div className="rounded-xl border-2 border-[#181412] border-l-4 border-l-[var(--tone-success)] bg-[#102419] py-2.5 pl-3.5 pr-3 shadow-[0_2.5px_0_#12100e]">
        <div className="va-text-sm flex items-center gap-1.5 font-extrabold text-[var(--tone-success)]">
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
            className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 font-extrabold"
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
