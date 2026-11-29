import { isMainThread, parentPort } from 'node:worker_threads';
import {
  runStaticGate,
  verifyCompiledModCandidate,
  type DryRunVerifyOptions,
} from '@monkeys-law/compiler/verification';

// ---------------------------------------------------------------------------
// Isolated Zero-Key Verification Worker (Spawned Strictly with `{ env: {} }`)
//
// Security invariants:
// - NEVER receives any API key or network credentials.
// - NEVER makes network / fetch calls.
// - Runs ONLY pure AST staticGate + 20-tick headless QuickJS dry-run verification
//   off the server main thread so 30Hz simulation ticks never stall.
// ---------------------------------------------------------------------------

interface VerifyCandidateMessage {
  readonly id: number;
  readonly type: 'verify_candidate';
  readonly candidate: unknown;
  readonly options?: DryRunVerifyOptions;
}

interface StaticGateMessage {
  readonly id: number;
  readonly type: 'static_gate';
  readonly code: string;
}

interface InspectEnvMessage {
  readonly id: number;
  readonly type: 'inspect_env';
}

type WorkerRequestMessage = VerifyCandidateMessage | StaticGateMessage | InspectEnvMessage;

const port = parentPort;
if (port) {
  port.on('message', (raw: WorkerRequestMessage) => {
    void handleWorkerMessage(raw).then((response) => {
      port.postMessage(response);
    });
  });
}

async function handleWorkerMessage(msg: WorkerRequestMessage): Promise<unknown> {
  try {
    switch (msg.type) {
      case 'verify_candidate': {
        const result = await verifyCompiledModCandidate(msg.candidate, msg.options);
        return { id: msg.id, ok: true, result };
      }

      case 'static_gate': {
        const result = runStaticGate(msg.code);
        return { id: msg.id, ok: true, result };
      }

      case 'inspect_env': {
        return {
          id: msg.id,
          ok: true,
          result: {
            hasEnvLlmKey: process.env['LLM_API_KEY'] !== undefined,
            envKeyCount: Object.keys(process.env).length,
            isMainThread,
          },
        };
      }
    }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    return { id: msg.id, ok: false, error: message };
  }
}
