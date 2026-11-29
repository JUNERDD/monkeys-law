import { bindReelPointer } from './reel-pointer.js?v=7';

export const wrap = (value, length) => ((value % length) + length) % length;

// The shortest turn of the drum that brings `index` to the centre.
export function centeredPosition(index, position, count) {
  return position + wrap(index - position + count / 2, count) - count / 2;
}

export function createReelMotion({
  root,
  count,
  read,
  write,
  media,
  signal,
  preference = null,
  perPixel,
}) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const connection = navigator.connection;
  const holds = new Set();
  const units = count / (2 * Math.PI);
  let visible = false;
  let playing;
  let pressed = false;
  let frame = 0;
  let clock;
  let position = read();
  let target = position;
  let velocity;
  let transition;

  function suspend() {
    cancelAnimationFrame(frame);
    frame = 0;
    clock = undefined;
  }
  function catchFilm() {
    suspend();
    transition = undefined;
    velocity = undefined;
    target = position;
  }
  function commit(next) {
    if (next === position) return;
    position = next;
    write(next);
  }
  function wake() {
    if (!visible || frame || signal.aborted) return;
    const cruising = !pressed && !holds.size && (velocity !== undefined || (playing && count > 1));
    if (!transition && target === position && !cruising) return;
    clock ??= performance.now();
    frame = requestAnimationFrame(tick);
  }
  function tick(now) {
    frame = 0;
    if (!visible || signal.aborted) return;
    const seconds = Math.max(0, Math.min(0.1, (now - clock) / 1000));
    clock = now;
    if (transition) {
      const t = Math.min(1, Math.max(0, (now - transition.start) / 650));
      target = transition.from + (transition.to - transition.from) * (1 - (1 - t) ** 3);
      if (t === 1) transition = undefined;
    } else if (!pressed && !holds.size) {
      const cruise = playing && count > 1 ? 0.075 * units : 0;
      if (velocity === undefined) target += cruise * seconds;
      else {
        const residual = velocity - cruise;
        const decay = Math.exp(-1.2 * seconds);
        target += cruise * seconds + (residual * (1 - decay)) / 1.2;
        velocity = cruise + residual * decay;
        if (Math.abs(velocity - cruise) < 0.012 * units) velocity = undefined;
      }
    }
    const difference = target - position;
    commit(
      reduced.matches || Math.abs(difference) < 0.0001 * units
        ? target
        : position + difference * (1 - Math.exp(-seconds / 0.02)),
    );
    wake();
    if (!frame) clock = undefined;
  }

  function follow(next) {
    target = next;
    if (reduced.matches) commit(target);
    wake();
  }
  const cancelPointer = bindReelPointer(
    root,
    count,
    {
      active: () => visible,
      perPixel,
      press() {
        catchFilm();
        pressed = true;
        return position;
      },
      move: follow,
      release(speed) {
        pressed = false;
        velocity = speed && !reduced.matches && !holds.size ? speed : undefined;
        // Integrate the glide from release, even when a pointer-follow frame is already pending.
        if (frame) clock = performance.now();
        wake();
      },
      wheel(delta) {
        transition = undefined;
        velocity = undefined;
        // Trackpads supply their own momentum in the wheel stream.
        follow(target + delta);
      },
    },
    signal,
  );

  function sync(retry = false) {
    const enabled = visible && (preference ?? (!reduced.matches && !connection?.saveData));
    if (enabled !== playing) {
      playing = enabled;
      if (!enabled) catchFilm();
      document.dispatchEvent(new CustomEvent('reel:playing', { detail: enabled }));
    }
    media(enabled, retry);
    wake();
  }
  function show(value) {
    if (value !== visible) {
      visible = value;
      cancelPointer();
      catchFilm();
      position = target = read();
    }
    sync();
  }
  function reset() {
    cancelPointer();
    catchFilm();
    position = target = read();
    wake();
  }
  function hold(reason, value) {
    if (holds.has(reason) === value) return;
    if (value) {
      holds.add(reason);
      catchFilm();
    } else holds.delete(reason);
    wake();
  }
  // A flick that did not come from a pointer, such as the page entrance: the drum takes `speed`
  // radians per second and coasts back down to its cruise like a released drag.
  function fling(speed) {
    if (!visible || reduced.matches || pressed || holds.size || !Number.isFinite(speed)) return;
    transition = undefined;
    velocity = speed * units;
    wake();
  }
  function seek(to) {
    if (!visible || !Number.isFinite(to)) return;
    cancelPointer();
    catchFilm();
    if (reduced.matches || to === position) follow(to);
    else {
      transition = { from: position, to, start: performance.now() };
      wake();
    }
  }

  document.addEventListener(
    'reel:play',
    (event) => {
      if (!visible || typeof event.detail !== 'boolean') return;
      preference = event.detail;
      if (!preference) {
        cancelPointer();
        catchFilm();
      }
      sync(true);
    },
    { signal },
  );
  reduced.addEventListener(
    'change',
    () => {
      if (reduced.matches) {
        if (transition) commit(transition.to);
        catchFilm();
      }
      sync();
    },
    { signal },
  );
  connection?.addEventListener('change', () => sync(), { signal });
  signal.addEventListener('abort', () => {
    visible = false;
    cancelPointer();
    suspend();
    if (playing) media(false);
  });
  return {
    show,
    reset,
    hold,
    seek,
    fling,
    get preference() {
      return preference;
    },
  };
}
