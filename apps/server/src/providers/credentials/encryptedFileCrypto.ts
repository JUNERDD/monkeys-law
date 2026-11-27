import crypto from 'node:crypto';
import fs from 'node:fs';
import { CredentialStoreError } from './types.js';

// ---------------------------------------------------------------------------
// AES-256-GCM Credential Crypto & Encrypted File Payload Validation
// ---------------------------------------------------------------------------

export interface EncryptedEntryRecord {
  readonly iv: string;
  readonly tag: string;
  readonly ct: string;
}

export interface EncryptedCredentialsFilePayload {
  readonly version: 1;
  readonly entries: Record<string, EncryptedEntryRecord>;
}

const MAX_CREDENTIAL_FILE_BYTES = 4 * 1024 * 1024;
const AES_GCM_IV_BYTES = 12;
const AES_GCM_TAG_BYTES = 16;
const MASTER_KEY_SCRYPT_SALT = 'monkeys-law-provider-master-key-v1';

export function deriveMasterKeyBuffer(raw: string): Buffer {
  const trimmed = raw.trim();
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) {
    return Buffer.from(trimmed, 'hex');
  }
  const b64 = Buffer.from(trimmed, 'base64');
  if (b64.byteLength === 32 && b64.toString('base64') === trimmed) {
    return b64;
  }
  return crypto.scryptSync(trimmed, MASTER_KEY_SCRYPT_SALT, 32, {
    N: 16384,
    r: 8,
    p: 1,
  });
}

export function readEncryptedPayloadSync(credentialsPath: string): EncryptedCredentialsFilePayload {
  if (!fs.existsSync(credentialsPath)) {
    return { version: 1, entries: {} };
  }
  const stat = fs.statSync(credentialsPath);
  if (stat.size > MAX_CREDENTIAL_FILE_BYTES) {
    throw new CredentialStoreError(
      'CREDENTIAL_UNREADABLE',
      'Encrypted credential file exceeds safety size limit.',
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(credentialsPath, 'utf8')) as unknown;
  } catch {
    throw new CredentialStoreError(
      'CREDENTIAL_UNREADABLE',
      'Encrypted credential file contains invalid JSON.',
    );
  }
  const obj = parsed as { version?: unknown; entries?: unknown };
  if (
    obj === null ||
    typeof obj !== 'object' ||
    obj.version !== 1 ||
    obj.entries === null ||
    typeof obj.entries !== 'object' ||
    Array.isArray(obj.entries)
  ) {
    throw new CredentialStoreError(
      'CREDENTIAL_UNREADABLE',
      'Encrypted credential file schema is invalid.',
    );
  }
  return {
    version: 1,
    entries: { ...(obj.entries as Record<string, EncryptedEntryRecord>) },
  };
}

export function encryptCredentialEntry(
  key: Buffer,
  account: string,
  plaintext: string,
): EncryptedEntryRecord {
  const iv = crypto.randomBytes(AES_GCM_IV_BYTES);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv, {
    authTagLength: AES_GCM_TAG_BYTES,
  });
  cipher.setAAD(Buffer.from(account, 'utf8'));
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ct: encrypted.toString('base64'),
  };
}

export function decryptCredentialEntry(
  key: Buffer,
  account: string,
  record: EncryptedEntryRecord,
): string {
  if (
    typeof record?.iv !== 'string' ||
    typeof record?.tag !== 'string' ||
    typeof record?.ct !== 'string'
  ) {
    throw new CredentialStoreError(
      'CREDENTIAL_UNREADABLE',
      'Encrypted credential record is malformed.',
    );
  }
  try {
    const iv = Buffer.from(record.iv, 'base64');
    const tag = Buffer.from(record.tag, 'base64');
    const ct = Buffer.from(record.ct, 'base64');
    if (iv.byteLength !== AES_GCM_IV_BYTES || tag.byteLength !== AES_GCM_TAG_BYTES) {
      throw new Error('invalid_iv_or_tag');
    }
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv, {
      authTagLength: AES_GCM_TAG_BYTES,
    });
    decipher.setAAD(Buffer.from(account, 'utf8'));
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(ct), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    throw new CredentialStoreError(
      'CREDENTIAL_UNREADABLE',
      'Stored credential could not be decrypted (wrong master key or tampered ciphertext).',
    );
  }
}
