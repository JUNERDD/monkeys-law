import {
  OPENCODE_GO_ANTHROPIC_BASE_URL,
  OPENCODE_GO_OPENAI_BASE_URL,
  OPENCODE_ZEN_ANTHROPIC_BASE_URL,
  OPENCODE_ZEN_OPENAI_BASE_URL,
} from './opencode.js';
import { curatedModelList, type ProviderServiceCatalogEntry } from './types.js';

// ---------------------------------------------------------------------------
// OpenCode Gateway Providers (OpenCode Zen, OpenCode Go)
// ---------------------------------------------------------------------------
// Model ids come from pi-ai `providers/data/opencode.json` and `opencode-go.json`. Each OpenCode
// service serves several wire protocols, so every protocol is its own plan. Models that OpenCode
// only serves over the OpenAI Responses or Google Generative AI APIs (GPT, Gemini) are omitted:
// the openai_compat adapter speaks Chat Completions and the gemini adapter is pinned to Google.

const ZEN_OPENAI_MODELS = curatedModelList([
  'deepseek-v4.1-flash',
  'kimi-k3',
  'glm-5.3',
  'deepseek-v4-pro',
  'minimax-m3',
  'qwen3.8-max',
  'big-pickle',
]);
const ZEN_ANTHROPIC_MODELS = curatedModelList([
  'claude-haiku-5-5',
  'claude-sonnet-5-5',
  'claude-opus-5-5',
  'claude-haiku-4-5',
  'claude-sonnet-4-6',
  'qwen3.8-flash',
]);
const GO_OPENAI_MODELS = curatedModelList([
  'deepseek-v4.1-flash',
  'kimi-k3.1-pro',
  'glm-5.3',
  'deepseek-v4-pro',
  'mimo-v2.6-pro',
  'minimax-m3.1-flash',
  'step-5-preview',
]);
const GO_ANTHROPIC_MODELS = curatedModelList([
  'claude-haiku-5-5',
  'qwen4-max',
  'qwen3.8-max',
  'minimax-m3',
  'qwen3.8-flash',
]);

export const OPENCODE_PROVIDER_SERVICES: readonly ProviderServiceCatalogEntry[] = [
  // OpenCode Zen (pi-ai provider id `opencode`)
  {
    serviceId: 'opencode',
    category: 'api',
    name: { en: 'OpenCode Zen', 'zh-CN': 'OpenCode Zen' },
    description: {
      en: 'Curated Claude, Kimi, GLM, DeepSeek, and Qwen models on one OpenCode API key.',
      'zh-CN': '使用一个 OpenCode API Key 访问精选的 Claude、Kimi、GLM、DeepSeek 与 Qwen 模型。',
    },
    aliases: 'opencode zen opencode.ai gateway claude kimi glm deepseek qwen',
    plans: [
      {
        presetId: 'opencode',
        serviceId: 'opencode',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenCode Zen · OpenAI-compatible', 'zh-CN': 'OpenCode Zen · OpenAI 兼容' },
        planDescription: {
          en: 'OpenCode Zen Chat Completions endpoint for Kimi, GLM, DeepSeek, MiniMax, and Qwen.',
          'zh-CN':
            'OpenCode Zen Chat Completions 端点，提供 Kimi、GLM、DeepSeek、MiniMax 与 Qwen。',
        },
        defaultConnectionName: { en: 'OpenCode Zen', 'zh-CN': 'OpenCode Zen' },
        baseUrl: OPENCODE_ZEN_OPENAI_BASE_URL,
        baseUrlEditable: false,
        baseUrlPlaceholder: OPENCODE_ZEN_OPENAI_BASE_URL,
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'deepseek-v4.1-flash',
        curatedModels: ZEN_OPENAI_MODELS,
        supportsModelDiscovery: true,
      },
      {
        presetId: 'opencode-anthropic',
        serviceId: 'opencode',
        category: 'api',
        protocol: 'anthropic',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenCode Zen · Anthropic', 'zh-CN': 'OpenCode Zen · Anthropic 兼容' },
        planDescription: {
          en: 'OpenCode Zen Anthropic Messages endpoint for Claude and Qwen models.',
          'zh-CN': 'OpenCode Zen Anthropic Messages 端点，提供 Claude 与 Qwen 模型。',
        },
        defaultConnectionName: { en: 'OpenCode Zen (Claude)', 'zh-CN': 'OpenCode Zen（Claude）' },
        baseUrl: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
        baseUrlEditable: false,
        baseUrlPlaceholder: OPENCODE_ZEN_ANTHROPIC_BASE_URL,
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'claude-haiku-5-5',
        curatedModels: ZEN_ANTHROPIC_MODELS,
        supportsModelDiscovery: false,
      },
    ],
  },
  // OpenCode Go (pi-ai provider id `opencode-go`)
  {
    serviceId: 'opencode-go',
    category: 'api',
    name: { en: 'OpenCode Go', 'zh-CN': 'OpenCode Go' },
    description: {
      en: 'OpenCode Go subscription plan for open models, billed to your OpenCode API key.',
      'zh-CN': 'OpenCode Go 订阅套餐，使用 OpenCode API Key 访问开源模型。',
    },
    aliases: 'opencode go opencode-go opencode.ai subscription plan kimi glm deepseek qwen mimo',
    plans: [
      {
        presetId: 'opencode-go',
        serviceId: 'opencode-go',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenCode Go · OpenAI-compatible', 'zh-CN': 'OpenCode Go · OpenAI 兼容' },
        planDescription: {
          en: 'OpenCode Go Chat Completions endpoint for Kimi, GLM, DeepSeek, MiMo, and MiniMax.',
          'zh-CN': 'OpenCode Go Chat Completions 端点，提供 Kimi、GLM、DeepSeek、MiMo 与 MiniMax。',
        },
        defaultConnectionName: { en: 'OpenCode Go', 'zh-CN': 'OpenCode Go' },
        baseUrl: OPENCODE_GO_OPENAI_BASE_URL,
        baseUrlEditable: false,
        baseUrlPlaceholder: OPENCODE_GO_OPENAI_BASE_URL,
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'deepseek-v4.1-flash',
        curatedModels: GO_OPENAI_MODELS,
        supportsModelDiscovery: true,
      },
      {
        presetId: 'opencode-go-anthropic',
        serviceId: 'opencode-go',
        category: 'api',
        protocol: 'anthropic',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenCode Go · Anthropic', 'zh-CN': 'OpenCode Go · Anthropic 兼容' },
        planDescription: {
          en: 'OpenCode Go Anthropic Messages endpoint for Claude Haiku, Qwen, and MiniMax.',
          'zh-CN': 'OpenCode Go Anthropic Messages 端点，提供 Claude Haiku、Qwen 与 MiniMax。',
        },
        defaultConnectionName: {
          en: 'OpenCode Go (Anthropic)',
          'zh-CN': 'OpenCode Go（Anthropic）',
        },
        baseUrl: OPENCODE_GO_ANTHROPIC_BASE_URL,
        baseUrlEditable: false,
        baseUrlPlaceholder: OPENCODE_GO_ANTHROPIC_BASE_URL,
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'claude-haiku-5-5',
        curatedModels: GO_ANTHROPIC_MODELS,
        supportsModelDiscovery: false,
      },
    ],
  },
];
