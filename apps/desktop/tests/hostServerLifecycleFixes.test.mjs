import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { createPeerSocketBridge } from '../hostServerPeerBridge.mjs';
import { LOCAL_REST_TIMEOUT_MS, executeLocalRestRequest } from '../hostServerPolicy.mjs';

const ORIGIN = 'https://monkeyslaw.cc';
const SIGNAL = 'https://signal.monkeyslaw.cc';
const tick = () => new Promise((r) => setTimeout(r, 15));
const ipcEv = (w) => ({ sender: w.webContents, senderFrame: w.webContents.mainFrame });
const originsMap = (...ws) => new WeakMap(ws.map((w) => [w.webContents, ORIGIN]));
const gate = () => {
  let release;
  return { promise: new Promise((r) => (release = r)), release };
};
const signalJson = (code = 'P2P-8F3K9A') =>
  Response.json(
    {
      roomCode: code,
      hostToken: 'tok_host',
      wsUrl: `wss://signal.monkeyslaw.cc/ws/p2p/${code}`,
      iceServers: [],
    },
    { status: 201 },
  );

class FakeAsyncWebSocket extends EventEmitter {
  static CONNECTING = 0;
  static OPEN = 1;
  static CLOSING = 2;
  static CLOSED = 3;
  readyState = 0;
  sent = [];
  closeArgs = null;
  addEventListener(type, fn) {
    this.on(type, fn);
  }
  triggerOpen() {
    this.readyState = 1;
    this.emit('open', {});
  }
  send(frame) {
    this.sent.push(frame);
  }
  close(code = 1000, reason = '') {
    this.closeArgs = { code, reason };
    this.readyState = 2;
  }
  finishAsyncClose() {
    this.readyState = 3;
    this.emit('close', this.closeArgs ?? { code: 1000, reason: '' });
  }
}

let hookInstalled = false;
function installElectronProxyHook() {
  if (hookInstalled) return;
  hookInstalled = true;
  registerHooks({
    resolve: (s, ctx, next) =>
      s === 'electron' ? { url: 'ml-mock:electron-lifecycle', shortCircuit: true } : next(s, ctx),
    load(url, ctx, next) {
      if (url !== 'ml-mock:electron-lifecycle') return next(url, ctx);
      const source = [
        'const p = (k) => new Proxy({}, { get(_, prop) {',
        "  const t = globalThis.__mlLifecycleStub[k]; const v = t[prop]; return typeof v === 'function' ? v.bind(t) : v;",
        '} });',
        "export const app = p('app'), dialog = p('dialog'), ipcMain = p('ipcMain'), net = p('net'), powerSaveBlocker = p('powerSaveBlocker'), utilityProcess = p('utilityProcess');",
      ].join('\n');
      return { format: 'module', shortCircuit: true, source };
    },
  });
}

function makeWindow(url = `${ORIGIN}/`) {
  const st = { url, destroyed: false };
  const contents = Object.assign(new EventEmitter(), {
    mainFrame: {
      get url() {
        return st.url;
      },
    },
    isDestroyed: () => st.destroyed,
    getURL: () => st.url,
    send: () => {},
    setUrl: (u) => (st.url = u),
    markDestroyed: () => ((st.destroyed = true), contents.emit('destroyed')),
  });
  return Object.assign(new EventEmitter(), {
    webContents: contents,
    closeCount: 0,
    isDestroyed: () => st.destroyed,
    close() {
      this.closeCount += 1;
    },
  });
}

async function createLifecycleHarness() {
  installElectronProxyHook();
  const handles = new Map();
  const listeners = new Map();
  const activeBlockers = new Set();
  const dialogCalls = [];
  let blockerSeq = 1;
  let quitCount = 0;
  let roomSeq = 0;
  let showDialog = async () => ({ response: 0 });
  let fetchImpl = async () => signalJson();
  const app = Object.assign(new EventEmitter(), {
    isPackaged: false,
    getPath: () => '/tmp/ml-lifecycle-test-userdata',
    getLocale: () => 'en-US',
    quit: () => (quitCount += 1),
  });
  globalThis.__mlLifecycleStub = {
    app,
    dialog: {
      showMessageBox: async (_w, o) => (dialogCalls.push(o), showDialog(o)),
    },
    ipcMain: { handle: (c, f) => handles.set(c, f), on: (c, f) => listeners.set(c, f) },
    net: { fetch: (u, o) => fetchImpl(u, o) },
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
          postMessage: (m) => {
            if (m.type === 'create_room') {
              queueMicrotask(() =>
                proc.emit('message', {
                  id: m.id,
                  ok: true,
                  roomCode: m.input.requestedRoomCode,
                  roomId: `room_${++roomSeq}`,
                }),
              );
            } else if (m.type === 'close_room') {
              queueMicrotask(() => proc.emit('message', { id: m.id, ok: true, evicted: true }));
            } else if (m.type === 'shutdown') {
              queueMicrotask(
                () => (proc.emit('message', { id: m.id, ok: true }), proc.emit('exit', 0)),
              );
            }
          },
          kill: () => proc.emit('exit', 1),
        });
        queueMicrotask(() =>
          proc.emit('message', {
            type: 'ready',
            host: '127.0.0.1',
            port: 49998,
            baseUrl: 'http://127.0.0.1:49998',
            wsUrl: 'ws://127.0.0.1:49998/ws',
          }),
        );
        return proc;
      },
    },
  };
  const { enableDesktopHost } = await import('../hostServerIpc.mjs');
  return {
    app,
    enableDesktopHost,
    handles,
    listeners,
    activeBlockers,
    dialogCalls,
    getQuitCount: () => quitCount,
    setDialog: (v) => (showDialog = typeof v === 'function' ? v : async () => ({ response: v })),
    setFetchImpl: (f) => (fetchImpl = f),
  };
}

test('B2: closePeerSocket supersedes closing sockets so reused slots receive zero stale events', async (t) => {
  const originalWs = globalThis.WebSocket;
  const created = [];
  globalThis.WebSocket = class extends FakeAsyncWebSocket {
    constructor() {
      super();
      created.push(this);
    }
  };
  t.after(() => (globalThis.WebSocket = originalWs));

  const events = [];
  const bridge = createPeerSocketBridge({
    getWsUrl: () => 'ws://127.0.0.1:49999/ws',
    getActiveRoomCode: () => 'P2P-8F3K9A',
    emitEvent: (ev) => events.push(ev),
  });

  const p1 = bridge.openPeerSocket('guest-1');
  created[0].triggerOpen();
  await p1;
  bridge.closePeerSocket('guest-1', 1000, 'guest_closed');
  assert.equal(created[0].readyState, FakeAsyncWebSocket.CLOSING);

  const p2 = bridge.openPeerSocket('guest-1');
  created[1].triggerOpen();
  await p2;
  events.length = 0;
  created[0].emit('message', { data: '{"type":"STALE"}' });
  created[0].emit('error', {});
  created[0].finishAsyncClose();
  assert.deepEqual(events, []);
  assert.equal(bridge.hasPeerSocket('guest-1'), true);
  assert.equal(bridge.sendPeerFrame('guest-1', '{"type":"PING"}'), true);
  assert.deepEqual(created[1].sent, ['{"type":"PING"}']);

  const pHost1 = bridge.openPeerSocket('host');
  bridge.closePeerSocket('host', 1000, 'client_close');
  await assert.rejects(pHost1, /client_close/);

  const pHost2 = bridge.openPeerSocket('host');
  created[3].triggerOpen();
  await pHost2;
  events.length = 0;
  created[2].triggerOpen();
  created[2].finishAsyncClose();
  assert.deepEqual(events, []);
  assert.equal(bridge.hasPeerSocket('host'), true);
});

test('B4: close guard bypasses during update install and honors multi-window before-quit', async () => {
  const h = await createLifecycleHarness();
  const [win1, win2, win3] = [makeWindow(), makeWindow(), makeWindow()];
  const host = h.enableDesktopHost(originsMap(win1, win2, win3), { signalingOrigins: [SIGNAL] });
  for (const w of [win1, win2, win3]) host.attachWindowCloseGuard(w);
  const startRoom = async (w, guests) => {
    await h.handles.get('desktop-host:start')(ipcEv(w), {});
    h.listeners.get('desktop-host:set-guest-count')(ipcEv(w), guests);
  };
  const emitClose = (w) => {
    let prevented = false;
    w.emit('close', { preventDefault: () => (prevented = true) });
    return prevented;
  };

  await startRoom(win1, 2);
  host.markInstallingUpdate(true);
  assert.deepEqual([emitClose(win1), h.dialogCalls.length], [false, 0]);
  host.markInstallingUpdate(false);

  h.setDialog(0);
  h.app.emit('before-quit');
  assert.equal(emitClose(win1), true);
  await tick();
  assert.deepEqual([h.getQuitCount(), win1.closeCount, h.activeBlockers.size], [0, 0, 1]);

  h.setDialog(1);
  assert.equal(emitClose(win1), true);
  await tick();
  assert.deepEqual([win1.closeCount, h.getQuitCount(), h.activeBlockers.size], [1, 0, 0]);

  await startRoom(win2, 1);
  h.setDialog(1);
  h.app.emit('before-quit');
  assert.equal(emitClose(win2), true);
  await tick();
  assert.deepEqual([h.getQuitCount(), win2.closeCount, emitClose(win2)], [1, 0, false]);

  // X opens dialog, then Cmd+Q fires before-quit while prompt is open -> confirm calls app.quit().
  await startRoom(win3, 1);
  const gPrompt = gate();
  const beforeDialogs = h.dialogCalls.length;
  h.setDialog(async () => (await gPrompt.promise, { response: 1 }));
  assert.equal(emitClose(win3), true);
  h.app.emit('before-quit');
  assert.equal(emitClose(win3), true);
  assert.equal(h.dialogCalls.length, beforeDialogs + 1);
  gPrompt.release();
  await tick();
  assert.deepEqual([h.getQuitCount(), win3.closeCount, emitClose(win3)], [2, 0, false]);
});

test('B13: queued/in-flight start aborts cleanly when sender dies, reloads, or navigates', async () => {
  const h = await createLifecycleHarness();
  const [win1, win2, win3] = [makeWindow(), makeWindow(), makeWindow()];
  h.enableDesktopHost(originsMap(win1, win2, win3), { signalingOrigins: [SIGNAL] });
  const start = h.handles.get('desktop-host:start');

  const g1 = gate();
  let n1 = 0;
  h.setFetchImpl(async () => (++n1 === 1 && (await g1.promise), signalJson('P2P-8F3K9A')));
  const [p1, p2] = [start(ipcEv(win1), {}), start(ipcEv(win2), {})];
  win2.webContents.markDestroyed();
  g1.release();
  assert.equal((await p1).roomCode, 'P2P-8F3K9A');
  await assert.rejects(p2, /REQUEST_ABORTED/);
  assert.equal(h.activeBlockers.size, 1);

  const g2 = gate();
  let n2 = 0;
  h.setFetchImpl(async () => {
    if (++n2 === 1) await g2.promise;
    return signalJson(n2 === 1 ? 'P2P-9K2M4X' : 'P2P-7C4N2P');
  });
  const [pNav, pNext] = [start(ipcEv(win1), {}), start(ipcEv(win3), {})];
  await tick();
  win1.webContents.emit('did-start-navigation', {}, `${ORIGIN}/`, false, true);
  g2.release();
  await assert.rejects(pNav, /REQUEST_ABORTED/);
  assert.equal((await pNext).roomCode, 'P2P-7C4N2P');
  await tick();
  assert.equal(h.activeBlockers.size, 1);

  const g3 = gate();
  h.setFetchImpl(async () => (await g3.promise, signalJson('P2P-6H5R8B')));
  const pForeign = start(ipcEv(win3), {});
  await tick();
  win3.webContents.setUrl('https://elsewhere.invalid/');
  g3.release();
  await assert.rejects(pForeign, /REQUEST_ABORTED/);
  assert.equal(h.activeBlockers.size, 0);
});

test('B14: executeLocalRestRequest uses >= 15s budget and returns structured 504/502 JSON', async () => {
  assert.ok(LOCAL_REST_TIMEOUT_MS >= 15_000);
  const run = (path, fetchImpl) =>
    executeLocalRestRequest({
      baseUrl: 'http://127.0.0.1:49999',
      peerSlot: 'host',
      req: { method: path.endsWith('health') ? 'GET' : 'POST', path, body: '{}' },
      fetchImpl,
    });
  const t1 = await run('/api/rooms/P2P-8F3K9A/llm-config/verify', async () =>
    Promise.reject(new DOMException('timed out', 'TimeoutError')),
  );
  assert.deepEqual([t1.status, JSON.parse(t1.body).error.code], [504, 'TIMEOUT']);
  const t2 = await run('/api/rooms/P2P-8F3K9A/llm-config/refresh', async () => ({
    status: 200,
    headers: new Headers(),
    text: async () => Promise.reject(new DOMException('Aborted', 'AbortError')),
  }));
  assert.deepEqual([t2.status, JSON.parse(t2.body).error.code], [504, 'TIMEOUT']);
  const e1 = await run('/api/health', async () => Promise.reject(new TypeError('fetch failed')));
  assert.deepEqual([e1.status, JSON.parse(e1.body).error.code], [502, 'HOST_UNAVAILABLE']);
});
