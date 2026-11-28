import { isDirectCliExecution, startCliServer } from './app/cliBootstrap.js';

// ---------------------------------------------------------------------------
// Public Re-Exports
// ---------------------------------------------------------------------------

export type { ClientMessage, ServerMessage } from '@monkeys-law/shared';
export {
  CREDENTIAL_BACKEND_MODES,
  extractClientNetworkContext,
  isLoopbackIp,
  loadServerConfig,
  normalizeIpAddress,
  parseCredentialBackendMode,
  parseTrustProxy,
  type ClientNetworkContext,
  type CredentialBackendMode,
  type ServerConfig,
} from './config.js';
export {
  ensureEpochProfilesTable,
  openSharedSqliteDb,
  runImmediateTransaction,
} from './api/sqliteDb.js';
export {
  EPOCH_PROFILE_SCHEMA_VERSION,
  EPOCH_STORE_MAX_ENTRIES,
  EpochStore,
  VESPER_SKETCH_BRAWL_UNLOCK_THRESHOLD,
  isValidEpochProfileId,
  type EpochProfileRecord,
  type EpochStoreOptions,
} from './api/epochStore.js';
export {
  LlmQuotaManager,
  RoomLlmKeyVault,
  type ActivePlatformProvider,
  type ByokCredentialsSnapshot,
  type CompileAttemptAuthorizer,
  type DailyReservationResult,
  type LiveRoomQuotaContext,
  type LlmQuotaManagerOptions,
  type RoomQuotaContext,
  type SafeByokMetadata,
} from './api/llmQuota.js';
export {
  CompileQueue,
  type CompileQueueOptions,
  type EnqueueWishCompileInput,
  type EnqueueWishCompileResult,
  type WorkerEnvDiagnostics,
} from './api/compileQueue.js';
export {
  DeckStore,
  type DeckStoreOptions,
  type SaveRoomDeckInput,
  type SaveRoomDeckResult,
} from './api/deckStore.js';
export {
  ConnectionStore,
  computeConfigurationId,
  type ConnectionMutationOutcome,
} from './providers/connectionStore.js';
export {
  CredentialStoreError,
  EncryptedFileCredentialBackend,
  KeyringCredentialBackend,
  MemoryCredentialBackend,
  __setKeyringModuleForTests,
  createCredentialBackend,
  providerCredentialAccount,
  type CreateCredentialBackendOptions,
  type CredentialBackend,
  type CredentialStoreErrorCode,
  type KeyringAsyncEntryLike,
  type KeyringModuleLike,
} from './providers/credentialStore.js';
export {
  ProviderService,
  ProviderServiceError,
  decodeBoundCredential,
  encodeBoundCredential,
  type ConnectionStatusResult,
  type ProviderServiceOptions,
  type ResolvedPlatformProvider,
} from './providers/providerService.js';
export { createProviderRouteHandler, type ProviderRoutesDeps } from './providers/providerRoutes.js';
export { RoomInstance, type RoomInstanceOptions } from './rooms/roomInstance.js';
export {
  RoomManager,
  type CreateRoomResult,
  type RoomManagerOptions,
} from './rooms/roomManager.js';
export {
  createHttpAndWsServer,
  type HttpWsServerDeps,
  type WsConnectionStats,
} from './net/wsHandler.js';
export {
  createMonkeysLawServer,
  createMonkeysLawServer as createVibeArenaServer,
  type CreateMonkeysLawServerOptions,
  type CreateVibeArenaServerOptions,
  type MonkeysLawServerInstance,
  type VibeArenaServerInstance,
} from './app/serverFactory.js';

// ---------------------------------------------------------------------------
// Standalone CLI Entrypoint (`pnpm --filter @monkeys-law/server start` / `dev`)
// ---------------------------------------------------------------------------

if (isDirectCliExecution(import.meta.url)) {
  startCliServer(import.meta.url);
}
