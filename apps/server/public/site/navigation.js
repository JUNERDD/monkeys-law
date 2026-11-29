const guideViews = new Set(['about', 'atlas', 'wishes', 'fighters']);
const aliases = new Map([
  ['top', 'cinema'],
  ['modes', 'gallery'],
]);

export function initNavigation() {
  const views = [...document.querySelectorAll('main > [data-view]')];
  const guide = document.querySelector('.guide-nav');
  const footer = document.querySelector('.site-footer');
  const nav = document.getElementById('site-nav');
  const links = [...nav.querySelectorAll('a'), ...guide.querySelectorAll('a')];

  function route(focus = true) {
    const hash = location.hash.slice(1);
    if (hash === 'main' && document.documentElement.classList.contains('routed')) return;
    const target = document.getElementById(hash)?.closest('main > [data-view]');
    const id = hash.startsWith('frame/') ? 'frame' : (target?.id ?? aliases.get(hash) ?? 'cinema');
    const active = document.getElementById(id);
    for (const view of views) view.hidden = view !== active;
    const inGuide = guideViews.has(id);
    guide.hidden = !inGuide;
    footer.hidden = id === 'cinema';
    for (const link of links) {
      const headerDestination = id === 'frame' ? 'gallery' : inGuide ? 'about' : id;
      const current = nav.contains(link) ? headerDestination : id;
      if (link.hash === '#' + current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    document.documentElement.classList.add('routed');
    document.dispatchEvent(new CustomEvent('site:viewchange', { detail: id }));
    if (focus) {
      const heading = active.querySelector('h1, h2');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
  }

  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    document.querySelector('main').focus();
  });
  window.addEventListener('hashchange', () => route());
  route(false);
}

export function initFilm() {
  const dialog = document.getElementById('film-dialog');
  const video = document.getElementById('gameplay-film');
  const trigger = document.getElementById('play-reel');
  if (typeof dialog.showModal !== 'function') return;
  trigger.addEventListener('click', (event) => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    dialog.showModal();
    video.src = trigger.href;
    // Native controls also work when browser autoplay settings require another gesture.
    video.play().catch(() => {});
  });
  document.querySelector('.close-film').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (
      event.clientX < box.left ||
      event.clientX > box.right ||
      event.clientY < box.top ||
      event.clientY > box.bottom
    )
      dialog.close();
  });
  dialog.addEventListener('close', () => {
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (!trigger.closest('[hidden]')) trigger.focus({ preventScroll: true });
  });
  document.addEventListener('site:viewchange', () => {
    if (dialog.open) dialog.close();
  });
}
