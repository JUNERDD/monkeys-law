import { app, BrowserWindow, ipcMain, net, shell } from 'electron';
import { isGameDocument } from './clientProtocol.mjs';
import { startUpdateChecks } from './desktopUpdates.mjs';

export function enableDesktopUpdates(target, gameOrigins) {
  function isInstalledDocument(contents, url) {
    const origin = gameOrigins.get(contents);
    return origin && URL.canParse(url) && isGameDocument(new URL(url), origin);
  }

  function fromGame({ sender, senderFrame }) {
    return (
      senderFrame &&
      senderFrame === sender.mainFrame &&
      isInstalledDocument(sender, senderFrame.url)
    );
  }

  const updates = startUpdateChecks({
    currentVersion: app.getVersion(),
    target,
    request: (url, options) => net.fetch(url, options),
    openExternal: (url) => shell.openExternal(url),
    onStatus(status) {
      for (const win of BrowserWindow.getAllWindows()) {
        const contents = win.webContents;
        if (isInstalledDocument(contents, contents.getURL()))
          contents.send('updates:status', status);
      }
    },
  });
  ipcMain.on('updates:subscribe', (event) => {
    if (fromGame(event)) event.reply('updates:status', updates.status);
  });
  ipcMain.on('updates:check', (event) => {
    if (fromGame(event)) void updates.check();
  });
  ipcMain.handle('updates:download', (event) => (fromGame(event) ? updates.openDownload() : false));
  app.once('will-quit', () => updates.stop());
}
