import { createReelVideo, emitReel, watchReel } from './reel-mesh.js';

export function initNativeReel(root, links, preference = null) {
  const video = createReelVideo('reel-native-film');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const offset = links[0].offsetLeft;
  root.classList.add('reel-native');
  root.scrollLeft += links[0].offsetLeft - offset;
  let current = null;
  let shown = false;
  let playing;
  let source = '';
  let inspected = null;
  let scrolling = false;
  let pending = 0;
  let settled = 0;

  function report(value) {
    if (value === playing) return;
    playing = value;
    emitReel('playing', value);
  }
  function updateFilm(retry = false) {
    const allowed = preference ?? (!reduced.matches && !connection?.saveData);
    const clip = current?.dataset.preview || `/site/loops/${current?.dataset.frame}.mp4`;
    let next = allowed && shown && current ? clip : '';
    if (scrolling && next !== source) next = '';
    if (next === source) {
      if (retry && next && video.paused) video.play().catch(() => report(false));
      return;
    }
    source = next;
    video.pause();
    report(false);
    if (source) {
      current.append(video);
      video.src = source;
      video.play().catch(() => report(false));
    } else {
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
  }
  function measure() {
    pending = 0;
    const middle = root.getBoundingClientRect().left + root.clientWidth / 2;
    let distance = Infinity;
    let nearest = current;
    for (const link of links) {
      const box = link.getBoundingClientRect();
      const delta = Math.abs(box.left + box.width / 2 - middle);
      if (delta < distance) {
        distance = delta;
        nearest = link;
      }
    }
    if (nearest === current) return;
    current = nearest;
    emitReel('current', current.dataset.frame);
    updateFilm();
  }
  function endScroll() {
    scrolling = false;
    measure();
    updateFilm();
  }
  function onScroll() {
    if (!shown) return;
    scrolling = true;
    if (!pending) pending = requestAnimationFrame(measure);
    clearTimeout(settled);
    settled = setTimeout(endScroll, 140);
  }
  function inspect(value) {
    if (value === inspected) return;
    inspected = value;
    emitReel('inspect', value);
  }
  function center(link) {
    if (shown && link)
      link.scrollIntoView({
        inline: 'center',
        block: 'nearest',
        behavior: reduced.matches ? 'instant' : 'smooth',
      });
  }

  root.addEventListener('scroll', onScroll, { passive: true });
  for (const type of ['pointerover', 'focusin'])
    root.addEventListener(type, (event) =>
      inspect(event.target.closest('.reel-frame')?.dataset.frame ?? null),
    );
  for (const type of ['pointerleave', 'focusout']) root.addEventListener(type, () => inspect(null));
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const from = links.indexOf(event.target.closest('.reel-frame') ?? current);
    const step = event.key === 'ArrowRight' ? 1 : -1;
    const link = links[(from + step + links.length) % links.length];
    event.preventDefault();
    link.focus({ preventScroll: true });
    center(link);
  });
  document.addEventListener('reel:select', (event) =>
    center(links.find((link) => link.dataset.frame === event.detail)),
  );
  document.addEventListener('reel:play', (event) => {
    if (!shown || location.hash.startsWith('#frame/') || typeof event.detail !== 'boolean') return;
    preference = event.detail;
    updateFilm(true);
  });
  video.addEventListener('playing', () => report(!!source && !video.paused));
  video.addEventListener('pause', () => {
    if (video.paused) report(false);
  });
  video.addEventListener('error', () => report(false));
  reduced.addEventListener('change', () => updateFilm());
  connection?.addEventListener('change', () => updateFilm());
  report(false);
  return watchReel(
    root,
    measure,
    (value) => {
      shown = value;
      if (!shown) {
        clearTimeout(settled);
        cancelAnimationFrame(pending);
        pending = 0;
        scrolling = false;
        inspect(null);
      }
      updateFilm();
    },
    new AbortController().signal,
  );
}
