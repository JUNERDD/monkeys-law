import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import {
  DEFAULT_SIGNALING_ORIGIN,
  createClientHandler,
  parseInvitation,
  serverOrigin,
  signalingOrigins,
} from '../clientProtocol.mjs';

const origin = serverOrigin();
test('installed documents, workers, art and audio stay on disk in both modes', async () => {
  const network = [];
  const files = [];
  const respond = createClientHandler({
    origin,
    assetRoot: '/bundle/game',
    readFile: (file, request) => {
      files.push([file, request.headers.get('range')]);
      return new Response('local', { status: request.headers.has('range') ? 206 : 200 });
    },
    requestApi: (request) => {
      network.push(request);
      return new Response('{"roomCode":"ORCHRD"}');
    },
  });
  for (const route of [
    '/',
    '/room/ORCHRD',
    '/room/ORCHRD?spectate=1',
    '/?deck=violet',
    '/assets/solo.worker.js',
    '/art/cover.webp',
  ]) {
    const res = await respond(new Request(origin + route));
    assert.equal(await res.text(), 'local');
    if (route === '/')
      assert.ok(res.headers.get('content-security-policy')?.includes("worker-src 'self'"));
  }
  assert.equal(
    (
      await respond(
        new Request(origin + '/audio/bgm/loop.mp3', { headers: { range: 'bytes=0-7' } }),
      )
    ).status,
    206,
  );
  assert.equal(files.at(-1)[1], 'bytes=0-7');
  assert.deepEqual(network, []);
  const createRoom = new Request(origin + '/api/rooms', { method: 'POST', body: '{}' });
  await respond(createRoom);
  assert.deepEqual(network, [createRoom]);
  assert.equal((await respond(new Request(origin + '/missing.js'))).status, 404);
  assert.equal((await respond(new Request('https://elsewhere.invalid/api/rooms'))).status, 403);
});

test('invites keep only supported room or deck identifiers on the configured service', () => {
  assert.deepEqual(parseInvitation('monkeyslaw://game/room/ORCHRD'), { route: '/room/ORCHRD' });
  assert.deepEqual(parseInvitation('monkeyslaw://game/room/ORCHRD?spectate=1'), {
    route: '/room/ORCHRD?spectate=1',
  });
  assert.deepEqual(
    parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&server=https%3A%2F%2Fplay.example.org'),
    { route: '/room/K9X2?spectate=1', origin: 'https://play.example.org' },
  );
  assert.deepEqual(
    parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&server=http%3A%2F%2F127.0.0.1%3A3210'),
    { route: '/room/K9X2?spectate=1', origin: 'http://127.0.0.1:3210' },
  );
  assert.deepEqual(parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&extra=ignored'), {
    route: '/room/K9X2?spectate=1',
  });
  assert.equal(parseInvitation('monkeyslaw://game/room/K9X2?spectate=true'), null);
  assert.equal(parseInvitation('monkeyslaw://game/room/K9X2?spectate=0'), null);
  assert.equal(parseInvitation('monkeyslaw://game/room/K9X2?spectate='), null);
  assert.equal(parseInvitation('monkeyslaw://game/room/K9X2?spectate=1%26x%3D2'), null);
  assert.equal(parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&spectate=0'), null);
  assert.equal(
    parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&server=http%3A%2F%2Fevil.invalid'),
    null,
  );
  assert.equal(
    parseInvitation('monkeyslaw://game/room/K9X2?spectate=1&server=http://evil.invalid'),
    null,
  );
  assert.equal(parseInvitation('monkeyslaw://user:pass@game/room/K9X2?spectate=1'), null);
  assert.equal(parseInvitation('monkeyslaw://game/room/invalid/path?spectate=1'), null);
  assert.deepEqual(parseInvitation('monkeyslaw://game/?deck=dk_284'), { route: '/?deck=dk_284' });
  assert.deepEqual(
    parseInvitation('monkeyslaw://game/room/ORCHRD?server=https%3A%2F%2Fplay.example.org'),
    { route: '/room/ORCHRD', origin: 'https://play.example.org' },
  );
  assert.equal(
    parseInvitation('monkeyslaw://game/room/ORCHRD?server=http%3A%2F%2Fplay.example.org'),
    null,
  );
  assert.equal(parseInvitation('monkeyslaw://game/room/ORCHRD?server='), null);
  assert.equal(parseInvitation('monkeyslaw://somewhere/room/ORCHRD'), null);
  assert.equal(parseInvitation('monkeyslaw://game/?deck=hello%2Fworld'), null);
  assert.equal(parseInvitation('monkeyslaw://game/api/rooms'), null);
  assert.equal(serverOrigin('http://127.0.0.1:3210/'), 'http://127.0.0.1:3210');
  assert.throws(() => serverOrigin('http://elsewhere.invalid'));
});

test('audio can seek within the installed file', async () => {
  const { readInstalledFile } = await import('../installedFile.mjs');
  const { fileURLToPath } = await import('node:url');
  const file = fileURLToPath(new URL('../../web/public/audio/bgm/bgm-battle.mp3', import.meta.url));
  const res = await readInstalledFile(
    file,
    new Request(origin, { headers: { range: 'bytes=0-3' } }),
  );
  assert.equal(res.status, 206);
  assert.match(res.headers.get('content-range'), /^bytes 0-3\/\d+$/);
  assert.equal((await res.arrayBuffer()).byteLength, 4);
});

test('signalingOrigins validates comma-separated origins and includes them in CSP connect-src', async () => {
  assert.deepEqual(signalingOrigins(), [DEFAULT_SIGNALING_ORIGIN]);
  assert.deepEqual(signalingOrigins('   '), [DEFAULT_SIGNALING_ORIGIN]);
  assert.deepEqual(
    signalingOrigins(
      'https://signal.monkeyslaw.cc/, http://127.0.0.1:8787, https://backup.monkeyslaw.com, https://signal.monkeyslaw.cc',
    ),
    ['https://signal.monkeyslaw.cc', 'http://127.0.0.1:8787', 'https://backup.monkeyslaw.com'],
  );
  assert.throws(() => signalingOrigins('http://signal.evil.invalid'));
  assert.throws(() => signalingOrigins('https://signal.monkeyslaw.cc/path'));
  assert.throws(() => signalingOrigins('https://user:pass@signal.monkeyslaw.cc'));

  const respond = createClientHandler({
    origin,
    assetRoot: '/bundle/game',
    readFile: () => new Response('<html></html>'),
    requestApi: () => new Response('{}'),
    signalingOrigins: ['https://signal.monkeyslaw.cc', 'http://127.0.0.1:8787'],
  });
  const res = await respond(new Request(origin + '/room/P2P-8F3K9A'));
  const csp = res.headers.get('content-security-policy') ?? '';
  assert.ok(csp.includes("connect-src 'self' wss://monkeyslaw.cc"));
  assert.ok(csp.includes('https://signal.monkeyslaw.cc'));
  assert.ok(csp.includes('wss://signal.monkeyslaw.cc'));
  assert.ok(csp.includes('http://127.0.0.1:8787'));
  assert.ok(csp.includes('ws://127.0.0.1:8787'));
});

test('createClientHandler forwards validated signaling P2P API requests and blocks everything else cross-origin', async () => {
  const forwarded = [];
  const respond = createClientHandler({
    origin,
    assetRoot: '/bundle/game',
    readFile: () => new Response('local'),
    requestApi: (request) => {
      forwarded.push([request.method, request.url]);
      return Response.json({ online: true, iceServers: [] });
    },
    signalingOrigins: ['https://signal.monkeyslaw.cc', 'http://127.0.0.1:8787'],
  });

  const iceReq = new Request('https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice', {
    method: 'GET',
    headers: { Accept: 'application/json' },
  });
  const iceRes = await respond(iceReq);
  assert.equal(iceRes.status, 200);

  const localIceReq = new Request('http://127.0.0.1:8787/api/p2p/rooms/P2P-8F3K9A/ice/', {
    method: 'GET',
  });
  assert.equal((await respond(localIceReq)).status, 200);

  const createSignalingReq = new Request('https://signal.monkeyslaw.cc/api/p2p/rooms', {
    method: 'POST',
    body: '{}',
  });
  assert.equal((await respond(createSignalingReq)).status, 200);

  assert.deepEqual(forwarded, [
    ['GET', 'https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice'],
    ['GET', 'http://127.0.0.1:8787/api/p2p/rooms/P2P-8F3K9A/ice/'],
    ['POST', 'https://signal.monkeyslaw.cc/api/p2p/rooms'],
  ]);

  const blockedRequests = [
    new Request('https://signal.monkeyslaw.cc/api/rooms'),
    new Request('https://signal.monkeyslaw.cc/'),
    new Request('https://signal.monkeyslaw.cc/assets/app.js'),
    new Request('https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/other'),
    new Request('https://signal.monkeyslaw.cc/api/p2p/rooms/%2e%2e/ice'),
    new Request('https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice', { method: 'DELETE' }),
    new Request('https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice', { method: 'PUT' }),
    new Request('https://elsewhere.invalid/api/p2p/rooms/P2P-8F3K9A/ice'),
    new Request('https://elsewhere.invalid/api/p2p/rooms', { method: 'POST', body: '{}' }),
    {
      url: 'https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice',
      method: 'GET',
      destination: 'script',
    },
    {
      url: 'https://signal.monkeyslaw.cc/api/p2p/rooms/P2P-8F3K9A/ice',
      method: 'GET',
      destination: 'document',
    },
  ];
  for (const req of blockedRequests) {
    assert.equal(
      (await respond(req)).status,
      403,
      `Expected 403 for ${req.method} ${req.url} (destination=${req.destination ?? ''})`,
    );
  }
  assert.equal(forwarded.length, 3);
});

test('preload exposes validated frozen signalingUrls from additionalArguments on window.desktopHost', async () => {
  const preloadSource = await readFile(new URL('../preload.cjs', import.meta.url), 'utf8');

  function runPreload(argv) {
    const exposed = {};
    const sandbox = {
      URL,
      process: { isMainFrame: true, argv },
      require(id) {
        assert.equal(id, 'electron');
        return {
          contextBridge: {
            exposeInMainWorld(name, api) {
              exposed[name] = api;
            },
          },
          ipcRenderer: {
            invoke: () => Promise.resolve(),
            send: () => {},
            on: () => {},
            removeListener: () => {},
          },
        };
      },
    };
    vm.runInNewContext(preloadSource, sandbox);
    return exposed;
  }

  const configured = runPreload([
    'electron',
    '--monkeys-law-signaling-urls=https://signal.monkeyslaw.cc,http://127.0.0.1:8787,http://evil.invalid,https://signal.monkeyslaw.cc/bad,https://signal.monkeyslaw.cc',
  ]);
  assert.equal(configured.desktopHost.isAvailable, true);
  assert.ok(Object.isFrozen(configured.desktopHost.signalingUrls));
  assert.deepEqual(
    [...configured.desktopHost.signalingUrls],
    ['https://signal.monkeyslaw.cc', 'http://127.0.0.1:8787'],
  );

  const missingFlag = runPreload(['electron']);
  assert.ok(Object.isFrozen(missingFlag.desktopHost.signalingUrls));
  assert.deepEqual([...missingFlag.desktopHost.signalingUrls], []);
});
