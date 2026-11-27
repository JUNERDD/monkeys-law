export {
  RoomLlmKeyVault,
  type ByokCredentialsSnapshot,
  type SafeByokMetadata,
} from './quota/roomLlmKeyVault.js';
export { type DailyReservationResult } from './quota/dailyQuotaStore.js';
export {
  DEFAULT_BYOK_NARRATIVE_HOURLY_CAP,
  DEFAULT_BYOK_NARRATIVE_MATCH_CAP,
  DEFAULT_PLATFORM_NARRATIVE_HOURLY_CAP,
  DEFAULT_PLATFORM_NARRATIVE_MATCH_CAP,
  type ActivePlatformProvider,
  type CompileAttemptAuthorizer,
  type LiveRoomQuotaContext,
  type QuotaBudgetCategory,
  type RoomQuotaContext,
} from './quota/compileAuthorizer.js';
export { LlmQuotaManager, type LlmQuotaManagerOptions } from './quota/llmQuotaManager.js';
