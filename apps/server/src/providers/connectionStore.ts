import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import {
  ServerConnectionsFileSchema,
  type LlmProvider,
  type ProviderAuthType,
  type ServerConnectionsFile,
} from '@monkeys-law/shared';

// ---------------------------------------------------------------------------
// Non-Secret Server Provider Connections Store (`connections.json` / Memory)
// ---------------------------------------------------------------------------

const CONNECTIONS_FILE_LIMIT_BYTES = 4 * 1024 * 1024;

export interface ConnectionMutationOutcome<T> {
  readonly next: ServerConnectionsFile;
  readonly result: T;
  readonly persist?: boolean;
  readonly beforeWrite?: () => Promise<void>;
  readonly rollback?: () => Promise<void>;
}

export function computeConfigurationId(input: {
  readonly protocol: LlmProvider;
  readonly baseUrl: string;
  readonly authType: ProviderAuthType;
}): string {
  return crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        protocol: input.protocol,
        baseUrl: input.baseUrl,
        authType: input.authType,
      }),
      'utf8',
    )
    .digest('hex')
    .slice(0, 32);
}

function emptyConnectionsFile(): ServerConnectionsFile {
  return {
    version: 1,
    defaultConnectionId: null,
    connections: [],
  };
}

function cloneConnectionsFile(file: ServerConnectionsFile): ServerConnectionsFile {
  return {
    version: 1,
    defaultConnectionId: file.defaultConnectionId,
    connections: file.connections.map((conn) => ({
      ...conn,
      customModels: [...conn.customModels],
      discoveredModels: conn.discoveredModels.map((m) => ({ ...m })),
    })),
  };
}

async function writeTextAtomic0600(filePath: string, content: string): Promise<void> {
  const dir = path.dirname(filePath);
  await fsp.mkdir(dir, { recursive: true, mode: 0o700 });
  await fsp.chmod(dir, 0o700).catch(() => undefined);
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

/**
 * Persists strictly secret-free `ServerConnectionsFile` metadata to `<dir>/connections.json`
 * with atomic `0o600` writes and a serialized per-store mutation chain.
 * When `filePath` is `null`, operates in pure in-memory mode (used for `:memory:` tests).
 */
export class ConnectionStore {
  readonly filePath: string | null;
  private state: ServerConnectionsFile;
  private chain: Promise<unknown> = Promise.resolve();

  constructor(filePath: string | null) {
    this.filePath = filePath !== null ? path.resolve(filePath) : null;
    this.state = this.loadInitialSync();
  }

  private loadInitialSync(): ServerConnectionsFile {
    if (this.filePath === null || !fs.existsSync(this.filePath)) {
      return emptyConnectionsFile();
    }
    const stat = fs.statSync(this.filePath);
    if (stat.size > CONNECTIONS_FILE_LIMIT_BYTES) {
      throw new Error(`Provider connections file exceeds ${CONNECTIONS_FILE_LIMIT_BYTES} bytes.`);
    }
    const rawText = fs.readFileSync(this.filePath, 'utf8');
    const parsedJson = JSON.parse(rawText) as unknown;
    return ServerConnectionsFileSchema.parse(parsedJson);
  }

  readSync(): ServerConnectionsFile {
    return cloneConnectionsFile(this.state);
  }

  async change<T>(
    mutator: (
      draft: ServerConnectionsFile,
    ) => Promise<ConnectionMutationOutcome<T>> | ConnectionMutationOutcome<T>,
  ): Promise<T> {
    const run = this.chain.then(async () => {
      const draft = cloneConnectionsFile(this.state);
      const outcome = await mutator(draft);
      const validatedNext = ServerConnectionsFileSchema.parse(outcome.next);

      if (outcome.beforeWrite) {
        await outcome.beforeWrite();
      }

      if (outcome.persist !== false && this.filePath !== null) {
        const serialized = `${JSON.stringify(validatedNext, null, 2)}\n`;
        if (Buffer.byteLength(serialized, 'utf8') > CONNECTIONS_FILE_LIMIT_BYTES) {
          if (outcome.rollback) {
            await outcome.rollback().catch(() => undefined);
          }
          throw new Error(
            `Serialized provider connections exceed ${CONNECTIONS_FILE_LIMIT_BYTES} bytes.`,
          );
        }
        try {
          await writeTextAtomic0600(this.filePath, serialized);
        } catch (err: unknown) {
          if (outcome.rollback) {
            await outcome.rollback().catch(() => undefined);
          }
          throw err;
        }
      }

      this.state = validatedNext;
      return outcome.result;
    });

    this.chain = run.then(
      () => undefined,
      () => undefined,
    );
    return await run;
  }
}
