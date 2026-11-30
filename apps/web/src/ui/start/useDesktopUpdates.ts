import { useEffect, useState } from 'react';

interface DesktopUpdateStatus {
  readonly state: 'idle' | 'checking' | 'current' | 'available' | 'error';
  readonly currentVersion: string;
  readonly availableVersion: string | null;
}

interface DesktopUpdateBridge {
  onStatus(callback: (status: DesktopUpdateStatus) => void): () => void;
  check(): void;
  openDownload(): Promise<boolean>;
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
