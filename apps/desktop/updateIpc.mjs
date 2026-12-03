import { app, BrowserWindow, dialog, ipcMain, net } from 'electron';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { isGameDocument } from './clientProtocol.mjs';
import { startUpdateChecks } from './desktopUpdates.mjs';
import { installMac } from './installMac.mjs';
import { installPackage } from './installPackage.mjs';

export function enableDesktopUpdates(target, gameOrigins, hooks = {}) {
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

  let publicKey;
  try {
    publicKey = readFileSync(path.join(process.resourcesPath, 'update-public-key.pem'));
  } catch {
    console.warn('The desktop update public key could not be loaded.');
  }
  const updates = startUpdateChecks({
    currentVersion: app.getVersion(),
    target,
    publicKey,
    directory: path.join(app.getPath('userData'), 'desktop-updates'),
    request: (url, options) => net.fetch(url, options),
    install: (verified) => {
      const options = {
        ...verified,
        executable: process.execPath,
        quit: () => {
          hooks.onInstallStart?.();
          app.quit();
        },
      };
      const result =
        target.platform === 'darwin'
          ? installMac(options)
          : installPackage({
              ...options,
              platform: target.platform,
              relaunch: () => app.relaunch(),
            });
      return result.catch((error) => {
        hooks.onInstallAbort?.();
        if (error?.code !== 'UPDATE_CANCELLED')
          console.warn('Desktop update installation failed.', error.message);
        throw error;
      });
    },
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
  ipcMain.handle('updates:install', (event, version, locale) => {
    if (!fromGame(event) || typeof version !== 'string') return false;
    return updates.install(version, async () => {
      if (event.sender.isDestroyed()) return false;
      const win = BrowserWindow.fromWebContents(event.sender);
      if (!win || !fromGame(event)) return false;
      const zh = locale === 'zh-CN';
      const { response } = await dialog.showMessageBox(win, {
        type: 'question',
        message: zh ? `重启游戏并安装 v${version}？` : `Restart the game and install v${version}?`,
        detail: zh
          ? '所有游戏窗口都会关闭。选择「稍后」可继续游玩，更新包会保留。'
          : 'All game windows will close. Choose Later to keep playing and save the update for another time.',
        buttons: zh ? ['稍后', '重启并安装'] : ['Later', 'Restart and install'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      return response === 1;
    });
  });
  app.once('will-quit', () => updates.stop());
}
