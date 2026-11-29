const guideViews = ['wishes', 'fighters'];
const aliases = new Map([
  ['top', 'cinema'],
  ['modes', 'gallery'],
]);

export function initNavigation() {
  const header = document.querySelector('.site-header');
  const views = [...document.querySelectorAll('main > [data-view]')];
  const nav = document.querySelector('#site-nav');
  const guide = document.querySelector('.guide-nav');
  const toggle = document.querySelector('#menu-toggle');
  const links = [
    ...nav.querySelectorAll('a'),
    ...guide.querySelectorAll('a'),
    document.querySelector('.header-download'),
  ];

  function setMenu(open) {
    toggle.setAttribute('aria-expanded', String(open));
    header.classList.toggle('menu-open', open);
  }

  function route(focus = true) {
    const hash = location.hash.slice(1);
    // The skip link keeps the current view and moves directly to its main content.
    if (hash === 'main' && document.documentElement.classList.contains('routed')) return;
    const section = document.getElementById(hash)?.closest('main > [data-view]');
    const id = section?.id ?? aliases.get(hash) ?? 'cinema';
    const active = document.getElementById(id);
    for (const view of views) view.hidden = view !== active;
    const isGuide = guideViews.includes(id);
    guide.hidden = !isGuide;
    for (const link of links) {
      const destination = link.hash.slice(1);
      const current =
        destination === id || (nav.contains(link) && destination === 'wishes' && isGuide);
      if (current) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    setMenu(false);
    document.documentElement.classList.add('routed');
    if (focus) {
      const heading = active.querySelector('h1,h2');
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('site:viewchange', { detail: id }));
  }

  toggle.addEventListener('click', () => {
    const open = toggle.getAttribute('aria-expanded') !== 'true';
    setMenu(open);
    if (open) nav.querySelector('a').focus({ preventScroll: true });
  });
  header.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
  });
  document.querySelector('.skip-link').addEventListener('click', (event) => {
    event.preventDefault();
    document.querySelector('main').focus();
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && header.classList.contains('menu-open')) {
      setMenu(false);
      toggle.focus();
    }
  });
  for (const type of ['pointerdown', 'focusin']) {
    document.addEventListener(type, (event) => {
      if (!header.contains(event.target)) setMenu(false);
    });
  }
  matchMedia('(max-width: 52rem)').addEventListener('change', () => setMenu(false));
  window.addEventListener('hashchange', () => route());
  toggle.hidden = false;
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
    if (video.ended) video.currentTime = 0;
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
    if (!trigger.closest('[hidden]')) trigger.focus({ preventScroll: true });
  });
  document.addEventListener('site:viewchange', () => {
    if (dialog.open) dialog.close();
  });
}
