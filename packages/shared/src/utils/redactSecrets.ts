/**
 * Pure secret-redaction utility shared across `@monkeys-law/compiler`, `@monkeys-law/server`,
 * and `@monkeys-law/web` diagnostics. Zero Node/DOM dependencies.
 *
 * Redacts explicit secret values, HTTP(S)/WS(S) URLs, authorization headers, known provider
 * and regional API key formats, named secret/token/key fields (`reconnectToken`,
 * `providerAdminToken`, `apiKey`, etc.), query parameters, and room codes (`/room/<CODE>`).
 */
export function redactSecrets(text: string, secrets?: readonly string[]): string {
  let out = text;

  if (secrets) {
    for (const secret of secrets) {
      if (secret.length === 0) {
        continue;
      }
      out = out.split(secret).join('[REDACTED]');
      const encoded = encodeURIComponent(secret);
      if (encoded !== secret) {
        out = out.split(encoded).join('[REDACTED]');
      }
    }
  }

  out = out
    // Full HTTP(S) and WS(S) URLs (scrubs host/path/query/userinfo tokens completely)
    .replace(/wss?:\/\/[^\s"'<>)\]]+/gi, '[REDACTED_WS_URL]')
    .replace(/https?:\/\/[^\s"'<>)\]]+/gi, '[REDACTED_URL]')
    // Auth & provider headers (JSON/object quoted and unquoted)
    .replace(
      /((?:["']?)authorization(?:["']?)\s*[:=]\s*["'])(?:bearer\s+|basic\s+)?([^"'\r\n]+)(["'])/gi,
      '$1[REDACTED]$3',
    )
    .replace(/(authorization\s*[:=]\s*)(?:bearer\s+|basic\s+)?[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-goog-api-key\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-api-key\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-provider-admin-token\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/(x-admin-token\s*[:=]\s*)[^\s,;'"}\]]+/gi, '$1[REDACTED]')
    .replace(/\bBearer\s+[A-Za-z0-9._~+/=-]{4,}/gi, 'Bearer [REDACTED]')
    // Known global & regional API key / PAT prefixes
    .replace(/\bsk-ant-[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\bsk-[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
    .replace(/\bAIza[0-9A-Za-z_-]{16,}/g, '[REDACTED]')
    .replace(/\brk-[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\bak-[A-Za-z0-9_-]{8,}/g, '[REDACTED]')
    .replace(/\bpat_[A-Za-z0-9._-]{8,}/g, '[REDACTED]')
    .replace(/\bghp_[A-Za-z0-9]{12,}/g, '[REDACTED]')
    .replace(/\bgho_[A-Za-z0-9]{12,}/g, '[REDACTED]')
    .replace(/\bgithub_pat_[A-Za-z0-9_]{12,}/g, '[REDACTED]')
    .replace(/\bgsk_[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
    .replace(/\bxai-[A-Za-z0-9_-]{12,}/g, '[REDACTED]')
    .replace(/\bdashscope-[A-Za-z0-9_-]{8,}/gi, '[REDACTED]')
    // Room paths & roomCode fields
    .replace(/(\/rooms?\/)[A-Za-z0-9_-]{3,16}\b/gi, '$1[REDACTED_ROOM]')
    .replace(
      /((?:["']?)(?:room_?code|roomCode)(?:["']?)\s*[:=]\s*["'])([A-Za-z0-9_-]{3,16})(["'])/gi,
      '$1[REDACTED_ROOM]$3',
    )
    .replace(/(\b(?:room_?code|roomCode)\s*[:=]\s*)([A-Za-z0-9_-]{3,16})\b/gi, '$1[REDACTED_ROOM]')
    // Explicit named secret fields (JSON/object quoted)
    .replace(
      /((?:["']?)(?:reconnect_?token|provider_?admin_?token|api_?key|apikey|access_?token|refresh_?token|session_?token|agent_?token|host_?token|admin_?token|client_?secret|secret_?key|private_?key|byok_?key)(?:["']?)\s*[:=]\s*["'])([^"'\r\n]{4,})(["'])/gi,
      '$1[REDACTED]$3',
    )
    // CamelCase or snake_case *Key / *Token / *Secret fields (quoted) — avoids matching words like "monkey"
    .replace(
      /((?:["']?)(?:[a-z0-9]+(?:Key|Token|Secret)|[A-Za-z0-9]+_(?:key|token|secret|KEY|TOKEN|SECRET))(?:["']?)\s*[:=]\s*["'])([^"'\r\n]{6,})(["'])/g,
      '$1[REDACTED]$3',
    )
    // Explicit named secret fields (unquoted key=val or key: val)
    .replace(
      /(\b(?:reconnect_?token|provider_?admin_?token|api_?key|apikey|access_?token|refresh_?token|session_?token|agent_?token|host_?token|admin_?token|client_?secret|secret_?key|private_?key|byok_?key)\s*[:=]\s*)([A-Za-z0-9._~+/=-]{4,})/gi,
      '$1[REDACTED]',
    )
    // CamelCase or snake_case *Key / *Token / *Secret fields (unquoted)
    .replace(
      /(\b(?:[a-z0-9]+(?:Key|Token|Secret)|[A-Za-z0-9]+_(?:key|token|secret|KEY|TOKEN|SECRET))\s*[:=]\s*)([A-Za-z0-9._~+/=-]{6,})/g,
      '$1[REDACTED]',
    )
    // Standalone key/token/secret with long hex/base64-like values
    .replace(
      /((?:["']?)\b(?:key|token|secret)\b(?:["']?)\s*[:=]\s*["'])([A-Za-z0-9._~+/=-]{12,})(["'])/gi,
      '$1[REDACTED]$3',
    )
    .replace(/(\b(?:key|token|secret)\s*[:=]\s*)([A-Za-z0-9._~+/=-]{12,})/gi, '$1[REDACTED]')
    // Query parameter secrets
    .replace(
      /([?&](?:key|api_key|apikey|token|reconnectToken|reconnect_token|sessionToken|session_token|agentToken|agent_token|providerAdminToken|provider_admin_token|secret|room|roomCode)=)[^&\s"'<>]+/gi,
      '$1[REDACTED]',
    );

  return out;
}
