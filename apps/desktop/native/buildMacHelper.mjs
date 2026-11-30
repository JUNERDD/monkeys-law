import { execFile } from 'node:child_process';
import { mkdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const compile = promisify(execFile);
const here = path.dirname(fileURLToPath(import.meta.url));
export const macHelperPath = path.resolve(
  here,
  '../node_modules/.cache/monkeys-law-native/monkeys-law-updater',
);

export async function buildMacHelper() {
  await mkdir(path.dirname(macHelperPath), { recursive: true });
  const output = macHelperPath + '.' + process.pid;
  try {
    await compile('/usr/bin/xcrun', [
      'clang',
      '-arch',
      'arm64',
      '-arch',
      'x86_64',
      '-mmacosx-version-min=11.0',
      '-fobjc-arc',
      '-Wall',
      '-Wextra',
      '-Werror',
      '-Os',
      '-framework',
      'AppKit',
      '-framework',
      'Foundation',
      '-framework',
      'Security',
      path.join(here, 'MacUpdateMain.m'),
      path.join(here, 'MacUpdatePrepare.m'),
      '-o',
      output,
    ]);
    await rename(output, macHelperPath);
  } finally {
    await rm(output, { force: true });
  }
}

if (import.meta.main) await buildMacHelper();
