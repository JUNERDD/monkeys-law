import { createInterface } from 'node:readline';
import { isPlainRecord, redactSecrets } from '@monkeys-law/shared';
import { dispatchArenaMcpTool, type McpDispatchContext } from './mcpDispatch.js';
import { ARENA_MCP_TOOLS } from './mcpToolDefs.js';

export const MCP_PROTOCOL_VERSION = '2025-03-26';

export interface McpStdioOptions extends McpDispatchContext {
  readonly stdin?: NodeJS.ReadableStream;
  readonly stdout?: NodeJS.WritableStream;
  readonly stderr?: NodeJS.WritableStream;
}

type JsonRpcId = string | number | null;

function writeJsonRpc(stdout: NodeJS.WritableStream, payload: Record<string, unknown>): void {
  stdout.write(`${JSON.stringify(payload)}\n`);
}

function sendResult(stdout: NodeJS.WritableStream, id: JsonRpcId, result: unknown): void {
  writeJsonRpc(stdout, { jsonrpc: '2.0', id, result });
}

function sendRpcError(
  stdout: NodeJS.WritableStream,
  id: JsonRpcId,
  code: number,
  message: string,
): void {
  writeJsonRpc(stdout, { jsonrpc: '2.0', id, error: { code, message } });
}

export async function runMcpStdio(options: McpStdioOptions = {}): Promise<void> {
  const stdin = options.stdin ?? process.stdin;
  const stdout = options.stdout ?? process.stdout;
  const stderr = options.stderr ?? process.stderr;
  const rl = createInterface({ input: stdin, crlfDelay: Infinity });
  let chain: Promise<void> = Promise.resolve();

  const processLine = async (line: string): Promise<void> => {
    const trimmed = line.trim();
    if (trimmed.length === 0) return;

    let msg: unknown;
    try {
      msg = JSON.parse(trimmed) as unknown;
    } catch {
      sendRpcError(stdout, null, -32700, 'Parse error');
      return;
    }
    if (!isPlainRecord(msg) || msg['jsonrpc'] !== '2.0' || typeof msg['method'] !== 'string') {
      sendRpcError(stdout, null, -32600, 'Invalid Request');
      return;
    }

    const hasId = Object.prototype.hasOwnProperty.call(msg, 'id');
    const rawId = msg['id'];
    const id: JsonRpcId =
      typeof rawId === 'string' || typeof rawId === 'number' || rawId === null ? rawId : null;
    const method = msg['method'];

    if (!hasId || method === 'notifications/initialized') {
      return;
    }

    if (method === 'initialize') {
      sendResult(stdout, id, {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: { name: 'monkeys-law-arena-mcp', version: '0.1.0' },
      });
      return;
    }
    if (method === 'ping') {
      sendResult(stdout, id, {});
      return;
    }
    if (method === 'tools/list') {
      sendResult(stdout, id, { tools: ARENA_MCP_TOOLS });
      return;
    }
    if (method !== 'tools/call') {
      sendRpcError(stdout, id, -32601, `Method not found: ${method}`);
      return;
    }

    const params = msg['params'];
    if (!isPlainRecord(params) || typeof params['name'] !== 'string') {
      sendRpcError(stdout, id, -32602, 'Invalid params: expected { name, arguments? }');
      return;
    }
    const rawArgs = params['arguments'] ?? {};
    if (!isPlainRecord(rawArgs)) {
      sendRpcError(stdout, id, -32602, 'Invalid params: arguments must be a JSON object');
      return;
    }

    try {
      const result = await dispatchArenaMcpTool(params['name'], rawArgs, options);
      sendResult(stdout, id, {
        content: [{ type: 'text', text: JSON.stringify(result) }],
        structuredContent: result,
        isError: false,
      });
    } catch (err: unknown) {
      const rawMsg = err instanceof Error ? err.message : String(err);
      const redacted = redactSecrets(rawMsg);
      stderr.write(`[ml-arena-mcp] ${redacted}\n`);
      sendResult(stdout, id, {
        content: [{ type: 'text', text: redacted }],
        isError: true,
      });
    }
  };

  await new Promise<void>((resolve) => {
    rl.on('line', (line) => {
      chain = chain
        .then(() => processLine(line))
        .catch((err: unknown) => {
          const msg = err instanceof Error ? err.message : String(err);
          stderr.write(`[ml-arena-mcp] ${redactSecrets(msg)}\n`);
        });
    });
    rl.on('close', () => {
      void chain.then(() => resolve());
    });
  });
}
