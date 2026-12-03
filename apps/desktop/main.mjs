import { app, BrowserWindow, dialog, Menu, screen } from 'electron';
import { fileURLToPath } from 'node:url';
import {
  isGameDocument,
  parseInvitation,
  serverOrigin,
  signalingOrigins,
} from './clientProtocol.mjs';
import { gameSession } from './gameSession.mjs';
import { enableDesktopHost } from './hostServerIpc.mjs';
import { RELEASE_TARGETS } from './releaseTargets.mjs';
import { enableDesktopUpdates } from './updateIpc.mjs';

app.setName("Monkey's Law");
const defaultOrigin = serverOrigin(process.env.MONKEYS_LAW_SERVER_URL);
const configuredSignalingOrigins = signalingOrigins(process.env.MONKEYS_LAW_SIGNALING_URLS);
const updateTarget =
  app.isPackaged &&
  RELEASE_TARGETS.find(
    (target) => target.platform === process.platform && target.arch === process.arch,
  );
const gameOrigins = new WeakMap();
let desktopHost = null;
let pendingInvite = process.argv.map(parseInvitation).find(Boolean);

function openGame(route = '/', origin = defaultOrigin) {
  const { width, height } = screen.getPrimaryDisplay().workAreaSize;
  const win = new BrowserWindow({
    width: Math.min(1600, width),
    height: Math.min(960, height),
    minWidth: 640,
    minHeight: 420,
    show: false,
    backgroundColor: '#101d15',
    autoHideMenuBar: true,
    title: app.name,
    webPreferences: {
      session: gameSession(origin, defaultOrigin, configuredSignalingOrigins),
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
      preload: fileURLToPath(new URL('./preload.cjs', import.meta.url)),
      additionalArguments: [
        ...(updateTarget ? ['--monkeys-law-desktop-updates'] : []),
        `--monkeys-law-signaling-urls=${configuredSignalingOrigins.join(',')}`,
      ],
    },
  });
  gameOrigins.set(win.webContents, origin);
  desktopHost?.attachWindowCloseGuard(win);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', (event) => {
    if (!isGameDocument(new URL(event.url), origin)) event.preventDefault();
  });
  win.once('ready-to-show', () => win.show());
  void win.loadURL(origin + route);
}

async function acceptInvitation(invite) {
  if (!app.isReady()) {
    pendingInvite = invite;
    return;
  }
  const origin = invite.origin ?? defaultOrigin;
  const windows = BrowserWindow.getAllWindows();
  const existing = windows.find((win) => win.webContents.getURL() === origin + invite.route);
  if (existing) {
    if (existing.isMinimized()) existing.restore();
    existing.focus();
    return;
  }
  if (
    origin !== defaultOrigin &&
    !windows.some((win) => win.webContents.getURL().startsWith(origin + '/'))
  ) {
    const zh = app.getLocale().startsWith('zh');
    const { response } = await dialog.showMessageBox({
      type: 'question',
      message: zh
        ? '连接此邀请的联机服务器？'
        : 'Connect to the multiplayer server in this invitation?',
      detail: origin,
      buttons: zh ? ['连接', '取消'] : ['Connect', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
    });
    if (response !== 0) {
      if (!BrowserWindow.getAllWindows().length) openGame();
      return;
    }
  }
  openGame(invite.route, origin);
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('open-url', (event, raw) => {
    event.preventDefault();
    const invite = parseInvitation(raw);
    if (invite) void acceptInvitation(invite);
  });
  app.on('second-instance', (_event, args) => {
    const invite = args.map(parseInvitation).find(Boolean);
    if (invite) void acceptInvitation(invite);
    else {
      const current = BrowserWindow.getAllWindows()[0];
      if (current?.isMinimized()) current.restore();
      current?.focus();
    }
  });
  app.whenReady().then(() => {
    desktopHost = enableDesktopHost(gameOrigins, {
      signalingOrigins: configuredSignalingOrigins,
    });
    if (updateTarget) {
      enableDesktopUpdates(updateTarget, gameOrigins, {
        onInstallStart: () => desktopHost?.markInstallingUpdate(true),
        onInstallAbort: () => desktopHost?.markInstallingUpdate(false),
      });
    }
    // Keep native editing shortcuts for room codes, names and wish text.
    Menu.setApplicationMenu(
      Menu.buildFromTemplate([
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' }] : []),
        { role: 'editMenu' },
        { role: 'viewMenu', submenu: [{ role: 'togglefullscreen' }] },
        { role: 'windowMenu' },
      ]),
    );
    if (app.isPackaged) app.setAsDefaultProtocolClient('monkeyslaw');
    if (pendingInvite) void acceptInvitation(pendingInvite);
    else openGame();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) openGame();
    });
  });
  app.on('window-all-closed', () => app.quit());
}
