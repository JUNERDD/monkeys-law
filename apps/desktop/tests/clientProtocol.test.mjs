import assert from 'node:assert/strict';
import test from 'node:test';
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
