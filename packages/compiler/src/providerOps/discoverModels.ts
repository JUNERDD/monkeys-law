import {
  getProviderPreset,
  isValidModelId,
  type DiscoveredModel,
  type LlmProvider,
} from '@monkeys-law/shared';
import {
  ANTHROPIC_API_VERSION,
  GEMINI_API_ORIGIN,
  executeHardenedHttpRequest,
  isDeprecatedGeminiModel,
  openCodeRequestHeaders,
  validateProviderUrl,
} from '../providers.js';
import {
  DISCOVER_MODELS_MAX_COUNT,
  DISCOVER_MODELS_MAX_RESPONSE_BYTES,
  DISCOVER_MODELS_TIMEOUT_MS,
  mapProviderOpError,
  validateProviderOpApiKey,
  type DiscoverProviderModelsParams,
  type DiscoverProviderModelsResult,
} from './common.js';

function sanitizeLabel(raw: unknown): string | undefined {
  if (typeof raw !== 'string') {
    return undefined;
  }
  const trimmed = raw.trim().replace(/[\r\n\t]+/g, ' ');
  if (trimmed.length === 0) {
    return undefined;
  }
  return trimmed.slice(0, 128);
}

function deriveModelsDiscoveryUrl(provider: LlmProvider, validatedEndpointUrl: string): string {
  if (provider === 'gemini') {
    return `${GEMINI_API_ORIGIN}/v1beta/models`;
  }
  if (provider === 'anthropic') {
    if (validatedEndpointUrl.endsWith('/v1/messages')) {
      return `${validatedEndpointUrl.slice(0, -'/v1/messages'.length)}/v1/models`;
    }
    return `${validatedEndpointUrl.replace(/\/+$/, '')}/v1/models`;
  }
  if (validatedEndpointUrl.endsWith('/chat/completions')) {
    return `${validatedEndpointUrl.slice(0, -'/chat/completions'.length)}/models`;
  }
  return `${validatedEndpointUrl.replace(/\/+$/, '')}/models`;
}

function parseDiscoveredModels(
  provider: LlmProvider,
  bodyText: string,
): readonly DiscoveredModel[] | null {
  let payload: unknown;
  try {
    payload = JSON.parse(bodyText);
  } catch {
    return null;
  }

  const seen = new Set<string>();
  const out: DiscoveredModel[] = [];

  const pushIfValid = (rawId: unknown, rawLabel?: unknown): void => {
    if (out.length >= DISCOVER_MODELS_MAX_COUNT || typeof rawId !== 'string') {
      return;
    }
    const id = rawId.trim();
    if (id.length === 0 || seen.has(id) || !isValidModelId(id, provider)) {
      return;
    }
    seen.add(id);
    const label = sanitizeLabel(rawLabel);
    out.push(label !== undefined && label !== id ? { id, label } : { id });
  };

  if (provider === 'gemini') {
    const models = (payload as { models?: unknown })?.models;
    if (!Array.isArray(models)) {
      return null;
    }

    const liveEntries: Array<{ readonly id: string; readonly label?: string }> = [];
    const liveLabelById = new Map<string, string>();
    for (const item of models) {
      const entry = item as {
        name?: unknown;
        displayName?: unknown;
        supportedGenerationMethods?: unknown;
      };
      const methods = entry?.supportedGenerationMethods;
      const supportsTextGen =
        Array.isArray(methods) &&
        (methods.includes('generateContent') ||
          methods.includes('createInteraction') ||
          methods.includes('interactions'));
      if (!supportsTextGen || typeof entry.name !== 'string') {
        continue;
      }
      const stripped = entry.name.startsWith('models/')
        ? entry.name.slice('models/'.length)
        : entry.name;
      const id = stripped.trim();
      if (id.length === 0 || !isValidModelId(id, 'gemini') || isDeprecatedGeminiModel(id)) {
        continue;
      }
      const label = sanitizeLabel(entry.displayName);
      if (label !== undefined && !liveLabelById.has(id)) {
        liveLabelById.set(id, label);
      }
      liveEntries.push(label !== undefined ? { id, label } : { id });
    }

    // Always include curated Gemini 4 & Flash-Lite Interactions models first, deduplicated with live results
    const curatedGemini = getProviderPreset('google-gemini')?.curatedModels ?? [
      { id: 'gemini-4-hydrogen', label: 'gemini-4-hydrogen' },
      { id: 'gemini-4-neon', label: 'gemini-4-neon' },
      { id: 'gemini-3.5-flash-lite', label: 'gemini-3.5-flash-lite' },
      { id: 'gemini-3.1-flash-lite', label: 'gemini-3.1-flash-lite' },
      { id: 'gemini-4-argon', label: 'gemini-4-argon' },
      { id: 'gemini-4-carbon', label: 'gemini-4-carbon' },
    ];
    for (const curated of curatedGemini) {
      const liveLabel = liveLabelById.get(curated.id);
      pushIfValid(curated.id, liveLabel ?? curated.label);
    }
    for (const entry of liveEntries) {
      pushIfValid(entry.id, entry.label);
    }

    return out;
  }

  if (provider === 'anthropic') {
    const data = (payload as { data?: unknown })?.data;
    if (!Array.isArray(data)) {
      return null;
    }
    for (const item of data) {
      const entry = item as { id?: unknown; display_name?: unknown };
      pushIfValid(entry?.id, entry?.display_name);
    }
    return out;
  }

  // openai_compat: supports `{ data: [{ id, name? }] }` and `{ models: [{ id | name, label? }] }`
  const obj = payload as { data?: unknown; models?: unknown };
  if (Array.isArray(obj?.data)) {
    for (const item of obj.data) {
      const entry = item as { id?: unknown; name?: unknown };
      pushIfValid(entry?.id, entry?.name);
    }
    return out;
  }
  if (Array.isArray(obj?.models)) {
    for (const item of obj.models) {
      if (typeof item === 'string') {
        pushIfValid(item);
      } else {
        const entry = item as { id?: unknown; name?: unknown; label?: unknown };
        pushIfValid(entry?.id ?? entry?.name, entry?.label ?? entry?.name);
      }
    }
    return out;
  }

  return null;
}

/**
 * Discovers available model IDs via a read-only GET request over hardened SSRF-safe HTTP.
 * Enforces a 2 MiB streaming byte cap, filters every ID through `isValidModelId`, deduplicates,
 * and caps results at 200 entries. Never leaks API keys or raw upstream error bodies.
 */
export async function discoverProviderModels(
  params: DiscoverProviderModelsParams,
): Promise<DiscoverProviderModelsResult> {
  const secrets = params.apiKey.length > 0 ? [params.apiKey] : [];

  try {
    const security = params.security ?? {};
    const endpoint = validateProviderUrl(params.provider, params.baseUrl, security);

    const keyError = validateProviderOpApiKey(params.provider, params.apiKey, endpoint);
    if (keyError) {
      return {
        ok: false,
        models: [],
        ...keyError,
      };
    }

    const discoveryUrl = deriveModelsDiscoveryUrl(params.provider, endpoint.endpointUrl);
    let headers: Record<string, string>;
    if (params.provider === 'gemini') {
      headers = {
        accept: 'application/json',
        'x-goog-api-key': params.apiKey,
      };
    } else if (params.provider === 'anthropic') {
      headers = {
        accept: 'application/json',
        'x-api-key': params.apiKey,
        'anthropic-version': ANTHROPIC_API_VERSION,
      };
    } else {
      headers = {
        accept: 'application/json',
        ...(params.apiKey.length > 0 ? { authorization: `Bearer ${params.apiKey}` } : {}),
      };
    }

    const bodyText = await executeHardenedHttpRequest({
      provider: params.provider,
      url: discoveryUrl,
      isLocalEndpoint: endpoint.isLocalEndpoint,
      method: 'GET',
      headers: { ...openCodeRequestHeaders(endpoint), ...headers },
      timeoutMs: params.timeoutMs ?? DISCOVER_MODELS_TIMEOUT_MS,
      maxResponseBytes: security.maxResponseBytes ?? DISCOVER_MODELS_MAX_RESPONSE_BYTES,
      signal: params.signal,
      security,
      secrets,
      fetchImpl: params.fetchImpl,
    });

    const parsedModels = parseDiscoveredModels(params.provider, bodyText);
    if (parsedModels === null) {
      return {
        ok: false,
        models: [],
        errorCode: 'INVALID_RESPONSE_JSON',
        message: 'Provider returned an unrecognized model list response',
        httpStatus: 200,
      };
    }

    return {
      ok: true,
      models: parsedModels,
      httpStatus: 200,
    };
  } catch (err: unknown) {
    const mapped = mapProviderOpError(err, secrets);
    return {
      ok: false,
      models: [],
      ...mapped,
    };
  }
}
