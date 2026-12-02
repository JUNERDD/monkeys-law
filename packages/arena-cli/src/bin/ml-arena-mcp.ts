#!/usr/bin/env node
import { redactSecrets } from '@monkeys-law/shared';
import { runMcpStdio } from '../mcpStdio.js';

runMcpStdio()
  .then(() => {
    process.exitCode = 0;
  })
  .catch((err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    process.stderr.write(`${redactSecrets(raw)}\n`);
    process.exitCode = 1;
  });
