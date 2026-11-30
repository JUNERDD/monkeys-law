import { createPublicKey, KeyObject, verify } from 'node:crypto';
import { RELEASE_TARGETS } from './releaseTargets.mjs';

// Sign the UTF-8 bytes of this JSON array without indentation or a trailing newline.
export function installerSignaturePayload(version, target, installer) {
  if (
    typeof version !== 'string' ||
    !version.length ||
    !RELEASE_TARGETS.some(({ key }) => key === target?.key) ||
    !Number.isSafeInteger(installer?.bytes) ||
    installer.bytes < 1 ||
    typeof installer.sha256 !== 'string' ||
    !/^[0-9a-f]{64}$/.test(installer.sha256)
  ) {
    throw new Error('Invalid desktop update identity.');
  }
  return Buffer.from(
    JSON.stringify([
      'desktop-update-v1',
      'cc.monkeyslaw.client',
      version,
      target.key,
      installer.bytes,
      installer.sha256,
    ]),
    'utf8',
  );
}

export function verifyInstallerSignature(version, target, installer, publicKey) {
  const encoded = installer?.signature;
  if (typeof encoded !== 'string' || encoded.length !== 88) return false;
  const signature = Buffer.from(encoded, 'base64');
  if (signature.length !== 64 || signature.toString('base64') !== encoded) return false;
  try {
    const key = publicKey instanceof KeyObject ? publicKey : createPublicKey(publicKey);
    return (
      key.type === 'public' &&
      key.asymmetricKeyType === 'ed25519' &&
      verify(null, installerSignaturePayload(version, target, installer), key, signature)
    );
  } catch {
    return false;
  }
}
