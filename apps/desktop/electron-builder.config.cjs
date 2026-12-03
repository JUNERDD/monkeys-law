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
    'updateFeed.mjs',
    'updateCache.mjs',
    'updateSignature.mjs',
    'installMac.mjs',
    'installPackage.mjs',
    'updateIpc.mjs',
    'hostServerIpc.mjs',
    'hostServerPeerBridge.mjs',
    'hostServerPolicy.mjs',
    'hostServerProcess.mjs',
    'preload.cjs',
  ],
  directories: {
    output: 'dist',
  },
  extraResources: [
    { from: 'update-public-key.pem', to: 'update-public-key.pem' },
    {
      from: '../web/dist',
      to: 'game',
      filter: ['**/*', '!**/*.br', '!**/*.gz', '!**/*.map'],
    },
    {
      from: 'node_modules/.cache/monkeys-law-host-server',
      to: 'host-server',
    },
  ],
  protocols: [
    {
      name: "Monkey's Law",
      schemes: ['monkeyslaw'],
    },
  ],
  icon: '../web/public/art/brand/icon-512.png',
  beforePack: async ({ electronPlatformName }) => {
    if (electronPlatformName === 'darwin') {
      const { buildMacHelper } = await import('./native/buildMacHelper.mjs');
      await buildMacHelper();
    }
  },
  mac: {
    target: 'dmg',
    category: 'public.app-category.action-games',
    identity: process.env.CSC_NAME || (process.env.CSC_LINK ? undefined : '-'),
    extraResources: [
      {
        from: 'node_modules/.cache/monkeys-law-native/monkeys-law-updater',
        to: 'monkeys-law-updater',
      },
    ],
  },
  win: {
    target: 'nsis',
  },
  linux: {
    target: 'deb',
    extraResources: [{ from: 'native/install-deb', to: 'install-deb' }],
    category: 'Game',
    executableName: 'monkeys-law',
    syncDesktopName: true,
    executableArgs: [],
  },
  deb: {
    packageName: 'monkeys-law',
    // Append the updater dependencies to electron-builder's runtime library list.
    fpm: ['--depends', 'pkexec | policykit-1', '--depends', 'openssl (>= 3.0.0)'],
    maintainer: "Monkey's Law contributors <JUNERDD@users.noreply.github.com>",
  },
};
