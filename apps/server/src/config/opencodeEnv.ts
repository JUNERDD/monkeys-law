import {
  OPENCODE_GO_OPENAI_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
  getProviderPreset,
  isOpenCodeBaseUrl,
  resolveProviderDefaultModel,
  type LlmProvider,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Server-Owned OpenCode Environment Resolution (LLM_PROVIDER / LLM_BASE_URL / OPENCODE_API_KEY)
// ---------------------------------------------------------------------------

/** `LLM_PROVIDER` aliases that select an OpenCode service and their default endpoint URLs. */
export const OPENCODE_PROVIDER_ENV_DEFAULT_BASE_URLS: ReadonlyMap<string, string> = new Map([
  ['opencode', OPENCODE_ZEN_OPENAI_BASE_URL],
  ['opencode-go', OPENCODE_GO_OPENAI_BASE_URL],
]);

export interface OpenCodeEnvInput {
  /** Raw `LLM_PROVIDER` value. */
  readonly rawProvider: string | undefined;
  /** Trimmed `LLM_BASE_URL`, or undefined when unset. */
  readonly baseUrl: string | undefined;
  readonly hasLlmApiKey: boolean;
  readonly hasOpenCodeApiKey: boolean;
}

export type OpenCodeEnvResolution =
  | {
      readonly kind: 'selected';
      readonly provider: Exclude<LlmProvider, 'gemini'>;
      readonly baseUrl: string;
      /** Catalog default for the selected OpenCode plan, used when `LLM_MODEL` is unset. */
      readonly defaultModel: string;
    }
  | {
      readonly kind: 'misconfigured';
      readonly providerAlias: string;
      readonly baseUrl: string;
    }
  | {
      readonly kind: 'none';
    };

function inferProtocol(baseUrl: string): Exclude<LlmProvider, 'gemini'> {
  if (resolveProviderDefaultModel({ provider: 'anthropic', baseUrl }) !== undefined) {
    return 'anthropic';
  }
  if (resolveProviderDefaultModel({ provider: 'openai_compat', baseUrl }) !== undefined) {
    return 'openai_compat';
  }
  return /\/anthropic(?:\/|$)/i.test(baseUrl) ? 'anthropic' : 'openai_compat';
}

function defaultModelFor(provider: Exclude<LlmProvider, 'gemini'>, baseUrl: string): string {
  const catalogDefault = resolveProviderDefaultModel({ provider, baseUrl });
  if (catalogDefault !== undefined) {
    return catalogDefault;
  }
  const fallbackPreset = getProviderPreset(
    provider === 'anthropic' ? 'opencode-anthropic' : 'opencode',
  );
  return fallbackPreset?.defaultModel ?? 'deepseek-v4.1-flash';
}

/**
 * Resolves whether server env configuration targets OpenCode (`selected`), explicitly requested an
 * OpenCode provider alias with a foreign `LLM_BASE_URL` (`misconfigured`), or falls back to
 * standard `LLM_*` resolution (`none`).
 *
 * Uses a `Map` so prototype property names (`constructor`, `__proto__`, `toString`) can never
 * alias OpenCode or crash startup.
 */
export function resolveOpenCodeEnvSelection(input: OpenCodeEnvInput): OpenCodeEnvResolution {
  const trimmedProvider = input.rawProvider?.trim() ?? '';
  const provider = trimmedProvider.toLowerCase();
  const aliasBaseUrl = OPENCODE_PROVIDER_ENV_DEFAULT_BASE_URLS.get(provider);

  if (input.baseUrl !== undefined && !isOpenCodeBaseUrl(input.baseUrl)) {
    if (aliasBaseUrl !== undefined) {
      return {
        kind: 'misconfigured',
        providerAlias: trimmedProvider,
        baseUrl: input.baseUrl,
      };
    }
    return { kind: 'none' };
  }

  let baseUrl: string;
  if (aliasBaseUrl !== undefined) {
    baseUrl = input.baseUrl ?? aliasBaseUrl;
  } else if (provider === 'openai_compat' || provider === 'anthropic') {
    if (input.baseUrl === undefined) {
      return { kind: 'none' };
    }
    baseUrl = input.baseUrl;
  } else if (provider === '') {
    if (input.baseUrl === undefined && (input.hasLlmApiKey || !input.hasOpenCodeApiKey)) {
      return { kind: 'none' };
    }
    baseUrl = input.baseUrl ?? OPENCODE_ZEN_OPENAI_BASE_URL;
  } else {
    return { kind: 'none' };
  }

  const protocol =
    provider === 'openai_compat' || provider === 'anthropic' ? provider : inferProtocol(baseUrl);
  return {
    kind: 'selected',
    provider: protocol,
    baseUrl,
    defaultModel: defaultModelFor(protocol, baseUrl),
  };
}
