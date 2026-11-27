import { GLOBAL_CORE_PROVIDER_SERVICES } from './catalogGlobalCore.js';
import { GLOBAL_INFERENCE_PROVIDER_SERVICES } from './catalogGlobalInference.js';
import { LOCAL_CUSTOM_PROVIDER_SERVICES } from './catalogLocalCustom.js';
import { OPENCODE_PROVIDER_SERVICES } from './catalogOpenCode.js';
import { REGIONAL_CN_PROVIDER_SERVICES } from './catalogRegionalCn.js';
import { REGIONAL_PLAN_PROVIDER_SERVICES } from './catalogRegionalPlans.js';
import type { LlmProvider, ProviderPreset, ProviderServiceCatalogEntry } from './types.js';
import { extractValidBaseUrlHost } from './validation.js';

// ---------------------------------------------------------------------------
// Unified Curated API-Key & Local Provider Catalog (29 Services)
// ---------------------------------------------------------------------------

export const PROVIDER_SERVICES: readonly ProviderServiceCatalogEntry[] = [
  ...GLOBAL_CORE_PROVIDER_SERVICES,
  ...GLOBAL_INFERENCE_PROVIDER_SERVICES,
  ...REGIONAL_CN_PROVIDER_SERVICES,
  ...REGIONAL_PLAN_PROVIDER_SERVICES,
  ...OPENCODE_PROVIDER_SERVICES,
  ...LOCAL_CUSTOM_PROVIDER_SERVICES,
];

export const PROVIDER_PRESETS: readonly ProviderPreset[] = PROVIDER_SERVICES.flatMap(
  (service) => service.plans,
);

const PRESET_BY_ID = new Map<string, ProviderPreset>(
  PROVIDER_PRESETS.map((preset) => [preset.presetId, preset]),
);

const SERVICE_BY_ID = new Map<string, ProviderServiceCatalogEntry>(
  PROVIDER_SERVICES.map((service) => [service.serviceId, service]),
);

function normalizeCatalogBaseUrl(raw: string, protocol: LlmProvider): string | null {
  const trimmed = raw.trim();
  const parsed = extractValidBaseUrlHost(trimmed);
  if (parsed === null) {
    return null;
  }
  const schemeEnd = trimmed.indexOf('://');
  const afterScheme = trimmed.slice(schemeEnd + 3);
  const pathStart = afterScheme.indexOf('/');
  const authority = pathStart === -1 ? afterScheme : afterScheme.slice(0, pathStart);
  const rawPath = pathStart === -1 ? '' : afterScheme.slice(pathStart);

  let port = '';
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    const rest = authority.slice(closeIdx + 1);
    if (rest.startsWith(':')) {
      port = rest.slice(1);
    }
  } else {
    const colonIdx = authority.indexOf(':');
    if (colonIdx !== -1) {
      port = authority.slice(colonIdx + 1);
    }
  }

  const isDefaultPort =
    (parsed.scheme === 'https' && port === '443') || (parsed.scheme === 'http' && port === '80');
  const portSuffix = port.length > 0 && !isDefaultPort ? `:${port}` : '';

  let path = rawPath.replace(/\/+$/, '');
  if (protocol === 'openai_compat' && path.endsWith('/chat/completions')) {
    path = path.slice(0, -'/chat/completions'.length);
  } else if (protocol === 'anthropic') {
    if (path.endsWith('/v1/messages')) {
      path = path.slice(0, -'/v1/messages'.length);
    } else if (path.endsWith('/v1')) {
      path = path.slice(0, -'/v1'.length);
    }
  }

  return `${parsed.scheme}://${parsed.host}${portSuffix}${path}`;
}

const DEFAULT_MODEL_BY_PROTOCOL_AND_URL = new Map<string, string>();
for (const preset of PROVIDER_PRESETS) {
  if (preset.baseUrl.length === 0 || preset.defaultModel.length === 0) {
    continue;
  }
  const normalized = normalizeCatalogBaseUrl(preset.baseUrl, preset.protocol);
  if (normalized === null) {
    continue;
  }
  const key = `${preset.protocol}|${normalized}`;
  if (!DEFAULT_MODEL_BY_PROTOCOL_AND_URL.has(key)) {
    DEFAULT_MODEL_BY_PROTOCOL_AND_URL.set(key, preset.defaultModel);
  }
}

export function getProviderPreset(presetId: string): ProviderPreset | undefined {
  return PRESET_BY_ID.get(presetId);
}

export function getProviderService(serviceId: string): ProviderServiceCatalogEntry | undefined {
  return SERVICE_BY_ID.get(serviceId);
}

export function findProviderPresetByService(serviceId: string): ProviderPreset | undefined {
  return SERVICE_BY_ID.get(serviceId)?.plans[0];
}

export interface ResolveProviderDefaultModelParams {
  readonly provider: LlmProvider;
  readonly presetId?: string | undefined;
  readonly baseUrl?: string | undefined;
}

/**
 * Resolves the catalog default model for a provider/preset/baseUrl selection:
 * 1. Returns `getProviderPreset(presetId)?.defaultModel` when `presetId` matches `provider`
 *    and defines a non-empty default model.
 * 2. Falls back to normalized host+path matching against `PROVIDER_SERVICES` plans for `provider`
 *    (covering OpenCode Zen/Go and endpoint-suffixed `/chat/completions` or `/v1/messages` URLs).
 */
export function resolveProviderDefaultModel(
  params: ResolveProviderDefaultModelParams,
): string | undefined {
  if (params.presetId !== undefined) {
    const preset = getProviderPreset(params.presetId.trim());
    if (preset && preset.protocol === params.provider && preset.defaultModel.length > 0) {
      return preset.defaultModel;
    }
  }
  if (params.baseUrl !== undefined && params.baseUrl.trim().length > 0) {
    const normalized = normalizeCatalogBaseUrl(params.baseUrl, params.provider);
    if (normalized !== null) {
      return DEFAULT_MODEL_BY_PROTOCOL_AND_URL.get(`${params.provider}|${normalized}`);
    }
  }
  return undefined;
}
