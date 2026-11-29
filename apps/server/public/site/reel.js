import {
  createReelFilm,
  createReelMesh,
  emitReel,
  reelGeometry,
  watchReel,
} from './reel-mesh.js?v=5';
import { initNativeReel } from './reel-native.js?v=5';
import {
  centeredPosition,
  createReelMotion,
  guardDragClicks,
  middleSlot,
  resizedPosition,
  wrap,
} from './reel-motion.js?v=5';

const modified = (event) => event.altKey || event.ctrlKey || event.metaKey;

function enableReel(root, links, canvas, mesh, fallback) {
  const surface = document.createElement('div');
  surface.className = 'reel-surface';
  const nativeScroll = root.scrollLeft;
  surface.append(...links);
  root.append(canvas, surface);
  root.classList.add('reel-mapped');
  const controller = new AbortController();
  const on = (target, event, fn, opts) =>
    target.addEventListener(event, fn, { ...opts, signal: controller.signal });
  const cells = links.map((link) => Number(link.dataset.cell));
  const positions = new Float64Array(links.length);
  const footprint = {};
  let geometry;
  let phase = 0;
  let destination = null;
  let speed = 0;
  let previousTime = 0;
  let drawRequest = 0;
  let needsLayout = true;
  let active = false;
  let snapAfterInput = false;
  let pointer = null;
  const suppressDragClick = guardDragClicks(root, controller.signal);
  let hovered = -1;
  let focused = -1;
  let centered = 0;
  let current = null;
  let inspected = null;
  let video = null;
  let upload = false;

  function inspect() {
    const index = pointer?.dragging || speed ? centered : hovered >= 0 ? hovered : focused;
    const slug = active ? (links[index]?.dataset.frame ?? null) : null;
    if (inspected === slug) return;
    inspected = slug;
    emitReel('inspect', slug);
  }
  function invalidate() {
    if (active && geometry && !drawRequest) drawRequest = requestAnimationFrame(draw);
  }
  const film = createReelFilm(root, (source) => {
    // A deliberate pause holds the uploaded texture while releasing its decoder.
    if (!source && active && motion.preference === false && video?.videoWidth) {
      video = { videoWidth: video.videoWidth, videoHeight: video.videoHeight };
    } else video = source;
    upload = !!source;
    if (source && active && geometry && !drawRequest) draw(performance.now());
    else invalidate();
  });
  function readPosition() {
    return geometry ? phase + geometry.restOffset / geometry.pitch : 0;
  }
  function writePosition(value) {
    if (!geometry) return;
    phase = value - geometry.restOffset / geometry.pitch;
    needsLayout = true;
    invalidate();
  }
  const motion = createReelMotion({
    read: readPosition,
    write: writePosition,
    signal: controller.signal,
    media: (enabled, retry) => film(enabled, root.clientWidth, retry),
    stop(shown) {
      stop();
      snapAfterInput = false;
      if (shown) writePosition(Math.round(readPosition()));
    },
  });
  function layout() {
    for (let i = 0; i < links.length; i++) {
      const left = (wrap(i - phase + 1, links.length) - 1) * geometry.pitch;
      positions[i] = left;
      const { left: x, top, width, height } = geometry.footprint(left, footprint);
      links[i].style.transform = `translate(${x}px, ${top}px) scale(${width}, ${height})`;
    }
    centered = wrap(Math.round(readPosition()) + middleSlot(geometry), links.length);
    const slug = links[centered].dataset.frame;
    if (slug !== current) {
      current = slug;
      emitReel('current', slug);
    }
    needsLayout = false;
    inspect();
  }
  function draw(now) {
    drawRequest = 0;
    if (!active || !geometry) return;
    const dt = Math.min(48, now - previousTime);
    previousTime = now;
    const moving = destination !== null || speed !== 0;
    if (destination !== null) {
      phase += (destination - phase) * (1 - Math.exp(-dt / 62));
      if (Math.abs(destination - phase) * geometry.pitch < 0.35) {
        phase = destination;
        destination = null;
      }
    } else if (speed) {
      phase += (speed * dt) / geometry.pitch;
      speed *= Math.exp(-dt / 195);
      if (Math.abs(speed) < 0.025) speed = 0;
    }
    if (needsLayout || moving) layout();
    if (upload) {
      mesh.upload(video);
      upload = false;
    }
    mesh.clear();
    for (let i = 0; i < links.length; i++) {
      const left = positions[i];
      if (left + geometry.plate <= 0 || left >= geometry.end) continue;
      const cell = cells[i];
      const movingPlate = Number.isInteger(cell) && cell >= 0 && cell < links.length;
      mesh.paint(geometry, i, left, focused === i, movingPlate ? video : null, cell);
    }
    if (destination !== null || speed) invalidate();
    else if (snapAfterInput && !pointer) {
      snapAfterInput = false;
      motion.seek(Math.round(readPosition()));
    }
  }
  function stop() {
    destination = null;
    speed = 0;
  }
  function visibility(shown) {
    active = shown;
    motion.show(shown);
    if (active) invalidate();
    else {
      stop();
      cancelAnimationFrame(drawRequest);
      drawRequest = 0;
      hovered = focused = -1;
      pointer = null;
      snapAfterInput = false;
      root.classList.remove('is-dragging');
      inspect();
    }
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (width && height && (geometry?.width !== width || geometry.height !== height)) {
      const next = reelGeometry(width, height, links.length);
      const position = geometry
        ? resizedPosition(readPosition(), geometry, next)
        : Math.round(nativeScroll / next.pitch);
      if (geometry && geometry.width !== width) {
        motion.interact();
        stop();
        snapAfterInput = false;
      }
      geometry = next;
      writePosition(position);
      surface.style.clipPath = geometry.clip;
      mesh.resize(geometry);
      layout();
    }
  }
  function go(to) {
    if (motion.reduced) {
      phase = to;
      destination = null;
      needsLayout = true;
    } else destination = to;
    invalidate();
  }
  const indexOf = (target) => links.indexOf(target.closest?.('.reel-frame'));
  function center(i) {
    if (!active || i < 0) return;
    resize();
    if (!geometry) return;
    stop();
    snapAfterInput = false;
    motion.seek(centeredPosition(i, readPosition(), links.length, geometry));
  }
  function focusIndex(i) {
    hovered = -1;
    focused = i;
    motion.hold('focus', true);
    inspect();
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
    inspect();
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
  function wheel(event) {
    if (!active || !geometry || event.ctrlKey || !event.cancelable) return;
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    event.preventDefault();
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? geometry.width : 1;
    hovered = focused = -1;
    motion.interact();
    snapAfterInput = true;
    speed = 0;
    go((destination ?? phase) + (delta * unit) / geometry.pitch);
  }
  on(root, 'wheel', wheel, { passive: false });
  function down(event) {
    if (!active || !geometry || !event.isPrimary || event.button !== 0 || modified(event)) return;
    motion.hold('pointer', true);
    stop();
    pointer = {
      id: event.pointerId,
      start: event.clientX,
      y: event.clientY,
      last: event.clientX,
      time: event.timeStamp,
      velocity: 0,
      dragging: false,
    };
  }
  function move(event) {
    if (!active || !geometry) return;
    if (!pointer) {
      if (event.pointerType === 'mouse') {
        hovered = indexOf(event.target);
        inspect();
      }
      return;
    }
    if (pointer.id !== event.pointerId) return;
    if (!pointer.dragging) {
      const dx = Math.abs(event.clientX - pointer.start);
      if (dx < 6 || (event.pointerType === 'touch' && Math.abs(event.clientY - pointer.y) > dx))
        return;
      pointer.dragging = true;
      hovered = focused = -1;
      root.classList.add('is-dragging');
      root.setPointerCapture(event.pointerId);
    }
    const delta = pointer.last - event.clientX;
    const dt = Math.max(4, event.timeStamp - pointer.time);
    pointer.velocity = 0.35 * pointer.velocity + 0.65 * Math.max(-3, Math.min(3, delta / dt));
    pointer.last = event.clientX;
    pointer.time = event.timeStamp;
    phase += delta / geometry.pitch;
    needsLayout = true;
    invalidate();
  }
  function release(event) {
    if (!pointer || event.pointerId !== pointer.id) return;
    if (event.type === 'lostpointercapture' && event.target !== root) return;
    motion.hold('pointer', false);
    snapAfterInput = true;
    if (pointer.dragging) {
      suppressDragClick();
      if (event.type === 'pointerup' && !motion.reduced && event.timeStamp - pointer.time < 90)
        speed = pointer.velocity;
    }
    pointer = null;
    root.classList.remove('is-dragging');
    inspect();
    invalidate();
  }
  on(root, 'pointerdown', down);
  on(root, 'pointermove', move);
  on(root, 'pointerover', (event) => {
    if (!pointer && event.pointerType === 'mouse') {
      hovered = indexOf(event.target);
      inspect();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) on(window, type, release);
  on(root, 'lostpointercapture', release);
  on(root, 'pointerleave', () => {
    hovered = -1;
    inspect();
  });
  const refresh = watchReel(root, resize, visibility, controller.signal);
  on(canvas, 'webglcontextlost', () => {
    active = false;
    film(false, 0);
    cancelAnimationFrame(drawRequest);
    controller.abort();
    root.classList.remove('reel-mapped', 'is-dragging');
    for (const link of links) link.style.removeProperty('transform');
    root.replaceChildren(...links);
    root.scrollLeft = wrap(phase, links.length) * (geometry?.pitch ?? 0);
    fallback(motion.preference);
  });
  return refresh;
}

export function initReel() {
  const root = document.querySelector('[data-reel]');
  const links = Array.from(root?.querySelectorAll('a.reel-frame') ?? []);
  let refresh = () => {};
  const fallback = (preference = null) => {
    if (links.length) refresh = initNativeReel(root, links, preference);
  };
  if (links.length >= 3) {
    const images = links.map((link) => link.querySelector('img'));
    for (const image of images) image.loading = 'eager';
    Promise.all(images.map((img) => img.decode()))
      .then(() => {
        const canvas = document.createElement('canvas');
        canvas.className = 'reel-mesh';
        canvas.setAttribute('aria-hidden', 'true');
        const mesh = createReelMesh(canvas, images);
        if (mesh) refresh = enableReel(root, links, canvas, mesh, fallback);
        else fallback();
      })
      .catch(() => fallback());
  } else fallback();
  return () => refresh();
}
