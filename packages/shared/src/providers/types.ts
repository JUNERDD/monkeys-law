import { z } from 'zod';

// ---------------------------------------------------------------------------
// Core Provider Wire Protocols, Categories & Auth Modes (API-Key + Local Only)
// ---------------------------------------------------------------------------

export const LLM_PROVIDERS = ['gemini', 'openai_compat', 'anthropic'] as const;
export type LlmProvider = (typeof LLM_PROVIDERS)[number];
export const LlmProviderSchema = z.enum(LLM_PROVIDERS);

export const PROVIDER_CATEGORIES = ['api', 'local'] as const;
export type ProviderCategory = (typeof PROVIDER_CATEGORIES)[number];
export const ProviderCategorySchema = z.enum(PROVIDER_CATEGORIES);

export const PROVIDER_AUTH_TYPES = ['api_key', 'none'] as const;
export type ProviderAuthType = (typeof PROVIDER_AUTH_TYPES)[number];
export const ProviderAuthTypeSchema = z.enum(PROVIDER_AUTH_TYPES);

export const ANTHROPIC_OAUTH_TOKEN_PREFIX = 'sk-ant-oat';
export const ANTHROPIC_OAUTH_TOKEN_ERROR =
  'Claude subscription tokens are not supported. Enter an Anthropic API key.';

export function isAnthropicOAuthToken(apiKey: string): boolean {
  return apiKey.trim().startsWith(ANTHROPIC_OAUTH_TOKEN_PREFIX);
}

// ---------------------------------------------------------------------------
// Shared Provider Catalog Types & Curated Model Helper
// ---------------------------------------------------------------------------

export interface LocalizedText {
  readonly en: string;
  readonly 'zh-CN': string;
}

export interface CuratedModelOption {
  readonly id: string;
  readonly label: string;
}

export interface ProviderPreset {
  readonly presetId: string;
  readonly serviceId: string;
  readonly category: ProviderCategory;
  readonly protocol: LlmProvider;
  readonly authModes: readonly ProviderAuthType[];
  readonly defaultAuthType: ProviderAuthType;
  readonly planName: LocalizedText;
  readonly planDescription: LocalizedText;
  readonly defaultConnectionName: LocalizedText;
  readonly baseUrl: string;
  readonly baseUrlEditable: boolean;
  readonly baseUrlPlaceholder: string;
  readonly apiKeyPlaceholder: string;
  readonly defaultModel: string;
  readonly curatedModels: readonly CuratedModelOption[];
  readonly supportsModelDiscovery: boolean;
}

export interface ProviderServiceCatalogEntry {
  readonly serviceId: string;
  readonly category: ProviderCategory;
  readonly name: LocalizedText;
  readonly description: LocalizedText;
  readonly aliases: string;
  readonly plans: readonly ProviderPreset[];
}

export function curatedModelList(ids: readonly string[]): readonly CuratedModelOption[] {
  return ids.map((id) => ({ id, label: id }));
}
