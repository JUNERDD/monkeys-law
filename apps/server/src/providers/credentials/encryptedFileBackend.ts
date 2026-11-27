import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { CredentialBackendStatus } from '@monkeys-law/shared';
import { quarantineCorruptFileSync, writeFileAtomic0600 } from './atomicFile.js';
import {
  decryptCredentialEntry,
  deriveMasterKeyBuffer,
  encryptCredentialEntry,
  readEncryptedPayloadSync,
  type EncryptedCredentialsFilePayload,
} from './encryptedFileCrypto.js';
import { CredentialStoreError, type CredentialBackend } from './types.js';

// ---------------------------------------------------------------------------
// EncryptedFileCredentialBackend (AES-256-GCM, 96-bit IV + 128-bit Auth Tag)
// ---------------------------------------------------------------------------

export class EncryptedFileCredentialBackend implements CredentialBackend {
  readonly dataDir: string;
  readonly credentialsPath: string;
  readonly masterKeyPath: string;

  private readonly envMasterKey: string | undefined;
  private cachedMasterKey: Buffer | null = null;
  private mutationChain: Promise<unknown> = Promise.resolve();

  constructor(options: { readonly dataDir: string; readonly masterKey?: string }) {
    this.dataDir = path.resolve(options.dataDir);
    this.credentialsPath = path.join(this.dataDir, '.credentials.enc');
    this.masterKeyPath = path.join(this.dataDir, '.master.key');
    this.envMasterKey = options.masterKey?.trim() || undefined;
  }

  status(): CredentialBackendStatus {
    return {
      available: true,
      backend: 'encrypted-file',
      persistent: true,
      detail: 'AES-256-GCM encrypted local credential file (0600 permissions).',
    };
  }

  hasPersistedFile(): boolean {
    return fs.existsSync(this.credentialsPath);
  }

  private withChain<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.mutationChain.then(fn, fn);
    this.mutationChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  private loadMasterKeySync(createIfMissing: boolean): Buffer | null {
    if (this.cachedMasterKey !== null) {
      return this.cachedMasterKey;
    }
    if (this.envMasterKey !== undefined) {
      this.cachedMasterKey = deriveMasterKeyBuffer(this.envMasterKey);
      return this.cachedMasterKey;
    }

    if (fs.existsSync(this.masterKeyPath)) {
      const raw = fs.readFileSync(this.masterKeyPath, 'utf8').trim();
      if (!/^[0-9a-fA-F]{64}$/.test(raw)) {
        throw new CredentialStoreError(
          'CREDENTIAL_UNREADABLE',
          'Encrypted credential master key file is malformed.',
        );
      }
      this.cachedMasterKey = Buffer.from(raw, 'hex');
      return this.cachedMasterKey;
    }

    if (!createIfMissing) {
      return null;
    }

    fs.mkdirSync(this.dataDir, { recursive: true, mode: 0o700 });
    try {
      fs.chmodSync(this.dataDir, 0o700);
    } catch {
      // Best-effort directory permission tightening
    }
    const keyBytes = crypto.randomBytes(32);
    const hex = keyBytes.toString('hex');
    try {
      const fd = fs.openSync(this.masterKeyPath, 'wx', 0o600);
      try {
        fs.writeFileSync(fd, `${hex}\n`, 'utf8');
        fs.fsyncSync(fd);
      } finally {
        fs.closeSync(fd);
      }
      fs.chmodSync(this.masterKeyPath, 0o600);
      this.cachedMasterKey = keyBytes;
      return this.cachedMasterKey;
    } catch (err: unknown) {
      const code = (err as NodeJS.ErrnoException | undefined)?.code;
      if (code === 'EEXIST') {
        const existing = fs.readFileSync(this.masterKeyPath, 'utf8').trim();
        if (!/^[0-9a-fA-F]{64}$/.test(existing)) {
          throw new CredentialStoreError(
            'CREDENTIAL_UNREADABLE',
            'Encrypted credential master key file is malformed.',
          );
        }
        this.cachedMasterKey = Buffer.from(existing, 'hex');
        return this.cachedMasterKey;
      }
      throw new CredentialStoreError(
        'CREDENTIAL_BACKEND_UNAVAILABLE',
        'Unable to initialize encrypted credential master key.',
      );
    }
  }

  getSync(account: string): string | null {
    const payload = readEncryptedPayloadSync(this.credentialsPath);
    const record = payload.entries[account];
    if (!record) {
      return null;
    }
    const key = this.loadMasterKeySync(false);
    if (!key) {
      throw new CredentialStoreError(
        'CREDENTIAL_UNREADABLE',
        'Master key is missing; stored credential cannot be decrypted.',
      );
    }
    return decryptCredentialEntry(key, account, record);
  }

  async get(account: string): Promise<string | null> {
    return await this.withChain(async () => this.getSync(account));
  }

  async set(account: string, secret: string): Promise<void> {
    await this.withChain(async () => {
      let key: Buffer | null;
      try {
        key = this.loadMasterKeySync(true);
      } catch (err: unknown) {
        if (
          this.envMasterKey === undefined &&
          err instanceof CredentialStoreError &&
          err.code === 'CREDENTIAL_UNREADABLE'
        ) {
          // REC-02: Recover from malformed on-disk `.master.key` (never when PROVIDER_MASTER_KEY env is set)
          quarantineCorruptFileSync(this.masterKeyPath);
          quarantineCorruptFileSync(this.credentialsPath);
          key = this.loadMasterKeySync(true);
        } else {
          throw err;
        }
      }
      if (!key) {
        throw new CredentialStoreError(
          'CREDENTIAL_BACKEND_UNAVAILABLE',
          'Encrypted credential master key is unavailable.',
        );
      }
      let payload: EncryptedCredentialsFilePayload;
      try {
        payload = readEncryptedPayloadSync(this.credentialsPath);
      } catch (err: unknown) {
        if (err instanceof CredentialStoreError && err.code === 'CREDENTIAL_UNREADABLE') {
          // REC-02: Quarantine malformed `.credentials.enc` and start clean
          quarantineCorruptFileSync(this.credentialsPath);
          payload = { version: 1, entries: {} };
        } else {
          throw err;
        }
      }
      payload.entries[account] = encryptCredentialEntry(key, account, secret);
      await writeFileAtomic0600(this.credentialsPath, `${JSON.stringify(payload, null, 2)}\n`);
    });
  }

  async delete(account: string): Promise<boolean> {
    return await this.withChain(async () => {
      if (!fs.existsSync(this.credentialsPath)) {
        return false;
      }
      let payload: EncryptedCredentialsFilePayload;
      try {
        payload = readEncryptedPayloadSync(this.credentialsPath);
      } catch (err: unknown) {
        if (err instanceof CredentialStoreError && err.code === 'CREDENTIAL_UNREADABLE') {
          // REC-02: Quarantine malformed `.credentials.enc` so remove/disconnect/delete unblock cleanly
          quarantineCorruptFileSync(this.credentialsPath);
          return true;
        }
        throw err;
      }
      if (!(account in payload.entries)) {
        return false;
      }
      delete payload.entries[account];
      await writeFileAtomic0600(this.credentialsPath, `${JSON.stringify(payload, null, 2)}\n`);
      return true;
    });
  }

  dispose(): void {
    if (this.cachedMasterKey !== null) {
      this.cachedMasterKey.fill(0);
      this.cachedMasterKey = null;
    }
  }

  toJSON(): { readonly backend: 'encrypted-file' } {
    return { backend: 'encrypted-file' };
  }

  [Symbol.for('nodejs.util.inspect.custom')](): string {
    return 'EncryptedFileCredentialBackend { backend: encrypted-file }';
  }
}
