import { reelGeometry, wrap } from './reel-geometry.js?v=13';
import { createReelFilm, emitReel, watchReel } from './reel-film.js?v=11';
import { createReelRenderer } from './reel-gl.js?v=1';
import { centeredPosition, createReelMotion } from './reel-motion.js?v=9';

const modified = (event) => event.altKey || event.ctrlKey || event.metaKey;

// The links stay in the document as a CSS 3D drum: they are the click and focus targets, and the
// visible fallback when WebGL is unavailable. WebGL paints the smooth cylinder behind them.
function buildCards(links) {
  return links.map((link, index) => {
    const shade = document.createElement('span');
    shade.className = 'reel-shade';
    shade.setAttribute('aria-hidden', 'true');
    link.append(shade);
    link.style.setProperty('--turn', String(index));
    link.tabIndex = -1;
    const image = link.querySelector('img');
    if (image) image.loading = 'eager';
    return {
      link,
      shade,
      image,
      shown: true,
      tone: -1,
      panel: { index, cell: Number(link.dataset.cell), angle: 0, tone: 0, focus: false },
    };
  });
}

function stage(root, geometry) {
  root.style.perspective = `${geometry.perspective}px`;
  root.style.setProperty('--reel-card-w', `${geometry.cardWidth}px`);
  root.style.setProperty('--reel-card-h', `${geometry.cardHeight}px`);
  root.style.setProperty('--reel-apothem', `${geometry.apothem}px`);
  root.style.setProperty('--reel-step', `${geometry.step}rad`);
}

export function initReel() {
  const root = document.querySelector('[data-reel]');
  const links = Array.from(root?.querySelectorAll('a.reel-frame') ?? []);
  if (links.length < 3) return () => {};
  const count = links.length;
  const controller = new AbortController();
  const { signal } = controller;
  const on = (target, type, fn, options) =>
    target.addEventListener(type, fn, { ...options, signal });

  const ring = document.createElement('div');
  ring.className = 'reel-ring';
  const cards = buildCards(links);
  ring.append(...links);
  root.append(ring);
  root.scrollLeft = 0;
  root.classList.add('reel-3d');
  const panels = [];
  let renderer = null;
  let film = null;
  let geometry;
  let position = 0;
  let centered = -1;
  let hovered = -1;
  let focused = -1;
  let lifted = -1;
  let active = false;

  function render() {
    if (!renderer || !geometry) return;
    panels.length = 0;
    for (const card of cards) {
      // The viewer holds the lifted recording, so the wall shows its empty slot.
      if (!card.shown || card.panel.index === lifted) continue;
      const { panel } = card;
      const lit = panel.index === hovered || panel.index === focused;
      panel.tone = lit ? 0 : Math.max(0, card.tone);
      panel.focus = panel.index === focused;
      panels.push(panel);
    }
    renderer.draw(panels);
  }

  function apply() {
    if (!geometry) return;
    ring.style.transform = `translateZ(${geometry.apothem}px) rotateY(${position * geometry.step}rad)`;
    for (const card of cards) {
      const angle = geometry.angleOf(card.panel.index, position);
      const shown = geometry.visible(angle);
      card.panel.angle = angle;
      if (shown !== card.shown) {
        card.shown = shown;
        card.link.classList.toggle('is-culled', !shown);
      }
      if (!shown) continue;
      // The wall falls into shadow as it turns away from the projector at the centre.
      const turn = Math.min(1, Math.abs(angle) / Math.max(geometry.reach, geometry.step));
      const tone = Math.round(turn ** 1.7 * 55) / 100;
      if (tone !== card.tone) {
        card.tone = tone;
        card.shade.style.opacity = String(tone);
      }
    }
    render();
    const next = wrap(Math.round(position), count);
    if (next === centered) return;
    if (centered >= 0) links[centered].tabIndex = -1;
    centered = next;
    links[centered].tabIndex = 0;
    emitReel('current', links[centered].dataset.frame);
  }

  const motion = createReelMotion({
    root,
    count,
    read: () => position,
    write(value) {
      position = value;
      apply();
    },
    media: (enabled, retry) => film?.set(enabled, root.clientWidth, retry),
    perPixel: () => (geometry ? 1 / geometry.pixelsPerCard : undefined),
    signal,
  });

  function resize() {
    const { clientWidth: width, clientHeight: height } = root;
    if (!width || !height || (geometry?.width === width && geometry.height === height)) return;
    geometry = reelGeometry(width, height, count);
    stage(root, geometry);
    renderer?.resize(geometry);
    motion.reset();
    apply();
  }
  function visibility(shown) {
    active = shown;
    motion.show(shown);
    if (!shown) root.classList.remove('is-dragging');
  }
  // A visible drum turns to the recording; a hidden one, behind the viewer, is parked there.
  function center(index) {
    if (index < 0) return;
    resize();
    if (!geometry) return;
    const to = centeredPosition(index, position, count);
    if (active) motion.seek(to);
    else {
      position = to;
      motion.reset();
      apply();
    }
  }
  function dropRenderer(surface) {
    film?.release();
    film = null;
    renderer = null;
    surface.remove();
    root.classList.remove('reel-gl');
  }

  const images = cards.map((card) => card.image).filter(Boolean);
  Promise.all(images.map((image) => image.decode().catch(() => {}))).then(() => {
    if (signal.aborted || images.length !== count) return;
    const surface = document.createElement('canvas');
    surface.className = 'reel-canvas';
    surface.setAttribute('aria-hidden', 'true');
    try {
      renderer = createReelRenderer(surface, images);
    } catch {
      renderer = null;
    }
    if (!renderer) return;
    root.prepend(surface);
    root.classList.add('reel-gl');
    film = createReelFilm(root, (video) => {
      renderer?.upload(video);
      render();
    });
    on(surface, 'webglcontextlost', () => dropRenderer(surface));
    if (geometry) renderer.resize(geometry);
    render();
    motion.show(active);
  });

  // The recording under a pointer, from the link itself or from the drum's projection.
  function cardAt(event) {
    const link = event.target.closest?.('.reel-frame');
    if (link) return links.indexOf(link);
    if (!geometry) return -1;
    const box = root.getBoundingClientRect();
    const angle = geometry.pick(
      event.clientX - box.left - box.width / 2,
      event.clientY - box.top - box.height * 0.47,
    );
    return angle === null ? -1 : wrap(Math.round(position + angle / geometry.step), count);
  }
  on(root, 'pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    const index = cardAt(event);
    root.classList.toggle('is-pointing', index >= 0);
    if (index === hovered) return;
    hovered = index;
    render();
  });
  on(root, 'pointerleave', () => {
    hovered = -1;
    root.classList.remove('is-pointing');
    render();
  });
  on(root, 'click', (event) => {
    if (event.defaultPrevented || modified(event) || event.target.closest?.('.reel-frame')) return;
    const index = cardAt(event);
    if (index < 0) return;
    event.preventDefault();
    links[index].click();
  });
  on(root, 'focusin', (event) => {
    const link = event.target.closest?.('.reel-frame');
    if (!link?.matches(':focus-visible')) return;
    focused = links.indexOf(link);
    motion.hold('focus', true);
    center(focused);
  });
  on(root, 'focusout', (event) => {
    focused = -1;
    render();
    if (!root.contains(event.relatedTarget)) motion.hold('focus', false);
  });
  on(document, 'keydown', (event) => {
    if (!active || !geometry || event.defaultPrevented || modified(event)) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (!root.contains(event.target) && event.target !== document.body) return;
    event.preventDefault();
    const from = links.indexOf(event.target.closest?.('.reel-frame'));
    const index = wrap(
      (from >= 0 ? from : centered) + (event.key === 'ArrowRight' ? 1 : -1),
      count,
    );
    if (from >= 0) {
      links[index].tabIndex = 0;
      links[index].focus({ preventScroll: true });
    } else center(index);
  });
  const indexOf = (slug) => links.findIndex((link) => link.dataset.frame === slug);
  on(document, 'reel:select', (event) => center(indexOf(event.detail)));
  on(document, 'reel:lift', (event) => {
    const next = event.detail ? indexOf(event.detail) : -1;
    if (next === lifted) return;
    links[lifted]?.classList.remove('is-lifted');
    lifted = next;
    links[lifted]?.classList.add('is-lifted');
    render();
  });
  signal.addEventListener('abort', () => film?.release());
  const refresh = watchReel(root, resize, visibility, signal);
  // The page entrance (screenings.css) brings the drum in whirling; it coasts down to its cruise.
  const entrance = root.getAnimations().find((item) => item.animationName === 'recordings-in');
  if (entrance) {
    const whirl = () => motion.fling(2);
    if ((entrance.currentTime ?? 0) >= entrance.effect.getComputedTiming().delay) whirl();
    else {
      on(root, 'animationstart', (event) => {
        if (event.animationName === 'recordings-in') whirl();
      });
    }
  }
  return refresh;
}
