#!/usr/bin/env node
import { redactSecrets } from '@monkeys-law/shared';
import { runCli } from '../cli.js';

runCli(process.argv.slice(2))
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    const raw = err instanceof Error ? err.message : String(err);
    process.stderr.write(`${redactSecrets(raw)}\n`);
    process.exitCode = 1;
  });
