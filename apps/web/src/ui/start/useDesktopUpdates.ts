import { useEffect, useState } from 'react';
import type { Locale } from '../../i18n/index.js';

interface DesktopUpdateStatus {
  readonly state:
    | 'idle'
    | 'checking'
    | 'current'
    | 'error'
    | 'downloading'
    | 'downloadError'
    | 'ready'
    | 'installing'
    | 'installError'
    | 'locationError';
  readonly currentVersion: string;
  readonly availableVersion: string | null;
  readonly percent: number;
}

interface DesktopUpdateBridge {
  onStatus(callback: (status: DesktopUpdateStatus) => void): () => void;
  check(): void;
  install(version: string, locale: Locale): Promise<boolean>;
}

declare global {
  interface Window {
    readonly desktopUpdates?: DesktopUpdateBridge;
  }
}

export function useDesktopUpdates() {
  const bridge = globalThis.window?.desktopUpdates;
  const [status, setStatus] = useState<DesktopUpdateStatus | null>(null);
  useEffect(() => bridge?.onStatus(setStatus), [bridge]);
  return bridge && status ? { bridge, status } : null;
}

export type DesktopUpdates = NonNullable<ReturnType<typeof useDesktopUpdates>>;
