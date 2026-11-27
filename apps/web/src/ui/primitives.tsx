import { useId, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { useModalEscape } from './shared/modalStack.js';

export {
  CATEGORY_META,
  formatFairnessLabel,
  formatWishSlotStatus,
  getCategoryLabel,
} from './primitiveMeta.js';
export type { CategoryMeta } from './primitiveMeta.js';

export interface ToggleSwitchProps {
  readonly checked: boolean;
  readonly onChange: (next: boolean) => void;
  readonly disabled?: boolean;
  readonly label: string;
  readonly description?: string;
  readonly id?: string;
}

export function ToggleSwitch({
  checked,
  onChange,
  disabled = false,
  label,
  description,
  id,
}: ToggleSwitchProps): JSX.Element {
  const autoId = useId();
  const controlId = id ?? autoId;
  const labelId = `${controlId}-label`;

  return (
    <div className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <label
          id={labelId}
          htmlFor={controlId}
          className={`va-text-sm block font-semibold ${
            disabled ? 'text-[var(--ink-muted)]' : 'text-[var(--ink-primary)] cursor-pointer'
          }`}
        >
          {label}
        </label>
        {description && <p className="va-text-sm mt-0.5 text-[var(--ink-muted)]">{description}</p>}
      </div>

      <button
        id={controlId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        disabled={disabled}
        onClick={(ev) => {
          if (!disabled) {
            onChange(!checked);
          }
          ev.currentTarget.blur();
        }}
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-[#181412] p-0.5 shadow-[0_2px_0_#12100e] transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-bright)] ${
          checked
            ? 'bg-[var(--accent-primary)] ring-1 ring-[var(--gilded-gold)]/55'
            : 'bg-[var(--surface-input)]'
        } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none block h-4 w-4 rounded-full border border-[#181412] bg-[var(--ink-primary)] transition-[transform] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}

export interface SegmentedOption<T extends string | number> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedControlProps<T extends string | number> {
  readonly options: readonly SegmentedOption<T>[];
  readonly value: T;
  readonly onChange: (next: T) => void;
  readonly disabled?: boolean;
  readonly ariaLabel: string;
  readonly size?: 'sm' | 'md';
  readonly className?: string;
}

export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  disabled = false,
  ariaLabel,
  size = 'sm',
  className,
}: SegmentedControlProps<T>): JSX.Element {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`inline-flex items-center rounded-xl border-2 border-[#181412] bg-[var(--surface-input)] p-1 shadow-[0_2px_0_#12100e] ${
        disabled ? 'opacity-55' : ''
      } ${className ?? ''}`}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={disabled}
            onClick={(ev) => {
              if (!disabled && option.value !== value) {
                onChange(option.value);
              }
              ev.currentTarget.blur();
            }}
            className={`tabular-nums rounded-lg font-bold transition-[background-color,color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-bright)] ${
              size === 'md' ? 'va-text-body px-3.5 py-1.5' : 'va-text-sm px-2.5 py-1'
            } ${
              selected
                ? 'border border-[#181412] bg-[var(--accent-primary)] text-[var(--accent-ink)] shadow-[0_2px_0_#12100e,inset_0_1px_0_rgba(255,253,244,0.24)]'
                : 'border border-transparent text-[var(--ink-muted)] hover:bg-[var(--surface-tint)] hover:text-[var(--ink-primary)]'
            } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer'}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export interface KeycapProps {
  readonly children: ReactNode;
  readonly accent?: 'neutral' | 'dash' | 'slap' | 'ult';
  readonly className?: string;
}

const KEYCAP_ACCENT_CLASS: Readonly<Record<'neutral' | 'dash' | 'slap' | 'ult', string>> = {
  neutral: 'border-[var(--border-strong)] bg-[var(--surface-elevated)] text-[var(--ink-primary)]',
  dash: 'border-[var(--action-dash)]/55 bg-[var(--action-dash-bg)] text-[var(--action-dash)]',
  slap: 'border-[var(--action-slap)]/55 bg-[var(--action-slap-bg)] text-[var(--action-slap)]',
  ult: 'border-[var(--action-ult)]/80 bg-[var(--action-ult-bg)] text-[var(--action-ult)]',
};

export function Keycap({ children, accent = 'neutral', className }: KeycapProps): JSX.Element {
  return (
    <kbd
      className={`va-text-sm inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border-2 border-[#181412] px-2 py-0.5 font-bold leading-none shadow-[0_2px_0_#12100e] ${KEYCAP_ACCENT_CLASS[accent]} ${className ?? ''}`}
    >
      {children}
    </kbd>
  );
}

export type ModalMaxWidth = 'md' | 'lg' | 'xl' | '2xl';

export interface ModalFrameProps {
  readonly title: string;
  readonly titleId?: string;
  readonly subtitle?: string;
  readonly headerRight?: ReactNode;
  readonly maxWidth?: ModalMaxWidth;
  readonly zIndex?: 'modal' | 'top';
  /** When provided, `Escape` dismisses the dialog; omit for non-dismissible modals. */
  readonly onClose?: () => void;
  readonly children?: ReactNode;
  readonly className?: string;
}

const MODAL_MAX_WIDTH: Readonly<Record<ModalMaxWidth, string>> = {
  md: 'max-w-md',
  lg: 'max-w-lg',
  xl: 'max-w-2xl',
  '2xl': 'max-w-3xl',
};

export function ModalFrame({
  title,
  titleId,
  subtitle,
  headerRight,
  maxWidth = 'lg',
  zIndex = 'modal',
  onClose,
  children,
  className,
}: ModalFrameProps): JSX.Element {
  const autoTitleId = useId();
  const resolvedTitleId = titleId ?? autoTitleId;

  useModalEscape(onClose !== undefined, zIndex, onClose);

  return (
    <div
      className={`fixed inset-0 flex items-center justify-center bg-[var(--surface-scrim-matte)] p-4 ${
        zIndex === 'top' ? 'z-50' : 'z-40'
      }`}
      role="dialog"
      aria-modal="true"
      aria-labelledby={resolvedTitleId}
      data-modal-layer={zIndex}
    >
      <div
        className={`va-pop-in flex max-h-[calc(100dvh-2.5rem)] w-full flex-col overflow-hidden rounded-2xl border-[2.5px] border-[#181412] bg-[var(--surface-panel)] shadow-[var(--shadow-modal)] ring-1 ring-inset ring-[#d4a44a]/45 ${MODAL_MAX_WIDTH[maxWidth]} ${className ?? ''}`}
      >
        <div
          aria-hidden="true"
          className="h-1 w-full shrink-0 bg-gradient-to-r from-[#8b5e1a] via-[#f4c430] to-[#8b5e1a]"
        />
        <div className="va-cel-modal-header flex shrink-0 items-start justify-between gap-4 border-b-2 border-[#181412] px-6 py-3.5">
          <div className="min-w-0">
            <h2 id={resolvedTitleId} className="va-text-heading text-[var(--ink-primary)]">
              {title}
            </h2>
            {subtitle && <p className="va-text-sm mt-1 text-[var(--ink-muted)]">{subtitle}</p>}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
        <div className="va-scrollbar max-h-[calc(100dvh-8rem)] overflow-y-auto px-6 py-5">
          {children}
        </div>
      </div>
    </div>
  );
}

export interface ArtImageProps {
  readonly src: string;
  readonly alt: string;
  readonly aspectClassName: string;
  readonly fallback: ReactNode;
  readonly className?: string;
  readonly imgClassName?: string;
}

export function ArtImage({
  src,
  alt,
  aspectClassName,
  fallback,
  className,
  imgClassName,
}: ArtImageProps): JSX.Element {
  const [imageStatus, setImageStatus] = useState<{
    readonly src: string;
    readonly state: 'loading' | 'loaded' | 'failed';
  }>({ src, state: 'loading' });

  const loaded = imageStatus.src === src && imageStatus.state === 'loaded';
  const failed = imageStatus.src === src && imageStatus.state === 'failed';

  return (
    <div className={`relative overflow-hidden ${aspectClassName} ${className ?? ''}`}>
      <div className="absolute inset-0 flex items-center justify-center">{fallback}</div>
      {!failed && (
        <img
          src={src}
          alt={alt}
          onLoad={() => {
            setImageStatus({ src, state: 'loaded' });
          }}
          onError={() => {
            setImageStatus({ src, state: 'failed' });
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-[opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName ?? ''}`}
        />
      )}
    </div>
  );
}
