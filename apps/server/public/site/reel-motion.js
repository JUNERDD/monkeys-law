import { emitReel } from './reel-mesh.js?v=6';

export const wrap = (value, length) => ((value % length) + length) % length;

export const middleSlot = (model) => Math.floor((model.slots - 1) / 2);

export function resizedPosition(position, before, after) {
  return before.width === after.width
    ? position
    : Math.round(position) + middleSlot(before) - middleSlot(after);
}

export function centeredPosition(index, position, count, model) {
  const distance = index - middleSlot(model) - position;
  return position + wrap(distance + count / 2, count) - count / 2;
}

export function guardDragClicks(root, signal) {
  let dragged = false;
  root.addEventListener(
    'pointerdown',
    () => {
      dragged = false;
    },
    { signal },
  );
  root.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
  function click(event) {
    if (!dragged || event.detail === 0) return;
    dragged = false;
    event.preventDefault();
    event.stopImmediatePropagation();
  }
  root.addEventListener('click', click, { capture: true, signal });
  return () => {
    dragged = true;
  };
}

const cadence = 4000;
const firstDwell = 650;
const transition = 850;

export function createReelMotion({ read, write, media, stop, signal, preference = null }) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const holds = new Set();
  if (document.querySelector('.cue-picker-toggle[aria-expanded="true"]')) holds.add('picker');
  let visible = false;
  let playing;
  let timer = 0;
  let frame = 0;

  function cancel() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  }
  function schedule(delay) {
    clearTimeout(timer);
    if (playing && !holds.size) timer = setTimeout(forward, delay);
  }
  function animate(to, duration, done) {
    const from = read();
    const start = performance.now();
    function tick(now) {
      const t = duration ? Math.max(0, Math.min(1, (now - start) / duration)) : 1;
      write(t === 1 ? to : from + (to - from) * t * t * (3 - 2 * t));
      if (t < 1) frame = requestAnimationFrame(tick);
      else done();
    }
    if (duration) frame = requestAnimationFrame(tick);
    else tick(start);
  }
  function forward() {
    const next = Math.floor(read() + 0.01) + 1;
    const due = performance.now() + cadence;
    animate(next, reduced.matches ? 0 : transition, () =>
      schedule(Math.max(0, due - performance.now())),
    );
  }
  function interact() {
    cancel();
    schedule(cadence);
  }
  function hold(reason, value) {
    if (value) holds.add(reason);
    else holds.delete(reason);
    interact();
  }
  function seek(to) {
    cancel();
    if (visible) animate(to, reduced.matches ? 0 : 320, () => schedule(cadence));
  }
  function sync(retry = false) {
    const enabled = visible && (preference ?? (!reduced.matches && !connection?.saveData));
    if (enabled !== playing) {
      playing = enabled;
      cancel();
      if (playing) schedule(firstDwell);
      else stop(visible);
      emitReel('playing', playing);
    }
    media(enabled, retry);
  }
  document.addEventListener(
    'reel:play',
    (event) => {
      if (!visible || location.hash.startsWith('#frame/') || typeof event.detail !== 'boolean')
        return;
      preference = event.detail;
      sync(true);
    },
    { signal },
  );
  document.addEventListener(
    'reel:picker',
    (event) => {
      if (event.detail) stop(false);
      hold('picker', event.detail);
    },
    { signal },
  );
  reduced.addEventListener('change', () => sync(), { signal });
  connection?.addEventListener('change', () => sync(), { signal });
  signal.addEventListener('abort', cancel, { once: true });
  return {
    show(value) {
      if (value && !visible && !holds.has('picker')) write(Math.round(read()));
      if (!value) {
        cancel();
        holds.delete('pointer');
        holds.delete('focus');
      }
      visible = value;
      sync();
    },
    interact,
    hold,
    seek,
    get preference() {
      return preference;
    },
    get reduced() {
      return reduced.matches;
    },
  };
}
