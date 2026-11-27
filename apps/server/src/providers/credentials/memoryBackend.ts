import type { CredentialBackendStatus } from '@monkeys-law/shared';
import type { CredentialBackend } from './types.js';

// ---------------------------------------------------------------------------
// MemoryCredentialBackend (Default for `:memory:` tests & `memory` mode)
// ---------------------------------------------------------------------------

export class MemoryCredentialBackend implements CredentialBackend {
  private readonly secrets = new Map<string, string>();

  status(): CredentialBackendStatus {
    return {
      available: true,
      backend: 'memory',
      persistent: false,
      detail: 'Volatile in-memory credential store (not persisted across restarts).',
    };
  }

  getSync(account: string): string | null {
    return this.secrets.get(account) ?? null;
  }

  async get(account: string): Promise<string | null> {
    return this.getSync(account);
  }

  async set(account: string, secret: string): Promise<void> {
    this.secrets.set(account, secret);
  }

  async delete(account: string): Promise<boolean> {
    return this.secrets.delete(account);
  }

  dispose(): void {
    this.secrets.clear();
  }

  toJSON(): { readonly backend: 'memory'; readonly count: number } {
    return { backend: 'memory', count: this.secrets.size };
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `MemoryCredentialBackend { count: ${this.secrets.size} }`;
  }
}
