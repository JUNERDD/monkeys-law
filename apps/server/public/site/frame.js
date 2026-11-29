const places = {
  bamboo: ['Whispering Bamboo', '听风翠竹圣境'],
  foundry: ['Magma Foundry', '熔岩锻炉'],
  skybridge: ['Six Lantern Bridges', '六界星灯桥'],
  glacier: ['Frostpeak Glacier', '霜峰冰川'],
  arcade: ['Neon Arcade', '霓虹街机顶'],
  kingdom: ['Shattered Kingdom', '碎冠王国'],
  oakhaven: ['Oakhaven', '橡港边境镇'],
};

const modes = {
  skybridge: ['Chapter 18 dialogue', '第十八章剧情'],
  'arcade-hammer': ['Four-fighter free-for-all', '四人混战'],
  'oakhaven-smithy': ['Town exploration', '城镇探索'],
  'frostpeak-titan': ['Solo boss fight', '单人首领战'],
  'bamboo-break': ['Four-fighter free-for-all', '四人混战'],
  'foundry-party': ['Three-player online co-op', '三人联机合作'],
  'kingdom-map': ['Overworld navigation', '王国地图探索'],
  'frost-lightning': ['Enemy wave', '战役遭遇战'],
};

function localized(pair) {
  return pair[document.documentElement.lang.startsWith('zh') ? 1 : 0];
}

export function modeName(clip) {
  return localized(modes[clip.slug]);
}

export function runtimeText(value) {
  const hundredths = Math.round(value * 100);
  const seconds = (hundredths % 6000) / 100;
  return Math.floor(hundredths / 6000) + ':' + seconds.toFixed(2).padStart(5, '0');
}

export function initFrames(clips, filteredClips) {
  const view = document.getElementById('frame');
  const film = document.getElementById('frame-film');
  const index = document.getElementById('gallery');
  const lightbox = document.getElementById('gallery-viewer');
  const title = view.querySelector('#frame-title');
  const description = view.querySelector('#frame-description');
  const still = view.querySelector('.frame-still');
  const runtime = view.querySelector('[data-field="duration"]');
  const links = [...view.querySelectorAll('[data-jump]')];
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  let sequence = clips;
  let current = null;
  let resume = false;
  let blocked = false;
  let inView = false;
  const shouldPause = () => document.hidden || lightbox.open || !inView;

  function updateDuration() {
    const value = Number.isFinite(film.duration)
      ? film.duration
      : Number(current?.node.dataset.duration);
    if (!value) {
      runtime.textContent = '—';
      return;
    }
    runtime.textContent = runtimeText(value);
  }

  function refresh() {
    if (!current) return;
    title.textContent = current.name.textContent;
    description.textContent = current.poster.alt;
    view.querySelector('[data-field="place"]').textContent = localized(
      places[current.node.dataset.place],
    );
    view.querySelector('[data-field="mode"]').textContent = modeName(current);
    view.querySelector('[data-field="category"]').textContent = current.kind.textContent;
    updateDuration();
    const next = sequence.indexOf(current);
    view.querySelector('.frame-position').textContent = `${next + 1} / ${sequence.length}`;
    const targets = {
      previous: sequence[(next + sequence.length - 1) % sequence.length],
      next: sequence[(next + 1) % sequence.length],
      first: sequence[0],
      last: sequence.at(-1),
    };
    for (const link of links) {
      const target = targets[link.dataset.jump];
      link.href = target.node.getAttribute('href');
      const name = link.querySelector('.frame-link-name');
      if (name) name.textContent = target.name.textContent;
    }
  }

  function playbackGate() {
    if (!current) return;
    const next = shouldPause();
    if (next === blocked) return;
    blocked = next;
    if (blocked) {
      resume = !film.paused;
      film.autoplay = false;
      film.pause();
    } else if (resume) {
      film.autoplay = true;
      film.play().catch(() => {});
    }
  }

  function release() {
    if (current) {
      current = null;
      film.pause();
      film.removeAttribute('src');
      film.removeAttribute('poster');
      film.load();
    }
    resume = false;
    blocked = false;
  }

  document.addEventListener('click', (event) => {
    if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href^="#frame/"]');
    if (!link || view.contains(link)) return;
    sequence = index.contains(link) ? filteredClips() : clips;
  });
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail !== 'frame') {
      if (event.detail !== 'gallery') sequence = clips;
      release();
      return;
    }
    const slug = location.hash.slice('#frame/'.length);
    const clip = clips.find((entry) => entry.slug === slug);
    if (!clip) {
      location.replace('#gallery');
      return;
    }
    if (!sequence.includes(clip)) sequence = clips;
    if (clip !== current) {
      release();
      current = clip;
      still.dataset.openShot = clip.node.dataset.still ?? clip.slug;
      still.href = '/site/stills/' + still.dataset.openShot + '.webp';
      film.poster = '/site/posters/' + clip.slug + '.webp';
      blocked = shouldPause();
      resume = !reduced.matches && !navigator.connection?.saveData;
      film.autoplay = resume && !blocked;
      film.src = clip.media;
      if (film.autoplay) film.play().catch(() => {});
    }
    refresh();
  });
  const screen = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    playbackGate();
  });
  screen.observe(film);
  document.addEventListener('visibilitychange', playbackGate);
  film.addEventListener('loadedmetadata', updateDuration);
  return { refresh, playbackGate };
}
