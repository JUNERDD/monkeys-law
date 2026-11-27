import { extractValidBaseUrlHost } from './validation.js';

// ---------------------------------------------------------------------------
// OpenCode Zen & OpenCode Go Constants (mirrors @earendil-works/pi-ai providers)
// ---------------------------------------------------------------------------

/** Official OpenCode inference host; pi-ai's `utils/identity.js` keys OpenCode detection on it. */
export const OPENCODE_HOST = 'opencode.ai';

/** Environment variable pi-ai's `opencode` and `opencode-go` providers read the API key from. */
export const OPENCODE_API_KEY_ENV = 'OPENCODE_API_KEY';

/**
 * Per-conversation routing header. OpenCode rejects inference requests that omit it, so every
 * completion, verification, and model-discovery call to an OpenCode host must carry one.
 */
export const OPENCODE_SESSION_HEADER = 'x-opencode-session';

/** Client attribution header OpenCode reads to identify the calling product. */
export const OPENCODE_CLIENT_HEADER = 'x-opencode-client';

/** Attribution value sent in `x-opencode-client` for this product. */
export const OPENCODE_CLIENT_NAME = 'monkeys-law';

/** OpenCode Zen (pay-as-you-go) OpenAI-compatible Chat Completions base URL. */
export const OPENCODE_ZEN_OPENAI_BASE_URL = 'https://opencode.ai/inference/openai/v1';
/** OpenCode Zen Anthropic Messages base URL (`/v1/messages` is appended by the adapter). */
export const OPENCODE_ZEN_ANTHROPIC_BASE_URL = 'https://opencode.ai/inference/anthropic';
/** OpenCode Go (subscription) OpenAI-compatible Chat Completions base URL. */
export const OPENCODE_GO_OPENAI_BASE_URL = 'https://opencode.ai/inference/go/openai/v1';
/** OpenCode Go Anthropic Messages base URL (`/v1/messages` is appended by the adapter). */
export const OPENCODE_GO_ANTHROPIC_BASE_URL = 'https://opencode.ai/inference/go/anthropic';

/**
 * True only for the exact OpenCode host, matching pi-ai's `matchesHost(baseUrl, "opencode.ai")`.
 * Case and trailing dots are normalized; subdomains and lookalike hosts are not OpenCode.
 */
export function isOpenCodeHost(hostname: string): boolean {
  return hostname.toLowerCase().replace(/\.+$/, '') === OPENCODE_HOST;
}

/**
 * True when an HTTPS base URL targets OpenCode, including custom connections that point at it.
 * Backed by `extractValidBaseUrlHost` so invalid ports, queries, fragments, userinfo, `..`
 * traversal, and plain `http://` URLs are rejected consistently with `validation.ts`.
 */
export function isOpenCodeBaseUrl(raw: string | undefined): boolean {
  if (typeof raw !== 'string') {
    return false;
  }
  const parsed = extractValidBaseUrlHost(raw.trim());
  return parsed !== null && parsed.scheme === 'https' && isOpenCodeHost(parsed.host);
}
