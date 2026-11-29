import { createNativeProjection } from './reel-canvas.js?v=9';
import { createReelShape } from './reel-shape.js?v=9';
import { createReelVideo, emitReel, reelGeometry, watchReel } from './reel-mesh.js?v=9';
import {
  centeredPosition,
  createReelMotion,
  middleSlot,
  resizedPosition,
  wrap,
} from './reel-motion.js?v=7';

export function initNativeReel(root, links, preference = null, initialPosition) {
  const controller = new AbortController();
  const { signal } = controller;
  const video = createReelVideo('reel-native-film');
  const count = links.length;
  const nativeScroll = root.scrollLeft;
  const projection = createNativeProjection(root, links);
  if (!projection.available) return projection.reset;
  const shapes = links.map(createReelShape);
  let geometry;
  let position = initialPosition ?? 0;
  let current;
  let source = '';
  let playFilm = false;
  let shown = false;
  let filmTimer = 0;
  let filmIndex = -1;
  let callback = 0;
  let frameId = -1;
  root.classList.add('reel-native');
  root.scrollLeft = 0;
  function repaint(defer = false) {
    projection.paint(shapes, frameId >= 0 ? video : null, filmIndex, frameId, defer);
  }
  function stopFrames() {
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = 0;
  }
  function present(_time, metadata) {
    callback = 0;
    if (!shown || !source || video.paused) return;
    const next = metadata?.mediaTime ?? Math.floor(video.currentTime * 20);
    if (video.readyState >= 2 && frameId !== next) {
      frameId = next;
      repaint(true);
    }
    callback = video.requestVideoFrameCallback?.(present) ?? requestAnimationFrame(present);
  }
  video.addEventListener('playing', () => {
    if (!callback) present();
  });

  function updateFilm(retry = false) {
    if (!playFilm && shown && motion.preference === false && video.readyState >= 2) {
      video.pause();
      stopFrames();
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
    stopFrames();
    frameId = -1;
    filmIndex = source ? links.indexOf(current) : -1;
    video.pause();
    if (source) {
      root.append(video);
      video.src = source;
      video.play().catch(() => {});
    } else {
      video.removeAttribute('src');
      video.load();
      video.remove();
    }
    if (shown && geometry) repaint();
  }
  function write(next) {
    position = next;
    if (!geometry) return;
    for (let i = 0; i < count; i++) shapes[i].place(geometry, i, position);
    repaint();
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
