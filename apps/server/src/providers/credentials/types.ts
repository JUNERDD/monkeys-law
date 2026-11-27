import type { CredentialBackendStatus } from '@monkeys-law/shared';
import type { CredentialBackendMode } from '../../config.js';

// ---------------------------------------------------------------------------
// Credential Backend Contracts & Error Types
// ---------------------------------------------------------------------------

export type CredentialStoreErrorCode = 'CREDENTIAL_BACKEND_UNAVAILABLE' | 'CREDENTIAL_UNREADABLE';

export class CredentialStoreError extends Error {
  readonly code: CredentialStoreErrorCode;

  constructor(code: CredentialStoreErrorCode, message: string) {
    super(message);
    this.name = 'CredentialStoreError';
    this.code = code;
  }
}

export interface CredentialBackend {
  status(): CredentialBackendStatus;
  get(account: string): Promise<string | null>;
  set(account: string, secret: string): Promise<void>;
  delete(account: string): Promise<boolean>;
  /** Synchronous read when supported (`memory` & `encrypted-file`) for sync server startup. */
  getSync?(account: string): string | null;
  /** Optional async initialization / availability probe (called in `server.listen()`). */
  probe?(): Promise<CredentialBackendStatus>;
  /** Zeroes any in-memory key material on server shutdown. */
  dispose?(): void;
}

export interface CreateCredentialBackendOptions {
  readonly mode: CredentialBackendMode;
  readonly dataDir: string | null;
  readonly masterKey?: string;
}

export function providerCredentialAccount(connectionId: string): string {
  return `provider:${connectionId}`;
}
