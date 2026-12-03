const { contextBridge, ipcRenderer } = require('electron');

const SIGNALING_ARG_PREFIX = '--monkeys-law-signaling-urls=';

function readSignalingUrls() {
  const arg = process.argv.find(
    (entry) => typeof entry === 'string' && entry.startsWith(SIGNALING_ARG_PREFIX),
  );
  if (!arg) return Object.freeze([]);
  const raw = arg.slice(SIGNALING_ARG_PREFIX.length);
  const origins = [];
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    try {
      const url = new URL(trimmed);
      const local =
        url.hostname === '127.0.0.1' || url.hostname === '[::1]' || url.hostname === 'localhost';
      if (
        (url.protocol === 'https:' || (local && url.protocol === 'http:')) &&
        !url.username &&
        !url.password &&
        url.pathname === '/' &&
        !url.search &&
        !url.hash &&
        !origins.includes(url.origin)
      ) {
        origins.push(url.origin);
      }
    } catch {
      // Ignore malformed signaling origin arguments.
    }
  }
  return Object.freeze(origins);
}

if (process.isMainFrame) {
  const signalingUrls = readSignalingUrls();
  contextBridge.exposeInMainWorld('desktopHost', {
    isAvailable: true,
    signalingUrls,
    startHostSession: (init) => ipcRenderer.invoke('desktop-host:start', init),
    stopHostSession: () => ipcRenderer.invoke('desktop-host:stop'),
    setActiveGuestCount: (count) => ipcRenderer.send('desktop-host:set-guest-count', count),
    openPeerSocket: (peerSlot) => ipcRenderer.invoke('desktop-host:open-peer-socket', peerSlot),
    sendPeerFrame: (peerSlot, frame) =>
      ipcRenderer.send('desktop-host:send-peer-frame', peerSlot, frame),
    closePeerSocket: (peerSlot, code, reason) =>
      ipcRenderer.send('desktop-host:close-peer-socket', peerSlot, code, reason),
    onPeerEvent(cb) {
      if (typeof cb !== 'function') {
        return () => {};
      }
      const listener = (_event, ev) => cb(ev);
      ipcRenderer.on('desktop-host:peer-event', listener);
      return () => {
        ipcRenderer.removeListener('desktop-host:peer-event', listener);
      };
    },
    requestLocalRest: (peerSlot, req) =>
      ipcRenderer.invoke('desktop-host:request-local-rest', peerSlot, req),
  });

  if (process.argv.includes('--monkeys-law-desktop-updates')) {
    contextBridge.exposeInMainWorld('desktopUpdates', {
      onStatus(callback) {
        const listener = (_event, status) => callback(status);
        ipcRenderer.on('updates:status', listener);
        ipcRenderer.send('updates:subscribe');
        return () => {
          ipcRenderer.removeListener('updates:status', listener);
        };
      },
      check: () => ipcRenderer.send('updates:check'),
      install: (version, locale) => ipcRenderer.invoke('updates:install', version, locale),
    });
  }
}
