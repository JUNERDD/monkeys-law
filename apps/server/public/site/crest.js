// The crest is a coin. It spins into the page with the entrance (screenings.css), and a hover or
// keyboard focus flicks it: a small wind-up, two fast turns, an overshoot past face up and a
// spring back. A spin always finishes, so a pointer that passes straight over still sees it land.
const rimCount = 6;
const flickTurns = 2;
// The turns in screenings.css @keyframes coin-intro.
const introTurns = 3;
const springy = CSS.supports('animation-timing-function', 'linear(0, 1)');
const flickTiming = {
  duration: 1200,
  easing: springy
    ? 'linear(0, -0.015 4.2%, -0.029 8.3%, -0.035 12%, -0.034 12.5%, 0.01 16.7%, 0.105 20.8%, 0.222 25%, 0.331 29.2%, 0.35 30%, 0.424 33.3%, 0.524 37.5%, 0.624 41.7%, 0.719 45.8%, 0.803 50%, 0.869 54.2%, 0.88 55%, 0.921 58.3%, 0.97 62.5%, 1.009 66.7%, 1.029 70.8%, 1.03 72%, 1.023 75%, 1.001 79.2%, 0.99 83%, 0.996 87.5%, 1.003 91.7%, 1.004 93%, 1.003 95.8%, 1)'
    : 'cubic-bezier(0.18, 0.7, 0.16, 1)',
};

// One brightness per quarter turn: faces dim as they swing away, and the rim catches the light
// whenever the coin stands on edge. Even spacing keeps the light in step with the turn.
function quarters(turns, onEdge, faceOn) {
  return Array.from({ length: turns * 4 + 1 }, (_, quarter) => ({
    filter: `brightness(${quarter % 2 ? onEdge : faceOn})`,
  }));
}

export function initCrest() {
  const brand = document.querySelector('.brand');
  const coin = brand?.querySelector('.coin');
  if (!coin) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const faces = [...coin.querySelectorAll('.coin-face')];
  const rims = Array.from({ length: rimCount }, (_, index) => {
    const rim = document.createElement('i');
    rim.className = 'coin-rim';
    rim.style.setProperty('--i', String((index + 0.5) / rimCount));
    return rim;
  });
  coin.querySelector('.coin-back').before(...rims);
  // Settles when the spin in progress has landed; null while the coin is at rest.
  let spinning = null;

  function shade(turns, timing, startTime) {
    const lights = [
      ...faces.map((face) => face.animate(quarters(turns, 0.45, 1), timing)),
      ...rims.map((rim) => rim.animate(quarters(turns, 1.3, 0.75), timing)),
    ];
    if (startTime != null) for (const light of lights) light.startTime = startTime;
    return lights;
  }
  function flick() {
    if (spinning || reduced.matches) return;
    const spin = coin.animate(
      [{ transform: 'rotateY(0turn)' }, { transform: `rotateY(${flickTurns}turn)` }],
      flickTiming,
    );
    // It hops on the whip, drops back with a small bounce, and its axis rocks as it turns. The hop
    // is a share of the coin's height, so it looks the same while the coin is still drawn at its
    // entrance size and scaled down (screenings.css).
    coin.animate(
      [
        { translate: '0 0' },
        { translate: '0 -13%', offset: 0.3, easing: 'ease-in' },
        { translate: '0 0', offset: 0.6, easing: 'ease-out' },
        { translate: '0 -3.5%', offset: 0.72, easing: 'ease-in' },
        { translate: '0 0', offset: 0.84 },
      ],
      { duration: flickTiming.duration, easing: 'cubic-bezier(0.3, 0, 0.3, 1)' },
    );
    coin.animate(
      [
        { rotate: 'x 0deg' },
        { rotate: 'x -12deg', offset: 0.28 },
        { rotate: 'x 8deg', offset: 0.62 },
        { rotate: 'x 0deg' },
      ],
      { duration: flickTiming.duration, easing: 'ease-in-out' },
    );
    shade(flickTurns, flickTiming);
    spinning = spin.finished
      .catch(() => {})
      .finally(() => {
        spinning = null;
      });
  }

  // The entrance spin runs from the stylesheet, so it starts before this script; the light joins
  // it on the same clock, and goes out with it if the visitor skips the entrance.
  const intro = coin.getAnimations().find((animation) => animation.animationName === 'coin-intro');
  if (intro) {
    spinning = intro.ready
      .then(() => {
        const timing = {
          duration: intro.effect.getComputedTiming().duration,
          easing: intro.effect.getKeyframes()[0]?.easing ?? 'linear',
        };
        const lights = shade(introTurns, timing, intro.startTime);
        return intro.finished.catch(() => {
          for (const light of lights) light.cancel();
        });
      })
      .catch(() => {})
      .finally(() => {
        spinning = null;
      });
  }
  // The entrance draws the coin large and scales it down into the header (screenings.css); it is
  // drawn at its own size again the moment it lands.
  brand
    .getAnimations()
    .find((animation) => animation.animationName === 'crest-intro')
    ?.finished.then(
      () => brand.classList.add('is-landed'),
      () => {},
    );
  brand.addEventListener('pointerenter', flick);
  brand.addEventListener('focus', () => {
    if (brand.matches(':focus-visible')) flick();
  });
}
