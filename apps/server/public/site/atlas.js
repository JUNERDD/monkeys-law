export function initAtlas() {
  const atlas = document.getElementById('atlas');
  const index = atlas.querySelector('.atlas-stops');
  const tabs = [...index.querySelectorAll('a')];
  const entries = tabs.map((tab) => {
    const panel = atlas.querySelector(tab.hash);
    const marker = atlas.querySelector(`.atlas-pin[href="${tab.hash}"]`);
    tab.id = `${panel.id}-tab`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', panel.id);
    marker.setAttribute('aria-controls', panel.id);
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tab.id);
    panel.tabIndex = 0;
    return { tab, marker, panel };
  });
  index.setAttribute('role', 'tablist');
  let selected = 0;

  function keepStopVisible() {
    const bounds = index.getBoundingClientRect();
    if (!bounds.width) return;
    const button = entries[selected].tab.getBoundingClientRect();
    if (button.left < bounds.left) index.scrollLeft += button.left - bounds.left;
    else if (button.right > bounds.right) index.scrollLeft += button.right - bounds.right;
  }

  function select(next) {
    selected = next;
    entries.forEach(({ tab, marker, panel }, i) => {
      const current = i === next;
      tab.tabIndex = current ? 0 : -1;
      marker.tabIndex = current ? 0 : -1;
      tab.setAttribute('aria-selected', String(current));
      if (current) marker.setAttribute('aria-current', 'location');
      else marker.removeAttribute('aria-current');
      panel.hidden = !current;
    });
    keepStopVisible();
  }

  entries.forEach(({ tab, marker }, i) => {
    for (const control of [tab, marker]) {
      control.addEventListener('click', (event) => {
        if (event.button || event.metaKey || event.altKey || event.ctrlKey || event.shiftKey)
          return;
        event.preventDefault();
        select(i);
      });
      control.addEventListener('keydown', (event) => {
        const count = entries.length;
        const next = {
          ArrowRight: (i + 1) % count,
          ArrowLeft: (i + count - 1) % count,
          ...(control === marker
            ? { ArrowDown: (i + 1) % count, ArrowUp: (i + count - 1) % count }
            : {}),
          Home: 0,
          End: count - 1,
          ' ': i,
        }[event.key];
        if (next === undefined) return;
        event.preventDefault();
        select(next);
        entries[next][control === tab ? 'tab' : 'marker'].focus({ preventScroll: true });
      });
    }
  });
  select(0);
  window.addEventListener('resize', keepStopVisible, { passive: true });
  document.addEventListener('site:viewchange', (event) => {
    if (event.detail !== 'atlas') return;
    const anchor = entries.findIndex(({ panel }) => `#${panel.id}` === window.location.hash);
    if (anchor !== -1) select(anchor);
    else keepStopVisible();
  });
  return keepStopVisible;
}
