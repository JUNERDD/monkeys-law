import { randomUUID } from 'node:crypto';
import {
  OPENCODE_CLIENT_HEADER,
  OPENCODE_CLIENT_NAME,
  OPENCODE_SESSION_HEADER,
  isOpenCodeHost,
} from '@monkeys-law/shared';
import type { ValidatedProviderEndpoint } from './types.js';

// ---------------------------------------------------------------------------
// OpenCode Request Identity Headers
// ---------------------------------------------------------------------------
// Mirrors pi-ai `utils/identity.js` (`x-opencode-client` attribution) and
// `providers/opencode-headers.js` (`x-opencode-session` routing). Detection keys on the validated
// endpoint host, so OpenCode Zen/Go presets and custom connections pointing at opencode.ai all
// receive the headers while every other provider never sees them.

/** True when a validated endpoint targets exactly `opencode.ai` (pi-ai `identity.js` parity). */
export function isOpenCodeEndpoint(endpoint: Pick<ValidatedProviderEndpoint, 'host'>): boolean {
  return isOpenCodeHost(endpoint.host);
}

/**
 * Returns the OpenCode identity headers for `endpoint`, or an empty record for other providers.
 * `sessionId` groups the requests of one logical conversation (for example a compile attempt and
 * its self-heal retry); callers without one get a fresh id because OpenCode rejects requests
 * that omit `x-opencode-session`.
 */
export function openCodeRequestHeaders(
  endpoint: Pick<ValidatedProviderEndpoint, 'host'>,
  sessionId: string = randomUUID(),
): Record<string, string> {
  if (!isOpenCodeEndpoint(endpoint)) {
    return {};
  }
  return {
    [OPENCODE_CLIENT_HEADER]: OPENCODE_CLIENT_NAME,
    [OPENCODE_SESSION_HEADER]: sessionId,
  };
}
