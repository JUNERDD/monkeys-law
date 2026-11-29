import { initPlayerControls } from './frame-controls.js?v=5';

function localized(pair) {
  return pair[document.documentElement.lang.startsWith('zh') ? 1 : 0];
}

export function modeName(clip) {
  const data = clip.node.dataset;
  return localized([data.mode, data.modeZh]);
}

export function runtimeText(value) {
  const hundredths = Math.round(value * 100);
  const seconds = (hundredths % 6000) / 100;
  return Math.floor(hundredths / 6000) + ':' + seconds.toFixed(2).padStart(5, '0');
}

export function initFrames(clips, filteredClips) {
  const view = document.getElementById('frame');
  const film = document.getElementById('frame-film');
  const index = document.getElementById('gallery');
  const lightbox = document.getElementById('gallery-viewer');
  const title = view.querySelector('#frame-title');
  const description = view.querySelector('#frame-description');
  const still = view.querySelector('.frame-still');
  const links = [...view.querySelectorAll('[data-jump]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sequence = clips;
  let current = null;
  let resume = false;
  let blocked = false;
  let inView = false;
  const refreshControls = initPlayerControls(film);
  const shouldPause = () => document.hidden || lightbox.open || !inView;

  function refresh() {
    if (!current) return;
    refreshControls(current.node.dataset.audio === 'true', Number(current.node.dataset.duration));
    title.textContent = current.name.textContent;
    description.textContent = current.poster.alt;
    const data = current.node.dataset;
    view.querySelector('[data-field="place"]').textContent = localized([
      data.placeEn,
      data.placeZh,
    ]);
    view.querySelector('[data-field="mode"]').textContent = modeName(current);
    const next = sequence.indexOf(current);
    view.querySelector('.frame-position').textContent = `${next + 1} / ${sequence.length}`;
    const targets = {
      previous: sequence[(next + sequence.length - 1) % sequence.length],
      next: sequence[(next + 1) % sequence.length],
      first: sequence[0],
      last: sequence.at(-1),
    };
    for (const link of links) {
      const target = targets[link.dataset.jump];
      link.href = target.node.getAttribute('href');
      const name = link.querySelector('.frame-link-name');
      if (name) name.textContent = target.name.textContent;
    }
  }

  function playbackGate() {
    if (!current) return;
    const next = shouldPause();
    if (next === blocked) return;
    blocked = next;
    if (blocked) {
      resume = !film.paused;
      film.autoplay = false;
      film.pause();
    } else if (resume) {
      film.autoplay = true;
      film.play().catch(() => {});
    }
  }

  function release() {
    if (current) {
      current = null;
      film.pause();
      film.removeAttribute('src');
      film.removeAttribute('poster');
      film.load();
    }
    resume = false;
    blocked = false;
  }

  document.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#frame/"]');
    if (!link || view.contains(link)) return;
    sequence = index.contains(link) ? filteredClips() : clips;
  });
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail !== 'frame') {
      if (event.detail !== 'gallery') sequence = clips;
      release();
      return;
    }
    const slug = location.hash.slice('#frame/'.length);
    const clip = clips.find((entry) => entry.slug === slug);
    if (!clip) {
      location.replace('#gallery');
      return;
    }
    if (!sequence.includes(clip)) sequence = clips;
    if (clip !== current) {
      release();
      current = clip;
      still.dataset.openShot = clip.node.dataset.still ?? clip.slug;
      still.href = '/site/stills/' + still.dataset.openShot + '.webp';
      film.poster = clip.node.dataset.poster;
      blocked = shouldPause();
      resume = !reduced.matches && !navigator.connection?.saveData;
      film.autoplay = resume && !blocked;
      film.src = clip.media;
      if (film.autoplay) film.play().catch(() => {});
    }
    refresh();
  });
  const screen = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    playbackGate();
  });
  screen.observe(film);
  document.addEventListener('visibilitychange', playbackGate);
  return { refresh, playbackGate };
}
