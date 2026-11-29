const sampleWindow = 80;
const idleWindow = 120;
const modified = (event) => event.altKey || event.ctrlKey || event.metaKey;

function releaseSpeed(drag, time, units) {
  const [first, second = first] = drag.samples;
  const last = drag.samples.at(-1);
  const start = Math.max(first.time, last.time - sampleWindow);
  const fraction = (start - first.time) / Math.max(1, second.time - first.time);
  const from = first.position + (second.position - first.position) * fraction;
  const idle = Math.max(0, time - last.time) / idleWindow;
  const speed =
    ((last.position - from) / Math.max(0.008, (last.time - start) / 1000)) *
    Math.max(0, 1 - idle * idle);
  return Math.abs(speed) < 0.012 * units ? 0 : Math.max(-10 * units, Math.min(10 * units, speed));
}

export function bindReelPointer(
  root,
  count,
  { active, press, move, release, wheel, perPixel },
  signal,
) {
  const units = count / (2 * Math.PI);
  // By default a drag across the whole width turns half the drum.
  const scale = () => perPixel?.() ?? count / (2 * Math.max(1, root.clientWidth));
  let drag;
  let suppressClick = false;
  function down(event) {
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick = false;
    if (!active() || drag || modified(event)) return;
    const position = press();
    drag = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      position,
      perPixel: scale(),
      engaged: false,
      direction: 0,
      samples: [{ position, time: event.timeStamp }],
    };
  }
  function sample(event) {
    const next = drag.position - (event.clientX - drag.x) * drag.perPixel;
    const last = drag.samples.at(-1);
    if (next === last.position) return;
    const direction = Math.sign(next - last.position);
    if (drag.direction && direction !== drag.direction) drag.samples = [last];
    drag.direction = direction;
    drag.samples.push({ position: next, time: event.timeStamp });
    // Keep one earlier sample to interpolate the exact beginning of the velocity window.
    while (drag.samples.length > 2 && drag.samples[1].time < event.timeStamp - sampleWindow)
      drag.samples.shift();
    move(next);
  }
  function track(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (!drag.engaged) {
      const dx = Math.abs(event.clientX - drag.x);
      const dy = Math.abs(event.clientY - drag.y);
      if (event.pointerType === 'touch' && dy > dx && dy >= 7) return cancel();
      if (dx < (event.pointerType === 'touch' ? 7 : 3)) return;
      // Take capture only after a drag. A plain press/release keeps the link as its click target.
      drag.engaged = true;
      suppressClick = true;
      root.setPointerCapture(event.pointerId);
      root.classList.add('is-dragging');
    }
    if (event.cancelable) event.preventDefault();
    for (const point of event.getCoalescedEvents?.() ?? []) sample(point);
    sample(event);
  }
  function finish(speed = 0) {
    if (!drag) return;
    const id = drag.id;
    drag = undefined;
    root.classList.remove('is-dragging');
    if (root.hasPointerCapture(id)) root.releasePointerCapture(id);
    release(speed);
  }
  function cancel() {
    finish();
  }
  function end(event) {
    if (!drag || drag.id !== event.pointerId) return;
    if (event.type === 'lostpointercapture' && event.target !== root) return;
    const released =
      event.type === 'pointerup' || (event.type === 'lostpointercapture' && event.buttons === 0);
    if (!released || !drag.engaged) return cancel();
    if (event.type === 'pointerup') sample(event);
    finish(releaseSpeed(drag, event.timeStamp, units));
  }
  function scroll(event) {
    if (!active() || drag || modified(event) || !event.cancelable) return;
    const delta = Math.abs(event.deltaX) >= Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (!delta) return;
    const width = Math.max(1, root.clientWidth);
    const pixels = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? width : 1;
    event.preventDefault();
    wheel(delta * pixels * scale());
  }
  root.addEventListener('pointerdown', down, { signal });
  window.addEventListener('pointermove', track, { passive: false, signal });
  for (const name of ['pointerup', 'pointercancel']) window.addEventListener(name, end, { signal });
  root.addEventListener('lostpointercapture', end, { signal });
  root.addEventListener('wheel', scroll, { passive: false, signal });
  root.addEventListener('dragstart', (event) => event.preventDefault(), { signal });
  root.addEventListener(
    'click',
    (event) => {
      if (!suppressClick || event.detail === 0) return;
      suppressClick = false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true, signal },
  );
  return cancel;
}
