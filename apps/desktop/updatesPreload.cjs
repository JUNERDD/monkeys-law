const { contextBridge, ipcRenderer } = require('electron');

if (process.isMainFrame) {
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
