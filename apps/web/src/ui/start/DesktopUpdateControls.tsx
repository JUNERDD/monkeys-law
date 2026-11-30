import { useState } from 'react';
import type { JSX } from 'react';
import { useI18n } from '../../i18n/index.js';
import { ArenaIcon } from '../icons.js';
import type { DesktopUpdates } from './useDesktopUpdates.js';

interface DesktopUpdateControlsProps {
  readonly updates: DesktopUpdates;
  readonly location: 'home' | 'settings';
}

const buttonStyle =
  'va-text-sm inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-[var(--border-strong)] bg-[var(--surface-input)] px-3 font-semibold hover:bg-[var(--surface-elevated)] focus-visible:outline-2 focus-visible:outline-[var(--accent-bright)] aria-disabled:cursor-wait aria-disabled:opacity-65';

export function DesktopUpdateControls({
  updates: { bridge, status },
  location,
}: DesktopUpdateControlsProps): JSX.Element | null {
  const { messages } = useI18n();
  const copy = messages.desktopUpdates;
  const version = status.availableVersion;
  const [failedVersion, setFailedVersion] = useState<string | null>(null);
  const downloadFailed = version !== null && failedVersion === version;

  async function openDownload() {
    const opened = await bridge.openDownload().catch(() => false);
    setFailedVersion(opened ? null : version);
  }

  const downloadButton = version && (
    <button
      type="button"
      data-testid={`desktop-update-download-${location}`}
      onClick={openDownload}
      title={copy.download}
      className={`${buttonStyle} text-[var(--accent-bright)]`}
    >
      {location === 'home' ? copy.downloadVersion(version) : copy.download}
      <ArenaIcon name="chevronRight" size={14} />
    </button>
  );

  if (location === 'home') {
    if (!version) return null;
    return (
      <div className="mt-2.5">
        {downloadButton}
        <p role="status" className="va-text-sm font-semibold text-[var(--tone-warning)]">
          {downloadFailed && copy.openFailed}
        </p>
      </div>
    );
  }

  const feedback = {
    idle: '',
    checking: copy.checking,
    current: copy.current,
    available: version ? copy.available(version) : '',
    error: copy.checkFailed,
  }[status.state];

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
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          data-testid="desktop-update-check"
          aria-disabled={status.state === 'checking'}
          onClick={() => {
            if (status.state === 'checking') return;
            setFailedVersion(null);
            bridge.check();
          }}
          className={`${buttonStyle} text-[var(--ink-primary)]`}
        >
          <ArenaIcon name="refresh" size={14} />
          {copy.check}
        </button>
        {downloadButton}
      </div>
      <p
        role="status"
        data-testid="desktop-update-status"
        className="va-text-sm text-[var(--ink-muted)]"
      >
        {downloadFailed ? copy.openFailed : feedback}
      </p>
    </section>
  );
}
