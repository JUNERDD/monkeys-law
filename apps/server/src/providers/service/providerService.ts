import path from 'node:path';
import type { ProviderSecurityConfig, TransportFetchFn } from '@monkeys-law/compiler';
import {
  ProviderListResponseSchema,
  type CredentialBackendStatus,
  type ProviderConnectRequest,
  type ProviderCreateRequest,
  type ProviderDefaultRequest,
  type ProviderDisconnectRequest,
  type ProviderListResponse,
  type ProviderRefreshResponse,
  type ProviderUpdateRequest,
  type ProviderVerifyRequest,
  type ProviderVerifyResponse,
  type ServerProviderConnection,
} from '@monkeys-law/shared';
import type { ServerConfig } from '../../config.js';
import { ConnectionStore } from '../connectionStore.js';
import { createCredentialBackend, type CredentialBackend } from '../credentialStore.js';
import { ActiveSnapshotManager } from './activeSnapshotManager.js';
import { createProviderConnection, deleteProviderConnection } from './connectionCrud.js';
import { updateProviderConnection } from './connectionUpdate.js';
import {
  clearDefaultProviderConnection,
  connectProviderConnection,
  disconnectProviderConnection,
  setDefaultProviderConnection,
} from './connectionLifecycle.js';
import {
  ProviderServiceError,
  buildServerProviderSecurity,
  hasEnvFallbackConfigured,
  resolveProvidersDataDir,
  type ConnectionStatusResult,
  type ProviderServiceOptions,
  type ProviderServiceRuntime,
  type ResolvedPlatformProvider,
} from './types.js';
import {
  getProviderConnectionStatus,
  refreshProviderConnectionModels,
  verifyProviderConnectionById,
} from './verificationAndDiscovery.js';

// ---------------------------------------------------------------------------
// ProviderService Facade — Connection Lifecycle, Concurrency & Active Snapshot
// ---------------------------------------------------------------------------

export class ProviderService {
  readonly dataDir: string | null;
  readonly store: ConnectionStore;
  readonly credentialBackend: CredentialBackend;
  readonly serverSecurity: ProviderSecurityConfig;

  private readonly config: ServerConfig;
  private readonly nowMs: () => number;
  private readonly fetchImpl: TransportFetchFn | undefined;
  private readonly logger: ((line: string) => void) | undefined;

  private readonly connectionLocks = new Map<string, Promise<unknown>>();
  private readonly snapshots: ActiveSnapshotManager;
  private readonly runtime: ProviderServiceRuntime;

  constructor(options: ProviderServiceOptions) {
    this.config = options.config;
    this.nowMs = options.nowMs ?? (() => Date.now());
    this.fetchImpl = options.fetchImpl;
    this.logger = options.logger;
    this.serverSecurity = buildServerProviderSecurity(options.config);

    this.dataDir = resolveProvidersDataDir(options.config);
    const connectionsPath =
      this.dataDir !== null ? path.join(this.dataDir, 'connections.json') : null;
    this.store = new ConnectionStore(connectionsPath);
    this.credentialBackend =
      options.credentialBackend ??
      createCredentialBackend({
        mode: options.config.credentialBackendMode,
        dataDir: this.dataDir,
        ...(options.config.providerMasterKey !== undefined
          ? { masterKey: options.config.providerMasterKey }
          : {}),
      });

    this.snapshots = new ActiveSnapshotManager({
      store: this.store,
      credentialBackend: this.credentialBackend,
      serverSecurity: this.serverSecurity,
      logger: this.logger,
      onActiveProviderChanged: options.onActiveProviderChanged,
    });

    this.runtime = {
      store: this.store,
      credentialBackend: this.credentialBackend,
      serverSecurity: this.serverSecurity,
      nowMs: this.nowMs,
      fetchImpl: this.fetchImpl,
      logger: this.logger,
      ensureBackendProbed: () => this.ensureBackendProbed(),
      refreshActiveProviderSnapshot: (notify) =>
        this.snapshots.refreshActiveProviderSnapshot(notify),
      withConnectionLock: (id, fn) => this.withConnectionLock(id, fn),
      getConnection: (id) => this.getConnection(id),
    };

    this.snapshots.hydrateSync();
  }

  setOnActiveProviderChanged(callback: () => void): void {
    this.snapshots.setOnActiveProviderChanged(callback);
  }

  getCredentialBackendStatus(): CredentialBackendStatus {
    return this.credentialBackend.status();
  }

  getActivePlatformProvider(): ResolvedPlatformProvider | null {
    return this.snapshots.getActivePlatformProvider();
  }

  async ensureBackendProbed(): Promise<void> {
    await this.snapshots.ensureBackendProbed();
  }

  async hydrate(): Promise<void> {
    await this.snapshots.hydrate();
  }

  dispose(): void {
    this.snapshots.dispose();
  }

  private withConnectionLock<T>(connectionId: string, fn: () => Promise<T>): Promise<T> {
    const prev = this.connectionLocks.get(connectionId) ?? Promise.resolve();
    const run = prev.then(fn, fn);
    const cleanup = run.then(
      () => {
        if (this.connectionLocks.get(connectionId) === cleanup) {
          this.connectionLocks.delete(connectionId);
        }
      },
      () => {
        if (this.connectionLocks.get(connectionId) === cleanup) {
          this.connectionLocks.delete(connectionId);
        }
      },
    );
    this.connectionLocks.set(connectionId, cleanup);
    return run;
  }

  listConnections(): ProviderListResponse {
    const file = this.store.readSync();
    const envConfigured = hasEnvFallbackConfigured(this.config);
    const envFallbackActive = !this.snapshots.hasActiveProvider() && envConfigured;

    return ProviderListResponseSchema.parse({
      defaultConnectionId: file.defaultConnectionId,
      connections: file.connections,
      envFallbackActive,
      ...(envConfigured ? { envFallbackProvider: this.config.llmProvider } : {}),
      ...(envConfigured && this.config.llmModel ? { envFallbackModel: this.config.llmModel } : {}),
      credentialBackend: this.credentialBackend.status(),
    });
  }

  getConnection(connectionId: string): ServerProviderConnection {
    const file = this.store.readSync();
    const found = file.connections.find((c) => c.connectionId === connectionId);
    if (!found) {
      throw new ProviderServiceError(404, 'NOT_FOUND', 'Provider connection not found.');
    }
    return found;
  }

  async getConnectionStatus(connectionId: string): Promise<ConnectionStatusResult> {
    return await getProviderConnectionStatus(this.runtime, connectionId);
  }

  async createConnection(req: ProviderCreateRequest): Promise<ServerProviderConnection> {
    return await createProviderConnection(this.runtime, req);
  }

  async updateConnection(
    connectionId: string,
    req: ProviderUpdateRequest,
  ): Promise<ServerProviderConnection> {
    return await updateProviderConnection(this.runtime, connectionId, req);
  }

  async connectConnection(
    connectionId: string,
    req: ProviderConnectRequest,
  ): Promise<ServerProviderConnection> {
    return await connectProviderConnection(this.runtime, connectionId, req);
  }

  async disconnectConnection(
    connectionId: string,
    req: ProviderDisconnectRequest,
  ): Promise<ServerProviderConnection> {
    return await disconnectProviderConnection(this.runtime, connectionId, req);
  }

  async setDefaultConnection(
    connectionId: string,
    req: ProviderDefaultRequest,
  ): Promise<{
    readonly defaultConnectionId: string;
    readonly connection: ServerProviderConnection;
  }> {
    return await setDefaultProviderConnection(this.runtime, connectionId, req);
  }

  async clearDefaultConnection(): Promise<{ readonly defaultConnectionId: null }> {
    return await clearDefaultProviderConnection(this.runtime);
  }

  async deleteConnection(
    connectionId: string,
    expectedRevision: number,
  ): Promise<{
    readonly deleted: true;
    readonly connectionId: string;
    readonly defaultConnectionId: string | null;
  }> {
    return await deleteProviderConnection(this.runtime, connectionId, expectedRevision);
  }

  async verifyConnection(
    connectionId: string,
    req: ProviderVerifyRequest = {},
  ): Promise<ProviderVerifyResponse> {
    return await verifyProviderConnectionById(this.runtime, connectionId, req);
  }

  async refreshConnectionModels(connectionId: string): Promise<ProviderRefreshResponse> {
    return await refreshProviderConnectionModels(this.runtime, connectionId);
  }

  toJSON(): { readonly hasActiveProvider: boolean } {
    return { hasActiveProvider: this.snapshots.hasActiveProvider() };
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `ProviderService { hasActiveProvider: ${this.snapshots.hasActiveProvider()}, backend: ${this.credentialBackend.status().backend} }`;
  }
}
