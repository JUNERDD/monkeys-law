import crypto from 'node:crypto';
import type { CredentialBackendKind, CredentialBackendStatus } from '@monkeys-law/shared';
import {
  DEFAULT_KEYRING_SERVICE,
  createKeyringEntry,
  getPlatformKeyringKind,
  getTestKeyringModuleOverride,
  isKeyringMissingEntryError,
  isKeyringUnavailableError,
  type KeyringAsyncEntryLike,
  type KeyringModuleLike,
} from './keyringHelpers.js';
import { CredentialStoreError, type CredentialBackend } from './types.js';

// ---------------------------------------------------------------------------
// KeyringCredentialBackend (Optional `@napi-rs/keyring`, FIFO Gate, Testable)
// ---------------------------------------------------------------------------

export class KeyringCredentialBackend implements CredentialBackend {
  private readonly service: string;
  private readonly platform: NodeJS.Platform;
  private gate: Promise<unknown> = Promise.resolve();
  private loadedModule: KeyringModuleLike | null | undefined = undefined;
  private probed = false;
  private available = false;
  private detail = 'OS keyring has not been probed yet.';

  constructor(options: { readonly service?: string; readonly platform?: NodeJS.Platform } = {}) {
    this.service = options.service ?? DEFAULT_KEYRING_SERVICE;
    this.platform = options.platform ?? process.platform;
  }

  private withGate<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.gate.then(fn, fn);
    this.gate = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private createEntry(mod: KeyringModuleLike, account: string): KeyringAsyncEntryLike {
    return createKeyringEntry(mod, this.service, this.platform, account);
  }

  private markUnavailableAndThrow(): never {
    this.available = false;
    this.detail = 'OS keyring became unavailable.';
    throw new CredentialStoreError(
      'CREDENTIAL_BACKEND_UNAVAILABLE',
      'OS keyring backend is unavailable.',
    );
  }

  private async loadModule(): Promise<KeyringModuleLike | null> {
    const override = getTestKeyringModuleOverride();
    if (override !== undefined) {
      return override;
    }
    if (this.loadedModule !== undefined) {
      return this.loadedModule;
    }
    try {
      const moduleName = '@napi-rs/keyring';
      const imported = (await import(moduleName)) as Partial<KeyringModuleLike>;
      if (typeof imported?.AsyncEntry === 'function') {
        this.loadedModule = imported as KeyringModuleLike;
        return this.loadedModule;
      }
      this.loadedModule = null;
      return null;
    } catch {
      this.loadedModule = null;
      return null;
    }
  }

  status(): CredentialBackendStatus {
    const platformKind = getPlatformKeyringKind(this.platform);
    const override = getTestKeyringModuleOverride();
    if (override === null) {
      return {
        available: false,
        backend: 'unavailable',
        persistent: false,
        detail: 'OS keyring module is unavailable.',
      };
    }
    if (!this.probed && override !== undefined) {
      if (platformKind === 'unavailable') {
        return {
          available: false,
          backend: 'unavailable',
          persistent: false,
          detail: 'OS keyring module is unavailable.',
        };
      }
      return {
        available: true,
        backend: platformKind,
        persistent: true,
        detail: `OS keyring (${platformKind}) ready.`,
      };
    }

    if (!this.available || platformKind === 'unavailable') {
      return {
        available: false,
        backend: 'unavailable',
        persistent: false,
        detail: this.detail,
      };
    }

    return {
      available: true,
      backend: platformKind,
      persistent: true,
      detail: this.detail,
    };
  }

  async probe(): Promise<CredentialBackendStatus> {
    return await this.withGate(async () => {
      const platformKind = getPlatformKeyringKind(this.platform);
      this.probed = true;
      if (platformKind === 'unavailable') {
        this.available = false;
        this.detail = `OS keyring is not supported on platform ${this.platform}.`;
        return this.status();
      }

      const mod = await this.loadModule();
      if (!mod) {
        this.available = false;
        this.detail = 'Optional @napi-rs/keyring package is not installed or failed to load.';
        return this.status();
      }

      try {
        const probeEntry = this.createEntry(mod, '__probe__:availability');
        await probeEntry.getPassword();
        this.available = true;
        this.detail = `OS keyring (${platformKind}) is available.`;
      } catch (err: unknown) {
        if (isKeyringMissingEntryError(err)) {
          this.available = true;
          this.detail = `OS keyring (${platformKind}) is available.`;
        } else {
          this.available = false;
          this.detail = `OS keyring (${platformKind}) is unavailable.`;
        }
      }
      return this.status();
    });
  }

  private async ensureModuleReady(): Promise<KeyringModuleLike> {
    const platformKind = getPlatformKeyringKind(this.platform);
    if (platformKind === 'unavailable') {
      this.available = false;
      this.probed = true;
      throw new CredentialStoreError(
        'CREDENTIAL_BACKEND_UNAVAILABLE',
        'OS keyring is not supported on this platform.',
      );
    }
    const mod = await this.loadModule();
    if (!mod) {
      this.available = false;
      this.probed = true;
      this.detail = 'OS keyring module is unavailable.';
      throw new CredentialStoreError(
        'CREDENTIAL_BACKEND_UNAVAILABLE',
        'OS keyring backend is unavailable.',
      );
    }
    this.available = true;
    this.probed = true;
    this.detail = `OS keyring (${platformKind}) is available.`;
    return mod;
  }

  async get(account: string): Promise<string | null> {
    return await this.withGate(async () => {
      const mod = await this.ensureModuleReady();
      try {
        const entry = this.createEntry(mod, account);
        const value = await entry.getPassword();
        return typeof value === 'string' && value.length > 0 ? value : null;
      } catch (err: unknown) {
        if (isKeyringMissingEntryError(err)) {
          return null;
        }
        if (isKeyringUnavailableError(err)) {
          this.markUnavailableAndThrow();
        }
        throw new CredentialStoreError(
          'CREDENTIAL_UNREADABLE',
          'Stored credential could not be read from OS keyring.',
        );
      }
    });
  }

  private async deleteIgnoringMissing(entry: KeyringAsyncEntryLike): Promise<void> {
    try {
      await entry.deletePassword();
    } catch (delErr: unknown) {
      if (!isKeyringMissingEntryError(delErr)) {
        throw delErr;
      }
    }
  }

  private async recoverAclWrite(
    mod: KeyringModuleLike,
    entry: KeyringAsyncEntryLike,
    secret: string,
  ): Promise<boolean> {
    if (this.platform === 'darwin') {
      // macOS Keychain ACL mismatch recovery: verify writeability via a throwaway probe first
      const probeAccount = `probe:replace:${crypto.randomUUID()}`;
      const probeEntry = this.createEntry(mod, probeAccount);
      try {
        await probeEntry.setPassword('ok');
        await probeEntry.deletePassword().catch(() => undefined);
        await this.deleteIgnoringMissing(entry);
        await entry.setPassword(secret);
        return true;
      } catch (retryErr: unknown) {
        await probeEntry.deletePassword().catch(() => undefined);
        if (isKeyringUnavailableError(retryErr)) {
          this.markUnavailableAndThrow();
        }
        return false;
      }
    }

    // Linux / Windows per-entry ACL/unreadable recovery: delete & retry once
    try {
      await this.deleteIgnoringMissing(entry);
      await entry.setPassword(secret);
      return true;
    } catch (retryErr: unknown) {
      if (isKeyringUnavailableError(retryErr)) {
        this.markUnavailableAndThrow();
      }
      return false;
    }
  }

  async set(account: string, secret: string): Promise<void> {
    await this.withGate(async () => {
      const mod = await this.ensureModuleReady();
      const entry = this.createEntry(mod, account);
      try {
        await entry.setPassword(secret);
      } catch (err: unknown) {
        if (!isKeyringUnavailableError(err)) {
          const recovered = await this.recoverAclWrite(mod, entry, secret);
          if (recovered) {
            return;
          }
        }
        if (isKeyringUnavailableError(err)) {
          this.markUnavailableAndThrow();
        }
        throw new CredentialStoreError(
          'CREDENTIAL_UNREADABLE',
          'Failed to write credential to OS keyring.',
        );
      }
    });
  }

  async delete(account: string): Promise<boolean> {
    return await this.withGate(async () => {
      const mod = await this.ensureModuleReady();
      const entry = this.createEntry(mod, account);
      try {
        const deleted = await entry.deletePassword();
        return deleted !== false;
      } catch (err: unknown) {
        if (isKeyringMissingEntryError(err)) {
          return false;
        }
        if (isKeyringUnavailableError(err)) {
          this.markUnavailableAndThrow();
        }
        throw new CredentialStoreError(
          'CREDENTIAL_UNREADABLE',
          'Failed to delete credential from OS keyring.',
        );
      }
    });
  }

  toJSON(): { readonly backend: CredentialBackendKind; readonly available: boolean } {
    const s = this.status();
    return { backend: s.backend, available: s.available };
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    const s = this.status();
    return `KeyringCredentialBackend { backend: ${s.backend}, available: ${s.available} }`;
  }
}
