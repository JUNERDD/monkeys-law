import { LLM_ALLOWED_HOSTS, LLM_MODEL_REGEX } from '../constants/compiler.js';
import type { LlmProvider } from './types.js';

// ---------------------------------------------------------------------------
// Pure ES2023 Model ID & Base URL Validators (Zero Node/DOM/URL Globals)
// ---------------------------------------------------------------------------

export const PROVIDER_MODEL_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{0,127}$/;

/**
 * Validates model identifiers across protocols.
 * - For `gemini` or omitted protocol, keeps strict `LLM_MODEL_REGEX` (`1..64`, no `/`, `:`, or `..`).
 * - For `openai_compat` and `anthropic`, allows `/` and `:` (e.g. `openai/gpt-4.1-mini`, `qwen2.5:7b`)
 *   up to 128 chars while rejecting path traversal (`..`), empty segments (`//`), and trailing `/`.
 */
export function isValidModelId(model: string, protocol?: LlmProvider): boolean {
  if (typeof model !== 'string' || model.length === 0) {
    return false;
  }
  if (protocol === undefined || protocol === 'gemini') {
    return LLM_MODEL_REGEX.test(model) && !model.includes('..');
  }
  return (
    PROVIDER_MODEL_ID_REGEX.test(model) &&
    !model.includes('..') &&
    !model.includes('//') &&
    !model.endsWith('/')
  );
}

const BASE_URL_RE = /^(https?):\/\/([^/?#\\\s]+)(\/[^?#\\\s]*)?$/i;
const LOCAL_LOOPBACK_ORIGIN_RE = /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::(\d{1,5}))?$/i;
const LOCAL_LOOPBACK_PATH_RE = /^\/v1(?:\/chat\/completions)?\/?$/;

function hasAsciiControlOrSpace(raw: string): boolean {
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export interface ValidBaseUrlHost {
  readonly scheme: 'http' | 'https';
  readonly host: string;
}

/**
 * Pure ES2023 structural HTTP(S) base URL authority extractor (zero DOM/Node globals).
 * Rejects userinfo credentials, query strings, fragments, backslashes, control chars,
 * `..` path traversal, empty hosts, and out-of-range ports.
 * Returns normalized `{ scheme, host }` (lowercased host with trailing DNS root dots stripped).
 * Keeps `http://` valid for local loopback (`localhost`, `127.0.0.1`, `[::1]`) and local HTTP
 * endpoints; callers requiring HTTPS must check `scheme === 'https'`.
 */
export function extractValidBaseUrlHost(raw: string): ValidBaseUrlHost | null {
  if (
    typeof raw !== 'string' ||
    raw.length === 0 ||
    hasAsciiControlOrSpace(raw) ||
    raw.includes('..') ||
    raw.includes('?') ||
    raw.includes('#')
  ) {
    return null;
  }
  const match = BASE_URL_RE.exec(raw);
  if (!match) {
    return null;
  }
  const rawScheme = match[1]?.toLowerCase();
  if (rawScheme !== 'http' && rawScheme !== 'https') {
    return null;
  }
  const authority = match[2];
  if (!authority || authority.includes('@')) {
    return null;
  }
  let hostPart = authority;
  let portPart: string | undefined;
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    if (closeIdx <= 1) {
      return null;
    }
    hostPart = authority.slice(0, closeIdx + 1);
    const rest = authority.slice(closeIdx + 1);
    if (rest.length > 0) {
      if (!rest.startsWith(':')) {
        return null;
      }
      portPart = rest.slice(1);
    }
  } else {
    const colonIdx = authority.indexOf(':');
    if (colonIdx !== -1) {
      if (authority.indexOf(':', colonIdx + 1) !== -1) {
        return null;
      }
      hostPart = authority.slice(0, colonIdx);
      portPart = authority.slice(colonIdx + 1);
    }
  }
  if (hostPart.length === 0) {
    return null;
  }
  if (portPart !== undefined) {
    if (!/^\d{1,5}$/.test(portPart)) {
      return null;
    }
    const portNum = Number(portPart);
    if (portNum < 1 || portNum > 65535) {
      return null;
    }
  }
  const normalizedHost = hostPart.toLowerCase().replace(/\.+$/, '');
  if (normalizedHost.length === 0) {
    return null;
  }
  return { scheme: rawScheme, host: normalizedHost };
}

/**
 * Pure ES2023 structural HTTP(S) base URL validator (zero DOM/Node globals).
 * Rejects userinfo credentials, query strings, fragments, backslashes, control chars,
 * and `..` path traversal while preserving `http://` support for local endpoints.
 */
export function isStructurallyValidBaseUrl(raw: string): boolean {
  return extractValidBaseUrlHost(raw) !== null;
}

/**
 * Pure ES2023 check for local loopback OpenAI-compatible HTTP endpoints.
 * Permits ONLY `http://(localhost|127.0.0.1|[::1])(:1..65535)?/v1(/chat/completions)?`.
 * Strictly rejects bare host origins without `/v1` as well as management paths like `/api/pull` or `/api/delete`.
 */
export function isLocalLoopbackUrl(raw: string): boolean {
  if (typeof raw !== 'string' || raw.length === 0 || hasAsciiControlOrSpace(raw)) {
    return false;
  }
  const schemeEnd = raw.indexOf('://');
  if (schemeEnd === -1) {
    return false;
  }
  const pathStart = raw.indexOf('/', schemeEnd + 3);
  if (pathStart === -1) {
    return false;
  }
  const originPart = raw.slice(0, pathStart);
  const pathPart = raw.slice(pathStart);
  const originMatch = LOCAL_LOOPBACK_ORIGIN_RE.exec(originPart);
  if (!originMatch || !LOCAL_LOOPBACK_PATH_RE.test(pathPart)) {
    return false;
  }
  const portPart = originMatch[1];
  if (portPart !== undefined) {
    const portNum = Number(portPart);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
      return false;
    }
  }
  return true;
}

// ---------------------------------------------------------------------------
// Built-in Official HTTPS Host Allowlist (31 Hosts; Superset of LLM_ALLOWED_HOSTS)
// ---------------------------------------------------------------------------

export const PROVIDER_CATALOG_ALLOWED_HOSTS = [
  ...LLM_ALLOWED_HOSTS,
  'api.anthropic.com',
  'api.x.ai',
  'api.mistral.ai',
  'api.together.ai',
  'api.cerebras.ai',
  'api.fireworks.ai',
  'router.huggingface.co',
  'integrate.api.nvidia.com',
  'api.z.ai',
  'open.bigmodel.cn',
  'api.minimax.io',
  'api.minimax.cn',
  'api.minimaxi.com',
  'api.kimi.com',
  'api.moonshot.cn',
  'api.moonshot.ai',
  'api.xiaomimimo.com',
  'token-plan-cn.xiaomimimo.com',
  'token-plan-sgp.xiaomimimo.com',
  'token-plan-ams.xiaomimimo.com',
  'token-plan.maas.qianwenaiapi.com',
  'token-plan.maas.qwencloudapi.com',
  'dashscope.aliyuncs.com',
  'dashscope-intl.aliyuncs.com',
  'opencode.ai',
] as const;
