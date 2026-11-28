import { gameMenuScope } from './shared/gameKeyboard.js';
import { useId, useState } from 'react';
import type { JSX, ReactNode } from 'react';
import { isCrossOriginAssetUrl, resolveAssetUrl } from '../render/assetUrl.js';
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
          className={`va-text-sm block font-bold ${
            disabled ? 'text-[var(--ink-muted)]' : 'cursor-pointer text-[var(--ink-primary)]'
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
        className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-lg border-[2.5px] border-[#181412] p-0.5 shadow-[inset_0_2px_4px_rgba(0,0,0,0.72),0_2.5px_0_#0d0a08] transition-[background-color,border-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-bright)] ${
          checked
            ? 'bg-gradient-to-b from-[#d9431d] to-[#9b240b] ring-1 ring-inset ring-[#f4c430]/60'
            : 'bg-gradient-to-b from-[#0d1611] to-[#16231b] ring-1 ring-inset ring-[#d4a44a]/22'
        } ${disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer'}`}
      >
        <span
          aria-hidden="true"
          className={`pointer-events-none relative flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border-[1.5px] border-[#181412] shadow-[0_1.5px_0_#0d0a08,inset_0_1px_0_rgba(255,253,244,0.65)] transition-[transform,background-color] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            checked
              ? 'translate-x-5 bg-gradient-to-b from-[#fde68a] via-[#f4c430] to-[#c98b16]'
              : 'translate-x-0 bg-gradient-to-b from-[#dce3dc] via-[#aeb9b1] to-[#7c8980]'
          }`}
        >
          <span className="h-1.5 w-0.5 rounded-full bg-[#181412]/55" />
        </span>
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
      className={`va-recessed-well inline-flex items-center gap-0.5 rounded-xl border-[2.5px] border-[#181412] p-1 shadow-[inset_0_2px_5px_rgba(0,0,0,0.72),0_2.5px_0_#0d0a08] ${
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
            className={`tabular-nums rounded-lg font-extrabold transition-[background-color,color,border-color,transform] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--accent-bright)] ${
              size === 'md' ? 'va-text-body px-3.5 py-1.5' : 'va-text-sm px-2.5 py-1'
            } ${
              selected
                ? 'border-[1.5px] border-[#181412] bg-gradient-to-b from-[#ee5329] to-[#c43110] text-[#fffdf5] shadow-[0_2px_0_#0d0a08,inset_0_1.5px_0_rgba(255,249,219,0.34)] ring-1 ring-inset ring-[#f4c430]/55'
                : 'border-[1.5px] border-transparent text-[var(--ink-muted)] hover:bg-[#1e3125] hover:text-[var(--ink-primary)]'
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
  neutral:
    'bg-gradient-to-b from-[#2f4739] to-[#1a2b21] text-[#f5f7f0] ring-1 ring-inset ring-[#d4a44a]/32',
  dash: 'bg-gradient-to-b from-[#493714] to-[#291f0b] text-[#fde68a] ring-1 ring-inset ring-[#f4c430]/55',
  slap: 'bg-gradient-to-b from-[#552815] to-[#2f150b] text-[#ffab73] ring-1 ring-inset ring-[#ff853d]/55',
  ult: 'bg-gradient-to-b from-[#5c410d] to-[#302006] text-[#fef08a] ring-1 ring-inset ring-[#f4c430]/75',
};

export function Keycap({ children, accent = 'neutral', className }: KeycapProps): JSX.Element {
  return (
    <kbd
      className={`va-text-sm inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg border-2 border-[#181412] px-2 py-0.5 font-extrabold leading-none shadow-[0_3px_0_#0d0a08,inset_0_1.5px_0_rgba(255,253,244,0.28)] ${KEYCAP_ACCENT_CLASS[accent]} ${className ?? ''}`}
    >
      {children}
    </kbd>
  );
}

export type ModalMaxWidth = 'md' | 'lg' | 'xl' | '2xl' | '3xl';

export interface ModalFrameProps {
  readonly title: string;
  readonly titleId?: string;
  readonly testId?: string;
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
  '3xl': 'max-w-4xl',
};

export function ModalFrame({
  title,
  titleId,
  testId,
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
    <div className={`va-dialog-scrim ${zIndex === 'top' ? 'z-50' : 'z-40'}`}>
      <div
        ref={gameMenuScope}
        role="dialog"
        aria-modal="true"
        aria-labelledby={resolvedTitleId}
        data-testid={testId}
        data-modal-layer={zIndex}
        className={`va-pop-in flex max-h-full w-full flex-col overflow-hidden rounded-2xl border-[3px] border-[#181412] bg-gradient-to-b from-[#1c2d22] via-[#17261d] to-[#111d16] shadow-[0_6px_0_#0d0b09,0_20px_42px_rgba(4,9,6,0.72),inset_0_1.5px_0_rgba(254,240,138,0.2)] ring-1 ring-inset ring-[#d4a44a]/50 ${MODAL_MAX_WIDTH[maxWidth]} ${className ?? ''}`}
      >
        <div
          aria-hidden="true"
          className="h-1.5 w-full shrink-0 border-b border-[#181412] bg-gradient-to-r from-[#6d4812] via-[#f4c430] to-[#6d4812]"
        />
        <div className="va-cel-modal-header va-modal-rivets flex shrink-0 items-start justify-between gap-3 border-b-[2.5px] border-[#181412] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="h-2.5 w-2.5 shrink-0 rotate-45 border-[1.5px] border-[#181412] bg-gradient-to-br from-[#fef08a] to-[#c98b16] shadow-[0_1px_0_#0d0a08]"
              />
              <h2
                id={resolvedTitleId}
                className="va-text-heading text-[#fff8e6] [text-shadow:0_2px_0_#141110]"
              >
                {title}
              </h2>
            </div>
            {subtitle && (
              <p className="va-text-sm mt-1 pl-4.5 font-medium text-[#d2c3a4]">{subtitle}</p>
            )}
          </div>
          {headerRight && <div className="shrink-0">{headerRight}</div>}
        </div>
        <div className="va-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-3 sm:px-6 sm:py-5">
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
  const resolvedSrc = resolveAssetUrl(src);
  const crossOrigin = isCrossOriginAssetUrl(resolvedSrc) ? 'anonymous' : undefined;
  const [imageStatus, setImageStatus] = useState<{
    readonly src: string;
    readonly state: 'loading' | 'loaded' | 'failed';
  }>({ src: resolvedSrc, state: 'loading' });

  const loaded = imageStatus.src === resolvedSrc && imageStatus.state === 'loaded';
  const failed = imageStatus.src === resolvedSrc && imageStatus.state === 'failed';

  return (
    <div className={`relative overflow-hidden ${aspectClassName} ${className ?? ''}`}>
      <div className="absolute inset-0 flex items-center justify-center">{fallback}</div>
      {!failed && (
        <img
          src={resolvedSrc}
          alt={alt}
          {...(crossOrigin ? { crossOrigin } : {})}
          onLoad={() => {
            setImageStatus({ src: resolvedSrc, state: 'loaded' });
          }}
          onError={() => {
            setImageStatus({ src: resolvedSrc, state: 'failed' });
          }}
          className={`absolute inset-0 h-full w-full object-cover transition-[opacity] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            loaded ? 'opacity-100' : 'opacity-0'
          } ${imgClassName ?? ''}`}
        />
      )}
    </div>
  );
}
