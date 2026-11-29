// The download control under the reel opens a platform chooser in place, with this computer's
// installer listed first. Old links to #download open the chooser instead of a separate page.
const platformNames = { windows: 'Windows', macos: 'macOS', linux: 'Linux' };

function currentPlatform() {
  const agent = navigator.userAgent.toLowerCase();
  const platform = (navigator.userAgentData?.platform ?? navigator.platform ?? '').toLowerCase();
  // iPadOS reports a desktop Mac, so touch support is what tells the two apart.
  const handheld =
    navigator.userAgentData?.mobile ||
    /android|iphone|ipad|ipod|mobile/.test(agent) ||
    (platform.startsWith('mac') && navigator.maxTouchPoints > 1);
  if (handheld) return 'handheld';
  if (platform.startsWith('win')) return 'windows';
  if (platform.startsWith('mac')) return 'macos';
  if (platform.includes('linux') && !platform.includes('android')) return 'linux';
  return null;
}

export function initDownload() {
  const button = document.querySelector('.get-game-button');
  const menu = document.getElementById('get-game-menu');
  if (!button || !menu) return;
  const platform = currentPlatform();
  const option = menu.querySelector(`.get-game-option[data-platform="${platform}"]`);
  if (option) {
    option.dataset.here = '';
    option.querySelector('.get-game-here').hidden = false;
    option.closest('li').parentElement.prepend(option.closest('li'));
    const label = button.querySelector('.get-game-platform');
    label.textContent = platformNames[platform];
    label.hidden = false;
  }
  menu.querySelector('.get-game-note').hidden = platform !== 'handheld';

  button.setAttribute('aria-expanded', 'false');
  menu.addEventListener('toggle', (event) => {
    const open = event.newState === 'open';
    button.setAttribute('aria-expanded', String(open));
    if (!open && location.hash === '#download') {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
  });
  function follow() {
    if (location.hash !== '#download' || typeof menu.showPopover !== 'function') return;
    if (!menu.matches(':popover-open')) menu.showPopover();
  }
  window.addEventListener('hashchange', follow);
  follow();
}
