import type { JSX } from 'react';
import { useI18n } from '../i18n/index.js';
import type { Locale } from '../i18n/index.js';
import { ArenaIcon } from './icons.js';
import { SegmentedControl } from './primitives.js';
import type { SegmentedOption } from './primitives.js';

export interface LanguageToggleProps {
  readonly variant?: 'pill' | 'segmented';
  readonly size?: 'sm' | 'md' | 'hud';
  readonly className?: string;
}

export function LanguageToggle({
  variant = 'pill',
  size = 'sm',
  className,
}: LanguageToggleProps): JSX.Element {
  const { locale, messages, setLocale, toggleLocale, supportedLocales } = useI18n();

  if (variant === 'segmented') {
    const options: readonly SegmentedOption<Locale>[] = supportedLocales.map((item) => ({
      value: item.code,
      label: item.nativeLabel,
    }));
    return (
      <SegmentedControl
        options={options}
        value={locale}
        onChange={setLocale}
        ariaLabel={messages.common.languageAria}
        size={size === 'md' ? 'md' : 'sm'}
        {...(className ? { className } : {})}
      />
    );
  }

  const sizeClass = size === 'hud' ? 'h-12 px-3' : size === 'md' ? 'h-11 px-3' : 'px-3 py-1.5';

  return (
    <button
      type="button"
      onClick={(ev) => {
        toggleLocale();
        ev.currentTarget.blur();
      }}
      aria-label={messages.common.switchLanguageAria}
      title={messages.common.switchLanguageAria}
      className={`va-text-sm pointer-events-auto inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-[var(--border-strong)] bg-[var(--surface-panel-glass)] font-semibold text-[var(--ink-primary)] shadow-[var(--shadow-panel)] ring-1 ring-[var(--border-ink)] transition-[background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-[var(--accent-bright)] hover:bg-[var(--surface-elevated)] ${sizeClass} ${className ?? ''}`}
    >
      <ArenaIcon name="globe" size={15} className="shrink-0 text-[var(--tone-info)]" />
      <span className="inline-flex items-center gap-1">
        {supportedLocales.map((item, idx) => (
          <span key={item.code} className="inline-flex items-center gap-1">
            {idx > 0 && (
              <span aria-hidden="true" className="text-[var(--border-strong)]">
                /
              </span>
            )}
            <span
              className={
                locale === item.code
                  ? 'font-bold text-[var(--ink-primary)]'
                  : 'font-medium text-[var(--ink-muted)]'
              }
            >
              {item.shortLabel}
            </span>
          </span>
        ))}
      </span>
    </button>
  );
}
