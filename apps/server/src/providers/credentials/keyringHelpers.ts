import type { CredentialBackendKind } from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// OS Keyring Types, Platform Classification & Test Module Hook
// ---------------------------------------------------------------------------

export interface KeyringAsyncEntryLike {
  getPassword(): Promise<string | null | undefined>;
  setPassword(password: string): Promise<void>;
  deletePassword(): Promise<boolean | void>;
}

export interface KeyringModuleLike {
  AsyncEntry: new (
    service: string,
    username: string,
    target?: Record<string, unknown>,
  ) => KeyringAsyncEntryLike;
}

export const DEFAULT_KEYRING_SERVICE = 'monkeys-law';

let testKeyringModuleOverride: KeyringModuleLike | null | undefined = undefined;

/**
 * Swaps the optional `@napi-rs/keyring` module for deterministic unit tests.
 * Pass `null` to simulate an unavailable keyring; pass `undefined` to restore dynamic import.
 */
export function __setKeyringModuleForTests(mod: KeyringModuleLike | null | undefined): void {
  testKeyringModuleOverride = mod;
}

export function getTestKeyringModuleOverride(): KeyringModuleLike | null | undefined {
  return testKeyringModuleOverride;
}

export function getPlatformKeyringKind(
  platform: NodeJS.Platform = process.platform,
): CredentialBackendKind {
  if (platform === 'darwin') {
    return 'keychain';
  }
  if (platform === 'win32') {
    return 'credential-manager';
  }
  if (platform === 'linux') {
    return 'secret-service';
  }
  return 'unavailable';
}

export function isKeyringMissingEntryError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('no entry') ||
    msg.includes('noentry') ||
    msg.includes('not found') ||
    msg.includes('item cannot be found') ||
    msg.includes('element not found')
  );
}

export function isKeyringUnavailableError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('unavailable') ||
    msg.includes('dbus') ||
    msg.includes('secret service') ||
    msg.includes('no storage') ||
    msg.includes('cannot find package') ||
    msg.includes('err_module_not_found') ||
    msg.includes('keychain is locked') ||
    msg.includes('user interaction is not allowed')
  );
}

export function createKeyringEntry(
  mod: KeyringModuleLike,
  service: string,
  platform: NodeJS.Platform,
  account: string,
): KeyringAsyncEntryLike {
  // On Linux, pin strictly to `secret-service` (never volatile `keyutils`).
  if (platform === 'linux') {
    return new mod.AsyncEntry(service, account, {
      linux: { store: 'secret-service' },
    });
  }
  return new mod.AsyncEntry(service, account);
}
