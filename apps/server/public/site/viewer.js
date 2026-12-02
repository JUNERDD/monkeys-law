import { initPlayerControls } from './frame-controls.js?v=7';
import { frameBox, hideViewer, resetViewer, showViewer } from './viewer-motion.js?v=2';

// One modal plays every recording in full. It opens from a reel frame, steps through the whole
// reel, and hands the recording it ends on back to the reel when it closes.
const zh = () => document.documentElement.lang.startsWith('zh');
const text = (data, name) => (zh() ? data[name + 'Zh'] : data[name + 'En']);
const plain = (event) =>
  !event.button && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;
const emit = (name, detail) => document.dispatchEvent(new CustomEvent(name, { detail }));

export function runtimeText(value) {
  const hundredths = Math.round(value * 100);
  const seconds = (hundredths % 6000) / 100;
  return Math.floor(hundredths / 6000) + ':' + seconds.toFixed(2).padStart(5, '0');
}

function recording(node) {
  const data = node.dataset;
  const plate = node.querySelector('img');
  return {
    node,
    key: data.frame,
    src: data.media,
    poster: data.poster,
    thumb: plate.getAttribute('src'),
    audio: data.audio === 'true',
    duration: Number(data.duration),
    category: data.category,
    title: () => plate.alt,
    caption: () => text(data, 'caption'),
    kind: () => text(data, 'kind'),
    facts: () => [text(data, 'place'), text(data, 'mode'), runtimeText(data.duration)],
  };
}

export function initViewer() {
  const dialog = document.getElementById('media-viewer');
  const video = dialog.querySelector('video');
  const plate = dialog.querySelector('.viewer-plate');
  const rail = dialog.querySelector('.viewer-rail');
  const kind = dialog.querySelector('.viewer-kind');
  const facts = dialog.querySelector('.viewer-facts');
  const surface = dialog.querySelector('.viewer-screen');
  const info = dialog.querySelector('.viewer-info');
  new ResizeObserver(([{ contentRect }]) => {
    if (!contentRect.width || document.fullscreenElement === surface) return;
    // The caption can wrap and resize the stage. Apply its width in the next frame.
    requestAnimationFrame(() => info.style.setProperty('--screen-width', `${contentRect.width}px`));
  }).observe(surface);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const refreshControls = initPlayerControls(video);
  const frames = [...document.querySelectorAll('.reel-frame')];
  // Each frame links to its recording file; with scripts it opens the viewer as #frame/<slug>.
  for (const node of frames) {
    node.dataset.media = node.getAttribute('href');
    node.href = '#frame/' + node.dataset.frame;
  }
  const sequence = frames.map(recording);
  let index = 0;
  let opener = null;
  let touch = null;
  let closing = null;

  function stopFilm() {
    video.pause();
    video.removeAttribute('src');
    video.removeAttribute('poster');
    video.load();
    delete video.dataset.key;
  }
  function render() {
    const item = sequence[index];
    dialog.querySelector('#viewer-title').textContent = item.title();
    dialog.querySelector('#viewer-caption').textContent = item.caption();
    kind.textContent = item.kind();
    dialog.dataset.category = item.category;
    dialog.querySelector('.viewer-index').textContent = `${index + 1} / ${sequence.length}`;
    const [place, mode, runtime] = item.facts();
    facts.querySelector('[data-field="place"]').textContent = place;
    facts.querySelector('[data-field="mode"]').textContent = mode;
    facts.querySelector('[data-field="runtime"]').textContent = runtime;
    if (video.dataset.key !== item.key) {
      // The reel's still sits under the film, so the screen is never empty while it loads.
      plate.src = item.thumb;
      video.dataset.key = item.key;
      video.poster = item.poster;
      video.src = item.src;
      refreshControls(item.audio, item.duration);
      if (!reduced.matches && !navigator.connection?.saveData) video.play().catch(() => {});
    }
    [...rail.children].forEach((thumb, i) => {
      thumb.classList.toggle('is-current', i === index);
      if (i === index && dialog.open) thumb.scrollIntoView({ block: 'nearest', inline: 'center' });
    });
  }
  function show(next) {
    if (closing) return;
    index = (next + sequence.length) % sequence.length;
    render();
    // Behind the viewer the reel turns to the recording on screen, ready to take it back.
    emit('reel:select', sequence[index].key);
    emit('reel:lift', sequence[index].key);
  }
  rail.replaceChildren(
    ...sequence.map((item, i) => {
      const thumb = document.createElement('button');
      thumb.type = 'button';
      thumb.tabIndex = -1;
      const picture = document.createElement('img');
      picture.src = item.thumb;
      picture.alt = '';
      picture.loading = 'lazy';
      thumb.append(picture);
      thumb.addEventListener('click', () => show(i));
      return thumb;
    }),
  );
  function labelRail() {
    [...rail.children].forEach((thumb, i) => thumb.setAttribute('aria-label', sequence[i].title()));
  }

  function open(slug, from) {
    const start = sequence.findIndex((item) => item.key === slug);
    if (start < 0 || typeof dialog.showModal !== 'function') return false;
    if (closing) return true;
    index = start;
    opener = from;
    const origin = frameBox(from);
    labelRail();
    render();
    if (!dialog.open) dialog.showModal();
    render();
    showViewer(dialog, origin);
    // The reel stops behind the viewer first, so a recording opened without a frame to grow
    // from is parked at the centre instead of being turned to.
    emit('viewer:toggle', true);
    if (!origin) emit('reel:select', slug);
    emit('reel:lift', slug);
    return true;
  }
  // Every way out (the close button, Escape, the backdrop, the address) settles the recording
  // back into its reel frame before the dialog closes.
  function dismiss() {
    if (!dialog.open || closing) return;
    const target = sequence[index].node;
    closing = hideViewer(dialog, frameBox(target))
      .catch(() => {})
      .then(() => {
        closing = null;
        opener = target;
        if (dialog.open) dialog.close();
      });
  }

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || !plain(event)) return;
    const target = event.target.closest('a[href^="#frame/"]');
    if (!target || dialog.contains(target)) return;
    if (open(target.getAttribute('href').slice('#frame/'.length), target)) event.preventDefault();
  });
  dialog.querySelector('.viewer-close').addEventListener('click', dismiss);
  for (const step of dialog.querySelectorAll('.viewer-step'))
    step.addEventListener('click', () => show(index + Number(step.dataset.step)));
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dismiss();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    dismiss();
  });
  dialog.addEventListener('keydown', (event) => {
    if (event.altKey || event.metaKey || event.ctrlKey || event.target.matches('input')) return;
    const moves = {
      ArrowLeft: index - 1,
      ArrowRight: index + 1,
      Home: 0,
      End: sequence.length - 1,
    };
    if (!Object.hasOwn(moves, event.key)) return;
    event.preventDefault();
    show(moves[event.key]);
  });
  surface.addEventListener('pointerdown', (event) => {
    touch = event.pointerType === 'touch' && event.isPrimary ? event : null;
  });
  surface.addEventListener('pointerup', (event) => {
    if (!touch || touch.pointerId !== event.pointerId) return;
    const dx = event.clientX - touch.clientX;
    const dy = event.clientY - touch.clientY;
    touch = null;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.5) show(index + (dx < 0 ? 1 : -1));
  });
  dialog.addEventListener('close', () => {
    resetViewer();
    stopFilm();
    plate.removeAttribute('src');
    if (location.hash.startsWith('#frame/')) {
      history.replaceState(history.state, '', location.pathname + location.search);
    }
    emit('viewer:toggle', false);
    emit('reel:lift', null);
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) video.pause();
  });
  // A shared link such as #frame/skybridge opens its recording above the reel.
  function follow() {
    if (location.hash.startsWith('#frame/'))
      open(decodeURIComponent(location.hash.slice('#frame/'.length)), null);
    else dismiss();
  }
  window.addEventListener('hashchange', follow);
  follow();
  return () => {
    if (!dialog.open) return;
    labelRail();
    render();
  };
}
