const { contextBridge, ipcRenderer } = require('electron');

if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('desktopHost', {
    isAvailable: true,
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
