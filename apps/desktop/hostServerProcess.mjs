import { utilityProcess } from 'electron';
import { buildHostProcessEnv } from './hostServerPolicy.mjs';

const CHILD_READY_TIMEOUT_MS = 15_000;
const CHILD_CMD_TIMEOUT_MS = 10_000;
const CHILD_SHUTDOWN_TIMEOUT_MS = 2_000;

/**
 * Manages the lazy Electron `utilityProcess.fork()` host server child,
 * request-correlated control commands, and clean teardown.
 */
export function createHostServerProcessController({ scriptPath, userDataDir, onUnexpectedExit }) {
  let child = null;
  let bound = null;
  let stopping = false;
  let nextReqId = 1;
  const pendingCommands = new Map();

  function rejectAllPending(error) {
    for (const pending of pendingCommands.values()) {
      clearTimeout(pending.timer);
      pending.reject(error);
    }
    pendingCommands.clear();
  }

  function sendCommand(payload, timeoutMs = CHILD_CMD_TIMEOUT_MS) {
    if (!child) {
      return Promise.reject(new Error('Embedded host server is not running.'));
    }
    const id = nextReqId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        pendingCommands.delete(id);
        reject(new Error(`Host server command "${payload.type}" timed out.`));
      }, timeoutMs);
      pendingCommands.set(id, { resolve, reject, timer });
      try {
        child.postMessage({ ...payload, id });
      } catch (error) {
        clearTimeout(timer);
        pendingCommands.delete(id);
        reject(error instanceof Error ? error : new Error(String(error)));
      }
    });
  }

  function spawnChild() {
    const env = buildHostProcessEnv(userDataDir);
    const proc = utilityProcess.fork(scriptPath, [], {
      env,
      stdio: 'pipe',
      serviceName: "Monkey's Law Host Server",
    });
    child = proc;

    proc.stderr?.setEncoding('utf8');
    proc.stderr?.on('data', (chunk) => {
      const line = String(chunk).trim();
      if (line) console.warn('[desktop-host]', line.slice(0, 400));
    });

    return new Promise((resolve, reject) => {
      let settled = false;
      const failReady = (error) => {
        if (settled) return;
        settled = true;
        clearTimeout(readyTimer);
        reject(error);
      };
      const readyTimer = setTimeout(() => {
        failReady(new Error('Embedded host server timed out while starting.'));
        try {
          proc.kill();
        } catch {
          // Ignore kill errors after timeout.
        }
      }, CHILD_READY_TIMEOUT_MS);

      proc.on('message', (msg) => {
        if (!msg || typeof msg !== 'object') return;
        if (msg.type === 'ready' && !settled) {
          settled = true;
          clearTimeout(readyTimer);
          bound = {
            host: msg.host,
            port: msg.port,
            baseUrl: msg.baseUrl,
            wsUrl: msg.wsUrl,
          };
          resolve(bound);
          return;
        }
        if (msg.type === 'fatal' && !settled) {
          failReady(new Error(msg.message || 'Embedded host server failed to start.'));
          return;
        }
        if (typeof msg.id === 'number') {
          const pending = pendingCommands.get(msg.id);
          if (pending) {
            pendingCommands.delete(msg.id);
            clearTimeout(pending.timer);
            pending.resolve(msg);
          }
        }
      });

      proc.once('exit', (code) => {
        const wasCurrent = child === proc;
        const wasStopping = stopping;
        if (wasCurrent) {
          child = null;
          bound = null;
        }
        const exitError = new Error(`Embedded host server exited (code ${code}).`);
        failReady(exitError);
        rejectAllPending(exitError);
        if (wasCurrent && !wasStopping) {
          onUnexpectedExit?.(code);
        }
      });
    });
  }

  async function ensureStarted() {
    if (child && bound) return bound;
    return spawnChild();
  }

  async function stop() {
    const proc = child;
    if (!proc) {
      bound = null;
      return;
    }
    stopping = true;
    const exited = new Promise((resolve) => proc.once('exit', resolve));
    try {
      await sendCommand({ type: 'shutdown' }, CHILD_SHUTDOWN_TIMEOUT_MS);
      await Promise.race([exited, new Promise((resolve) => setTimeout(resolve, 1_000))]);
    } catch {
      // Force terminate below when graceful shutdown does not complete.
    }
    if (child === proc) {
      child = null;
      bound = null;
      try {
        proc.kill();
      } catch {
        // Ignore kill errors on already-exited child.
      }
    }
    stopping = false;
    rejectAllPending(new Error('Embedded host server stopped.'));
  }

  function forceKill() {
    const proc = child;
    child = null;
    bound = null;
    if (proc) {
      try {
        proc.kill();
      } catch {
        // Ignore kill errors during quit.
      }
    }
    rejectAllPending(new Error('Embedded host server killed.'));
  }

  return {
    getBound: () => bound,
    isRunning: () => Boolean(child && bound),
    ensureStarted,
    sendCommand,
    stop,
    forceKill,
  };
}
