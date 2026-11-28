import { curatedModelList, type ProviderServiceCatalogEntry } from './types.js';

// ---------------------------------------------------------------------------
// Global Core API Providers (Services 1-6: OpenAI, Anthropic, Google, DeepSeek, Groq, OpenRouter)
// ---------------------------------------------------------------------------

export const GLOBAL_CORE_PROVIDER_SERVICES: readonly ProviderServiceCatalogEntry[] = [
  // 1. OpenAI
  {
    serviceId: 'openai',
    category: 'api',
    name: { en: 'OpenAI', 'zh-CN': 'OpenAI' },
    description: {
      en: 'GPT-4.1, GPT-4o, and GPT-5 models via OpenAI API key.',
      'zh-CN': '通过 OpenAI API Key 使用 GPT-4.1、GPT-4o 与 GPT-5 系列模型。',
    },
    aliases: 'openai gpt gpt-4 gpt-4.1 gpt-4o gpt-5 chatgpt api',
    plans: [
      {
        presetId: 'openai-api',
        serviceId: 'openai',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenAI · API', 'zh-CN': 'OpenAI · API' },
        planDescription: {
          en: 'Standard pay-as-you-go OpenAI API endpoint.',
          'zh-CN': '标准按量计费的 OpenAI 官方 API 端点。',
        },
        defaultConnectionName: { en: 'OpenAI', 'zh-CN': 'OpenAI' },
        baseUrl: 'https://api.openai.com/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.openai.com/v1',
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'gpt-4.1-mini',
        curatedModels: curatedModelList([
          'gpt-4.1-mini',
          'gpt-4.1',
          'gpt-4.1-nano',
          'gpt-4o-mini',
          'gpt-4o',
          'gpt-5-mini',
          'gpt-5',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 2. Anthropic
  {
    serviceId: 'anthropic',
    category: 'api',
    name: { en: 'Anthropic', 'zh-CN': 'Anthropic' },
    description: {
      en: 'Claude Haiku, Sonnet, and Opus models via Anthropic API key.',
      'zh-CN': '通过 Anthropic API Key 使用 Claude Haiku、Sonnet 与 Opus 模型。',
    },
    aliases: 'anthropic claude haiku sonnet opus messages api',
    plans: [
      {
        presetId: 'anthropic-api',
        serviceId: 'anthropic',
        category: 'api',
        protocol: 'anthropic',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Anthropic · API', 'zh-CN': 'Anthropic · API' },
        planDescription: {
          en: 'Official Anthropic Messages API (API keys only).',
          'zh-CN': 'Anthropic 官方 Messages API（仅支持 API Key）。',
        },
        defaultConnectionName: { en: 'Anthropic Claude', 'zh-CN': 'Anthropic Claude' },
        baseUrl: 'https://api.anthropic.com',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.anthropic.com',
        apiKeyPlaceholder: 'sk-ant-api03-...',
        defaultModel: 'claude-haiku-4-5',
        curatedModels: curatedModelList([
          'claude-haiku-4-5',
          'claude-sonnet-4-5',
          'claude-opus-4-1',
          'claude-3-7-sonnet-latest',
          'claude-3-5-haiku-latest',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 3. Google Gemini
  {
    serviceId: 'google',
    category: 'api',
    name: { en: 'Google Gemini', 'zh-CN': 'Google Gemini' },
    description: {
      en: 'Gemini 4 and Flash-Lite models via Google AI Studio API key (Interactions API).',
      'zh-CN':
        '通过 Google AI Studio API Key 使用 Gemini 4 与 Flash-Lite 模型（Interactions API）。',
    },
    aliases:
      'google gemini aistudio gemini-4 hydrogen neon argon carbon flash-lite interactions generativelanguage',
    plans: [
      {
        presetId: 'google-gemini',
        serviceId: 'google',
        category: 'api',
        protocol: 'gemini',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Google · Gemini API', 'zh-CN': 'Google · Gemini API' },
        planDescription: {
          en: 'Official Gemini Interactions API with fixed Google origin.',
          'zh-CN': 'Google 官方 Gemini Interactions API（固定官方域名，通过请求头鉴权）。',
        },
        defaultConnectionName: { en: 'Google Gemini', 'zh-CN': 'Google Gemini' },
        baseUrl: '',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://generativelanguage.googleapis.com',
        apiKeyPlaceholder: 'AIza...',
        defaultModel: 'gemini-4-hydrogen',
        curatedModels: curatedModelList([
          'gemini-4-hydrogen',
          'gemini-4-neon',
          'gemini-3.5-flash-lite',
          'gemini-3.1-flash-lite',
          'gemini-4-argon',
          'gemini-4-carbon',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 4. DeepSeek
  {
    serviceId: 'deepseek',
    category: 'api',
    name: { en: 'DeepSeek', 'zh-CN': 'DeepSeek 深度求索' },
    description: {
      en: 'DeepSeek Chat and Reasoner models via official API.',
      'zh-CN': '通过 DeepSeek 官方 API 使用 Chat 与 Reasoner 模型。',
    },
    aliases: 'deepseek 深度求索 deepseek-chat deepseek-reasoner',
    plans: [
      {
        presetId: 'deepseek-api',
        serviceId: 'deepseek',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'DeepSeek · API', 'zh-CN': 'DeepSeek · 官方 API' },
        planDescription: {
          en: 'Official DeepSeek OpenAI-compatible endpoint.',
          'zh-CN': 'DeepSeek 官方 OpenAI 兼容接口。',
        },
        defaultConnectionName: { en: 'DeepSeek', 'zh-CN': 'DeepSeek' },
        baseUrl: 'https://api.deepseek.com/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.deepseek.com/v1',
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'deepseek-chat',
        curatedModels: curatedModelList(['deepseek-chat', 'deepseek-reasoner']),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 5. Groq
  {
    serviceId: 'groq',
    category: 'api',
    name: { en: 'Groq', 'zh-CN': 'Groq' },
    description: {
      en: 'Ultra-low-latency Llama and GPT-OSS inference on Groq LPU.',
      'zh-CN': '基于 Groq LPU 的超低延迟 Llama 与开源模型推理服务。',
    },
    aliases: 'groq lpu llama fast inference',
    plans: [
      {
        presetId: 'groq-api',
        serviceId: 'groq',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Groq · API', 'zh-CN': 'Groq · API' },
        planDescription: {
          en: 'Official Groq OpenAI-compatible inference API.',
          'zh-CN': 'Groq 官方 OpenAI 兼容推理接口。',
        },
        defaultConnectionName: { en: 'Groq', 'zh-CN': 'Groq' },
        baseUrl: 'https://api.groq.com/openai/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.groq.com/openai/v1',
        apiKeyPlaceholder: 'gsk_...',
        defaultModel: 'llama-3.3-70b-versatile',
        curatedModels: curatedModelList([
          'llama-3.3-70b-versatile',
          'llama-3.1-8b-instant',
          'openai/gpt-oss-120b',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 6. OpenRouter
  {
    serviceId: 'openrouter',
    category: 'api',
    name: { en: 'OpenRouter', 'zh-CN': 'OpenRouter' },
    description: {
      en: 'Unified API gateway for OpenAI, Claude, Gemini, and DeepSeek models.',
      'zh-CN': '聚合 OpenAI、Claude、Gemini、DeepSeek 等模型的统一 API 网关。',
    },
    aliases: 'openrouter router gateway aggregator multi-model',
    plans: [
      {
        presetId: 'openrouter-api',
        serviceId: 'openrouter',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'OpenRouter · API', 'zh-CN': 'OpenRouter · API' },
        planDescription: {
          en: 'Route across hundreds of models using a single OpenRouter API key.',
          'zh-CN': '使用单个 OpenRouter API Key 访问数百家模型。',
        },
        defaultConnectionName: { en: 'OpenRouter', 'zh-CN': 'OpenRouter' },
        baseUrl: 'https://openrouter.ai/api/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://openrouter.ai/api/v1',
        apiKeyPlaceholder: 'sk-or-v1-...',
        defaultModel: 'openai/gpt-4.1-mini',
        curatedModels: curatedModelList([
          'openai/gpt-4.1-mini',
          'anthropic/claude-haiku-4-5',
          'google/gemini-4-hydrogen',
          'deepseek/deepseek-chat-v3-0324',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
];
