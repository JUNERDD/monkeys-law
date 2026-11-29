import { createReelShape } from './reel-shape.js?v=8';
import { createReelVideo, emitReel, reelGeometry, watchReel } from './reel-mesh.js?v=8';
import {
  centeredPosition,
  createReelMotion,
  middleSlot,
  resizedPosition,
  wrap,
} from './reel-motion.js?v=7';

function mountEdgeOptics(root) {
  // A soft edge mask shifts the source itself and leaves areas of constant colour unchanged.
  root.insertAdjacentHTML(
    'beforeend',
    '<svg class="reel-optic" width="0" height="0" aria-hidden="true" focusable="false">' +
      '<defs><filter id="reel-film-edge" x="0" y="0" width="1" height="1" ' +
      'filterUnits="objectBoundingBox" primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">' +
      '<feOffset in="SourceAlpha" dx=".075" result="left"/>' +
      '<feOffset in="SourceAlpha" dx="-.075" result="right"/>' +
      '<feComposite in="left" in2="right" operator="in" result="core"/>' +
      '<feComposite in="SourceAlpha" in2="core" operator="out"/>' +
      '<feGaussianBlur stdDeviation=".018 .008" result="rim"/>' +
      '<feOffset in="SourceGraphic" dx=".006"/>' +
      '<feComposite in2="rim" operator="in"/>' +
      '<feMerge><feMergeNode in="SourceGraphic"/><feMergeNode/></feMerge>' +
      '</filter></defs></svg>',
  );
}

export function initNativeReel(root, links, preference = null, initialPosition) {
  const controller = new AbortController();
  const { signal } = controller;
  const video = createReelVideo('reel-native-film');
  const count = links.length;
  const nativeScroll = root.scrollLeft;
  const shapes = links.map(createReelShape);
  let geometry;
  let position = initialPosition ?? 0;
  let current;
  let source = '';
  let playFilm = false;
  let shown = false;
  let filmTimer = 0;
  mountEdgeOptics(root);
  root.classList.add('reel-native');
  root.scrollLeft = 0;
  video.addEventListener('playing', () => {
    if (source && !video.paused) video.classList.add('is-playing');
  });

  function updateFilm(retry = false) {
    if (!playFilm && shown && motion.preference === false && video.readyState >= 2) {
      video.pause();
      return;
    }
    const next =
      current && playFilm
        ? current.dataset.preview || '/site/loops/' + current.dataset.frame + '.mp4?v=5'
        : '';
    if (next === source) {
      if (retry && next && video.paused) video.play().catch(() => {});
      return;
    }
    source = next;
    video.classList.remove('is-playing');
    video.pause();
    if (source) {
      current.append(video);
      video.src = source;
      video.play().catch(() => {});
    } else {
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
  }
  function write(next) {
    position = next;
    if (!geometry) return;
    for (let i = 0; i < count; i++) shapes[i].place(geometry, i, position);
    const selected = links[wrap(Math.round(position) + middleSlot(geometry), count)];
    if (selected === current) return;
    current = selected;
    emitReel('current', current.dataset.frame);
    clearTimeout(filmTimer);
    // A quick fling can pass several posters before a new decoder source is needed.
    if (playFilm) filmTimer = setTimeout(updateFilm, 130);
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (!width || !height || (width === geometry?.width && height === geometry.height)) return;
    const before = geometry;
    geometry = reelGeometry(width, height, count);
    write(
      before
        ? resizedPosition(position, before, geometry)
        : (initialPosition ?? Math.round(nativeScroll / geometry.pitch)),
    );
    motion.reset();
  }
  const motion = createReelMotion({
    root,
    count,
    read: () => position,
    write,
    preference,
    signal,
    media(enabled, retry) {
      playFilm = enabled;
      if (!enabled) clearTimeout(filmTimer);
      updateFilm(retry);
    },
  });
  function center(index) {
    if (shown && geometry && index >= 0)
      motion.seek(centeredPosition(index, position, count, geometry));
  }
  root.addEventListener(
    'focusin',
    (event) => {
      const link = event.target.closest('.reel-frame');
      if (!link?.matches(':focus-visible')) return;
      motion.hold('focus', true);
      center(links.indexOf(link));
    },
    { signal },
  );
  root.addEventListener('focusout', () => motion.hold('focus', false), { signal });
  document.addEventListener(
    'keydown',
    (event) => {
      if (!shown || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey)
        return;
      if (event.target !== document.body && !root.contains(event.target)) return;
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      const from = links.indexOf(event.target.closest('.reel-frame') ?? current);
      event.preventDefault();
      links[wrap(from + (event.key === 'ArrowRight' ? 1 : -1), count)].focus({
        preventScroll: true,
      });
    },
    { signal },
  );
  document.addEventListener(
    'reel:select',
    (event) => center(links.findIndex((link) => link.dataset.frame === event.detail)),
    { signal },
  );
  return watchReel(
    root,
    resize,
    (value) => {
      shown = value;
      motion.show(shown);
    },
    signal,
  );
}
