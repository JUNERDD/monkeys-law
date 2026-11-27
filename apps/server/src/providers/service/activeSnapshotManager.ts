import { redactSecrets, type ProviderSecurityConfig } from '@monkeys-law/compiler';
import type { ServerProviderConnection } from '@monkeys-law/shared';
import type { ConnectionStore } from '../connectionStore.js';
import { providerCredentialAccount, type CredentialBackend } from '../credentialStore.js';
import {
  decodeBoundCredential,
  isSameActiveProvider,
  type ResolvedPlatformProvider,
} from './types.js';

// ---------------------------------------------------------------------------
// Active Platform Provider Snapshot Manager (Hydration, Probe Coalescing, Wipe)
// ---------------------------------------------------------------------------

export interface ActiveSnapshotManagerOptions {
  readonly store: ConnectionStore;
  readonly credentialBackend: CredentialBackend;
  readonly serverSecurity: ProviderSecurityConfig;
  readonly logger: ((line: string) => void) | undefined;
  readonly onActiveProviderChanged: (() => void) | undefined;
}

export class ActiveSnapshotManager {
  private readonly store: ConnectionStore;
  private readonly credentialBackend: CredentialBackend;
  private readonly serverSecurity: ProviderSecurityConfig;
  private readonly logger: ((line: string) => void) | undefined;
  private onActiveProviderChanged: (() => void) | undefined;

  private snapshotChain: Promise<unknown> = Promise.resolve();
  private snapshotGen = 0;
  private pendingNotify = false;
  private backendProbed = false;
  private inFlightProbe: Promise<void> | null = null;
  private activePlatformProvider: ResolvedPlatformProvider | null = null;
  private disposed = false;

  constructor(options: ActiveSnapshotManagerOptions) {
    this.store = options.store;
    this.credentialBackend = options.credentialBackend;
    this.serverSecurity = options.serverSecurity;
    this.logger = options.logger;
    this.onActiveProviderChanged = options.onActiveProviderChanged;
  }

  setOnActiveProviderChanged(callback: () => void): void {
    this.onActiveProviderChanged = callback;
  }

  hasActiveProvider(): boolean {
    return this.activePlatformProvider !== null;
  }

  getActivePlatformProvider(): ResolvedPlatformProvider | null {
    if (this.disposed || this.activePlatformProvider === null) {
      return null;
    }
    return { ...this.activePlatformProvider };
  }

  /**
   * Synchronously hydrates the active default provider snapshot for `memory` and `encrypted-file`
   * backends so `createVibeArenaServer()` stays synchronous.
   */
  hydrateSync(): void {
    if (this.disposed) {
      return;
    }
    const file = this.store.readSync();
    if (!file.defaultConnectionId) {
      this.wipeActiveSnapshot();
      return;
    }
    const conn = file.connections.find((c) => c.connectionId === file.defaultConnectionId);
    if (!conn || !conn.connected || conn.defaultModel.trim().length === 0) {
      this.wipeActiveSnapshot();
      return;
    }

    if (conn.authType === 'none') {
      let optionalKey = '';
      if (conn.hasCredential && this.credentialBackend.getSync) {
        try {
          const raw = this.credentialBackend.getSync(providerCredentialAccount(conn.connectionId));
          if (raw) {
            const decoded = decodeBoundCredential(raw, conn.configurationId);
            if (decoded.ok) {
              optionalKey = decoded.apiKey;
            }
          }
        } catch {
          optionalKey = '';
        }
      }
      this.activePlatformProvider = this.buildResolvedProvider(conn, optionalKey);
      return;
    }

    if (!this.credentialBackend.getSync) {
      // Async-only backend (e.g. OS keyring): hydrated during `hydrate()` / `server.listen()`.
      return;
    }

    try {
      const raw = this.credentialBackend.getSync(providerCredentialAccount(conn.connectionId));
      if (raw && raw.length > 0) {
        const decoded = decodeBoundCredential(raw, conn.configurationId);
        if (decoded.ok) {
          this.activePlatformProvider = this.buildResolvedProvider(conn, decoded.apiKey);
        } else {
          this.wipeActiveSnapshot();
          this.logger?.(
            `[providers] Default connection credential rejected (${decoded.reason}) during sync hydration.`,
          );
        }
      } else {
        this.wipeActiveSnapshot();
      }
    } catch (err: unknown) {
      this.wipeActiveSnapshot();
      const msg = redactSecrets(err instanceof Error ? err.message : String(err));
      this.logger?.(`[providers] Failed to synchronously hydrate default credential: ${msg}`);
    }
  }

  async ensureBackendProbed(): Promise<void> {
    if (!this.credentialBackend.probe) {
      return;
    }
    // REC-01: Re-probe whenever backend has not been probed OR previously flipped unavailable
    // (e.g. transient OS keyring lockout), coalescing concurrent callers on one in-flight probe.
    const wasUnavailable = !this.credentialBackend.status().available;
    if (this.backendProbed && !wasUnavailable) {
      return;
    }
    if (this.inFlightProbe !== null) {
      await this.inFlightProbe;
      return;
    }
    const probeRun = (async () => {
      await this.credentialBackend.probe!();
      this.backendProbed = true;
      if (
        wasUnavailable &&
        this.credentialBackend.status().available &&
        !this.disposed &&
        this.activePlatformProvider === null &&
        this.store.readSync().defaultConnectionId !== null
      ) {
        await this.refreshActiveProviderSnapshot(true);
      }
    })();
    this.inFlightProbe = probeRun;
    try {
      await probeRun;
    } finally {
      if (this.inFlightProbe === probeRun) {
        this.inFlightProbe = null;
      }
    }
  }

  /**
   * Probes the credential backend (e.g., OS keyring availability) and asynchronously
   * hydrates the active default platform provider snapshot. Called during `server.listen()`.
   */
  async hydrate(): Promise<void> {
    if (this.disposed) {
      return;
    }
    await this.ensureBackendProbed();
    if (this.disposed) {
      return;
    }
    await this.refreshActiveProviderSnapshot(false);
  }

  dispose(): void {
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.snapshotGen += 1;
    this.pendingNotify = false;
    this.wipeActiveSnapshot();
    this.credentialBackend.dispose?.();
  }

  private wipeActiveSnapshot(): void {
    if (this.activePlatformProvider !== null) {
      (this.activePlatformProvider as { apiKey: string }).apiKey = '';
      this.activePlatformProvider = null;
    }
  }

  private buildResolvedProvider(
    conn: ServerProviderConnection,
    apiKey: string,
  ): ResolvedPlatformProvider {
    return {
      source: 'saved_connection',
      connectionId: conn.connectionId,
      connectionName: conn.name,
      presetId: conn.presetId,
      provider: conn.protocol,
      apiKey,
      model: conn.defaultModel.trim(),
      baseUrl: conn.protocol === 'gemini' ? undefined : conn.baseUrl || undefined,
      security: this.serverSecurity,
    };
  }

  /**
   * Serializes active-provider snapshot hydration with a monotonic generation counter so
   * slower async credential lookups can never overwrite newer committed state or resurrect
   * plaintext keys after `dispose()`.
   */
  refreshActiveProviderSnapshot(notifyIfChanged: boolean): Promise<void> {
    if (this.disposed) {
      return Promise.resolve();
    }
    if (notifyIfChanged) {
      this.pendingNotify = true;
    }
    const scheduledGen = ++this.snapshotGen;
    const run = this.snapshotChain.then(async () => {
      if (this.disposed || scheduledGen !== this.snapshotGen) {
        return;
      }

      const file = this.store.readSync();
      let next: ResolvedPlatformProvider | null = null;

      if (file.defaultConnectionId) {
        const conn = file.connections.find((c) => c.connectionId === file.defaultConnectionId);
        if (conn && conn.connected && conn.defaultModel.trim().length > 0) {
          if (conn.authType === 'none') {
            let optionalKey = '';
            if (conn.hasCredential && this.credentialBackend.status().available) {
              try {
                const raw = await this.credentialBackend.get(
                  providerCredentialAccount(conn.connectionId),
                );
                if (raw) {
                  const decoded = decodeBoundCredential(raw, conn.configurationId);
                  if (decoded.ok) {
                    optionalKey = decoded.apiKey;
                  }
                }
              } catch {
                optionalKey = '';
              }
            }
            next = this.buildResolvedProvider(conn, optionalKey);
          } else if (conn.hasCredential) {
            try {
              const raw = await this.credentialBackend.get(
                providerCredentialAccount(conn.connectionId),
              );
              if (raw && raw.length > 0) {
                const decoded = decodeBoundCredential(raw, conn.configurationId);
                if (decoded.ok) {
                  next = this.buildResolvedProvider(conn, decoded.apiKey);
                } else {
                  this.logger?.(
                    `[providers] Active default provider credential rejected (${decoded.reason}).`,
                  );
                }
              }
            } catch (err: unknown) {
              const msg = redactSecrets(err instanceof Error ? err.message : String(err));
              this.logger?.(`[providers] Active default provider credential unreadable: ${msg}`);
            }
          }
        }
      }

      // Re-check AFTER async credential lookup so stale generations or `dispose()` never commit.
      if (this.disposed || scheduledGen !== this.snapshotGen) {
        if (next !== null) {
          (next as { apiKey: string }).apiKey = '';
        }
        return;
      }

      const prev = this.activePlatformProvider;
      const changed = !isSameActiveProvider(prev, next);
      if (prev !== null && prev !== next) {
        (prev as { apiKey: string }).apiKey = '';
      }
      this.activePlatformProvider = next;

      const shouldNotify = this.pendingNotify;
      this.pendingNotify = false;
      if (changed && shouldNotify) {
        this.onActiveProviderChanged?.();
      }
    });

    this.snapshotChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }
}
