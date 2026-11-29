export function initStillViewer(onPlaybackChange) {
  const dialog = document.getElementById('gallery-viewer');
  const entries = [...document.querySelectorAll('.archive-shot')];
  document.querySelector('.archive-count').textContent = `(${entries.length})`;
  const bySlug = new Map(entries.map((anchor, index) => [anchor.dataset.openShot, index]));
  const image = dialog.querySelector('img');
  const page = dialog.querySelector('.gallery-viewer-index');
  const title = dialog.querySelector('#gallery-viewer-title');
  const caption = dialog.querySelector('#gallery-viewer-caption');
  let current = 0;
  let opener = null;
  let touch = null;

  function render() {
    const entry = entries[current];
    if (image.getAttribute('src') !== entry.getAttribute('href')) image.src = entry.href;
    page.textContent = `${entry.querySelector('.gallery-kind').textContent} · ${current + 1} / ${entries.length}`;
    title.textContent = entry.querySelector('.gallery-name').textContent;
    caption.textContent = entry.querySelector('img').alt;
  }

  function show(index) {
    current = (index + entries.length) % entries.length;
    render();
  }

  if (typeof dialog.showModal === 'function') {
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
      const anchor = event.target.closest('a[data-open-shot]');
      const index = bySlug.get(anchor?.dataset.openShot);
      if (index === undefined) return;
      event.preventDefault();
      opener = anchor;
      show(index);
      dialog.showModal();
      onPlaybackChange();
    });

    dialog.querySelector('.gallery-dismiss').addEventListener('click', () => dialog.close());
    for (const button of dialog.querySelectorAll('[data-step]')) {
      button.addEventListener('click', () => show(current + Number(button.dataset.step)));
    }
    dialog.addEventListener('keydown', (event) => {
      if (event.altKey || event.metaKey || event.ctrlKey) return;
      const destinations = {
        ArrowLeft: current - 1,
        ArrowRight: current + 1,
        Home: 0,
        End: entries.length - 1,
      };
      if (!Object.hasOwn(destinations, event.key)) return;
      event.preventDefault();
      show(destinations[event.key]);
    });

    const surface = dialog.querySelector('.gallery-viewer-frame');
    surface.addEventListener('pointerdown', (event) => {
      touch =
        event.pointerType === 'touch' && event.isPrimary
          ? { id: event.pointerId, x: event.clientX, y: event.clientY }
          : null;
    });
    surface.addEventListener('pointerup', (event) => {
      if (!touch || touch.id !== event.pointerId) return;
      const dx = event.clientX - touch.x;
      const dy = event.clientY - touch.y;
      touch = null;
      if (
        Math.abs(dx) > Math.max(40, surface.clientWidth * 0.065) &&
        Math.abs(dx) > Math.abs(dy) * 1.5
      ) {
        show(current + (dx < 0 ? 1 : -1));
      }
    });
    surface.addEventListener('pointercancel', () => {
      touch = null;
    });
    dialog.addEventListener('close', () => {
      if (opener?.isConnected && opener.getClientRects().length)
        opener.focus({ preventScroll: true });
      opener = null;
      touch = null;
      image.removeAttribute('src');
      onPlaybackChange();
    });
    document.addEventListener('site:viewchange', () => {
      if (dialog.open) dialog.close();
    });
  }

  return () => {
    if (dialog.open) render();
  };
}
