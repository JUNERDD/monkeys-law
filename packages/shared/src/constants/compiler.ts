// ---------------------------------------------------------------------------
// Compiler, Dry-Run, Quotas, Security & Deck Caps
// ---------------------------------------------------------------------------

export const COMPILE_ATTEMPT1_TIMEOUT_MS = 4500;
export const COMPILE_ATTEMPT2_TIMEOUT_MS = 3000;
export const COMPILE_TOTAL_BUDGET_MS = 8000;
export const COMPILE_MAX_OUTPUT_TOKENS = 900;
export const COMPILE_GEMINI_MAX_OUTPUT_TOKENS = 8192;
export const COMPILE_HTTP_MAX_RESPONSE_BYTES = 128 * 1024;

export const LLM_CONFIG_MAX_BODY_BYTES = 4 * 1024;
export const API_KEY_MIN_LEN = 1;
export const API_KEY_MAX_LEN = 512;

export const MOD_TITLE_MIN_LEN = 2;
export const MOD_TITLE_MAX_LEN = 28;
export const MOD_NOTE_MIN_LEN = 10;
export const MOD_NOTE_MAX_LEN = 140;
export const MOD_CODE_MIN_LEN = 20;
export const MOD_CODE_MAX_LEN = 6000;
export const MOD_CODE_MAX_LINES = 120;

export const DRY_RUN_TICKS = 20;
export const DRY_RUN_MIN_SURVIVAL_RATIO = 0.75;
export const DRY_RUN_MIN_RADIUS_RATIO = 0.75;
export const DRY_RUN_MAX_REJECTED_CMD_RATIO = 0.5;
export const FALLBACK_DECK_SIZE = 10;

export const DEFAULT_PLATFORM_DAILY_COMPILES_PER_IP = 24;
export const DEFAULT_PLATFORM_DAILY_COMPILE_CAP = 500;
export const PLATFORM_MATCH_COMPILE_CAP = 12;
export const PLATFORM_ROOM_HOURLY_COMPILE_CAP = 40;
export const DEFAULT_BYOK_MATCH_COMPILE_CAP = 12;
export const MAX_BYOK_MATCH_COMPILE_CAP = 20;
export const BYOK_ROOM_HOURLY_COMPILE_CAP = 60;

export const MAX_ACTIVE_ROOMS_PER_PROCESS = 10;
export const DECK_STORE_MAX_ENTRIES = 5000;
export const DECK_SCHEMA_VERSION = 1;

export const LLM_ALLOWED_HOSTS = [
  'api.openai.com',
  'generativelanguage.googleapis.com',
  'api.deepseek.com',
  'api.groq.com',
  'openrouter.ai',
  'api.siliconflow.cn',
] as const;

export const LLM_MODEL_REGEX = /^[a-zA-Z0-9._-]{1,64}$/;
