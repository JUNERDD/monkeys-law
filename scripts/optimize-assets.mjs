#!/usr/bin/env node
/**
 * Offline asset optimization pipeline for Monkey's Law (`apps/web/public/`):
 *
 * 1. Converts raster art under `apps/web/public/art/**` (strictly excluding `/art/brand/*`)
 *    into single-format WebP via Python3 Pillow (`PIL`) and removes superseded `.png`/`.jpg`
 *    originals:
 *    - Opaque stage/keyart/story/card/crest assets: max width <= 1920px (tuned per category
 *      to stay comfortably within the <= 4.5 MiB art budget), WebP lossy method=6
 *    - Alpha foreground/parallax/portrait/weapon/event assets: preserved 8-bit RGBA WebP
 *      (quality=85, alpha_quality=100, method=6)
 * 2. Re-encodes `.mp3` files under `apps/web/public/audio/**` in place via `ffmpeg` (`libmp3lame`):
 *    - BGM tracks: 96kbps stereo 44.1kHz; trims `bgm-boss.mp3` and `bgm-story.mp3` to <= 40s
 *      (30.0s seamless loop fade) to honor the Web Audio PCM memory budget
 *    - Announcer & story narration tracks: 56kbps mono
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(SCRIPT_DIR, '..');
const PUBLIC_DIR = path.join(REPO_ROOT, 'apps/web/public');
const ART_DIR = path.join(PUBLIC_DIR, 'art');
const AUDIO_DIR = path.join(PUBLIC_DIR, 'audio');

const PYTHON_BIN = process.env.PYTHON_BIN || '/usr/bin/python3';
const FFMPEG_BIN = process.env.FFMPEG_BIN || 'ffmpeg';
const FFPROBE_BIN = process.env.FFPROBE_BIN || 'ffprobe';

const LONG_BGM_TRIM_SEC = 30.0;
const LONG_BGM_FADE_IN_SEC = 0.06;
const LONG_BGM_FADE_OUT_SEC = 1.6;
const TRIMMED_BGM_BASENAMES = new Set(['bgm-boss.mp3', 'bgm-story.mp3']);

function walkFiles(dir) {
  const results = [];
  const stack = [dir];
  while (stack.length > 0) {
    const current = stack.pop();
    if (!fs.existsSync(current)) continue;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile()) {
        results.push(full);
      }
    }
  }
  return results.sort();
}

function optimizeArtImages() {
  const pythonScript = `
import os, sys
from PIL import Image

art_dir = sys.argv[1]
brand_dir = os.path.normpath(os.path.join(art_dir, 'brand'))
converted = 0
bytes_before = 0
bytes_after = 0

def target_limits(rel_path, has_alpha):
    norm = rel_path.replace(os.sep, '/')
    if has_alpha:
        if norm.startswith('story/npc-'):
            return 384, 85
        return 1920, 85
    if norm.startswith('stages/stage-'):
        return 1440, 72
    if norm in ('story/world-map-kingdom.jpg', 'story/start-hero-keyart.jpg'):
        return 1440, 74
    if norm.startswith('story/'):
        return 1280, 72
    if norm.startswith('card-back-'):
        return 640, 76
    return 512, 78

for root, dirs, files in os.walk(art_dir):
    norm_root = os.path.normpath(root)
    if norm_root == brand_dir or norm_root.startswith(brand_dir + os.sep):
        continue
    dirs[:] = [d for d in sorted(dirs) if os.path.normpath(os.path.join(root, d)) != brand_dir]
    for fname in sorted(files):
        ext = os.path.splitext(fname)[1].lower()
        if ext not in ('.png', '.jpg', '.jpeg'):
            continue
        src = os.path.join(root, fname)
        rel = os.path.relpath(src, art_dir)
        dst = os.path.splitext(src)[0] + '.webp'
        before = os.path.getsize(src)
        bytes_before += before

        with Image.open(src) as im:
            has_alpha = im.mode in ('RGBA', 'LA', 'PA') or ('transparency' in im.info)
            max_w, quality = target_limits(rel, has_alpha)
            out_im = im.convert('RGBA' if has_alpha else 'RGB')
            if out_im.width > max_w:
                new_h = max(1, round(out_im.height * (max_w / out_im.width)))
                out_im = out_im.resize((max_w, new_h), Image.Resampling.LANCZOS)
            if has_alpha:
                out_im.save(dst, format='WEBP', quality=quality, alpha_quality=100, method=6)
            else:
                out_im.save(dst, format='WEBP', quality=quality, method=6)

        with Image.open(dst) as check_im:
            if has_alpha and check_im.mode != 'RGBA':
                raise RuntimeError(f'Lost alpha channel on {dst}: got {check_im.mode}')

        after = os.path.getsize(dst)
        bytes_after += after
        os.remove(src)
        converted += 1

print(f'[art] converted={converted} before={bytes_before} after={bytes_after}')
`;

  const res = spawnSync(PYTHON_BIN, ['-c', pythonScript, ART_DIR], {
    stdio: 'inherit',
  });
  if (res.status !== 0) {
    throw new Error(`Python Pillow image conversion failed with status ${res.status}`);
  }
}

function probeDurationSec(filePath) {
  const res = spawnSync(
    FFPROBE_BIN,
    [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'default=noprint_wrappers=1:nokey=1',
      filePath,
    ],
    { encoding: 'utf8' },
  );
  if (res.status !== 0) {
    throw new Error(`ffprobe failed for ${filePath}: ${res.stderr}`);
  }
  return Number.parseFloat(res.stdout.trim());
}

function optimizeAudioFiles() {
  const mp3Files = walkFiles(AUDIO_DIR).filter((f) => f.toLowerCase().endsWith('.mp3'));
  let bytesBefore = 0;
  let bytesAfter = 0;

  for (const filePath of mp3Files) {
    const rel = path.relative(AUDIO_DIR, filePath).split(path.sep).join('/');
    const base = path.basename(filePath);
    const isBgm = rel.startsWith('bgm/');
    const shouldTrim = isBgm && TRIMMED_BGM_BASENAMES.has(base);

    const before = fs.statSync(filePath).size;
    bytesBefore += before;

    const tmpPath = `${filePath}.opt.tmp.mp3`;
    const args = ['-y', '-v', 'error', '-i', filePath];

    if (isBgm) {
      if (shouldTrim) {
        const currentDuration = probeDurationSec(filePath);
        const targetSec = Math.min(currentDuration, LONG_BGM_TRIM_SEC);
        const fadeOutStart = Math.max(0, targetSec - LONG_BGM_FADE_OUT_SEC);
        args.push(
          '-t',
          targetSec.toFixed(3),
          '-af',
          `afade=t=in:st=0:d=${LONG_BGM_FADE_IN_SEC},afade=t=out:st=${fadeOutStart.toFixed(3)}:d=${LONG_BGM_FADE_OUT_SEC}`,
        );
      }
      args.push(
        '-vn',
        '-map_metadata',
        '-1',
        '-ac',
        '2',
        '-ar',
        '44100',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '96k',
        tmpPath,
      );
    } else {
      args.push(
        '-vn',
        '-map_metadata',
        '-1',
        '-ac',
        '1',
        '-c:a',
        'libmp3lame',
        '-b:a',
        '56k',
        tmpPath,
      );
    }

    const res = spawnSync(FFMPEG_BIN, args, { stdio: 'inherit' });
    if (res.status !== 0) {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      throw new Error(`ffmpeg failed for ${filePath} with status ${res.status}`);
    }

    fs.renameSync(tmpPath, filePath);
    const after = fs.statSync(filePath).size;
    bytesAfter += after;

    if (shouldTrim) {
      const dur = probeDurationSec(filePath);
      if (dur > 40.0) {
        throw new Error(`Expected ${base} duration <= 40.0s, got ${dur.toFixed(2)}s`);
      }
      console.log(
        `[audio] trimmed ${base} -> ${dur.toFixed(2)}s (${(after / 1024).toFixed(1)} KiB)`,
      );
    }
  }

  console.log(`[audio] processed=${mp3Files.length} before=${bytesBefore} after=${bytesAfter}`);
}

optimizeArtImages();
optimizeAudioFiles();
