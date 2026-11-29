import { afterEach, expect, it, vi } from 'vitest';
import { centeredPosition, createReelMotion } from '../../public/site/reel-motion.js';
import { bindReelPointer } from '../../public/site/reel-pointer.js';

afterEach(() => vi.unstubAllGlobals());

function screen({
  reduced = false,
  saveData = false,
  preference = null,
  pointerOnly = false,
} = {}) {
  const root = new EventTarget();
  const page = new EventTarget();
  const win = new EventTarget();
  const mediaQuery = Object.assign(new EventTarget(), { matches: reduced });
  const connection = Object.assign(new EventTarget(), { saveData });
  const controller = new AbortController();
  const media = vi.fn();
  const release = vi.fn();
  const queued = new Map();
  const captures = new Set();
  let now = 0;
  let nextId = 0;
  let position = 0;
  Object.assign(root, {
    clientWidth: 1000,
    classList: { add() {}, remove() {} },
    hasPointerCapture: (id) => captures.has(id),
    setPointerCapture: (id) => captures.add(id),
    releasePointerCapture: (id) => captures.delete(id),
  });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', page);
  vi.stubGlobal('matchMedia', () => mediaQuery);
  vi.stubGlobal('navigator', { connection });
  vi.stubGlobal('performance', { now: () => now });
  vi.stubGlobal('requestAnimationFrame', (fn) => {
    queued.set(++nextId, fn);
    return nextId;
  });
  vi.stubGlobal('cancelAnimationFrame', (id) => queued.delete(id));
  function advance(milliseconds, step = 10) {
    const end = now + milliseconds;
    while (now < end) {
      now = Math.min(end, now + step);
      const due = [...queued.values()];
      queued.clear();
      for (const run of due) run(now);
    }
  }
  function send(type, x = 0, fields = {}) {
    const receiver = ['pointermove', 'pointerup', 'pointercancel'].includes(type) ? win : root;
    const event = Object.assign(new Event(type, { cancelable: true }), {
      clientX: x,
      clientY: 0,
      pointerType: 'mouse',
      pointerId: 1,
      button: 0,
      isPrimary: true,
      ...fields,
    });
    Object.defineProperty(event, 'timeStamp', { value: now });
    return receiver.dispatchEvent(event);
  }
  const read = () => position;
  const write = (next) => {
    position = next;
  };
  const signal = controller.signal;
  if (pointerOnly) {
    bindReelPointer(
      root,
      16,
      { active: () => true, press: read, move: write, release, wheel() {} },
      signal,
    );
  }
  const motion = pointerOnly
    ? null
    : createReelMotion({ root, count: 16, read, write, media, signal, preference });
  motion?.show(true);
  return {
    root,
    page,
    queued,
    captures,
    advance,
    send,
    read,
    write,
    media,
    motion,
    release,
    controller,
    mediaQuery,
  };
}

const cruise = (0.075 * 16) / (2 * Math.PI);

it.each([1000 / 30, 1000 / 120])('advances by elapsed seconds at a %d ms frame interval', (dt) => {
  const s = screen();
  s.advance(1000, dt);
  const first = s.read();
  s.advance(2000, dt);
  expect(s.read() - first).toBeCloseTo(2 * cruise, 8);
  s.motion.hold('focus', true);
  expect(s.queued.size).toBe(0);
  const held = s.read();
  s.advance(4000, dt);
  expect(s.read()).toBe(held);
  s.motion.hold('focus', false);
  s.advance(700, dt);
  expect(s.read()).toBeGreaterThan(held);
  s.motion.show(false);
  const hidden = s.read();
  s.advance(4500);
  expect(s.read()).toBe(hidden);
  expect(s.queued.size).toBe(0);
  expect(s.media).toHaveBeenLastCalledWith(false, false);
  s.motion.show(true);
  s.advance(20);
  expect(s.read() - hidden).toBeLessThan(0.01);
});

it('catches movement on press, follows a drag in 20ms, and leaves taps and keyboard clicks usable', () => {
  const s = screen();
  s.advance(300);
  s.send('pointerdown', 800);
  const start = s.read();
  expect(s.queued.size).toBe(0);
  s.advance(350);
  expect(s.read()).toBe(start);
  s.send('pointerup', 800);
  expect(s.captures.size).toBe(0);
  expect(s.send('click', 800, { detail: 1 })).toBe(true);
  s.send('pointerdown', 800);
  s.send('pointermove', 300);
  expect(s.captures.has(1)).toBe(true);
  s.advance(20, 20);
  expect(s.read() - start).toBeCloseTo(4 * (1 - Math.exp(-1)), 9);
  s.advance(180);
  s.send('pointerup', 300);
  expect(s.send('click', 300, { detail: 1 })).toBe(false);
  expect(s.send('click', 0, { detail: 0 })).toBe(true);
  expect(s.captures.size).toBe(0);
});

it('uses the last 80ms, resets on reversal and discounts an idle release over 120ms', () => {
  const s = screen({ pointerOnly: true });
  s.send('pointerdown', 800);
  for (const [dt, x] of [
    [25, 700],
    [40, 550],
    [40, 500],
    [30, 530],
    [50, 580],
  ]) {
    s.advance(dt);
    s.send('pointermove', x);
  }
  s.advance(60);
  s.send('pointerup', 580);
  // The last 80ms reversed 80px. Releasing 60ms later retains 75% of its moving speed.
  expect(s.release.mock.lastCall[0]).toBeCloseTo(-6, 10);
  s.send('pointerdown', 900);
  for (const [dt, x] of [
    [10, 800],
    [30, 600],
    [60, 550],
  ]) {
    s.advance(dt);
    s.send('pointermove', x);
  }
  // The window starts between two samples. Capture loss supplies no extra coordinate.
  s.send('lostpointercapture', 0, { buttons: 0 });
  expect(s.release.mock.lastCall[0]).toBeCloseTo(55 / 3, 10);
  s.send('pointerdown', 800);
  s.advance(20);
  s.send('pointermove', 0);
  s.send('pointerup', 0);
  expect(s.release).toHaveBeenLastCalledWith((10 * 16) / (2 * Math.PI));
  s.send('pointerdown', 800);
  s.advance(20);
  s.send('pointermove', 0);
  s.advance(125);
  s.send('pointerup', 0);
  expect(s.release).toHaveBeenLastCalledWith(0);
});

it('decays release velocity into the automatic rate without snapping to a recording', () => {
  const s = screen();
  s.send('pointerdown', 800);
  s.advance(80);
  s.send('pointermove', 720);
  s.send('pointerup', 720);
  s.advance(1500);
  // A constant 8 items/s release integrates exponentially down to the cruise speed.
  const distance = 0.64 + cruise * 1.5 + ((8 - cruise) * (1 - Math.exp(-1.2 * 1.5))) / 1.2;
  expect(s.read()).toBeCloseTo(distance, 1);
  s.advance(6000);
  const from = s.read();
  s.advance(1000);
  expect(s.read() - from).toBeCloseTo(cruise, 6);
});

it('seeks in 650ms, accepts fractional wheel input, and preserves position on resize', () => {
  const s = screen({ preference: false });
  s.motion.seek(4);
  s.advance(325);
  expect(s.read()).toBeGreaterThan(3.35);
  expect(s.read()).toBeLessThan(3.51);
  s.advance(500);
  expect(s.read()).toBe(4);
  expect(s.queued.size).toBe(0);
  const wheel = { deltaX: 15, deltaY: 0, deltaMode: 0 };
  expect(s.send('wheel', 0, { ...wheel, ctrlKey: true })).toBe(true);
  expect(s.send('wheel', 0, wheel)).toBe(false);
  s.advance(400);
  expect(s.read()).toBeCloseTo(4.12);
  s.motion.reset();
  expect(s.read()).toBeCloseTo(4.12);
  expect(s.queued.size).toBe(0);
});

it('turns the drum the short way round to centre a recording', () => {
  expect(centeredPosition(3, 0, 16)).toBe(3);
  expect(centeredPosition(14, 0, 16)).toBe(-2);
  expect(centeredPosition(1, 15.4, 16)).toBeCloseTo(17);
  expect(centeredPosition(0, -33.2, 16)).toBeCloseTo(-32);
  for (const position of [-40.5, -3, 0, 7.25, 31.9]) {
    for (let index = 0; index < 16; index++) {
      const target = centeredPosition(index, position, 16);
      expect(Math.abs(target - position)).toBeLessThanOrEqual(8);
      expect(((Math.round(target) % 16) + 16) % 16).toBe(index);
    }
  }
});

it.each([{ saveData: true }, { reduced: true }])(
  'stays idle with system preference %j',
  (option) => {
    const s = screen(option);
    expect(s.media).toHaveBeenLastCalledWith(false, false);
    expect(s.queued.size).toBe(0);
    s.send('pointerdown', 500, { pointerType: 'touch' });
    expect(s.send('pointermove', 498, { pointerType: 'touch', clientY: 23 })).toBe(true);
    s.send('pointerup', 498, { pointerType: 'touch' });
    expect(s.captures.size).toBe(0);
    expect(s.queued.size).toBe(0);
    s.page.dispatchEvent(new CustomEvent('reel:play', { detail: true }));
    expect(s.media).toHaveBeenLastCalledWith(true, true);
    s.advance(50);
    s.page.dispatchEvent(new CustomEvent('reel:play', { detail: false }));
    expect(s.media).toHaveBeenLastCalledWith(false, true);
    expect(s.queued.size).toBe(0);
    s.motion.show(false);
    s.motion.show(true);
    expect(s.queued.size).toBe(0);
  },
);
