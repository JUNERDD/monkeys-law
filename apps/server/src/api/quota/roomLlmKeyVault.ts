import type { HostLlmConfigRequest, LlmProvider } from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// RoomLlmKeyVault (Volatile RAM-Only Host BYOK Store + Immediate Abort)
// ---------------------------------------------------------------------------

interface StoredByokCredentials {
  provider: LlmProvider;
  apiKey: string;
  model: string | undefined;
  baseUrl: string | undefined;
  presetId: string | undefined;
}

export interface ByokCredentialsSnapshot {
  readonly generation: number;
  readonly signal: AbortSignal;
  readonly provider: LlmProvider;
  readonly apiKey: string;
  readonly model: string | undefined;
  readonly baseUrl: string | undefined;
  readonly presetId: string | undefined;
}

export interface SafeByokMetadata {
  readonly provider: LlmProvider;
  readonly model: string | undefined;
  readonly presetId: string | undefined;
}

/**
 * Volatile, RAM-only per-room BYOK credential vault.
 *
 * Security invariants:
 * - Credentials NEVER touch disk, SQLite, logs, error payloads, or WebSocket broadcasts.
 * - `set(...)` immediately aborts the prior `byokAbortController` before activating the new key.
 * - `wipe(reason)` immediately calls `byokAbortController.abort()` and zeroes/clears credentials
 *   so in-flight requests and pending self-heal Attempt 2 calls can NEVER bill a revoked or
 *   departed host's API key.
 */
export class RoomLlmKeyVault {
  private credentials: StoredByokCredentials | null = null;
  private abortController: AbortController = new AbortController();
  private generation = 0;

  hasKey(): boolean {
    return this.credentials !== null && !this.abortController.signal.aborted;
  }

  getGeneration(): number {
    return this.generation;
  }

  getAbortSignal(): AbortSignal {
    return this.abortController.signal;
  }

  getSafeMetadata(): SafeByokMetadata | null {
    if (!this.hasKey() || !this.credentials) {
      return null;
    }
    return {
      provider: this.credentials.provider,
      model: this.credentials.model,
      presetId: this.credentials.presetId,
    };
  }

  getCredentialsSnapshot(): ByokCredentialsSnapshot | null {
    if (!this.hasKey() || !this.credentials) {
      return null;
    }
    return {
      generation: this.generation,
      signal: this.abortController.signal,
      provider: this.credentials.provider,
      apiKey: this.credentials.apiKey,
      model: this.credentials.model,
      baseUrl: this.credentials.baseUrl,
      presetId: this.credentials.presetId,
    };
  }

  isGenerationActive(expectedGeneration: number): boolean {
    return (
      this.credentials !== null &&
      this.generation === expectedGeneration &&
      !this.abortController.signal.aborted
    );
  }

  /**
   * Stores or rotates the host's RAM-only BYOK key.
   * Immediately aborts any previously active `byokAbortController`.
   */
  set(config: HostLlmConfigRequest): { readonly generation: number; readonly rotated: boolean } {
    const hadPrevious = this.credentials !== null;
    if (hadPrevious || !this.abortController.signal.aborted) {
      this.abortController.abort(new Error('byok_key_rotated'));
    }
    if (this.credentials !== null) {
      this.credentials.apiKey = '';
      this.credentials.baseUrl = undefined;
      this.credentials.presetId = undefined;
      this.credentials = null;
    }

    this.generation += 1;
    this.abortController = new AbortController();
    this.credentials = {
      provider: config.provider,
      apiKey: config.apiKey ?? '',
      model: config.model,
      baseUrl: config.baseUrl,
      presetId: config.presetId,
    };

    return { generation: this.generation, rotated: hadPrevious };
  }

  /**
   * Immediately aborts all in-flight BYOK requests and wipes all credentials from RAM.
   * Returns `true` if a key had been active prior to wiping.
   */
  wipe(reason: string): boolean {
    const hadKey = this.credentials !== null;
    this.generation += 1;

    if (!this.abortController.signal.aborted) {
      this.abortController.abort(new Error(`byok_wiped:${reason}`));
    }

    if (this.credentials !== null) {
      this.credentials.apiKey = '';
      this.credentials.model = undefined;
      this.credentials.baseUrl = undefined;
      this.credentials.presetId = undefined;
      this.credentials = null;
    }

    return hadKey;
  }

  /** Defensive serialization guard: NEVER expose credentials via JSON.stringify. */
  toJSON(): { readonly hasHostKey: boolean } {
    return { hasHostKey: this.hasKey() };
  }

  /** Defensive inspect guard: NEVER expose credentials via util.inspect / console.log. */
  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `RoomLlmKeyVault { hasHostKey: ${this.hasKey()} }`;
  }
}
