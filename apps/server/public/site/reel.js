import { createNativeProjection } from './reel-canvas.js?v=9';
import {
  createReelFilm,
  createReelMesh,
  emitReel,
  reelGeometry,
  watchReel,
} from './reel-mesh.js?v=9';
import { createReelShape } from './reel-shape.js?v=9';
import { initNativeReel } from './reel-native.js?v=9';
import {
  centeredPosition,
  createReelMotion,
  middleSlot,
  resizedPosition,
  wrap,
} from './reel-motion.js?v=7';

const modified = (event) => event.altKey || event.ctrlKey || event.metaKey;

function enableReel(root, links, canvas, mesh, fallback, position) {
  const surface = document.createElement('div');
  surface.className = 'reel-surface';
  surface.append(...links);
  root.append(canvas, surface);
  root.classList.add('reel-mapped');
  const controller = new AbortController();
  const on = (target, event, fn, opts) =>
    target.addEventListener(event, fn, { ...opts, signal: controller.signal });
  const cells = links.map((link) => Number(link.dataset.cell));
  const shapes = links.map(createReelShape);
  let geometry;
  let drawRequest = 0;
  let needsLayout = true;
  let active = false;
  let focused = -1;
  let centered = 0;
  let current = null;
  let video = null;
  let upload = false;

  function invalidate() {
    if (active && geometry && !drawRequest) drawRequest = requestAnimationFrame(draw);
  }
  const film = createReelFilm(root, (source) => {
    // A deliberate pause holds the uploaded texture while releasing its decoder.
    if (!source && active && motion.preference === false && video?.videoWidth) {
      video = { videoWidth: video.videoWidth, videoHeight: video.videoHeight };
    } else video = source;
    upload = !!source;
    invalidate();
  });
  const motion = createReelMotion({
    root,
    count: links.length,
    read: () => position,
    write(value) {
      position = value;
      needsLayout = true;
      if (active && geometry) {
        // Present the pose during this motion frame so pressing a moving film catches it exactly here.
        cancelAnimationFrame(drawRequest);
        draw();
      }
    },
    signal: controller.signal,
    media: (enabled, retry) => film(enabled, root.clientWidth, retry),
  });
  function layout() {
    for (let i = 0; i < links.length; i++) shapes[i].place(geometry, i, position);
    centered = wrap(Math.round(position) + middleSlot(geometry), links.length);
    const slug = links[centered].dataset.frame;
    if (slug !== current) {
      current = slug;
      emitReel('current', slug);
    }
    needsLayout = false;
  }
  function draw() {
    drawRequest = 0;
    if (!active || !geometry) return;
    if (needsLayout) layout();
    if (upload) {
      mesh.upload(video);
      upload = false;
    }
    mesh.clear();
    for (let i = 0; i < links.length; i++) {
      const plane = shapes[i].projection;
      if (!plane.visible) continue;
      const cell = cells[i];
      const movingPlate = Number.isInteger(cell) && cell >= 0 && cell < links.length;
      mesh.paint(geometry, i, plane, focused === i, movingPlate ? video : null, cell);
    }
  }
  function visibility(shown) {
    active = shown;
    motion.show(shown);
    if (active) invalidate();
    else {
      cancelAnimationFrame(drawRequest);
      drawRequest = 0;
      focused = -1;
      root.classList.remove('is-dragging');
    }
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (width && height && (geometry?.width !== width || geometry.height !== height)) {
      const next = reelGeometry(width, height, links.length);
      if (geometry) position = resizedPosition(position, geometry, next);
      geometry = next;
      needsLayout = true;
      motion.reset();
      mesh.resize(geometry);
      layout();
    }
  }
  const indexOf = (target) => links.indexOf(target.closest?.('.reel-frame'));
  function center(i) {
    if (!active || i < 0) return;
    resize();
    if (!geometry) return;
    motion.seek(centeredPosition(i, position, links.length, geometry));
  }
  function focusIndex(i) {
    focused = i;
    motion.hold('focus', true);
    center(i);
  }
  on(document, 'reel:select', (event) =>
    center(links.findIndex((link) => link.dataset.frame === event.detail)),
  );
  on(root, 'focusin', (event) => {
    const i = indexOf(event.target);
    if (i >= 0 && links[i].matches(':focus-visible')) focusIndex(i);
  });
  on(root, 'focusout', () => {
    motion.hold('focus', false);
    focused = -1;
    invalidate();
  });
  function key(event) {
    if (!active || !geometry || event.defaultPrevented || modified(event)) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!root.contains(event.target) && event.target !== document.body) return;
    event.preventDefault();
    const direction = event.key === 'ArrowRight' ? 1 : -1;
    const index = wrap((focused >= 0 ? focused : centered) + direction, links.length);
    if (document.activeElement === links[index]) focusIndex(index);
    else links[index].focus({ preventScroll: true });
  }
  on(document, 'keydown', key);
  const refresh = watchReel(root, resize, visibility, controller.signal);
  on(canvas, 'webglcontextlost', () => {
    active = false;
    film(false, 0);
    cancelAnimationFrame(drawRequest);
    controller.abort();
    root.classList.remove('reel-mapped', 'is-dragging');
    for (const shape of shapes) shape.reset();
    root.replaceChildren(...links);
    fallback(motion.preference, position);
  });
  return refresh;
}

function primeReel(root, links) {
  const pitch = links[1].getBoundingClientRect().left - links[0].getBoundingClientRect().left;
  let position = pitch > 0 ? Math.round(root.scrollLeft / pitch) : 0;
  const shapes = links.map(createReelShape);
  const posters = createNativeProjection(root, links);
  let geometry;
  function arrange() {
    const width = root.clientWidth;
    const height = root.clientHeight;
    if (!width || !height || (geometry?.width === width && geometry.height === height)) return;
    const next = reelGeometry(width, height, links.length);
    if (geometry) position = resizedPosition(position, geometry, next);
    geometry = next;
    for (let i = 0; i < links.length; i++) shapes[i].place(geometry, i, position);
    posters.paint(shapes);
  }
  root.classList.add('reel-primed');
  root.scrollLeft = 0;
  arrange();
  const bounds = new ResizeObserver(arrange);
  bounds.observe(root);
  return () => {
    bounds.disconnect();
    posters.reset();
    root.classList.remove('reel-primed');
    for (const shape of shapes) shape.reset();
    return position;
  };
}

export function initReel() {
  const root = document.querySelector('[data-reel]');
  const links = Array.from(root?.querySelectorAll('a.reel-frame') ?? []);
  let refresh = () => {};
  const fallback = (preference = null, position) => {
    if (links.length) refresh = initNativeReel(root, links, preference, position);
  };
  if (links.length < 3) fallback();
  else {
    // The posters use the same camera immediately, even on a cold connection.
    const releasePosters = primeReel(root, links);
    const images = links.map((link) => link.querySelector('img'));
    for (const image of images) image.loading = 'eager';
    Promise.all(images.map((img) => img.decode())).then(
      () => {
        const canvas = document.createElement('canvas');
        canvas.className = 'reel-mesh';
        canvas.setAttribute('aria-hidden', 'true');
        const position = releasePosters();
        let mesh;
        try {
          mesh = createReelMesh(canvas, images);
        } catch {
          // The DOM projection can still display the recordings if GPU allocation fails.
        }
        if (mesh) refresh = enableReel(root, links, canvas, mesh, fallback, position);
        else fallback(null, position);
      },
      () => fallback(null, releasePosters()),
    );
  }
  return () => refresh();
}
