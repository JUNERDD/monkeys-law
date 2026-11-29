import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ANNOUNCER_AUDIO_PATHS,
  ANNOUNCER_AUDIO_PATHS_ZH,
  ARENA_EVENT_CATALOG,
  BGM_AUDIO_PATHS,
  ENEMY_ARCHETYPE_CATALOG,
  FIGHTER_CATALOG,
  MAP_CATALOG,
  STORY_INTRO_AUDIO_PATHS,
  STORY_INTRO_AUDIO_PATHS_ZH,
  WEAPON_CATALOG,
} from '@monkeys-law/shared';
import { describe, expect, it } from 'vitest';
import { FOLEY_BANK_PATH, FOLEY_SLICES } from '../src/audio/foleyCatalog.js';

const TESTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(TESTS_DIR, '..');
const REPO_ROOT = path.resolve(WEB_DIR, '../..');
const PUBLIC_DIR = path.join(WEB_DIR, 'public');

const ASSET_LITERAL_RE = /(["'`])(\/(?:art|audio)\/[A-Za-z0-9._/-]+)\1/g;
const HTML_PUBLIC_REF_RE = /\b(?:href|content)=(["'])(\/[A-Za-z0-9._/-]+)\1/g;

function walkFiles(dir: string, predicate: (filePath: string) => boolean): string[] {
  const out: string[] = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop()!;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const fullPath = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === 'dist') {
          continue;
        }
        stack.push(fullPath);
      } else if (entry.isFile() && predicate(fullPath)) {
        out.push(fullPath);
      }
    }
  }
  return out.sort();
}

function stripNonCodeComments(source: string): string {
  const withoutBlocks = source.replace(/\/\*[\s\S]*?\*\//g, '');
  return withoutBlocks
    .split('\n')
    .map((line) => {
      if (/^\s*\/\//.test(line)) return '';
      const commentIdx = line.search(/\s\/\//);
      return commentIdx >= 0 ? line.slice(0, commentIdx) : line;
    })
    .join('\n');
}

function collectPublicAssetPaths(): string[] {
  return walkFiles(PUBLIC_DIR, () => true)
    .map((fullPath) => `/${path.relative(PUBLIC_DIR, fullPath).split(path.sep).join('/')}`)
    .sort();
}

function collectReferencedAssetPaths(): Set<string> {
  const sourceFiles = [
    ...walkFiles(
      path.join(WEB_DIR, 'src'),
      (filePath) =>
        (filePath.endsWith('.ts') || filePath.endsWith('.tsx')) &&
        !filePath.endsWith('.test.ts') &&
        !filePath.endsWith('.test.tsx'),
    ),
    ...walkFiles(
      path.join(REPO_ROOT, 'packages/shared/src'),
      (filePath) => filePath.endsWith('.ts') && !filePath.endsWith('.test.ts'),
    ),
    path.join(WEB_DIR, 'index.html'),
  ];

  const referenced = new Set<string>();
  for (const filePath of sourceFiles) {
    const raw = fs.readFileSync(filePath, 'utf8');
    const content = filePath.endsWith('.html') ? raw : stripNonCodeComments(raw);
    for (const match of content.matchAll(ASSET_LITERAL_RE)) {
      const assetPath = match[2];
      if (assetPath) referenced.add(assetPath);
    }
    if (filePath.endsWith('.html')) {
      for (const match of content.matchAll(HTML_PUBLIC_REF_RE)) {
        const publicPath = match[2];
        if (
          publicPath &&
          (publicPath.startsWith('/art/') ||
            publicPath.startsWith('/audio/') ||
            publicPath === '/manifest.webmanifest')
        ) {
          referenced.add(publicPath);
        }
      }
    }
  }

  const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
  if (fs.existsSync(manifestPath)) {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      readonly icons?: readonly { readonly src?: unknown }[];
    };
    for (const icon of manifest.icons ?? []) {
      if (typeof icon.src === 'string' && icon.src.startsWith('/')) {
        referenced.add(icon.src);
      }
    }
  }

  return referenced;
}

function collectCatalogAssetPaths(): string[] {
  const paths = new Set<string>([
    ...FIGHTER_CATALOG.map((f) => f.portraitPath),
    ...ENEMY_ARCHETYPE_CATALOG.map((e) => e.portraitPath),
    ...MAP_CATALOG.map((m) => m.artPath),
    ...WEAPON_CATALOG.map((w) => w.iconPath),
    ...ARENA_EVENT_CATALOG.map((e) => e.artPath),
    ...Object.values(ANNOUNCER_AUDIO_PATHS),
    ...Object.values(ANNOUNCER_AUDIO_PATHS_ZH),
    ...Object.values(BGM_AUDIO_PATHS),
    ...Object.values(STORY_INTRO_AUDIO_PATHS),
    ...Object.values(STORY_INTRO_AUDIO_PATHS_ZH),
  ]);
  return Array.from(paths).sort();
}

describe('public static asset lifecycle hygiene', () => {
  const onDiskPaths = collectPublicAssetPaths();
  const onDiskSet = new Set(onDiskPaths);
  const referencedPaths = collectReferencedAssetPaths();

  it('packs distinct, audible PCM slices with clean cut points inside the shipped foley bank', () => {
    const bank = fs.readFileSync(path.join(PUBLIC_DIR, FOLEY_BANK_PATH));
    expect(bank.toString('ascii', 8, 12)).toBe('WAVE');
    // Locate chunks independently of optional RIFF metadata.
    const chunks = new Map<string, Buffer>();
    for (let i = 12; i + 8 <= bank.length;) {
      const size = bank.readUInt32LE(i + 4);
      chunks.set(bank.toString('ascii', i, i + 4), bank.subarray(i + 8, i + 8 + size));
      i += 8 + size + (size & 1);
    }
    const format = chunks.get('fmt ')!;
    expect(format.readUInt16LE(0)).toBe(1);
    expect(format.readUInt16LE(2)).toBe(1);
    expect(format.readUInt16LE(14)).toBe(16);
    const rate = format.readUInt32LE(4);
    const pcm = chunks.get('data')!;
    let previousEnd = 0;
    for (const [name, cue] of Object.entries(FOLEY_SLICES)) {
      const start = Math.round(cue.offset * rate);
      const end = Math.round((cue.offset + cue.duration) * rate);
      expect(start, name).toBeGreaterThanOrEqual(previousEnd);
      expect(2 * end, name).toBeLessThanOrEqual(pcm.length);
      expect(Math.abs(pcm.readInt16LE(2 * start)), name).toBeLessThan(64);
      expect(Math.abs(pcm.readInt16LE(2 * (end - 1))), name).toBeLessThan(64);
      let peak = 0;
      for (let frame = start; frame < end; frame++)
        peak = Math.max(peak, Math.abs(pcm.readInt16LE(2 * frame)));
      expect(peak, name).toBeGreaterThan(1000);
      previousEnd = end;
    }
  });

  it('uses a distinct portrait for every fighter and campaign archetype', () => {
    const roster = [...FIGHTER_CATALOG, ...ENEMY_ARCHETYPE_CATALOG];
    const portraits = roster.map(({ portraitPath }) => portraitPath);
    expect(new Set(portraits).size).toBe(roster.length);
  });

  it('keeps every catalog-declared art and audio path backed by a non-empty file in apps/web/public', () => {
    const missingOrEmpty = collectCatalogAssetPaths().filter((assetPath) => {
      const fullPath = path.join(PUBLIC_DIR, assetPath.slice(1));
      return !fs.existsSync(fullPath) || fs.statSync(fullPath).size === 0;
    });
    expect(missingOrEmpty).toEqual([]);
  });

  it('keeps every source-referenced /art and /audio path backed by a file on disk (no 404s)', () => {
    const missing = Array.from(referencedPaths)
      .filter((assetPath) => !onDiskSet.has(assetPath))
      .sort();
    expect(missing).toEqual([]);
  });

  it('contains zero orphaned or superseded static files in apps/web/public', () => {
    const orphaned = onDiskPaths.filter((assetPath) => !referencedPaths.has(assetPath));
    expect(orphaned).toEqual([]);
  });

  it('tracks manifest.webmanifest and /art/brand/*.png icons with 1:1 coverage', () => {
    for (const expectedBrandAsset of [
      '/manifest.webmanifest',
      '/art/brand/apple-touch-icon.png',
      '/art/brand/icon-192.png',
      '/art/brand/icon-512.png',
      '/art/brand/og-cover.png',
    ]) {
      expect(referencedPaths.has(expectedBrandAsset)).toBe(true);
      expect(onDiskSet.has(expectedBrandAsset)).toBe(true);
      const fullPath = path.join(PUBLIC_DIR, expectedBrandAsset.slice(1));
      expect(fs.statSync(fullPath).size).toBeGreaterThan(0);
    }
  });
});
