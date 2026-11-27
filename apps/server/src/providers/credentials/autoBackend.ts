import type { CredentialBackendKind, CredentialBackendStatus } from '@monkeys-law/shared';
import { EncryptedFileCredentialBackend } from './encryptedFileBackend.js';
import { KeyringCredentialBackend } from './keyringBackend.js';
import { MemoryCredentialBackend } from './memoryBackend.js';
import type { CreateCredentialBackendOptions, CredentialBackend } from './types.js';

// ---------------------------------------------------------------------------
// Auto Cascade Backend (`keyring` if available -> `encrypted-file` fallback) & Factory
// ---------------------------------------------------------------------------

class AutoCredentialBackend implements CredentialBackend {
  private readonly keyring: KeyringCredentialBackend;
  private readonly encryptedFile: EncryptedFileCredentialBackend;
  private active: CredentialBackend | null;
  private probePromise: Promise<CredentialBackendStatus> | null = null;

  constructor(options: { readonly dataDir: string; readonly masterKey?: string }) {
    this.keyring = new KeyringCredentialBackend();
    this.encryptedFile = new EncryptedFileCredentialBackend(options);
    // Only pin `encrypted-file` synchronously if `.credentials.enc` ALREADY existed before startup.
    // Otherwise defer backend selection to the first memoized `probe()` so pre-`listen()` writes
    // still prefer OS Keyring when available.
    this.active = this.encryptedFile.hasPersistedFile() ? this.encryptedFile : null;
  }

  status(): CredentialBackendStatus {
    if (this.active !== null) {
      return this.active.status();
    }
    const keyringStatus = this.keyring.status();
    if (keyringStatus.available) {
      return keyringStatus;
    }
    return this.encryptedFile.status();
  }

  async probe(): Promise<CredentialBackendStatus> {
    if (this.active !== null) {
      if (this.active === this.keyring && !this.keyring.status().available) {
        // REC-01: Re-probe locked/unavailable OS keyring in place; NEVER downgrade to encrypted-file.
        if (this.probePromise !== null) {
          return await this.probePromise;
        }
        this.probePromise = this.keyring.probe();
        try {
          return await this.probePromise;
        } finally {
          this.probePromise = null;
        }
      }
      return this.active.status();
    }
    if (this.probePromise !== null) {
      return await this.probePromise;
    }
    this.probePromise = (async () => {
      if (this.encryptedFile.hasPersistedFile()) {
        this.active = this.encryptedFile;
        return this.active.status();
      }
      const keyringStatus = await this.keyring.probe();
      if (keyringStatus.available) {
        this.active = this.keyring;
        return keyringStatus;
      }
      this.active = this.encryptedFile;
      return this.active.status();
    })();
    try {
      return await this.probePromise;
    } finally {
      this.probePromise = null;
    }
  }

  private async resolveActive(): Promise<CredentialBackend> {
    if (this.active === null) {
      await this.probe();
    }
    return this.active ?? this.encryptedFile;
  }

  getSync(account: string): string | null {
    if (this.active === null || !this.active.getSync) {
      return null;
    }
    return this.active.getSync(account);
  }

  async get(account: string): Promise<string | null> {
    const backend = await this.resolveActive();
    return await backend.get(account);
  }

  async set(account: string, secret: string): Promise<void> {
    const backend = await this.resolveActive();
    await backend.set(account, secret);
  }

  async delete(account: string): Promise<boolean> {
    const backend = await this.resolveActive();
    return await backend.delete(account);
  }

  dispose(): void {
    this.encryptedFile.dispose();
  }

  toJSON(): { readonly backend: CredentialBackendKind } {
    return { backend: this.status().backend };
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return `AutoCredentialBackend { active: ${this.status().backend} }`;
  }
}

export function createCredentialBackend(
  options: CreateCredentialBackendOptions,
): CredentialBackend {
  if (options.mode === 'memory') {
    return new MemoryCredentialBackend();
  }
  if (options.mode === 'keyring') {
    // Never downgrade explicit `keyring` mode to file/plaintext.
    return new KeyringCredentialBackend();
  }
  if (options.dataDir === null) {
    // Hermetic `:memory:` database without explicit `PROVIDERS_DATA_DIR` -> zero disk/keychain I/O!
    return new MemoryCredentialBackend();
  }
  if (options.mode === 'encrypted-file') {
    return new EncryptedFileCredentialBackend({
      dataDir: options.dataDir,
      ...(options.masterKey !== undefined ? { masterKey: options.masterKey } : {}),
    });
  }
  return new AutoCredentialBackend({
    dataDir: options.dataDir,
    ...(options.masterKey !== undefined ? { masterKey: options.masterKey } : {}),
  });
}
