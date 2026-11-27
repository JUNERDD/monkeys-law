import { curatedModelList, type ProviderServiceCatalogEntry } from './types.js';

// ---------------------------------------------------------------------------
// Global Inference & Cloud API Providers (Services 7-14)
// ---------------------------------------------------------------------------

export const GLOBAL_INFERENCE_PROVIDER_SERVICES: readonly ProviderServiceCatalogEntry[] = [
  // 7. xAI
  {
    serviceId: 'xai',
    category: 'api',
    name: { en: 'xAI', 'zh-CN': 'xAI' },
    description: {
      en: 'Grok models via official xAI API.',
      'zh-CN': '通过 xAI 官方 API 使用 Grok 系列模型。',
    },
    aliases: 'xai grok x.ai',
    plans: [
      {
        presetId: 'xai-api',
        serviceId: 'xai',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'xAI · API', 'zh-CN': 'xAI · API' },
        planDescription: {
          en: 'Official xAI OpenAI-compatible endpoint for Grok.',
          'zh-CN': 'xAI 官方 Grok OpenAI 兼容接口。',
        },
        defaultConnectionName: { en: 'xAI Grok', 'zh-CN': 'xAI Grok' },
        baseUrl: 'https://api.x.ai/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.x.ai/v1',
        apiKeyPlaceholder: 'xai-...',
        defaultModel: 'grok-3-mini',
        curatedModels: curatedModelList(['grok-3-mini', 'grok-3', 'grok-4']),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 8. Mistral
  {
    serviceId: 'mistral',
    category: 'api',
    name: { en: 'Mistral', 'zh-CN': 'Mistral' },
    description: {
      en: 'Mistral Small, Medium, and Codestral models via Mistral API.',
      'zh-CN': '通过 Mistral 官方 API 使用 Mistral 与 Codestral 系列模型。',
    },
    aliases: 'mistral codestral devstral la plateforme',
    plans: [
      {
        presetId: 'mistral-api',
        serviceId: 'mistral',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Mistral · API', 'zh-CN': 'Mistral · API' },
        planDescription: {
          en: 'Official Mistral OpenAI-compatible chat completions endpoint.',
          'zh-CN': 'Mistral 官方 OpenAI 兼容对话接口。',
        },
        defaultConnectionName: { en: 'Mistral', 'zh-CN': 'Mistral' },
        baseUrl: 'https://api.mistral.ai/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.mistral.ai/v1',
        apiKeyPlaceholder: 'Enter Mistral API key',
        defaultModel: 'mistral-small-latest',
        curatedModels: curatedModelList([
          'mistral-small-latest',
          'mistral-medium-latest',
          'codestral-latest',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 9. SiliconFlow
  {
    serviceId: 'siliconflow',
    category: 'api',
    name: { en: 'SiliconFlow', 'zh-CN': '硅基流动 SiliconFlow' },
    description: {
      en: 'Fast hosted DeepSeek and Qwen models on SiliconFlow China.',
      'zh-CN': '硅基流动国内高速 DeepSeek 与通义千问托管推理服务。',
    },
    aliases: 'siliconflow 硅基流动 guiji deepseek qwen',
    plans: [
      {
        presetId: 'siliconflow-api',
        serviceId: 'siliconflow',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'SiliconFlow · API', 'zh-CN': '硅基流动 · API' },
        planDescription: {
          en: 'SiliconFlow OpenAI-compatible API endpoint.',
          'zh-CN': '硅基流动 OpenAI 兼容 API 接口。',
        },
        defaultConnectionName: { en: 'SiliconFlow', 'zh-CN': '硅基流动' },
        baseUrl: 'https://api.siliconflow.cn/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.siliconflow.cn/v1',
        apiKeyPlaceholder: 'sk-...',
        defaultModel: 'deepseek-ai/DeepSeek-V3',
        curatedModels: curatedModelList([
          'deepseek-ai/DeepSeek-V3',
          'Qwen/Qwen2.5-72B-Instruct',
          'Qwen/Qwen3-32B',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 10. Together
  {
    serviceId: 'together',
    category: 'api',
    name: { en: 'Together AI', 'zh-CN': 'Together AI' },
    description: {
      en: 'Hosted Llama, DeepSeek, and Qwen open-weight models.',
      'zh-CN': '高性能托管 Llama、DeepSeek 与 Qwen 开源权重模型。',
    },
    aliases: 'together together.ai open-weight llama deepseek qwen',
    plans: [
      {
        presetId: 'together-api',
        serviceId: 'together',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Together · API', 'zh-CN': 'Together · API' },
        planDescription: {
          en: 'Official Together AI OpenAI-compatible inference API.',
          'zh-CN': 'Together AI 官方 OpenAI 兼容推理接口。',
        },
        defaultConnectionName: { en: 'Together AI', 'zh-CN': 'Together AI' },
        baseUrl: 'https://api.together.ai/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.together.ai/v1',
        apiKeyPlaceholder: 'Enter Together API key',
        defaultModel: 'meta-llama/Llama-3.3-70B-Instruct-Turbo',
        curatedModels: curatedModelList([
          'meta-llama/Llama-3.3-70B-Instruct-Turbo',
          'deepseek-ai/DeepSeek-V3',
          'Qwen/Qwen2.5-72B-Instruct-Turbo',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 11. Cerebras
  {
    serviceId: 'cerebras',
    category: 'api',
    name: { en: 'Cerebras', 'zh-CN': 'Cerebras' },
    description: {
      en: 'Wafer-scale high-speed inference for Llama and Qwen models.',
      'zh-CN': '基于晶圆级加速器的超高速 Llama 与 Qwen 模型推理。',
    },
    aliases: 'cerebras fast llama qwen wafer',
    plans: [
      {
        presetId: 'cerebras-api',
        serviceId: 'cerebras',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Cerebras · API', 'zh-CN': 'Cerebras · API' },
        planDescription: {
          en: 'Official Cerebras OpenAI-compatible inference endpoint.',
          'zh-CN': 'Cerebras 官方 OpenAI 兼容推理接口。',
        },
        defaultConnectionName: { en: 'Cerebras', 'zh-CN': 'Cerebras' },
        baseUrl: 'https://api.cerebras.ai/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.cerebras.ai/v1',
        apiKeyPlaceholder: 'csk-...',
        defaultModel: 'llama-3.3-70b',
        curatedModels: curatedModelList(['llama-3.3-70b', 'qwen-3-32b', 'gpt-oss-120b']),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 12. Fireworks
  {
    serviceId: 'fireworks',
    category: 'api',
    name: { en: 'Fireworks AI', 'zh-CN': 'Fireworks AI' },
    description: {
      en: 'Low-latency serverless open-weight model inference on Fireworks.',
      'zh-CN': 'Fireworks 低延迟无服务器开源模型推理平台。',
    },
    aliases: 'fireworks fireworks.ai deepseek llama serverless',
    plans: [
      {
        presetId: 'fireworks-api',
        serviceId: 'fireworks',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Fireworks · API', 'zh-CN': 'Fireworks · API' },
        planDescription: {
          en: 'Official Fireworks AI OpenAI-compatible inference endpoint.',
          'zh-CN': 'Fireworks AI 官方 OpenAI 兼容推理接口。',
        },
        defaultConnectionName: { en: 'Fireworks AI', 'zh-CN': 'Fireworks AI' },
        baseUrl: 'https://api.fireworks.ai/inference/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://api.fireworks.ai/inference/v1',
        apiKeyPlaceholder: 'fw_...',
        defaultModel: 'accounts/fireworks/models/deepseek-v3',
        curatedModels: curatedModelList([
          'accounts/fireworks/models/deepseek-v3',
          'accounts/fireworks/models/llama-v3p3-70b-instruct',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 13. Hugging Face
  {
    serviceId: 'huggingface',
    category: 'api',
    name: { en: 'Hugging Face', 'zh-CN': 'Hugging Face' },
    description: {
      en: 'Inference Providers router via Hugging Face API token.',
      'zh-CN': '通过 Hugging Face API Token 使用 Inference Providers 路由。',
    },
    aliases: 'huggingface hf router inference providers',
    plans: [
      {
        presetId: 'huggingface-api',
        serviceId: 'huggingface',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Hugging Face · Router', 'zh-CN': 'Hugging Face · 路由 API' },
        planDescription: {
          en: 'OpenAI-compatible Hugging Face Inference Router.',
          'zh-CN': 'Hugging Face OpenAI 兼容推理路由接口。',
        },
        defaultConnectionName: { en: 'Hugging Face', 'zh-CN': 'Hugging Face' },
        baseUrl: 'https://router.huggingface.co/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://router.huggingface.co/v1',
        apiKeyPlaceholder: 'hf_...',
        defaultModel: 'deepseek-ai/DeepSeek-V3',
        curatedModels: curatedModelList(['deepseek-ai/DeepSeek-V3', 'Qwen/Qwen2.5-72B-Instruct']),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 14. NVIDIA NIM
  {
    serviceId: 'nvidia',
    category: 'api',
    name: { en: 'NVIDIA NIM', 'zh-CN': 'NVIDIA NIM' },
    description: {
      en: 'NVIDIA Build hosted NIM microservices for Llama and Gemma.',
      'zh-CN': 'NVIDIA Build 托管的 NIM 推理微服务（Llama、Gemma 等）。',
    },
    aliases: 'nvidia nim build integrate nvcf',
    plans: [
      {
        presetId: 'nvidia-api',
        serviceId: 'nvidia',
        category: 'api',
        protocol: 'openai_compat',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'NVIDIA · NIM API', 'zh-CN': 'NVIDIA · NIM API' },
        planDescription: {
          en: 'Official NVIDIA NIM OpenAI-compatible API endpoint.',
          'zh-CN': 'NVIDIA 官方 NIM OpenAI 兼容接口。',
        },
        defaultConnectionName: { en: 'NVIDIA NIM', 'zh-CN': 'NVIDIA NIM' },
        baseUrl: 'https://integrate.api.nvidia.com/v1',
        baseUrlEditable: false,
        baseUrlPlaceholder: 'https://integrate.api.nvidia.com/v1',
        apiKeyPlaceholder: 'nvapi-...',
        defaultModel: 'meta/llama-3.3-70b-instruct',
        curatedModels: curatedModelList(['meta/llama-3.3-70b-instruct', 'google/gemma-3-12b-it']),
        supportsModelDiscovery: true,
      },
    ],
  },
];
