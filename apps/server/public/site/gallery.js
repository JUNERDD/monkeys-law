import { initFrames, modeName, runtimeText } from './frame.js';
import { initStillViewer } from './stills.js';

function indexPlayback(gallery, body, clips, currentList) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 54rem)');
  const lightbox = document.getElementById('gallery-viewer');
  const preview = gallery.querySelector('.index-preview');
  const toggle = gallery.querySelector('.index-toggle');
  const pauseLabel = toggle.querySelector('.pause-preview');
  const playLabel = toggle.querySelector('.play-preview');
  const previewPlate = preview.querySelector('.index-preview-plate');
  const previewImage = preview.querySelector('img');
  const text = preview.querySelector('p');
  const ratios = new Map();
  const video = document.createElement('video');
  video.className = 'index-motion';
  video.setAttribute('aria-hidden', 'true');
  video.defaultMuted = true;
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'none';
  let enabled = false;
  let manualMotion = null;
  const canPlay = () => manualMotion ?? (!reduced.matches && !navigator.connection?.saveData);
  let chosen = null;
  let playing = null;
  let waiting = 0;
  let slot = null;

  function stop() {
    if (!playing) return;
    playing = null;
    slot = null;
    video.pause();
    video.classList.remove('running');
    video.remove();
    video.removeAttribute('src');
    video.load();
  }

  function display(clip) {
    if (!clip || body.dataset.format !== 'list' || compact.matches) return;
    const image = clip.poster.getAttribute('src');
    if (previewImage.getAttribute('src') !== image) previewImage.src = image;
    text.textContent = clip.name.textContent;
  }

  function update() {
    clearTimeout(waiting);
    const moving = canPlay();
    pauseLabel.hidden = !moving;
    playLabel.hidden = moving;
    if (!enabled || document.hidden || lightbox.open) {
      stop();
      return;
    }
    const list = currentList();
    const first = list.find((entry) => (ratios.get(entry.node) ?? 0) > 0.32);
    const clip = list.includes(chosen) && (ratios.get(chosen.node) ?? 0) > 0.1 ? chosen : first;
    display(clip ?? list[0]);
    if (!clip || !moving) {
      stop();
      return;
    }

    const anchor = body.dataset.format === 'list' && !compact.matches ? previewPlate : clip.plate;
    if (clip === playing && anchor === slot) return;
    stop();
    playing = clip;
    slot = anchor;
    anchor.append(video);
    video.src = '/site/loops/' + clip.slug + '.mp4';
    video.play().catch(() => {});
  }

  function choose(event) {
    const anchor = event.target.closest('.gallery-shot');
    if (!anchor) return;
    const next = clips.find((clip) => clip.node === anchor);
    if (chosen === next) return;
    chosen = next;
    display(next);
    clearTimeout(waiting);
    waiting = setTimeout(update, 90);
  }

  const observer = new IntersectionObserver(
    (changes) => {
      for (const entry of changes) ratios.set(entry.target, entry.intersectionRatio);
      update();
    },
    { threshold: [0, 0.12, 0.34, 0.7] },
  );
  toggle.hidden = false;
  toggle.addEventListener('click', () => {
    manualMotion = !canPlay();
    update();
  });
  video.addEventListener('playing', () => {
    if (playing) video.classList.add('running');
  });
  gallery.querySelector('.gallery-grid').addEventListener('pointerover', choose);
  gallery.querySelector('.gallery-grid').addEventListener('focusin', choose);
  reduced.addEventListener('change', update);
  compact.addEventListener('change', update);
  document.addEventListener('visibilitychange', update);
  document.addEventListener('site:viewchange', (event) => {
    enabled = event.detail === 'gallery';
    observer.disconnect();
    ratios.clear();
    if (enabled) for (const clip of clips) observer.observe(clip.node);
    update();
  });
  return update;
}

function preference(key, value) {
  try {
    if (value === undefined) return sessionStorage.getItem('monkeys-law:index:' + key);
    sessionStorage.setItem('monkeys-law:index:' + key, value);
  } catch {
    // The chosen view still works within this page when browser storage is unavailable.
  }
  return null;
}

export function initGallery() {
  const gallery = document.getElementById('gallery');
  const body = gallery.querySelector('.index-body');
  const grid = gallery.querySelector('.gallery-grid');
  const filters = gallery.querySelector('.gallery-filters');
  const formats = gallery.querySelector('.index-formats');
  const count = gallery.querySelector('.gallery-count');
  const clips = [...grid.querySelectorAll('.gallery-shot')].map((node) => {
    const mode = document.createElement('small');
    mode.className = 'index-mode';
    const name = node.querySelector('.gallery-name');
    name.after(mode);
    const time = document.createElement('small');
    time.className = 'index-runtime';
    time.textContent = runtimeText(Number(node.dataset.duration));
    node.querySelector('figcaption').append(time);
    const record = {
      node,
      name,
      mode,
      slug: node.dataset.frame,
      media: node.getAttribute('href'),
      kind: node.querySelector('.gallery-kind'),
      poster: node.querySelector('img'),
      plate: node.querySelector('.index-plate'),
    };
    node.href = '#frame/' + record.slug;
    return record;
  });
  const savedFilter = preference('filter');
  let filter = clips.some(({ node }) => node.dataset.category === savedFilter)
    ? savedFilter
    : 'all';
  let format = preference('format') === 'list' ? 'list' : 'grid';
  let visible = clips;
  let returnPoint = null;
  let lastView = null;

  const frames = initFrames(clips, () => visible);
  const playback = indexPlayback(gallery, body, clips, () => visible);
  const refreshStills = initStillViewer(() => {
    playback();
    frames.playbackGate();
  });

  function refresh() {
    count.textContent = document.documentElement.lang.startsWith('zh')
      ? `${visible.length} 段录像`
      : `${visible.length} recordings`;
    for (const clip of clips) clip.mode.textContent = modeName(clip);
    playback();
    frames.refresh();
    refreshStills();
  }

  function apply() {
    body.dataset.format = format;
    visible = clips.filter(({ node }) => filter === 'all' || node.dataset.category === filter);
    for (const clip of clips) {
      clip.node.hidden = !visible.includes(clip);
    }
    for (const button of formats.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.format === format));
    for (const button of filters.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(button.dataset.filter === filter));
    refresh();
  }

  formats.hidden = false;
  filters.hidden = false;
  formats.addEventListener('click', (event) => {
    const button = event.target.closest('[data-format]');
    if (!button || !formats.contains(button)) return;
    format = button.dataset.format;
    preference('format', format);
    apply();
  });
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    filter = button.dataset.filter;
    preference('filter', filter);
    apply();
  });
  grid.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const anchor = event.target.closest('.gallery-shot');
    if (anchor) returnPoint = { anchor, y: scrollY };
  });
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail === 'gallery') {
      if (lastView === 'frame' && returnPoint && !returnPoint.anchor.hidden) {
        const { anchor, y } = returnPoint;
        requestAnimationFrame(() => {
          if (gallery.hidden) return;
          window.scrollTo(0, y);
          anchor.focus({ preventScroll: true });
        });
      }
    }
    if (event.detail !== 'frame' && event.detail !== 'gallery') returnPoint = null;
    lastView = event.detail;
  });
  apply();
  return refresh;
}
