import { curatedModelList, type ProviderServiceCatalogEntry } from './types.js';

// ---------------------------------------------------------------------------
// Local Loopback & Custom Gateway Providers (Services 22-27)
// ---------------------------------------------------------------------------

export const LOCAL_CUSTOM_PROVIDER_SERVICES: readonly ProviderServiceCatalogEntry[] = [
  // 22. Ollama (Local)
  {
    serviceId: 'ollama',
    category: 'local',
    name: { en: 'Ollama', 'zh-CN': 'Ollama 本地模型' },
    description: {
      en: 'Local OpenAI-compatible server on localhost:11434 (keyless by default).',
      'zh-CN': '本地 localhost:11434 的 OpenAI 兼容模型服务（默认无需密钥）。',
    },
    aliases: 'ollama local localhost 11434 本地',
    plans: [
      {
        presetId: 'ollama',
        serviceId: 'ollama',
        category: 'local',
        protocol: 'openai_compat',
        authModes: ['none', 'api_key'],
        defaultAuthType: 'none',
        planName: { en: 'Ollama · Local', 'zh-CN': 'Ollama · 本地' },
        planDescription: {
          en: 'Connect to a local Ollama server at /v1/chat/completions.',
          'zh-CN': '连接本地 Ollama 服务的 /v1/chat/completions 接口。',
        },
        defaultConnectionName: { en: 'Ollama (Local)', 'zh-CN': 'Ollama 本地' },
        baseUrl: 'http://localhost:11434/v1/chat/completions',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'http://localhost:11434/v1/chat/completions',
        apiKeyPlaceholder: 'Optional API key',
        defaultModel: 'qwen2.5:7b',
        curatedModels: curatedModelList([
          'qwen2.5:7b',
          'llama3.2:latest',
          'gemma3:4b',
          'deepseek-r1:8b',
        ]),
        supportsModelDiscovery: true,
      },
    ],
  },
  // 23. LM Studio (Local)
  {
    serviceId: 'lm-studio',
    category: 'local',
    name: { en: 'LM Studio', 'zh-CN': 'LM Studio 本地' },
    description: {
      en: 'Local LM Studio OpenAI-compatible server on localhost:1234.',
      'zh-CN': '本地 localhost:1234 的 LM Studio OpenAI 兼容服务。',
    },
    aliases: 'lmstudio lm-studio local localhost 1234 本地',
    plans: [
      {
        presetId: 'lm-studio',
        serviceId: 'lm-studio',
        category: 'local',
        protocol: 'openai_compat',
        authModes: ['none', 'api_key'],
        defaultAuthType: 'none',
        planName: { en: 'LM Studio · Local', 'zh-CN': 'LM Studio · 本地' },
        planDescription: {
          en: 'Connect to LM Studio local server and refresh loaded models.',
          'zh-CN': '连接本地 LM Studio 服务并刷新已加载模型。',
        },
        defaultConnectionName: { en: 'LM Studio (Local)', 'zh-CN': 'LM Studio 本地' },
        baseUrl: 'http://localhost:1234/v1',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'http://localhost:1234/v1',
        apiKeyPlaceholder: 'Optional API key',
        defaultModel: '',
        curatedModels: [],
        supportsModelDiscovery: true,
      },
    ],
  },
  // 24. vLLM (Local)
  {
    serviceId: 'vllm',
    category: 'local',
    name: { en: 'vLLM', 'zh-CN': 'vLLM 本地' },
    description: {
      en: 'Local vLLM OpenAI-compatible serving endpoint on localhost:8000.',
      'zh-CN': '本地 localhost:8000 的 vLLM OpenAI 兼容推理服务。',
    },
    aliases: 'vllm local localhost 8000 本地',
    plans: [
      {
        presetId: 'vllm',
        serviceId: 'vllm',
        category: 'local',
        protocol: 'openai_compat',
        authModes: ['none', 'api_key'],
        defaultAuthType: 'none',
        planName: { en: 'vLLM · Local', 'zh-CN': 'vLLM · 本地' },
        planDescription: {
          en: 'Connect to a local vLLM server on loopback.',
          'zh-CN': '连接本机回环地址运行的 vLLM 服务。',
        },
        defaultConnectionName: { en: 'vLLM (Local)', 'zh-CN': 'vLLM 本地' },
        baseUrl: 'http://localhost:8000/v1',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'http://localhost:8000/v1',
        apiKeyPlaceholder: 'Optional API key',
        defaultModel: '',
        curatedModels: [],
        supportsModelDiscovery: true,
      },
    ],
  },
  // 25. llama.cpp (Local)
  {
    serviceId: 'llamacpp',
    category: 'local',
    name: { en: 'llama.cpp', 'zh-CN': 'llama.cpp 本地' },
    description: {
      en: 'Local llama-server OpenAI-compatible endpoint on 127.0.0.1:8080.',
      'zh-CN': '本地 127.0.0.1:8080 的 llama-server OpenAI 兼容端点。',
    },
    aliases: 'llamacpp llama.cpp llama-server gguf local 8080 本地',
    plans: [
      {
        presetId: 'llamacpp',
        serviceId: 'llamacpp',
        category: 'local',
        protocol: 'openai_compat',
        authModes: ['none', 'api_key'],
        defaultAuthType: 'none',
        planName: { en: 'llama.cpp · Local', 'zh-CN': 'llama.cpp · 本地' },
        planDescription: {
          en: 'Connect to a local llama.cpp server at /v1.',
          'zh-CN': '连接本地 llama.cpp 服务的 /v1 接口。',
        },
        defaultConnectionName: { en: 'llama.cpp (Local)', 'zh-CN': 'llama.cpp 本地' },
        baseUrl: 'http://127.0.0.1:8080/v1',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'http://127.0.0.1:8080/v1',
        apiKeyPlaceholder: 'Optional API key',
        defaultModel: '',
        curatedModels: [],
        supportsModelDiscovery: true,
      },
    ],
  },
  // 26. Custom OpenAI-Compatible
  {
    serviceId: 'custom-openai',
    category: 'local',
    name: { en: 'Custom OpenAI-Compatible', 'zh-CN': '自定义 OpenAI 兼容接口' },
    description: {
      en: 'Bring any HTTPS OpenAI-compatible gateway or custom loopback endpoint.',
      'zh-CN': '配置任意 HTTPS OpenAI 兼容网关或自定义本地回环端点。',
    },
    aliases: 'custom openai compatible proxy gateway 自定义 兼容',
    plans: [
      {
        presetId: 'custom-openai',
        serviceId: 'custom-openai',
        category: 'local',
        protocol: 'openai_compat',
        authModes: ['api_key', 'none'],
        defaultAuthType: 'api_key',
        planName: { en: 'Custom · OpenAI-Compatible', 'zh-CN': '自定义 · OpenAI 兼容' },
        planDescription: {
          en: 'Custom base URL using Bearer token or local keyless auth.',
          'zh-CN': '自定义 Base URL，支持 Bearer 密钥或本地无密钥模式。',
        },
        defaultConnectionName: { en: 'Custom OpenAI-Compatible', 'zh-CN': '自定义 OpenAI 接口' },
        baseUrl: '',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'https://your-gateway.example.com/v1',
        apiKeyPlaceholder: 'sk-...',
        defaultModel: '',
        curatedModels: [],
        supportsModelDiscovery: true,
      },
    ],
  },
  // 27. Custom Anthropic-Compatible
  {
    serviceId: 'custom-anthropic',
    category: 'local',
    name: { en: 'Custom Anthropic-Compatible', 'zh-CN': '自定义 Anthropic 兼容接口' },
    description: {
      en: 'Bring any HTTPS Anthropic Messages API-compatible gateway.',
      'zh-CN': '配置任意 HTTPS Anthropic Messages 协议兼容网关。',
    },
    aliases: 'custom anthropic claude messages proxy gateway 自定义',
    plans: [
      {
        presetId: 'custom-anthropic',
        serviceId: 'custom-anthropic',
        category: 'local',
        protocol: 'anthropic',
        authModes: ['api_key'],
        defaultAuthType: 'api_key',
        planName: { en: 'Custom · Anthropic Messages', 'zh-CN': '自定义 · Anthropic 协议' },
        planDescription: {
          en: 'Custom HTTPS endpoint using x-api-key + anthropic-version headers.',
          'zh-CN': '自定义 HTTPS 端点，使用 x-api-key 与 anthropic-version 请求头。',
        },
        defaultConnectionName: {
          en: 'Custom Anthropic-Compatible',
          'zh-CN': '自定义 Anthropic 接口',
        },
        baseUrl: '',
        baseUrlEditable: true,
        baseUrlPlaceholder: 'https://your-gateway.example.com/anthropic',
        apiKeyPlaceholder: 'sk-ant-...',
        defaultModel: '',
        curatedModels: [],
        supportsModelDiscovery: true,
      },
    ],
  },
];
