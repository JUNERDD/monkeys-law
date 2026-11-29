// Overlay scrollbars that leave native scrolling (wheel, touch, keyboard, find-in-page and
// anchors) untouched. The bars only mirror the scroll position and add pointer dragging.
const idleDelay = 900;
const minimumThumb = 36;

function axisOf(name) {
  return name === 'x'
    ? { client: 'clientWidth', size: 'scrollWidth', offset: 'scrollLeft', pointer: 'clientX' }
    : { client: 'clientHeight', size: 'scrollHeight', offset: 'scrollTop', pointer: 'clientY' };
}

function createBar(host, axis) {
  const bar = document.createElement('div');
  bar.className = `scroll-area-bar scroll-area-${axis}`;
  bar.setAttribute('aria-hidden', 'true');
  const thumb = document.createElement('div');
  thumb.className = 'scroll-area-thumb';
  bar.append(thumb);
  host.append(bar);
  return { bar, thumb };
}

/**
 * @param {object} options
 * @param {Element} options.viewport Element whose scroll offset the bar represents.
 * @param {EventTarget} options.source Target that emits `scroll` for the viewport.
 * @param {Element} options.host Positioned element that receives the bar.
 * @param {'x' | 'y'} options.axis
 * @param {() => number} [options.length] Visible length of the viewport.
 */
export function createScrollArea({ viewport, source, host, axis, length }) {
  const keys = axisOf(axis);
  const { bar, thumb } = createBar(host, axis);
  const visibleLength = length ?? (() => viewport[keys.client]);
  let frame = 0;
  let idle = 0;
  let drag = null;
  let track = 0;
  let thumbLength = 0;
  let range = 0;

  function measure() {
    frame = 0;
    const visible = visibleLength();
    const total = viewport[keys.size];
    range = Math.max(0, total - visible);
    bar.classList.toggle('is-scrollable', range > 1);
    if (range <= 1) return;
    track = axis === 'x' ? bar.clientWidth : bar.clientHeight;
    thumbLength = Math.max(minimumThumb, Math.round((track * visible) / total));
    const travel = Math.max(0, track - thumbLength);
    const at = Math.min(1, Math.max(0, viewport[keys.offset] / range));
    thumb.style[axis === 'x' ? 'width' : 'height'] = `${thumbLength}px`;
    thumb.style.transform =
      axis === 'x' ? `translate3d(${at * travel}px,0,0)` : `translate3d(0,${at * travel}px,0)`;
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(measure);
  }
  function wake() {
    bar.classList.add('is-active');
    clearTimeout(idle);
    idle = setTimeout(() => {
      if (!drag && !bar.matches(':hover')) bar.classList.remove('is-active');
    }, idleDelay);
  }
  function scrollTo(value) {
    viewport[keys.offset] = Math.min(range, Math.max(0, value));
  }

  source.addEventListener(
    'scroll',
    () => {
      schedule();
      wake();
    },
    { passive: true },
  );
  thumb.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    event.preventDefault();
    event.stopPropagation();
    measure();
    drag = { id: event.pointerId, start: event[keys.pointer], offset: viewport[keys.offset] };
    thumb.setPointerCapture(event.pointerId);
    bar.classList.add('is-dragging');
    document.documentElement.classList.add('scroll-area-grabbing');
  });
  thumb.addEventListener('pointermove', (event) => {
    if (!drag || event.pointerId !== drag.id) return;
    const travel = Math.max(1, track - thumbLength);
    scrollTo(drag.offset + ((event[keys.pointer] - drag.start) * range) / travel);
  });
  function release(event) {
    if (!drag || event.pointerId !== drag.id) return;
    drag = null;
    bar.classList.remove('is-dragging');
    document.documentElement.classList.remove('scroll-area-grabbing');
    wake();
  }
  thumb.addEventListener('pointerup', release);
  thumb.addEventListener('pointercancel', release);
  bar.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || event.target !== bar) return;
    event.preventDefault();
    measure();
    // A press on the track centres the thumb under the pointer, as native overlay bars do.
    const box = bar.getBoundingClientRect();
    const along = event[keys.pointer] - (axis === 'x' ? box.left : box.top) - thumbLength / 2;
    const travel = Math.max(1, track - thumbLength);
    const target = (along / travel) * range;
    if (typeof viewport.scrollTo === 'function') {
      viewport.scrollTo({ [axis === 'x' ? 'left' : 'top']: target, behavior: 'smooth' });
    } else scrollTo(target);
  });
  bar.addEventListener('pointerenter', wake);
  bar.addEventListener('pointerleave', wake);

  const observer = new ResizeObserver(schedule);
  observer.observe(viewport === document.scrollingElement ? document.body : viewport);
  for (const child of viewport.children) observer.observe(child);
  schedule();
  return { refresh: schedule, wake };
}

export function initScrollAreas() {
  const page = document.documentElement;
  page.classList.add('has-scroll-area');
  const scroller = document.scrollingElement ?? page;
  const pageBar = createScrollArea({
    viewport: scroller,
    source: window,
    host: document.body,
    axis: 'y',
    length: () => window.innerHeight,
  });
  window.addEventListener('resize', pageBar.refresh, { passive: true });
  // Reveal the page bar when the pointer approaches the edge it lives on.
  document.addEventListener(
    'pointermove',
    (event) => {
      if (event.pointerType === 'mouse' && window.innerWidth - event.clientX < 28) pageBar.wake();
    },
    { passive: true },
  );

  const areas = [];
  for (const viewport of document.querySelectorAll('[data-scroll-area]')) {
    const frame = document.createElement('div');
    frame.className = 'scroll-area';
    viewport.before(frame);
    frame.append(viewport);
    viewport.classList.add('scroll-area-viewport');
    areas.push(
      createScrollArea({
        viewport,
        source: viewport,
        host: frame,
        axis: viewport.dataset.scrollArea,
      }),
    );
  }
  const refresh = () => {
    pageBar.refresh();
    for (const area of areas) area.refresh();
  };
  // The viewer replaces its thumbnail rail each time it opens.
  document.addEventListener('viewer:toggle', refresh);
  return refresh;
}
