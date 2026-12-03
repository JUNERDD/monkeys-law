import { execFile, spawn } from 'node:child_process';
import { once } from 'node:events';
import { createRequire } from 'node:module';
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
  const script = `
    import(${JSON.stringify(hostModuleUrl)}).then(async ({ createEmbeddedHostServer }) => {
      const server = createEmbeddedHostServer({
        env: { DECKS_DB_PATH: ${JSON.stringify(deckDbPath)}, LLM_API_KEY: "sk-must-be-stripped" },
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
        });
        if (!reloadedRoom.ok) {
          throw new Error("createRoom with saved deck failed: " + reloadedRoom.code);
        }
        console.log(JSON.stringify({
          hasPlatformKey: server.config.llmApiKey !== undefined,
          envDiag,
          verifiedOk: verified.ok,
          deckId: saved.response.deckId,
          previewStatus: previewRes.status,
          previewRuleCount: previewJson.preview?.rules?.length ?? 0,
          reloadedRoomCode: reloadedRoom.roomCode,
          deckStaticGateChecks: reloadedRoom.deckStaticGateChecks,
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
