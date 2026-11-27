import net from 'node:net';
import {
  PROVIDER_CATALOG_ALLOWED_HOSTS,
  isValidModelId,
  type LlmProvider,
} from '@monkeys-law/shared';
import { NON_CANONICAL_IPV4_RE } from './ssrf.js';
import {
  ALLOWED_LOCAL_OLLAMA_URLS,
  DEFAULT_ANTHROPIC_BASE_URL,
  DEFAULT_GEMINI_MODEL,
  DEFAULT_OPENAI_COMPAT_BASE_URL,
  GEMINI_API_ORIGIN,
  GEMINI_INTERACTIONS_PATH,
  ProviderRequestError,
  type ProviderSecurityConfig,
  type ValidatedProviderEndpoint,
} from './types.js';

// ---------------------------------------------------------------------------
// Model & Base URL Validation
// ---------------------------------------------------------------------------

const ALLOWED_HTTPS_HOST_SET = new Set<string>(PROVIDER_CATALOG_ALLOWED_HOSTS);
const ENCODED_TRAVERSAL_RE = /%2e%2e|%5c|%2f/i;

function hasControlOrWhitespace(raw: string): boolean {
  for (let i = 0; i < raw.length; i++) {
    const code = raw.charCodeAt(i);
    if (code <= 0x20 || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export function validateModelName(model: string, provider?: LlmProvider): string {
  if (!isValidModelId(model, provider)) {
    throw new ProviderRequestError({
      kind: 'INVALID_CONFIG',
      provider,
      message:
        provider === undefined || provider === 'gemini'
          ? 'Invalid model name; expected /^[a-zA-Z0-9._-]{1,64}$/ without path traversal'
          : 'Invalid model name; expected valid provider model identifier (1..128 chars) without path traversal',
    });
  }
  return model;
}

function extractRawAuthorityHost(rawUrl: string): string | null {
  const schemeIdx = rawUrl.indexOf('://');
  if (schemeIdx === -1) {
    return null;
  }
  const rest = rawUrl.slice(schemeIdx + 3);
  const slashIdx = rest.indexOf('/');
  const authority = slashIdx === -1 ? rest : rest.slice(0, slashIdx);
  if (authority.length === 0) {
    return null;
  }
  if (authority.startsWith('[')) {
    const closeIdx = authority.indexOf(']');
    return closeIdx === -1 ? null : authority.slice(1, closeIdx);
  }
  const colonIdx = authority.indexOf(':');
  return colonIdx === -1 ? authority : authority.slice(0, colonIdx);
}

/**
 * Validates `provider` + optional `baseUrl` under strict universal SSRF & URL hardening rules.
 */
export function validateProviderUrl(
  provider: LlmProvider,
  baseUrl: string | undefined,
  security: ProviderSecurityConfig = {},
  model?: string,
): ValidatedProviderEndpoint {
  const allowLocalOllama = security.allowLocalOllama === true;
  const allowLocalProviders = security.allowLocalProviders === true;
  const allowCustomBaseUrl = security.allowCustomBaseUrl === true;

  if (provider === 'gemini') {
    if (baseUrl !== undefined && baseUrl.length > 0) {
      throw new ProviderRequestError({
        kind: 'INVALID_CONFIG',
        provider,
        message: 'Custom baseUrl is forbidden when provider is gemini',
      });
    }
    validateModelName(model ?? DEFAULT_GEMINI_MODEL, provider);
    return {
      endpointUrl: `${GEMINI_API_ORIGIN}${GEMINI_INTERACTIONS_PATH}`,
      host: 'generativelanguage.googleapis.com',
      isLocalOllama: false,
      isLocalEndpoint: false,
      isAllowlistedHost: true,
    };
  }

  const defaultBaseUrl =
    provider === 'anthropic' ? DEFAULT_ANTHROPIC_BASE_URL : DEFAULT_OPENAI_COMPAT_BASE_URL;
  const raw = baseUrl === undefined ? defaultBaseUrl : baseUrl;
  if (
    typeof raw !== 'string' ||
    raw.length === 0 ||
    raw.length > 256 ||
    hasControlOrWhitespace(raw) ||
    raw.includes('\\') ||
    raw.includes('?') ||
    raw.includes('#') ||
    raw.includes('..') ||
    raw.includes('@') ||
    ENCODED_TRAVERSAL_RE.test(raw)
  ) {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message:
        'Invalid baseUrl: credentials, query, fragment, backslashes, whitespace, and path traversal are forbidden',
    });
  }

  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ProviderRequestError({
      kind: 'INVALID_CONFIG',
      provider,
      message: 'Invalid baseUrl syntax',
    });
  }

  if (parsed.username !== '' || parsed.password !== '') {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'URL userinfo credentials are forbidden',
    });
  }

  if (parsed.search !== '' || parsed.hash !== '') {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'URL query strings and fragments are forbidden',
    });
  }

  let decodedPath = parsed.pathname;
  try {
    decodedPath = decodeURIComponent(parsed.pathname);
  } catch {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Malformed percent-encoding in baseUrl path',
    });
  }
  if (decodedPath.includes('..') || decodedPath.includes('\\')) {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Path traversal in baseUrl is forbidden',
    });
  }

  const strippedHost = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
  const normalizedHost = strippedHost.replace(/\.+$/, '');

  // Local loopback HTTP exceptions (ONLY for openai_compat when explicitly enabled)
  if (provider === 'openai_compat' && parsed.protocol === 'http:') {
    const isExactOllamaUrl = ALLOWED_LOCAL_OLLAMA_URLS.has(raw);
    if (isExactOllamaUrl) {
      if (!allowLocalOllama && !allowLocalProviders) {
        throw new ProviderRequestError({
          kind: 'SSRF_BLOCKED',
          provider,
          message: 'Local Ollama endpoint is disabled (allowLocalOllama is false)',
        });
      }
      return {
        endpointUrl: raw,
        host: strippedHost,
        isLocalOllama: true,
        isLocalEndpoint: true,
        isAllowlistedHost: false,
      };
    }

    const isLoopbackHost =
      strippedHost === '127.0.0.1' || strippedHost === 'localhost' || strippedHost === '::1';
    if (allowLocalProviders && isLoopbackHost) {
      if (parsed.port !== '') {
        const portNum = Number(parsed.port);
        if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
          throw new ProviderRequestError({
            kind: 'SSRF_BLOCKED',
            provider,
            message: 'Invalid port for local provider endpoint',
          });
        }
      }
      const trimmedPath = parsed.pathname.replace(/\/+$/, '');
      if (trimmedPath !== '/v1' && trimmedPath !== '/v1/chat/completions') {
        throw new ProviderRequestError({
          kind: 'SSRF_BLOCKED',
          provider,
          message: 'Local provider endpoint path must be /v1 or /v1/chat/completions',
        });
      }
      const canonicalLocalUrl = `${parsed.origin}/v1/chat/completions`;
      return {
        endpointUrl: canonicalLocalUrl,
        host: strippedHost,
        isLocalOllama: ALLOWED_LOCAL_OLLAMA_URLS.has(canonicalLocalUrl),
        isLocalEndpoint: true,
        isAllowlistedHost: false,
      };
    }
  }

  // Strictly HTTPS only for all non-local endpoints (blocks http://127.0.0.1:11434/api/pull etc.)
  if (parsed.protocol !== 'https:') {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Only HTTPS endpoints are permitted for LLM providers',
    });
  }

  // Strictly port 443 (WHATWG URL normalizes explicit :443 to empty string for https:)
  if (parsed.port !== '' && parsed.port !== '443') {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Non-443 ports are forbidden for HTTPS LLM providers',
    });
  }

  const rawHost = (extractRawAuthorityHost(raw) ?? '').toLowerCase().replace(/\.+$/, '');

  // Reject ANY IP literal (IPv4, bracketed IPv6, IPv4-mapped IPv6, hex/octal/decimal IPv4) BEFORE fetch()
  if (
    normalizedHost.length === 0 ||
    net.isIP(strippedHost) !== 0 ||
    net.isIP(normalizedHost) !== 0 ||
    net.isIP(rawHost) !== 0 ||
    NON_CANONICAL_IPV4_RE.test(strippedHost) ||
    NON_CANONICAL_IPV4_RE.test(normalizedHost) ||
    NON_CANONICAL_IPV4_RE.test(rawHost)
  ) {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Direct IP literal hosts are forbidden for HTTPS LLM endpoints',
    });
  }

  if (normalizedHost === 'localhost' || normalizedHost.endsWith('.localhost')) {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Localhost hostnames are forbidden for HTTPS LLM endpoints',
    });
  }

  const isAllowlistedHost = ALLOWED_HTTPS_HOST_SET.has(normalizedHost);
  if (!isAllowlistedHost && !allowCustomBaseUrl) {
    throw new ProviderRequestError({
      kind: 'SSRF_BLOCKED',
      provider,
      message: 'Provider host is not in the default HTTPS allowlist',
    });
  }

  let normalizedPath = parsed.pathname.replace(/\/+$/, '');
  if (provider === 'anthropic') {
    if (normalizedPath.endsWith('/v1/messages')) {
      // Already canonical
    } else if (normalizedPath.endsWith('/v1')) {
      normalizedPath = `${normalizedPath}/messages`;
    } else {
      normalizedPath =
        normalizedPath.length === 0 ? '/v1/messages' : `${normalizedPath}/v1/messages`;
    }
  } else if (!normalizedPath.endsWith('/chat/completions')) {
    normalizedPath =
      normalizedPath.length === 0 ? '/v1/chat/completions' : `${normalizedPath}/chat/completions`;
  }

  return {
    endpointUrl: `https://${normalizedHost}${normalizedPath}`,
    host: normalizedHost,
    isLocalOllama: false,
    isLocalEndpoint: false,
    isAllowlistedHost,
  };
}
