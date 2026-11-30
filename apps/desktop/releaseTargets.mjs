export const DOWNLOAD_ORIGIN = 'https://downloads.monkeyslaw.cc';
export const STABLE_VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

// The installer built by each release runner and its key in the public manifest.
export const RELEASE_TARGETS = [
  {
    platform: 'darwin',
    arch: 'arm64',
    key: 'macos',
    suffix: 'mac-arm64.dmg',
    type: 'application/x-apple-diskimage',
  },
  {
    platform: 'win32',
    arch: 'x64',
    key: 'windows',
    suffix: 'win-x64.exe',
    type: 'application/vnd.microsoft.portable-executable',
  },
  {
    platform: 'linux',
    arch: 'x64',
    key: 'linux',
    suffix: 'linux-amd64.deb',
    type: 'application/vnd.debian.binary-package',
  },
];

export function versionedInstaller(version, target) {
  const name = `Monkeys-Law-${version}-${target.suffix}`;
  const key = `releases/v${version}/${name}`;
  return { name, key, url: `${DOWNLOAD_ORIGIN}/${key}` };
}
