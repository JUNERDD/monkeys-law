// A recording lifts off the reel into the viewer and settles back into its frame on close: the
// screen morphs between the frame's box and its own, while the dimmed room and the viewer's
// controls fade around it. Without a frame to grow from, the viewer simply fades.
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const lift = 'cubic-bezier(0.22, 1, 0.36, 1)';
const settle = 'cubic-bezier(0.6, 0, 0.25, 1)';
const chromeParts = '.viewer-top, .viewer-step, .viewer-info, .viewer-rail';

// Kept by hand: animations on the dimmed room's ::before are not listed by the dialog.
const running = new Set();

export function resetViewer() {
  for (const animation of running) animation.cancel();
  running.clear();
}

function play(target, keyframes, options) {
  const animation = target.animate(keyframes, options);
  running.add(animation);
  return animation;
}

// The transform that lays the screen over `rect`, measured without any running morph.
function placeOver(screen, rect) {
  const box = screen.getBoundingClientRect();
  if (!box.width || !box.height) return null;
  const x = rect.left + rect.width / 2 - (box.left + box.width / 2);
  const y = rect.top + rect.height / 2 - (box.top + box.height / 2);
  return `translate(${x}px, ${y}px) scale(${rect.width / box.width}, ${rect.height / box.height})`;
}

// The on-screen box of a reel frame, or null when the frame is turned away, mostly out of view,
// or swung so close to the camera that its box no longer resembles the frame.
export function frameBox(link) {
  if (!link?.isConnected || link.classList.contains('is-culled')) return null;
  const rect = link.getBoundingClientRect();
  if (rect.width < 24 || rect.height < 12 || rect.width > link.offsetWidth * 1.6) return null;
  const width = Math.min(rect.right, innerWidth) - Math.max(rect.left, 0);
  const height = Math.min(rect.bottom, innerHeight) - Math.max(rect.top, 0);
  const shown = width > 0 && height > 0 && (width * height) / (rect.width * rect.height);
  return shown >= 0.7 ? rect : null;
}

export function showViewer(dialog, from) {
  resetViewer();
  const screen = dialog.querySelector('.viewer-screen');
  const start = from && !reduced.matches ? placeOver(screen, from) : null;
  if (!start) {
    play(dialog, [{ opacity: 0 }, { opacity: 1 }], {
      duration: reduced.matches ? 120 : 260,
      easing: 'ease-out',
    });
    return;
  }
  play(dialog, [{ opacity: 0 }, { opacity: 1 }], {
    duration: 340,
    easing: 'ease-out',
    pseudoElement: '::before',
  });
  play(screen, [{ transform: start }, { transform: 'none' }], { duration: 580, easing: lift });
  for (const part of dialog.querySelectorAll(chromeParts)) {
    play(
      part,
      [
        { opacity: 0, translate: '0 10px' },
        { opacity: 1, translate: '0 0' },
      ],
      {
        duration: 320,
        delay: 300,
        easing: 'ease-out',
        fill: 'backwards',
      },
    );
  }
}

// Resolves once the viewer is out of sight; the caller then closes the dialog.
export function hideViewer(dialog, to) {
  resetViewer();
  const screen = dialog.querySelector('.viewer-screen');
  const end = to && !reduced.matches ? placeOver(screen, to) : null;
  if (!end) {
    return play(dialog, [{ opacity: 1 }, { opacity: 0 }], {
      duration: reduced.matches ? 100 : 220,
      easing: 'ease-in',
      fill: 'forwards',
    }).finished;
  }
  for (const part of dialog.querySelectorAll(chromeParts)) {
    play(part, [{ opacity: 1 }, { opacity: 0 }], {
      duration: 140,
      easing: 'ease-in',
      fill: 'forwards',
    });
  }
  play(dialog, [{ opacity: 1 }, { opacity: 0 }], {
    duration: 380,
    delay: 120,
    easing: 'ease-in-out',
    fill: 'forwards',
    pseudoElement: '::before',
  });
  return play(screen, [{ transform: 'none' }, { transform: end }], {
    duration: 460,
    delay: 80,
    easing: settle,
    fill: 'forwards',
  }).finished;
}
