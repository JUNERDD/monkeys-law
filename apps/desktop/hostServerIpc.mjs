import { app, dialog, ipcMain, net, powerSaveBlocker } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isGameDocument } from './clientProtocol.mjs';
import { createPeerSocketBridge } from './hostServerPeerBridge.mjs';
import {
  FORBIDDEN_GUEST_REST_RESPONSE,
  MAX_P2P_GUEST_SLOTS,
  executeLocalRestRequest,
  isValidPeerSlot,
  registerP2pSignalingRoom,
} from './hostServerPolicy.mjs';
import { createHostServerProcessController } from './hostServerProcess.mjs';

function resolveHostServerScriptPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'host-server', 'hostServer.mjs')
    : fileURLToPath(
        new URL('./node_modules/.cache/monkeys-law-host-server/hostServer.mjs', import.meta.url),
      );
}

function forbiddenResponseCopy() {
  return {
    status: FORBIDDEN_GUEST_REST_RESPONSE.status,
    headers: { ...FORBIDDEN_GUEST_REST_RESPONSE.headers },
    body: FORBIDDEN_GUEST_REST_RESPONSE.body,
  };
}

export function enableDesktopHost(gameOrigins, { signalingOrigins }) {
  function isInstalledDocument(contents, url) {
    const origin = gameOrigins.get(contents);
    return Boolean(origin && URL.canParse(url) && isGameDocument(new URL(url), origin));
  }

  function isValidActiveSender(contents) {
    return Boolean(
      contents && !contents.isDestroyed() && isInstalledDocument(contents, contents.getURL()),
    );
  }

  function fromGame({ sender, senderFrame }) {
    return Boolean(
      senderFrame &&
      senderFrame === sender.mainFrame &&
      isInstalledDocument(sender, senderFrame.url),
    );
  }

  let activeRoom = null;
  let ownerContents = null;
  let activeGuestCount = 0;
  let blockerId = null;
  let unexpectedExit = false;
  let quittingApp = false;
  let installingUpdate = false;
  let lifecycleQueue = Promise.resolve();

  const observedOwners = new WeakSet();
  const senderEpochs = new WeakMap();
  const allowCloseWindows = new WeakSet();
  const closePromptState = new WeakMap();

  function bumpSenderEpoch(contents) {
    senderEpochs.set(contents, (senderEpochs.get(contents) ?? 0) + 1);
  }

  function enqueueLifecycle(task) {
    const run = lifecycleQueue.then(task, task);
    lifecycleQueue = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  function ensurePowerBlocker() {
    if (blockerId === null || !powerSaveBlocker.isStarted(blockerId)) {
      blockerId = powerSaveBlocker.start('prevent-app-suspension');
    }
  }

  function releasePowerBlocker() {
    if (blockerId !== null) {
      if (powerSaveBlocker.isStarted(blockerId)) {
        powerSaveBlocker.stop(blockerId);
      }
      blockerId = null;
    }
  }

  function sendPeerEvent(payload) {
    if (!ownerContents || ownerContents.isDestroyed()) return;
    if (!isInstalledDocument(ownerContents, ownerContents.getURL())) return;
    ownerContents.send('desktop-host:peer-event', payload);
  }

  const hostProcess = createHostServerProcessController({
    scriptPath: resolveHostServerScriptPath(),
    userDataDir: app.getPath('userData'),
    onUnexpectedExit() {
      const hadActiveRoom = activeRoom !== null;
      activeRoom = null;
      activeGuestCount = 0;
      unexpectedExit = true;
      const hadHostSocket = peerBridge.hasPeerSocket('host');
      peerBridge.closeAll(4004, 'HOST_CLOSED');
      if (hadActiveRoom && !hadHostSocket) {
        sendPeerEvent({ peerSlot: 'host', kind: 'close', code: 4004, reason: 'HOST_CLOSED' });
      }
      releasePowerBlocker();
    },
  });

  const peerBridge = createPeerSocketBridge({
    getWsUrl: () => hostProcess.getBound()?.wsUrl ?? null,
    getActiveRoomCode: () => activeRoom?.roomCode ?? null,
    emitEvent: sendPeerEvent,
  });

  async function stopSessionInternal({ killChild = true } = {}) {
    unexpectedExit = false;
    peerBridge.closeAll(1000, 'host_closed');
    activeGuestCount = 0;
    const prevRoomId = activeRoom?.roomId ?? null;
    activeRoom = null;
    if (!killChild && prevRoomId && hostProcess.isRunning()) {
      await hostProcess
        .sendCommand({ type: 'close_room', roomId: prevRoomId }, 3_000)
        .catch(() => {});
    }
    if (killChild) {
      await hostProcess.stop();
      ownerContents = null;
      releasePowerBlocker();
    }
  }

  function observeOwnerCleanup(contents) {
    if (observedOwners.has(contents)) return;
    observedOwners.add(contents);
    contents.once('destroyed', () => {
      bumpSenderEpoch(contents);
      if (ownerContents === contents) {
        void enqueueLifecycle(() => {
          if (ownerContents !== contents) return;
          return stopSessionInternal({ killChild: true });
        });
      }
    });
    contents.on('did-start-navigation', (_event, _url, isInPlace, isMainFrame) => {
      if (!isInPlace && isMainFrame) {
        bumpSenderEpoch(contents);
        if (ownerContents === contents) {
          void enqueueLifecycle(() => {
            if (ownerContents !== contents) return;
            return stopSessionInternal({ killChild: true });
          });
        }
      }
    });
  }

  ipcMain.handle('desktop-host:start', (event, init) => {
    if (!fromGame(event)) {
      throw new Error('FORBIDDEN');
    }
    observeOwnerCleanup(event.sender);
    const startEpoch = senderEpochs.get(event.sender) ?? 0;
    const isStartStillValid = () =>
      isValidActiveSender(event.sender) && (senderEpochs.get(event.sender) ?? 0) === startEpoch;

    return enqueueLifecycle(async () => {
      if (!isStartStillValid()) {
        throw new Error('REQUEST_ABORTED');
      }
      await stopSessionInternal({ killChild: false });
      if (!isStartStillValid()) {
        await stopSessionInternal({ killChild: true });
        throw new Error('REQUEST_ABORTED');
      }
      ownerContents = event.sender;
      ensurePowerBlocker();
      try {
        await hostProcess.ensureStarted();
        if (!isStartStillValid() || ownerContents !== event.sender) {
          throw new Error('REQUEST_ABORTED');
        }
        const signaling = await registerP2pSignalingRoom({
          signalingOrigins,
          fetchImpl: (url, opts) => net.fetch(url, opts),
        });
        if (!isStartStillValid() || ownerContents !== event.sender) {
          throw new Error('REQUEST_ABORTED');
        }
        const created = await hostProcess.sendCommand({
          type: 'create_room',
          input: {
            ...(init && typeof init === 'object' ? init : {}),
            requestedRoomCode: signaling.roomCode,
          },
        });
        if (!isStartStillValid() || ownerContents !== event.sender) {
          throw new Error('REQUEST_ABORTED');
        }
        if (!created?.ok) {
          throw new Error(
            `${created?.code ?? 'CREATE_ROOM_FAILED'}: ${created?.message ?? 'Failed to create local host room.'}`,
          );
        }
        activeRoom = { roomCode: created.roomCode, roomId: created.roomId };
        return {
          roomCode: created.roomCode,
          roomId: created.roomId,
          signalingWsUrl: signaling.signalingWsUrl,
          hostToken: signaling.hostToken,
          iceServers: signaling.iceServers,
        };
      } catch (error) {
        await stopSessionInternal({ killChild: true });
        throw error;
      }
    });
  });

  ipcMain.handle('desktop-host:stop', (event) => {
    if (!fromGame(event) || !ownerContents || event.sender !== ownerContents) return;
    return enqueueLifecycle(() => {
      if (event.sender !== ownerContents) return;
      return stopSessionInternal({ killChild: true });
    });
  });

  ipcMain.on('desktop-host:set-guest-count', (event, count) => {
    if (!fromGame(event) || event.sender !== ownerContents) return;
    if (typeof count !== 'number' || !Number.isFinite(count)) return;
    activeGuestCount = Math.max(0, Math.min(MAX_P2P_GUEST_SLOTS, Math.trunc(count)));
  });

  ipcMain.handle('desktop-host:open-peer-socket', (event, peerSlot) => {
    if (!fromGame(event) || event.sender !== ownerContents || !isValidPeerSlot(peerSlot)) {
      throw new Error('FORBIDDEN');
    }
    if (unexpectedExit && !hostProcess.isRunning()) {
      sendPeerEvent({ peerSlot, kind: 'close', code: 4004, reason: 'HOST_CLOSED' });
      throw new Error('HOST_CLOSED');
    }
    return peerBridge.openPeerSocket(peerSlot);
  });

  ipcMain.on('desktop-host:send-peer-frame', (event, peerSlot, frame) => {
    if (!fromGame(event) || event.sender !== ownerContents) return;
    peerBridge.sendPeerFrame(peerSlot, frame);
  });

  ipcMain.on('desktop-host:close-peer-socket', (event, peerSlot, code, reason) => {
    if (!fromGame(event) || event.sender !== ownerContents) return;
    peerBridge.closePeerSocket(peerSlot, code, reason);
  });

  ipcMain.handle('desktop-host:request-local-rest', (event, peerSlot, req) => {
    if (!fromGame(event) || !ownerContents || event.sender !== ownerContents) {
      return forbiddenResponseCopy();
    }
    return executeLocalRestRequest({
      baseUrl: hostProcess.getBound()?.baseUrl ?? null,
      peerSlot,
      req,
    });
  });

  app.on('before-quit', () => {
    quittingApp = true;
  });

  app.once('will-quit', () => {
    peerBridge.closeAll(1001, 'app_quitting');
    releasePowerBlocker();
    hostProcess.forceKill();
  });

  function attachWindowCloseGuard(win) {
    win.on('close', (event) => {
      if (installingUpdate || allowCloseWindows.has(win)) return;
      if (!activeRoom || activeGuestCount <= 0 || win.webContents !== ownerContents) return;
      const wasQuittingApp = quittingApp;
      quittingApp = false;
      event.preventDefault();
      const openPrompt = closePromptState.get(win);
      if (openPrompt) {
        if (wasQuittingApp) openPrompt.quitApp = true;
        return;
      }
      const promptState = { quitApp: wasQuittingApp };
      closePromptState.set(win, promptState);
      const zh = app.getLocale().toLowerCase().startsWith('zh');
      const guests = activeGuestCount;
      void dialog
        .showMessageBox(win, {
          type: 'warning',
          message: zh
            ? '仍有好友连接在你的房主房间，确定关闭游戏？'
            : 'Guests are still connected to your hosted room. Close anyway?',
          detail: zh
            ? `当前有 ${guests} 位玩家正在连接。关闭窗口将立即结束房间并断开所有玩家。`
            : `${guests} guest(s) are currently connected. Closing this window will end the room and disconnect everyone.`,
          buttons: zh ? ['继续游玩', '关闭房间并退出'] : ['Keep Hosting', 'Close Room and Quit'],
          defaultId: 0,
          cancelId: 0,
          noLink: true,
        })
        .then(async ({ response }) => {
          if (response !== 1) return;
          await enqueueLifecycle(() => stopSessionInternal({ killChild: true }));
          allowCloseWindows.add(win);
          if (promptState.quitApp) {
            app.quit();
          } else if (!win.isDestroyed()) {
            win.close();
          }
        })
        .finally(() => {
          closePromptState.delete(win);
        });
    });
  }

  return {
    attachWindowCloseGuard,
    markInstallingUpdate(active = true) {
      installingUpdate = Boolean(active);
    },
    stopHostSession: () => enqueueLifecycle(() => stopSessionInternal({ killChild: true })),
  };
}
