import { createReelCanvas } from './reel-canvas.js?v=6';
import { createReelShape } from './reel-shape.js?v=6';
import { createReelVideo, emitReel, reelGeometry, watchReel } from './reel-mesh.js?v=6';
import {
  centeredPosition,
  createReelMotion,
  guardDragClicks,
  middleSlot,
  resizedPosition,
  wrap,
} from './reel-motion.js?v=6';

export function initNativeReel(root, links, preference = null) {
  const controller = new AbortController();
  const video = createReelVideo('reel-native-film');
  video.addEventListener('playing', () => {
    video.hidden = false;
  });
  const count = links.length;
  const nativeScroll = root.scrollLeft;
  const suppressDragClick = guardDragClicks(root, controller.signal);
  let geometry;
  let head = 0;
  let origin = 0;
  let pitch = 0;
  let plate = 0;
  let plateHeight = 0;
  const shapes = links.map(createReelShape);
  const projection = createReelCanvas(root, shapes, video);
  let written = NaN;
  let lastPosition = 0;
  let current = null;
  let source = '';
  let playFilm = false;
  let shown = false;
  let settling = 0;
  let pressed = null;
  let dragged = false;
  root.classList.add('reel-native');

  function updateFilm(retry = false) {
    const path = current?.dataset.preview || `/site/loops/${current?.dataset.frame}.mp4?v=5`;
    let next = current && playFilm ? path : '';
    if ((pressed || settling) && next !== source) next = '';
    if (next === source) {
      if (retry && next && video.paused) video.play().catch(() => {});
      return;
    }
    source = next;
    video.hidden = !projection;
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
  function read() {
    return pitch ? head + (root.scrollLeft - origin) / pitch : 0;
  }
  function fitFrames() {
    const start = origin + geometry.restOffset - root.scrollLeft;
    for (let slot = 0; slot < count; slot++) {
      const shape = shapes[wrap(head + slot, count)];
      const nominal = start + slot * pitch;
      if (projection) shape.place(geometry, nominal, plate, plateHeight);
      else {
        const span = Math.max(0, Math.min(geometry.width, nominal + plate) - Math.max(0, nominal));
        shape.link.style.transform = `translateX(${Math.max(0, -nominal)}px) scaleX(${span / plate})`;
      }
    }
    projection?.redraw();
  }
  function selectCurrent() {
    const slot = middleSlot(geometry);
    const selected = links[wrap(Math.round(read()) + slot, count)];
    if (selected === current) return;
    current = selected;
    emitReel('current', current.dataset.frame);
    updateFilm();
  }
  function rotate(to) {
    // Recycle only the offscreen links. Their native click targets and document focus survive.
    const moves = wrap(to - head + Math.floor(count / 2), count) - Math.floor(count / 2);
    if (moves > 0) for (let n = 0; n < moves; n++) root.append(root.firstElementChild);
    else for (let n = 0; n > moves; n--) root.prepend(root.lastElementChild);
    head = to;
  }
  function write(position) {
    if (!geometry) return;
    const local = position - head;
    const space = count - geometry.slots;
    if (space >= 2 && (local < 1 || local > space - 1)) {
      rotate(Math.floor(position) - Math.floor(space / 2));
    }
    lastPosition = position;
    root.scrollLeft = origin + (position - head) * pitch;
    written = root.scrollLeft;
    fitFrames();
    selectCurrent();
  }
  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (!width || !height || (width === geometry?.width && height === geometry.height)) return;
    const previous = geometry;
    geometry = reelGeometry(width, height, count);
    const position = previous
      ? resizedPosition(lastPosition, previous, geometry)
      : Math.round(nativeScroll / geometry.pitch);
    if (previous && previous.width !== width) {
      clearTimeout(settling);
      settling = 0;
      motion.interact();
    }
    root.style.setProperty('--reel-width', geometry.plate + 'px');
    projection?.resize(geometry);
    // Measure actual flex sizing, including fractional gaps, before fitting the edge frames.
    const first = root.firstElementChild;
    const second = first.nextElementSibling;
    first.style.transform = 'none';
    if (second) second.style.transform = 'none';
    const box = first.getBoundingClientRect();
    plate = box.width;
    plateHeight = box.height;
    pitch = second ? second.getBoundingClientRect().left - box.left : geometry.pitch;
    origin = box.left - root.getBoundingClientRect().left + root.scrollLeft - geometry.restOffset;
    write(position);
  }
  const motion = createReelMotion({
    read,
    write,
    preference,
    signal: controller.signal,
    media(enabled, retry) {
      playFilm = enabled;
      updateFilm(retry);
    },
    stop(visible) {
      clearTimeout(settling);
      settling = 0;
      if (visible) write(Math.round(read()));
    },
  });
  function center(index) {
    if (!shown || index < 0) return;
    resize();
    if (!geometry) return;
    clearTimeout(settling);
    settling = 0;
    updateFilm();
    motion.seek(centeredPosition(index, read(), count, geometry));
  }
  function settle() {
    clearTimeout(settling);
    settling = setTimeout(() => {
      settling = 0;
      if (shown && !pressed) {
        motion.seek(Math.round(read()));
        updateFilm();
      }
    }, 160);
  }
  function scroll() {
    if (!shown || !geometry) return;
    if (geometry.width !== root.clientWidth || geometry.height !== root.clientHeight)
      return resize();
    if (Math.abs(root.scrollLeft - written) < 0.75) return;
    lastPosition = read();
    fitFrames();
    motion.interact();
    settle();
    selectCurrent();
  }
  function down(event) {
    if (!shown || !event.isPrimary || event.button !== 0) return;
    clearTimeout(settling);
    motion.hold('pointer', true);
    settling = 0;
    pressed = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      position: read(),
      last: event.clientX,
      time: event.timeStamp,
      velocity: 0,
    };
    dragged = false;
  }
  function move(event) {
    if (!pressed || event.pointerId !== pressed.id) return;
    const delta = pressed.x - event.clientX;
    if (!dragged) {
      if (
        Math.abs(delta) < 6 ||
        (event.pointerType === 'touch' && Math.abs(event.clientY - pressed.y) > Math.abs(delta))
      )
        return;
      dragged = true;
      root.setPointerCapture(event.pointerId);
    }
    const dt = Math.max(4, event.timeStamp - pressed.time);
    const rate = Math.max(-3, Math.min(3, (pressed.last - event.clientX) / dt));
    pressed.velocity = 0.35 * pressed.velocity + 0.65 * rate;
    pressed.last = event.clientX;
    pressed.time = event.timeStamp;
    write(pressed.position + delta / pitch);
  }
  function release(event) {
    if (!pressed || event.pointerId !== pressed.id) return;
    if (event.type === 'lostpointercapture' && event.target !== root) return;
    const fling =
      dragged &&
      !motion.reduced &&
      event.type === 'pointerup' &&
      event.timeStamp - pressed.time < 90;
    const target = read() + (fling ? (pressed.velocity * 185) / pitch : 0);
    if (dragged) suppressDragClick();
    pressed = null;
    motion.hold('pointer', false);
    if (dragged) {
      motion.seek(Math.round(target));
      updateFilm();
    } else settle();
  }
  function wheel(event) {
    if (!shown || !geometry || event.ctrlKey || !event.cancelable) return;
    event.preventDefault();
    const delta = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    const pixels = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? geometry.width : 1;
    motion.interact();
    settle();
    write(read() + (delta * pixels) / pitch);
  }
  root.addEventListener('scroll', scroll, { passive: true });
  root.addEventListener('wheel', wheel, { passive: false });
  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release);
  root.addEventListener('lostpointercapture', release);
  root.addEventListener('focusin', (event) => {
    const link = event.target.closest('.reel-frame');
    if (!link?.matches(':focus-visible')) return;
    motion.hold('focus', true);
    center(links.indexOf(link));
  });
  root.addEventListener('focusout', () => motion.hold('focus', false));
  root.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    const from = links.indexOf(event.target.closest('.reel-frame') ?? current);
    event.preventDefault();
    links[wrap(from + (event.key === 'ArrowRight' ? 1 : -1), count)].focus({ preventScroll: true });
  });
  document.addEventListener('reel:select', (event) =>
    center(links.findIndex((link) => link.dataset.frame === event.detail)),
  );
  return watchReel(
    root,
    resize,
    (value) => {
      shown = value;
      projection?.show(shown);
      if (!shown) {
        clearTimeout(settling);
        settling = 0;
        pressed = null;
      }
      motion.show(shown);
    },
    controller.signal,
  );
}
