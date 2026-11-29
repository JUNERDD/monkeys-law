export function initPresentation() {
  const reel = document.querySelector('[data-reel]');
  const page = document.documentElement;
  const entry = new AbortController();
  const endEntrance = () => {
    page.classList.remove('site-entering');
    entry.abort();
  };
  // The animation starts with the stylesheet, even when the video decoder or JS is still loading.
  const animations = (page.getAnimations?.({ subtree: true }) ?? []).filter((animation) =>
    [
      'crest-intro',
      'crest-glow',
      'coin-intro',
      'coin-tilt',
      'stage-in',
      'recordings-in',
      'navigation-in',
    ].includes(animation.animationName),
  );
  Promise.allSettled(animations.map((animation) => animation.finished)).then(endEntrance);
  for (const action of ['pointerdown', 'keydown', 'wheel']) {
    document.addEventListener(action, endEntrance, {
      once: true,
      passive: true,
      signal: entry.signal,
    });
  }
  window.addEventListener('hashchange', endEntrance, { once: true, signal: entry.signal });

  document.addEventListener('reel:current', ({ detail }) => {
    reel.dataset.current = detail;
  });
  document.addEventListener('reel:playing', ({ detail }) => {
    reel.dataset.playing = String(detail);
  });
  document.addEventListener('keydown', (event) => {
    if (
      event.key !== ' ' ||
      event.repeat ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      reel.dataset.playing === undefined ||
      reel.closest('[hidden], [inert]') ||
      document.querySelector('dialog[open]') ||
      event.target.closest(
        'button, input, select, textarea, video, [contenteditable], a:not(.reel-frame)',
      )
    )
      return;
    event.preventDefault();
    document.dispatchEvent(
      new CustomEvent('reel:play', { detail: reel.dataset.playing !== 'true' }),
    );
  });
}
