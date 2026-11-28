import fs from 'node:fs';
import path from 'node:path';
import type { ContentEncodingVariant } from './staticHeaders.js';

export const PRECOMPRESSED_SKIP_EXTENSIONS: ReadonlySet<string> = new Set<string>([
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
  '.gif',
  '.avif',
  '.mp3',
  '.m4a',
  '.aac',
  '.ogg',
  '.woff2',
  '.woff',
  '.br',
  '.gz',
]);

const QVALUE_RE = /^(?:0(?:\.\d{1,3})?|1(?:\.0{1,3})?)$/;

export interface AcceptedEncodings {
  readonly br: boolean;
  readonly gzip: boolean;
}

export interface PrecompressionResult {
  readonly filePath: string;
  readonly stat: fs.Stats;
  readonly encoding: ContentEncodingVariant;
  readonly compressible: boolean;
}

export type ContainedPathResult =
  | { readonly kind: 'resolved'; readonly filePath: string }
  | { readonly kind: 'missing'; readonly candidatePath: string }
  | { readonly kind: 'forbidden' };

export function isPathStrictlyInside(targetPath: string, rootDir: string): boolean {
  return targetPath === rootDir || targetPath.startsWith(`${rootDir}${path.sep}`);
}

export async function resolveContainedPath(
  realRootDir: string,
  relativePath: string,
): Promise<ContainedPathResult> {
  const candidatePath = path.resolve(realRootDir, relativePath);
  if (!isPathStrictlyInside(candidatePath, realRootDir)) {
    return { kind: 'forbidden' };
  }
  try {
    const realCandidate = await fs.promises.realpath(candidatePath);
    if (!isPathStrictlyInside(realCandidate, realRootDir)) {
      return { kind: 'forbidden' };
    }
    return { kind: 'resolved', filePath: realCandidate };
  } catch (err: unknown) {
    const code = (err as NodeJS.ErrnoException | undefined)?.code;
    if (code === 'ENOENT' || code === 'ENOTDIR') {
      return { kind: 'missing', candidatePath };
    }
    return { kind: 'forbidden' };
  }
}

export function isCompressibleExtension(ext: string): boolean {
  return !PRECOMPRESSED_SKIP_EXTENSIONS.has(ext.toLowerCase());
}

/**
 * Parses `Accept-Encoding` quality values per RFC 9110 §12.5.3.
 * Only permits `br` or `gzip` when their effective `q > 0`.
 */
export function parseAcceptEncoding(header: string | string[] | undefined): AcceptedEncodings {
  if (header === undefined) {
    return { br: false, gzip: false };
  }
  const raw = Array.isArray(header) ? header.join(',') : header;
  if (raw.trim().length === 0) {
    return { br: false, gzip: false };
  }

  const weights = new Map<string, number>();
  for (const part of raw.split(',')) {
    const segments = part.split(';');
    const coding = segments[0]?.trim().toLowerCase() ?? '';
    if (coding.length === 0) {
      continue;
    }

    let q = 1;
    let valid = true;
    for (let i = 1; i < segments.length; i += 1) {
      const param = segments[i]?.trim() ?? '';
      const qMatch = /^q\s*=\s*(.+)$/i.exec(param);
      if (!qMatch) {
        continue;
      }
      const rawQ = qMatch[1]?.trim() ?? '';
      if (!QVALUE_RE.test(rawQ)) {
        valid = false;
        break;
      }
      q = Number(rawQ);
    }

    if (!valid) {
      continue;
    }

    const prev = weights.get(coding);
    weights.set(coding, prev === undefined ? q : Math.max(prev, q));
  }

  const wildcardQ = weights.get('*') ?? 0;
  const brQ = weights.has('br') ? (weights.get('br') ?? 0) : wildcardQ;
  const gzipQ = weights.has('gzip')
    ? (weights.get('gzip') ?? 0)
    : weights.has('x-gzip')
      ? (weights.get('x-gzip') ?? 0)
      : wildcardQ;

  return { br: brQ > 0, gzip: gzipQ > 0 };
}

/**
 * Resolves a build-time `.br` or `.gz` companion file strictly inside `realRootDir`.
 * Prefers `.br` over `.gz` when permitted; skips lookup whenever `Range` is present
 * or when serving already-compressed media/font extensions.
 */
export async function resolvePrecompressedCandidate(params: {
  readonly origFilePath: string;
  readonly origStat: fs.Stats;
  readonly ext: string;
  readonly realRootDir: string;
  readonly acceptEncodingHeader: string | string[] | undefined;
  readonly hasRangeHeader: boolean;
}): Promise<PrecompressionResult> {
  const compressible = isCompressibleExtension(params.ext);
  if (!compressible || params.hasRangeHeader) {
    return {
      filePath: params.origFilePath,
      stat: params.origStat,
      encoding: 'identity',
      compressible,
    };
  }

  const accepted = parseAcceptEncoding(params.acceptEncodingHeader);
  const candidates: Array<'br' | 'gz'> = [];
  if (accepted.br) {
    candidates.push('br');
  }
  if (accepted.gzip) {
    candidates.push('gz');
  }

  for (const enc of candidates) {
    const companionPath = `${params.origFilePath}.${enc}`;
    try {
      const realCompanion = await fs.promises.realpath(companionPath);
      if (!isPathStrictlyInside(realCompanion, params.realRootDir)) {
        // Symlink escapes STATIC_WEB_DIR -> refuse companion without reading outside target
        continue;
      }
      const companionStat = await fs.promises.stat(realCompanion);
      if (companionStat.isFile() && companionStat.size > 0) {
        return {
          filePath: realCompanion,
          stat: companionStat,
          encoding: enc,
          compressible,
        };
      }
    } catch {
      // Missing or unreadable companion -> fall through to next encoding or identity
    }
  }

  return {
    filePath: params.origFilePath,
    stat: params.origStat,
    encoding: 'identity',
    compressible,
  };
}
