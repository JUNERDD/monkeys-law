import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { DesktopUpdates } from './useDesktopUpdates.js';

interface DesktopUpdateControlsProps {
  readonly updates: DesktopUpdates;
  readonly location: 'home' | 'settings';
}

const buttonStyle =
  'va-text-sm inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 font-semibold hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--accent-bright)] disabled:cursor-wait disabled:opacity-65';

export function DesktopUpdateControls({
  updates: { bridge, status },
  location,
}: DesktopUpdateControlsProps): JSX.Element | null {
  const { messages, locale } = useI18n();
  const copy = messages.desktopUpdates;
  const { availableVersion: version, state, percent } = status;
  const home = location === 'home';
  if (home && !version) return null;

  const downloading = state === 'downloading';
  const canInstall =
    version && (state === 'ready' || state === 'installError' || state === 'locationError');
  const feedback = {
    idle: '',
    checking: copy.checking,
    current: copy.current,
    error: copy.checkFailed,
    downloading: version ? copy.downloading(version, percent) : '',
    downloadError: copy.downloadFailed,
    ready: version ? copy.ready(version) : '',
    installing: copy.installing,
    installError: copy.installFailed,
    locationError: copy.moveApp,
  }[state];

  const content = (
    <>
      <p
        role="status"
        aria-live={downloading ? 'off' : 'polite'}
        data-testid="desktop-update-status"
        className="va-text-sm text-[var(--ink-muted)]"
      >
        {feedback}
      </p>
      {downloading && (
        <progress
          value={percent}
          max={100}
          aria-label={copy.progress}
          className="block h-1.5 w-full max-w-60 accent-[var(--accent-bright)]"
        />
      )}
      <div className="flex flex-wrap gap-2">
        {(!home || state === 'downloadError') && (
          <button
            type="button"
            data-testid="desktop-update-check"
            disabled={downloading || state === 'checking' || state === 'installing'}
            onClick={() => bridge.check()}
            className={buttonStyle}
          >
            <ArenaIcon name="refresh" size={14} />
            {state === 'downloadError' ? copy.retryDownload : copy.check}
          </button>
        )}
        {canInstall && (
          <button
            type="button"
            data-testid={`desktop-update-install-${location}`}
            onClick={() => {
              void bridge.install(version, locale).catch(() => {});
            }}
            className={`${buttonStyle} text-[var(--accent-bright)]`}
          >
            {copy.restart}
          </button>
        )}
      </div>
    </>
  );

  if (home) return <div className="mt-2.5 space-y-1.5">{content}</div>;
  return (
    <section
      data-testid="desktop-update-settings"
      aria-labelledby="desktop-update-heading"
      className="space-y-2 border-b border-[var(--border-hairline)] pb-4"
    >
      <h3 id="desktop-update-heading" className="va-text-body font-bold text-[var(--ink-primary)]">
        {copy.heading}
      </h3>
      <p data-testid="desktop-installed-version" className="va-text-sm text-[var(--ink-muted)]">
        {copy.installed(status.currentVersion)}
      </p>
      {content}
    </section>
  );
}
