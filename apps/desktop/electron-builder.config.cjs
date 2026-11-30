module.exports = {
  appId: 'cc.monkeyslaw.client',
  artifactName: 'Monkeys-Law-${version}-${os}-${arch}.${ext}',
  files: [
    'main.mjs',
    'clientProtocol.mjs',
    'gameSession.mjs',
    'installedFile.mjs',
    'desktopUpdates.mjs',
    'releaseTargets.mjs',
    'updateIpc.mjs',
    'updatesPreload.cjs',
  ],
  directories: {
    output: 'dist',
  },
  extraResources: [
    {
      from: '../web/dist',
      to: 'game',
      filter: ['**/*', '!**/*.br', '!**/*.gz', '!**/*.map'],
    },
  ],
  protocols: [
    {
      name: "Monkey's Law",
      schemes: ['monkeyslaw'],
    },
  ],
  icon: '../web/public/art/brand/icon-512.png',
  mac: {
    target: 'dmg',
    category: 'public.app-category.action-games',
    identity: process.env.CSC_NAME || (process.env.CSC_LINK ? undefined : '-'),
  },
  win: {
    target: 'nsis',
  },
  linux: {
    target: 'deb',
    category: 'Game',
    executableName: 'monkeys-law',
    syncDesktopName: true,
    executableArgs: [],
  },
  deb: {
    packageName: 'monkeys-law',
    maintainer: "Monkey's Law contributors <JUNERDD@users.noreply.github.com>",
  },
};
