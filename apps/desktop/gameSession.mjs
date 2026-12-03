import { app, session } from 'electron';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createClientHandler, isGameDocument } from './clientProtocol.mjs';
import { readInstalledFile } from './installedFile.mjs';

const initialized = new WeakSet();

export function gameSession(origin, defaultOrigin, configuredSignalingOrigins) {
  const ses =
    origin === defaultOrigin
      ? session.defaultSession
      : session.fromPartition(
          'persist:service-' + createHash('sha256').update(origin).digest('hex'),
        );
  if (initialized.has(ses)) return ses;
  const assetRoot = app.isPackaged
    ? path.join(process.resourcesPath, 'game')
    : fileURLToPath(new URL('../web/dist/', import.meta.url));
  ses.protocol.handle(
    new URL(origin).protocol.slice(0, -1),
    createClientHandler({
      origin,
      assetRoot,
      readFile: readInstalledFile,
      requestApi: (request) =>
        ses.fetch(request, { bypassCustomProtocolHandlers: true, redirect: 'error' }),
      ...(configuredSignalingOrigins ? { signalingOrigins: configuredSignalingOrigins } : {}),
    }),
  );
  ses.setPermissionRequestHandler((contents, permission, callback) => {
    callback(
      Boolean(
        contents &&
        URL.canParse(contents.getURL()) &&
        isGameDocument(new URL(contents.getURL()), origin) &&
        (permission === 'clipboard-sanitized-write' || permission === 'fullscreen'),
      ),
    );
  });
  initialized.add(ses);
  return ses;
}
