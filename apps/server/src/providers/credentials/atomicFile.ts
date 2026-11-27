import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';

// ---------------------------------------------------------------------------
// Atomic 0o600 Credential File Helpers & Corrupt File Quarantine
// ---------------------------------------------------------------------------

export async function ensureSecureDir(dirPath: string): Promise<void> {
  await fsp.mkdir(dirPath, { recursive: true, mode: 0o700 });
  await fsp.chmod(dirPath, 0o700).catch(() => undefined);
}

export function quarantineCorruptFileSync(filePath: string): void {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const corruptPath = `${filePath}.corrupt`;
  try {
    try {
      fs.chmodSync(filePath, 0o600);
    } catch {
      // Best-effort preserve 0600 on quarantined file
    }
    fs.renameSync(filePath, corruptPath);
    try {
      fs.chmodSync(corruptPath, 0o600);
    } catch {
      // Best-effort preserve 0600 on quarantined file
    }
  } catch {
    try {
      fs.unlinkSync(filePath);
    } catch {
      // Ignore best-effort cleanup errors
    }
  }
}

export async function writeFileAtomic0600(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await ensureSecureDir(dir);
  const tmpPath = path.join(
    dir,
    `.${path.basename(filePath)}.${process.pid}.${crypto.randomBytes(6).toString('hex')}.tmp`,
  );
  let handle: fsp.FileHandle | null = null;
  try {
    handle = await fsp.open(tmpPath, 'wx', 0o600);
    await handle.writeFile(content, { encoding: 'utf8' });
    await handle.sync();
    await handle.close();
    handle = null;
    await fsp.chmod(tmpPath, 0o600);
    await fsp.rename(tmpPath, filePath);
  } catch (err: unknown) {
    if (handle !== null) {
      try {
        await handle.close();
      } catch {
        // Ignore cleanup errors
      }
    }
    try {
      await fsp.unlink(tmpPath);
    } catch {
      // Ignore cleanup errors
    }
    throw err;
  }
}
