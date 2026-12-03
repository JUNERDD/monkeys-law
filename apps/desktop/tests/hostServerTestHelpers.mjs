import { execFile, spawn } from 'node:child_process';
import { EventEmitter, once } from 'node:events';
import { createRequire, registerHooks } from 'node:module';
import readline from 'node:readline';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { buildHostProcessEnv } from '../hostServerPolicy.mjs';

const execFileAsync = promisify(execFile);
const desktopRequire = createRequire(new URL('../package.json', import.meta.url));
export const electronBinary = desktopRequire('electron');

export const VALID_TEST_MOD_CANDIDATE = {
  title: 'Bouncy Arena',
  titleZh: '弹力赛场',
  monkeyPawNote: 'Every fighter rebounds off platforms with extra spring.',
  monkeyPawNoteZh: '所有格斗家落地都会额外弹起。',
  category: 'physics',
  iconEmoji: '🟣',
  fairnessMode: 'symmetric',
  code: [
    'exports.onRoundStart = function (world, api) {',
    "  api.setGlobalPlayerMod('bounciness', 1.45);",
    "  api.setArenaRule({ themeTint: '#4C1D95' });",
    '};',
  ].join('\n'),
};

export function spawnStagedHostChild(hostServerPath, userDataDir, extraEnv = {}) {
  const env = {
    ...buildHostProcessEnv(userDataDir),
    ...extraEnv,
    ELECTRON_RUN_AS_NODE: '1',
  };
  const child = spawn(electronBinary, [hostServerPath], {
    env,
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', (chunk) => {
    stderr = (stderr + chunk).slice(-4000);
  });

  const rl = readline.createInterface({ input: child.stdout, crlfDelay: Infinity });
  const pendingById = new Map();
  let resolveReady;
  let rejectReady;
  const readyPromise = new Promise((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });

  rl.on('line', (line) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    let msg;
    try {
      msg = JSON.parse(trimmed);
    } catch {
      return;
    }
    if (msg.type === 'ready') {
      resolveReady(msg);
      return;
    }
    if (msg.type === 'fatal') {
      rejectReady(new Error(`Host fatal: ${msg.message}\n${stderr}`));
      return;
    }
    if (typeof msg.id === 'number' && pendingById.has(msg.id)) {
      const { resolve } = pendingById.get(msg.id);
      pendingById.delete(msg.id);
      resolve(msg);
    }
  });

  child.once('exit', (code) => {
    rejectReady(new Error(`Host process exited early (code ${code})\n${stderr}`));
    for (const { reject } of pendingById.values()) {
      reject(new Error(`Host process exited (code ${code})\n${stderr}`));
    }
    pendingById.clear();
  });

  let seq = 1;
  function sendCommand(payload) {
    const id = seq++;
    return new Promise((resolve, reject) => {
      pendingById.set(id, { resolve, reject });
      child.stdin.write(`${JSON.stringify({ ...payload, id })}\n`);
    });
  }

  async function stop() {
    if (child.exitCode === null && child.signalCode === null) {
      await sendCommand({ type: 'shutdown' }).catch(() => {});
      await Promise.race([
        once(child, 'exit').catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, 2500)),
      ]);
      if (child.exitCode === null && child.signalCode === null) {
        child.kill();
        await once(child, 'exit').catch(() => {});
      }
    }
    rl.close();
  }

  return { child, readyPromise, sendCommand, stop, getStderr: () => stderr };
}

export async function runQuickJsAndSqliteProbe(hostServerPath, userDataDir, deckDbPath) {
  const hostModuleUrl = pathToFileURL(hostServerPath).href;
  const policyModuleUrl = new URL('../hostServerPolicy.mjs', import.meta.url).href;
  const script = `
    Promise.all([
      import(${JSON.stringify(hostModuleUrl)}),
      import(${JSON.stringify(policyModuleUrl)}),
    ]).then(async ([{ createEmbeddedHostServer }, { executeLocalRestRequest }]) => {
      const server = createEmbeddedHostServer({
        env: { DECKS_DB_PATH: ${JSON.stringify(deckDbPath)}, LLM_API_KEY: "sk-must-be-stripped" },
        deckMaxCreatesPerIpPerHour: 2,
        deckMaxCreatesPerRoomPerHour: 10,
      });
      try {
        const bound = await server.listen(0, "127.0.0.1");
        const envDiag = await server.compileQueue.inspectWorkerEnv();
        const verified = await server.compileQueue.verifyCandidate(${JSON.stringify(VALID_TEST_MOD_CANDIDATE)});
        if (!verified.ok) {
          throw new Error("QuickJS 20-tick verification failed: " + JSON.stringify(verified.errors));
        }
        const saved = server.deckStore.saveRoomDeck({
          roomId: "room_stage_test",
          matchId: "match_stage_test",
          clientIp: "198.18.0.16",
          entries: [{
            meta: {
              id: "mod_stage_1",
              title: verified.mod.title,
              titleZh: verified.mod.titleZh,
              monkeyPawNote: verified.mod.monkeyPawNote,
              monkeyPawNoteZh: verified.mod.monkeyPawNoteZh,
              category: verified.mod.category,
              iconEmoji: verified.mod.iconEmoji,
              fairnessMode: verified.mod.fairnessMode,
              origin: "compiled",
            },
            code: verified.mod.code,
          }],
        });
        if (!saved.ok) {
          throw new Error("SQLite saveRoomDeck failed: " + saved.code + " " + saved.message);
        }
        const previewRes = await fetch(bound.baseUrl + "/api/decks/" + encodeURIComponent(saved.response.deckId));
        const previewJson = await previewRes.json();
        const reloadedRoom = await server.roomManager.createRoom({
          requestedRoomCode: "P2P-7Q2W4E",
          deckId: saved.response.deckId,
          clientIp: "127.0.0.1",
        });
        if (!reloadedRoom.ok) {
          throw new Error("createRoom with saved deck failed: " + reloadedRoom.code);
        }
        const secondRoomBlocked = await server.roomManager.createRoom({
          requestedRoomCode: "P2P-3K5M7N",
          clientIp: "127.0.0.1",
        });
        const matchId = reloadedRoom.room.machine.getMatchId();
        const saveDeckBody = JSON.stringify({ roomId: reloadedRoom.roomId, matchId });
        const postDeck = (peerSlot, extraHeaders = {}) =>
          executeLocalRestRequest({
            baseUrl: bound.baseUrl,
            peerSlot,
            req: {
              method: "POST",
              path: "/api/decks",
              headers: { "content-type": "application/json", ...extraHeaders },
              body: saveDeckBody,
            },
          });
        const guest1Save1 = await postDeck("guest-1");
        const guest1Save2 = await postDeck("guest-1");
        const guest1Save3Blocked = await postDeck("guest-1", { "x-forwarded-for": "127.0.0.1" });
        const hostSaveIsolated = await postDeck("host");
        const guest2SaveIsolated = await postDeck("guest-2");
        console.log(JSON.stringify({
          hasPlatformKey: server.config.llmApiKey !== undefined,
          trustProxyHops: server.config.trustProxyHops,
          maxRooms: server.roomManager.maxRooms,
          secondRoomBlockedCode: secondRoomBlocked.ok ? null : secondRoomBlocked.code,
          envDiag,
          verifiedOk: verified.ok,
          deckId: saved.response.deckId,
          previewStatus: previewRes.status,
          previewRuleCount: previewJson.preview?.rules?.length ?? 0,
          reloadedRoomCode: reloadedRoom.roomCode,
          deckStaticGateChecks: reloadedRoom.deckStaticGateChecks,
          deckIsolation: {
            guest1Save1Status: guest1Save1.status,
            guest1Save2Status: guest1Save2.status,
            guest1Save3Status: guest1Save3Blocked.status,
            guest1Save3Code: JSON.parse(guest1Save3Blocked.body).error?.code ?? null,
            hostSaveStatus: hostSaveIsolated.status,
            guest2SaveStatus: guest2SaveIsolated.status,
          },
        }));
      } finally {
        await server.close();
      }
    }).catch((err) => {
      console.error(err);
      process.exit(1);
    });
  `;

  const { stdout } = await execFileAsync(electronBinary, ['-e', script], {
    env: { ...buildHostProcessEnv(userDataDir), ELECTRON_RUN_AS_NODE: '1' },
    timeout: 30_000,
  });
  return JSON.parse(stdout.trim().split('\n').at(-1));
}

export function probeRawWsJoinError(wsUrl, payload, headers) {
  return new Promise((resolve, reject) => {
    const rawWs = new WebSocket(wsUrl, { headers });
    rawWs.addEventListener('open', () => rawWs.send(JSON.stringify(payload)));
    rawWs.addEventListener('message', (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.type === 'ERROR') {
        rawWs.close(1000, 'done');
        resolve(msg);
      }
    });
    rawWs.addEventListener('error', (err) => reject(err));
  });
}

export async function createMockHostIpcHarness(t) {
  const handles = new Map();
  const children = [];
  const activeBlockers = new Set();
  let blockerSeq = 1;
  const electronStub = {
    app: Object.assign(new EventEmitter(), {
      isPackaged: false,
      getPath: () => '/tmp/ml-ipc-test-userdata',
      getLocale: () => 'en-US',
    }),
    dialog: { showMessageBox: async () => ({ response: 0 }) },
    ipcMain: { handle: (ch, fn) => handles.set(ch, fn), on: () => {} },
    net: {
      fetch: async () =>
        Response.json(
          {
            roomCode: 'P2P-8F3K9A',
            hostToken: 'tok_host_ipc_test',
            wsUrl: 'wss://signal.monkeyslaw.cc/ws/p2p/P2P-8F3K9A?role=host',
            iceServers: [],
          },
          { status: 201 },
        ),
    },
    powerSaveBlocker: {
      start: () => {
        const id = blockerSeq++;
        activeBlockers.add(id);
        return id;
      },
      isStarted: (id) => activeBlockers.has(id),
      stop: (id) => activeBlockers.delete(id),
    },
    utilityProcess: {
      fork: () => {
        const proc = Object.assign(new EventEmitter(), {
          stderr: Object.assign(new EventEmitter(), { setEncoding: () => {} }),
          killed: false,
          postMessage: (msg) => {
            if (msg.type === 'create_room') {
              queueMicrotask(() =>
                proc.emit('message', {
                  id: msg.id,
                  ok: true,
                  roomCode: msg.input.requestedRoomCode,
                  roomId: 'room_ipc_1',
                }),
              );
            } else if (msg.type === 'shutdown') {
              queueMicrotask(() => {
                proc.emit('message', { id: msg.id, ok: true });
                proc.emit('exit', 0);
              });
            }
          },
          kill: () => {
            proc.killed = true;
            proc.emit('exit', 1);
          },
        });
        children.push(proc);
        queueMicrotask(() =>
          proc.emit('message', {
            type: 'ready',
            host: '127.0.0.1',
            port: 49999,
            baseUrl: 'http://127.0.0.1:49999',
            wsUrl: 'ws://127.0.0.1:49999/ws',
          }),
        );
        return proc;
      },
    },
  };
  globalThis.__mlTestElectronStub = electronStub;
  const hook = registerHooks({
    resolve(specifier, ctx, next) {
      return specifier === 'electron'
        ? { url: 'ml-mock:electron', shortCircuit: true }
        : next(specifier, ctx);
    },
    load(url, ctx, next) {
      if (url !== 'ml-mock:electron') return next(url, ctx);
      return {
        format: 'module',
        shortCircuit: true,
        source:
          'const s = globalThis.__mlTestElectronStub; export const { app, dialog, ipcMain, net, powerSaveBlocker, utilityProcess } = s;',
      };
    },
  });
  t.after(() => {
    hook.deregister();
    delete globalThis.__mlTestElectronStub;
  });
  const { enableDesktopHost } = await import('../hostServerIpc.mjs?ipc-test=1');
  const makeWin = (url) => {
    const sent = [];
    return Object.assign(new EventEmitter(), {
      mainFrame: { url },
      sent,
      isDestroyed: () => false,
      getURL: () => url,
      send: (channel, payload) => sent.push({ channel, payload }),
    });
  };
  return { enableDesktopHost, handles, children, activeBlockers, makeWin };
}
