import { access, copyFile, mkdir, readdir, rename, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const scriptsDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(scriptsDir, '..');
const repoRoot = path.resolve(desktopDir, '../..');

export const HOST_SERVER_STAGE_DIR = path.join(
  desktopDir,
  'node_modules/.cache/monkeys-law-host-server',
);
export const EXPECTED_STAGED_FILES = Object.freeze([
  'compileWorker.mjs',
  'emscripten-module.wasm',
  'hostServer.mjs',
]);

async function loadEsbuild() {
  const probes = [
    () => {
      const reqServer = createRequire(path.join(repoRoot, 'apps/server/package.json'));
      const tsxPkg = reqServer.resolve('tsx/package.json');
      return createRequire(tsxPkg).resolve('esbuild');
    },
    () => {
      const reqWeb = createRequire(path.join(repoRoot, 'apps/web/package.json'));
      const vitePkg = reqWeb.resolve('vite/package.json');
      return createRequire(vitePkg).resolve('esbuild');
    },
    () => createRequire(import.meta.url).resolve('esbuild'),
  ];
  for (const probe of probes) {
    try {
      return await import(pathToFileURL(probe()).href);
    } catch {
      // Try next workspace resolver.
    }
  }
  throw new Error('Could not resolve esbuild from workspace dependencies.');
}

function resolveQuickJsWasmPath() {
  const reqSandbox = createRequire(path.join(repoRoot, 'packages/sandbox/package.json'));
  const qjsPkg = reqSandbox.resolve('quickjs-emscripten/package.json');
  const reqQjs = createRequire(qjsPkg);
  return reqQjs.resolve('@jitl/quickjs-wasmfile-release-sync/wasm');
}

async function assertInputsExist(paths) {
  for (const filePath of paths) {
    try {
      await access(filePath);
    } catch {
      throw new Error(
        `Missing build input "${filePath}". Build @monkeys-law/server before staging the embedded host server.`,
      );
    }
  }
}

export async function stageHostServer(outputDir = HOST_SERVER_STAGE_DIR) {
  const hostEntryPath = path.join(desktopDir, 'hostServerEntry.mjs');
  const serverFactoryDist = path.join(repoRoot, 'apps/server/dist/app/serverFactory.js');
  const compileWorkerDist = path.join(repoRoot, 'apps/server/dist/api/compileWorker.js');
  const wasmSourcePath = resolveQuickJsWasmPath();

  await assertInputsExist([hostEntryPath, serverFactoryDist, compileWorkerDist, wasmSourcePath]);

  const esbuild = await loadEsbuild();
  await mkdir(path.dirname(outputDir), { recursive: true });
  const tempDir = `${outputDir}.staging-${process.pid}-${Date.now()}`;
  await mkdir(tempDir, { recursive: true });

  const sharedBuildOptions = {
    bundle: true,
    platform: 'node',
    target: 'node24',
    format: 'esm',
    minifySyntax: true,
    sourcemap: false,
    // Keep Node built-ins and optional native/peer addons external; provide ESM createRequire for bundled CJS deps (ws, undici).
    external: ['node:*', 'bufferutil', 'utf-8-validate', '@napi-rs/keyring'],
    banner: {
      js: "import { createRequire as __mlCreateRequire } from 'node:module'; const require = __mlCreateRequire(import.meta.url);",
    },
    logLevel: 'warning',
  };

  try {
    await Promise.all([
      esbuild.build({
        ...sharedBuildOptions,
        entryPoints: [hostEntryPath],
        outfile: path.join(tempDir, 'hostServer.mjs'),
      }),
      esbuild.build({
        ...sharedBuildOptions,
        entryPoints: [compileWorkerDist],
        outfile: path.join(tempDir, 'compileWorker.mjs'),
      }),
      copyFile(wasmSourcePath, path.join(tempDir, 'emscripten-module.wasm')),
    ]);

    const files = (await readdir(tempDir)).sort();
    if (
      files.length !== EXPECTED_STAGED_FILES.length ||
      files.some((name, index) => name !== EXPECTED_STAGED_FILES[index])
    ) {
      throw new Error(
        `Unexpected staged host-server contents: [${files.join(', ')}]; expected [${EXPECTED_STAGED_FILES.join(', ')}].`,
      );
    }

    await rm(outputDir, { recursive: true, force: true });
    await rename(tempDir, outputDir);
    return { outputDir, files };
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const { outputDir, files } = await stageHostServer();
  console.log(`Staged embedded host server (${files.join(', ')}) -> ${outputDir}`);
}
