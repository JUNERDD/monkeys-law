import { gameMenuScope } from './gameKeyboard.js';
import { Component, Suspense, createContext, createElement, lazy, useContext } from 'react';
import type { ComponentType, ErrorInfo, JSX, ReactNode } from 'react';
import { useI18n } from '../../i18n/index.js';
import type { MobileMessages } from '../../i18n/types/mobile.js';
import { ArenaIcon } from '../icons.js';
import { useModalEscape } from './modalStack.js';

const LazyModalRetryContext = createContext(0);
const NOOP_ESCAPE_HANDLER = (): void => {};

interface RetryableLazySlot<TProps extends object> {
  readonly loader: () => Promise<ComponentType<TProps>>;
  readonly attempts: Map<number, ComponentType<TProps>>;
}

function getLazyAttemptComponent<TProps extends object>(
  slot: RetryableLazySlot<TProps>,
  attempt: number,
): ComponentType<TProps> {
  const existing = slot.attempts.get(attempt);
  if (existing) {
    return existing;
  }
  const created = lazy(() => slot.loader().then((Comp) => ({ default: Comp })));
  slot.attempts.set(attempt, created);
  return created;
}

/**
 * Wraps a named-export dynamic import in a retryable `React.lazy` adapter. When a chunk fails to
 * load (offline or hash rotation) and `LazyModalErrorBoundary` triggers a retry, the incremented
 * retry counter resolves a fresh `React.lazy` wrapper so the dynamic import is re-attempted instead
 * of re-throwing React's cached rejected lazy payload.
 */
export function lazyNamedModal<TProps extends object>(
  loader: () => Promise<ComponentType<TProps>>,
): ComponentType<TProps> {
  const slot: RetryableLazySlot<TProps> = {
    loader,
    attempts: new Map<number, ComponentType<TProps>>(),
  };

  return function RetryableLazyModal(props: TProps): JSX.Element {
    const attempt = useContext(LazyModalRetryContext);
    return createElement(getLazyAttemptComponent(slot, attempt), props);
  };
}

export interface LazyModalLoadingFallbackProps {
  readonly label: string;
  readonly zIndex?: 'modal' | 'top';
  readonly onClose?: () => void;
  /** When true, Escape is consumed as a safe no-op while suspended instead of triggering `onClose`. */
  readonly blockEscapeWhileLoading?: boolean;
}

export function LazyModalLoadingFallback({
  label,
  zIndex = 'modal',
  onClose,
  blockEscapeWhileLoading = false,
}: LazyModalLoadingFallbackProps): JSX.Element {
  const escapeHandler = blockEscapeWhileLoading ? NOOP_ESCAPE_HANDLER : onClose;
  useModalEscape(escapeHandler !== undefined, zIndex, escapeHandler);

  return (
    <div
      className={`pointer-events-none fixed inset-0 flex items-center justify-center p-4 ${
        zIndex === 'top' ? 'z-50' : 'z-40'
      }`}
      ref={gameMenuScope}
      data-modal-layer={zIndex}
      role="status"
      aria-live="polite"
      data-testid="lazy-modal-loading"
    >
      <div className="inline-flex items-center gap-2 rounded-xl border-[2.5px] border-[#181412] bg-[#16231b]/95 px-4 py-2.5 text-[13px] font-extrabold text-[#fff8e6] shadow-[0_4px_0_#0d0b09] ring-1 ring-inset ring-[#d4a44a]/45">
        <ArenaIcon name="refresh" size={15} className="animate-spin text-[#f4c430]" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export interface LazyModalErrorCardProps {
  readonly labels: MobileMessages['mobile']['lazyModal'];
  readonly zIndex: 'modal' | 'top';
  readonly onRetry: () => void;
  readonly onClose?: () => void;
}

export function LazyModalErrorCard({
  labels,
  zIndex,
  onRetry,
  onClose,
}: LazyModalErrorCardProps): JSX.Element {
  useModalEscape(onClose !== undefined, zIndex, onClose);

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-[var(--surface-scrim-matte)] p-4 ${
        zIndex === 'top' ? 'z-50' : 'z-40'
      }`}
      ref={gameMenuScope}
      data-modal-layer={zIndex}
      role="alertdialog"
      aria-modal="true"
      data-testid="lazy-modal-error-card"
    >
      <div className="w-full max-w-sm rounded-2xl border-[3px] border-[#181412] bg-gradient-to-b from-[#1c2d22] via-[#17261d] to-[#111d16] p-5 shadow-[0_6px_0_#0d0b09,0_18px_36px_rgba(4,9,6,0.72)] ring-1 ring-inset ring-[#d4a44a]/45">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-[#181412] bg-[#2c1914] text-[#f59e0b] shadow-[0_2px_0_#0d0a08]">
            <ArenaIcon name="alert" size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="va-text-body font-extrabold text-[#fff8e6]">{labels.errorTitle}</h2>
            <p className="va-text-sm mt-1 font-semibold text-[#54d6b4]">{labels.errorSubtitle}</p>
            <p className="va-text-sm mt-1 text-[#cbb996]">{labels.errorHint}</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5">
          {onClose && (
            <button
              type="button"
              data-testid="lazy-modal-close"
              onClick={onClose}
              className="va-hardware-switch va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-3.5 py-2 font-extrabold text-[#d4c4aa]"
            >
              <ArenaIcon name="close" size={14} />
              <span>{labels.close}</span>
            </button>
          )}
          <button
            type="button"
            data-testid="lazy-modal-retry"
            onClick={onRetry}
            className="va-btn-brawler-primary va-text-sm inline-flex cursor-pointer items-center gap-1.5 rounded-xl px-4 py-2 font-extrabold"
          >
            <ArenaIcon name="refresh" size={14} />
            <span>{labels.retry}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

interface LazyModalErrorBoundaryInnerProps {
  readonly labels: MobileMessages['mobile']['lazyModal'];
  readonly children: ReactNode;
  readonly onClose?: () => void;
  readonly onError?: (error: unknown, info: ErrorInfo) => void;
  readonly resetKey?: string | number | boolean | null;
  readonly fallback?: ReactNode;
  readonly zIndex: 'modal' | 'top';
  readonly blockEscapeWhileLoading: boolean;
}

interface LazyModalErrorBoundaryState {
  readonly hasError: boolean;
  readonly retryAttempt: number;
  readonly prevResetKey: string | number | boolean | null | undefined;
}

export class LazyModalErrorBoundaryCore extends Component<
  LazyModalErrorBoundaryInnerProps,
  LazyModalErrorBoundaryState
> {
  constructor(props: LazyModalErrorBoundaryInnerProps) {
    super(props);
    this.state = {
      hasError: false,
      retryAttempt: 0,
      prevResetKey: props.resetKey,
    };
  }

  static getDerivedStateFromError(): Partial<LazyModalErrorBoundaryState> {
    return { hasError: true };
  }

  static getDerivedStateFromProps(
    props: LazyModalErrorBoundaryInnerProps,
    state: LazyModalErrorBoundaryState,
  ): Partial<LazyModalErrorBoundaryState> | null {
    if (props.resetKey !== state.prevResetKey) {
      return {
        hasError: false,
        prevResetKey: props.resetKey,
      };
    }
    return null;
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    this.props.onError?.(error, info);
  }

  handleRetry = (): void => {
    this.setState((prev) => ({
      hasError: false,
      retryAttempt: prev.retryAttempt + 1,
    }));
  };

  override render(): ReactNode {
    const { labels, children, onClose, fallback, zIndex, blockEscapeWhileLoading } = this.props;
    const { hasError, retryAttempt } = this.state;

    if (hasError) {
      return (
        <LazyModalErrorCard
          labels={labels}
          zIndex={zIndex}
          onRetry={this.handleRetry}
          {...(onClose ? { onClose } : {})}
        />
      );
    }

    return (
      <LazyModalRetryContext.Provider value={retryAttempt}>
        <Suspense
          key={retryAttempt}
          fallback={
            fallback ?? (
              <LazyModalLoadingFallback
                label={labels.loading}
                zIndex={zIndex}
                blockEscapeWhileLoading={blockEscapeWhileLoading}
                {...(onClose ? { onClose } : {})}
              />
            )
          }
        >
          {children}
        </Suspense>
      </LazyModalRetryContext.Provider>
    );
  }
}

export interface LazyModalErrorBoundaryProps {
  readonly children: ReactNode;
  readonly onClose?: () => void;
  readonly onError?: (error: unknown, info: ErrorInfo) => void;
  readonly resetKey?: string | number | boolean | null;
  readonly fallback?: ReactNode;
  readonly zIndex?: 'modal' | 'top';
  readonly blockEscapeWhileLoading?: boolean;
}

export function LazyModalErrorBoundary({
  children,
  onClose,
  onError,
  resetKey,
  fallback,
  zIndex = 'modal',
  blockEscapeWhileLoading = false,
}: LazyModalErrorBoundaryProps): JSX.Element {
  const { messages } = useI18n();
  return (
    <LazyModalErrorBoundaryCore
      labels={messages.mobile.lazyModal}
      {...(onClose ? { onClose } : {})}
      {...(onError ? { onError } : {})}
      {...(resetKey !== undefined ? { resetKey } : {})}
      {...(fallback !== undefined ? { fallback } : {})}
      zIndex={zIndex}
      blockEscapeWhileLoading={blockEscapeWhileLoading}
    >
      {children}
    </LazyModalErrorBoundaryCore>
  );
}
