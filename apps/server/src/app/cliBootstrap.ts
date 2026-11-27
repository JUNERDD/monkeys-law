import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMonkeysLawServer } from './serverFactory.js';

// ---------------------------------------------------------------------------
// Standalone CLI Entrypoint Helpers (`pnpm --filter @monkeys-law/server start` / `dev`)
// ---------------------------------------------------------------------------

export function loadOptionalDotEnv(entryFileUrl: string): void {
  const candidates = [
    path.resolve(process.cwd(), '.env'),
    path.resolve(path.dirname(fileURLToPath(entryFileUrl)), '..', '..', '..', '.env'),
  ];
  const seen = new Set<string>();
  for (const envPath of candidates) {
    if (seen.has(envPath)) {
      continue;
    }
    seen.add(envPath);
    if (fs.existsSync(envPath)) {
      try {
        process.loadEnvFile(envPath);
      } catch {
        // Ignore malformed or unreadable optional .env
      }
      break;
    }
  }
}

export function isDirectCliExecution(entryFileUrl: string): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  try {
    const resolvedEntry = fs.realpathSync(path.resolve(entry));
    const resolvedSelf = fs.realpathSync(fileURLToPath(entryFileUrl));
    return resolvedEntry === resolvedSelf;
  } catch {
    return path.resolve(entry) === path.resolve(fileURLToPath(entryFileUrl));
  }
}

export function startCliServer(entryFileUrl: string): void {
  loadOptionalDotEnv(entryFileUrl);

  const server = createMonkeysLawServer({
    logger: (line) => {
      console.error(line);
    },
  });

  const handleShutdown = (signalName: string): void => {
    console.log(`[monkeys-law/server] Received ${signalName}, wiping vaults & shutting down...`);
    void server.close().finally(() => {
      process.exit(0);
    });
  };

  process.once('SIGINT', () => handleShutdown('SIGINT'));
  process.once('SIGTERM', () => handleShutdown('SIGTERM'));

  void server
    .listen()
    .then((bound) => {
      const activeSaved = server.providerService.getActivePlatformProvider();
      const modeLabel = activeSaved
        ? `platform_free (${activeSaved.connectionName} / ${activeSaved.provider})`
        : server.quotaManager.hasPlatformPoolConfigured()
          ? `platform_free (${server.config.llmProvider})`
          : 'fallback_only (no LLM_API_KEY / OPENCODE_API_KEY configured)';
      console.log(
        `[monkeys-law/server] Listening on ${bound.baseUrl} (WS: ${bound.wsUrl}) | mode=${modeLabel} | trustProxyHops=${server.config.trustProxyHops}`,
      );
    })
    .catch((err: unknown) => {
      console.error('[monkeys-law/server] Failed to start:', err);
      void server.close().finally(() => {
        process.exit(1);
      });
    });
}
