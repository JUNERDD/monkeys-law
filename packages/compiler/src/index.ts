export {
  CompiledModMetaSchema,
  CompiledModSchema,
  DEFAULT_FALLBACK_NOTE,
  DEFAULT_FALLBACK_TITLE,
  countCodeLines,
  parseAndSanitizeCompiledMod,
  sanitizeCompiledModMeta,
  sanitizePlainText,
  sanitizeWishText,
  type CompiledMod,
  type CompiledModMeta,
  type ParseCompiledModResult,
  type RawCompiledModMetaInput,
  type SanitizeCompiledModMetaOptions,
} from './schema.js';

export { runStaticGate, type StaticGateResult } from './staticGate.js';

export {
  BOSS_MUTATOR_SYSTEM_PROMPT,
  MOD_API_PROMPT_REFERENCE,
  MONKEY_PAW_SYSTEM_PROMPT,
  buildBossMutatorUserPrompt,
  buildSelfHealPrompt,
  buildWishUserPrompt,
  type BossMutatorPromptInput,
  type BossMutatorTelemetry,
  type BuildBossMutatorPromptInput,
  type BuildSelfHealPromptInput,
  type BuildWishPromptInput,
} from './prompts.js';

export {
  ALLOWED_LOCAL_OLLAMA_URLS,
  ANTHROPIC_API_VERSION,
  AnthropicMessagesAdapter,
  COMPILED_MOD_JSON_SCHEMA,
  DEFAULT_ANTHROPIC_BASE_URL,
  DEFAULT_ANTHROPIC_MODEL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_COMPAT_BASE_URL,
  DEFAULT_OPENAI_COMPAT_MODEL,
  GEMINI_APEX_FORGE_MODEL,
  GEMINI_API_ORIGIN,
  GEMINI_API_REVISION,
  GEMINI_BANTER_MODEL,
  GEMINI_INTERACTIONS_BETA_PATH,
  GEMINI_INTERACTIONS_PATH,
  GeminiFlashAdapter,
  GeminiInteractionsAdapter,
  OpenAICompatibleAdapter,
  ProviderRequestError,
  createLlmProviderAdapter,
  createSsrfSafeLookup,
  executeHardenedHttpRequest,
  extractInteractionsOutputText,
  getGeminiInteractionFailureStatus,
  getGeminiThinkingLevel,
  isDeprecatedGeminiModel,
  isGemini4Model,
  isGlobalUnicastIp,
  readBoundedResponseBody,
  redactSecrets,
  resolveGeminiTaskModel,
  validateModelName,
  validateProviderUrl,
  type AnthropicMessagesAdapterConfig,
  type DnsLookupCallback,
  type DnsLookupFn,
  type GeminiApiVersion,
  type GeminiFlashAdapterConfig,
  type HardenedHttpRequestParams,
  type LlmCompileRequest,
  type LlmProviderAdapter,
  type LlmProviderResponse,
  type LlmTaskTier,
  type OpenAICompatibleAdapterConfig,
  type ProviderAdapterConfig,
  type ProviderErrorKind,
  type ProviderRequestErrorOptions,
  type ProviderSecurityConfig,
  type TransportFetchFn,
  type ValidatedProviderEndpoint,
} from './providers.js';

export {
  DISCOVER_MODELS_MAX_COUNT,
  DISCOVER_MODELS_MAX_RESPONSE_BYTES,
  DISCOVER_MODELS_TIMEOUT_MS,
  VERIFY_PROVIDER_TIMEOUT_MS,
  discoverProviderModels,
  verifyProviderConnection,
  type DiscoverProviderModelsParams,
  type DiscoverProviderModelsResult,
  type VerifyProviderConnectionParams,
  type VerifyProviderConnectionResult,
} from './providerOps.js';

export {
  runDryRunVerifier,
  verifyCompiledModCandidate,
  type CandidateVerificationResult,
  type DryRunMetrics,
  type DryRunResult,
  type DryRunVerifyOptions,
  type VerificationFailureStage,
} from './dryRunVerifier.js';

export { FALLBACK_DECK, selectFallbackCard, type FallbackCard } from './fallbackDeck.js';

export {
  BOSS_FALLBACK_MUTATORS,
  inferBossCounterStyle,
  selectBossFallbackMutator,
  type BossFallbackMutator,
  type BossMutatorCounterStyle,
  type BossMutatorFlavor,
} from './bossFallbackDeck.js';

export {
  BOSS_BANTER_DEFAULT_TIMEOUT_MS,
  BOSS_BANTER_JSON_SCHEMA,
  BOSS_BANTER_MAX_OUTPUT_TOKENS,
  BOSS_BANTER_TEMPLATES,
  BOSS_BANTER_TEXT_MAX_LEN,
  BOSS_BANTER_TONES,
  generateBossBanter,
  getFallbackBossBanter,
  type BossBanterInput,
  type BossBanterOutput,
  type BossBanterTemplate,
  type BossBanterTone,
  type BossBanterTrigger,
} from './bossBanterDirector.js';

export {
  CROSSROADS_BARGAIN_DEFAULT_TIMEOUT_MS,
  CROSSROADS_BARGAIN_JSON_SCHEMA,
  CROSSROADS_BARGAIN_MAX_OUTPUT_TOKENS,
  CROSSROADS_BARGAIN_SYSTEM_PROMPT,
  generateCrossroadsBargain,
  getFallbackCrossroadsBargain,
  getVisibleCrossroadsChoices,
  isCrossroadsChoiceAvailable,
  type CrossroadsBargainInput,
  type CrossroadsBargainOutput,
  type CrossroadsDirectorOptions,
} from './crossroadsDirector.js';

export {
  FALLBACK_ORACLE_PROPHECIES,
  ORACLE_PROPHECY_DEFAULT_TIMEOUT_MS,
  ORACLE_PROPHECY_JSON_SCHEMA,
  ORACLE_PROPHECY_MAX_OUTPUT_TOKENS,
  generateOracleProphecy,
  getFallbackOracleProphecy,
  type OracleProphecyInput,
  type OracleProphecyOutput,
  type OracleProphecyTemplate,
} from './oracleDirector.js';

export {
  ALLOWED_PORTRAIT_ID_SET,
  STORY_BRIEFING_DEFAULT_TIMEOUT_MS,
  STORY_BRIEFING_JSON_SCHEMA,
  STORY_BRIEFING_MAX_OUTPUT_TOKENS,
  STORY_BRIEFING_SYSTEM_PROMPT,
  generateStoryBriefing,
  getFallbackStoryBriefing,
  getStoryBriefingSystemPrompt,
  type StoryBriefingInput,
  type StoryBriefingOutput,
  type StoryDirectorOptions,
} from './storyDirector.js';

export { CHAOS_BOT_WISHES, CHAOS_BOT_WISHES_ZH, pickChaosBotWish } from './chaosBotWishes.js';

export {
  compileBossMutator,
  compileWish,
  isWishEpochCurrent,
  type BeforeAttemptResult,
  type CompileBossMutatorInput,
  type CompileBossMutatorResult,
  type CompilePipelineCommonInput,
  type CompilePipelineInput,
  type CompilePipelineResult,
  type CompileStatus,
  type VerifyCandidateFn,
} from './compilePipeline.js';
