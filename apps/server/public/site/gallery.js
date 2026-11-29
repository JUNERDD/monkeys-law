function arrange(rows) {
  let offset = 0;
  if (rows.length === 3 || rows.length >= 5) {
    rows[0].dataset.layout = 'lead';
    rows[1].dataset.layout = 'side';
    rows[2].dataset.layout = 'side';
    offset = 3;
  }

  let columns = 2;
  while (offset < rows.length) {
    const remaining = rows.length - offset;
    let size = Math.min(columns, remaining);
    if (remaining - size === 1) size = remaining === 3 ? 3 : 2;
    const layout = ['full', 'half', 'third'][size - 1];
    for (const entry of rows.slice(offset, offset + size)) entry.dataset.layout = layout;
    offset += size;
    columns = size === 2 ? 3 : 2;
  }
}

export function initGallery() {
  const gallery = document.getElementById('gallery');
  const viewer = document.getElementById('gallery-viewer');
  const entries = [...gallery.querySelectorAll('.gallery-shot')];
  const bySlug = new Map(entries.map((entry) => [entry.dataset.openShot, entry]));
  const filters = gallery.querySelector('.gallery-filters');
  const count = gallery.querySelector('.gallery-count');
  const image = viewer.querySelector('img');
  const frame = viewer.querySelector('.gallery-viewer-frame');
  const page = viewer.querySelector('.gallery-viewer-index');
  const title = viewer.querySelector('#gallery-viewer-title');
  const caption = viewer.querySelector('#gallery-viewer-caption');
  const turns = viewer.querySelectorAll('[data-step]');
  let visible = entries;
  let sequence = [];
  let position = 0;
  let opener = null;
  let touch = null;

  function updateFrame() {
    const entry = sequence[position];
    const source = entry.getAttribute('href');
    if (image.getAttribute('src') !== source) image.src = source;
    title.textContent = entry.querySelector('.gallery-name').textContent;
    caption.textContent = entry.querySelector('img').alt;
    const category = entry.querySelector('.gallery-kind').textContent;
    page.textContent = `${category} · ${position + 1} / ${sequence.length}`;
  }

  function refresh() {
    count.textContent = document.documentElement.lang.startsWith('zh')
      ? `${visible.length} 张画面`
      : `${visible.length} ${visible.length === 1 ? 'still' : 'stills'}`;
    if (viewer.open) updateFrame();
  }

  function step(direction) {
    position = (position + direction + sequence.length) % sequence.length;
    updateFrame();
  }

  filters.hidden = false;
  filters.addEventListener('click', (event) => {
    const selected = event.target.closest('button[data-filter]');
    if (!selected) return;
    const filter = selected.dataset.filter;
    visible = entries.filter((entry) => filter === 'all' || entry.dataset.category === filter);
    for (const entry of entries) entry.hidden = !visible.includes(entry);
    for (const button of filters.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button === selected));
    }
    arrange(visible);
    refresh();
  });

  if (typeof viewer.showModal === 'function') {
    document.addEventListener('click', (event) => {
      if (
        event.defaultPrevented ||
        event.button ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey
      )
        return;
      const link = event.target.closest('a[data-open-shot]');
      const entry = bySlug.get(link?.dataset.openShot);
      if (!entry) return;
      event.preventDefault();
      opener = link;
      sequence = gallery.contains(link) ? visible : entries;
      position = sequence.indexOf(entry);
      for (const button of turns) button.disabled = sequence.length < 2;
      updateFrame();
      if (!viewer.open) viewer.showModal();
    });
    viewer.querySelector('.gallery-dismiss').addEventListener('click', () => viewer.close());
    for (const button of turns) {
      button.addEventListener('click', () => step(Number(button.dataset.step)));
    }
    viewer.addEventListener('click', (event) => {
      if (event.target === viewer) viewer.close();
    });
    viewer.addEventListener('keydown', (event) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        position = event.key === 'Home' ? 0 : sequence.length - 1;
        updateFrame();
        return;
      }
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    });
    frame.addEventListener('pointerdown', (event) => {
      touch =
        event.pointerType === 'touch' && event.isPrimary
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    });
    frame.addEventListener('pointerup', (event) => {
      if (!touch || touch.id !== event.pointerId) return;
      const dx = event.clientX - touch.x;
      const dy = event.clientY - touch.y;
      touch = null;
      if (
        Math.abs(dx) > Math.max(40, frame.clientWidth * 0.065) &&
        Math.abs(dx) > Math.abs(dy) * 1.5
      ) {
        step(dx < 0 ? 1 : -1);
      }
    });
    frame.addEventListener('pointercancel', () => {
      touch = null;
    });
    viewer.addEventListener('close', () => {
      if (opener?.isConnected && opener.getClientRects().length)
        opener.focus({ preventScroll: true });
      opener = null;
      touch = null;
    });
    document.addEventListener('site:viewchange', () => {
      if (viewer.open) viewer.close();
    });
  }

  arrange(visible);
  refresh();
  return refresh;
}
