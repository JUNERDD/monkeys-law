import { readdir, readFile, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants as zlibConstants, gzip } from 'node:zlib';
import type { Plugin, ResolvedConfig } from 'vite';

const brotliCompressAsync = promisify(brotliCompress);
const gzipAsync = promisify(gzip);

const COMPRESSIBLE_EXTENSIONS = new Set(['.js', '.css', '.svg', '.json', '.webmanifest']);

async function collectCompressibleFiles(rootDir: string): Promise<string[]> {
  const results: string[] = [];
  const stack: string[] = [rootDir];

  while (stack.length > 0) {
    const dir = stack.pop();
    if (!dir) continue;
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(fullPath);
        continue;
      }
      if (!entry.isFile()) continue;
      const lower = entry.name.toLowerCase();
      if (lower.endsWith('.br') || lower.endsWith('.gz')) continue;
      if (COMPRESSIBLE_EXTENSIONS.has(path.extname(lower))) {
        results.push(fullPath);
      }
    }
  }

  return results;
}

async function removeIfExists(filePath: string): Promise<void> {
  try {
    await unlink(filePath);
  } catch (err: unknown) {
    if (
      err &&
      typeof err === 'object' &&
      'code' in err &&
      (err as { code?: unknown }).code === 'ENOENT'
    ) {
      return;
    }
    throw err;
  }
}

async function emitCompressedCompanions(filePath: string): Promise<void> {
  const raw = await readFile(filePath);
  if (raw.byteLength === 0) {
    await Promise.all([removeIfExists(`${filePath}.br`), removeIfExists(`${filePath}.gz`)]);
    return;
  }

  const [brBuffer, gzBuffer] = await Promise.all([
    brotliCompressAsync(raw, {
      params: {
        [zlibConstants.BROTLI_PARAM_MODE]: zlibConstants.BROTLI_MODE_TEXT,
        [zlibConstants.BROTLI_PARAM_QUALITY]: 11,
        [zlibConstants.BROTLI_PARAM_SIZE_HINT]: raw.byteLength,
      },
    }),
    gzipAsync(raw, { level: 9 }),
  ]);

  const tasks: Promise<void>[] = [];
  if (brBuffer.byteLength < raw.byteLength) {
    tasks.push(writeFile(`${filePath}.br`, brBuffer));
  } else {
    tasks.push(removeIfExists(`${filePath}.br`));
  }

  if (gzBuffer.byteLength < raw.byteLength) {
    tasks.push(writeFile(`${filePath}.gz`, gzBuffer));
  } else {
    tasks.push(removeIfExists(`${filePath}.gz`));
  }

  await Promise.all(tasks);
}

/**
 * Zero-dependency build-time precompression plugin emitting `.br` and `.gz` companion files
 * alongside compressible static assets in `dist/` whenever the compressed output is smaller.
 */
export function precompressAssetsPlugin(): Plugin {
  let outDir = '';

  return {
    name: 'monkeys-law-precompress-assets',
    apply: 'build',
    configResolved(config: ResolvedConfig) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      if (!outDir) return;
      const files = await collectCompressibleFiles(outDir);
      await Promise.all(files.map((filePath) => emitCompressedCompanions(filePath)));
    },
  };
}
