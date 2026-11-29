// One muted atlas film carries every looping recording in a 4 × 4 grid. Each decoded frame is
// handed to the renderer, which uploads it once and crops each panel's cell on the GPU.
export function emitReel(name, detail) {
  document.dispatchEvent(new CustomEvent(`reel:${name}`, { detail }));
}

export function watchReel(root, resized, changed, signal) {
  let intersects = true;
  let away = false;
  function check() {
    if (signal.aborted) return;
    changed(
      !away &&
        intersects &&
        !document.hidden &&
        root.clientHeight > 0 &&
        !root.closest('[hidden], [inert]') &&
        !document.querySelector('#media-viewer[open]'),
    );
  }
  const bounds = new ResizeObserver(() => {
    resized();
    check();
  });
  bounds.observe(root);
  const intersection = new IntersectionObserver(([entry]) => {
    intersects = entry.isIntersecting;
    check();
  });
  intersection.observe(root);
  document.addEventListener('visibilitychange', check, { signal });
  window.addEventListener('hashchange', check, { signal });
  document.addEventListener('viewer:toggle', check, { signal });
  function lifecycle(event) {
    away = event.type === 'pagehide';
    check();
  }
  window.addEventListener('pagehide', lifecycle, { signal });
  window.addEventListener('pageshow', lifecycle, { signal });
  signal.addEventListener('abort', () => {
    bounds.disconnect();
    intersection.disconnect();
  });
  resized();
  check();
  return check;
}

function createAtlasVideo() {
  const video = document.createElement('video');
  video.className = 'reel-atlas';
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'none';
  video.setAttribute('aria-hidden', 'true');
  return video;
}

export function createReelFilm(root, onFrame) {
  const video = createAtlasVideo();
  root.append(video);
  let source = '';
  let callback = 0;
  let resumeAt = 0;
  let previousFrame = -1;

  function frame(_now, metadata) {
    callback = 0;
    if (!source || video.paused) return;
    // Some decoders report completed frames in batches; the atlas runs at 20 fps.
    const id = metadata?.mediaTime ?? Math.floor(video.currentTime * 20);
    if (id !== previousFrame && video.readyState >= 2) {
      previousFrame = id;
      onFrame(video);
    }
    callback = video.requestVideoFrameCallback?.(frame) ?? requestAnimationFrame(frame);
  }
  function stopFrames() {
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = 0;
  }
  video.addEventListener('playing', () => {
    if (source && !video.paused && !callback) frame();
  });
  video.addEventListener('loadedmetadata', () => {
    if (resumeAt && video.duration) video.currentTime = resumeAt % video.duration;
  });

  return {
    set(enabled, width, retry = false) {
      const next = enabled ? `/site/motion/reel-${width <= 700 ? 'small' : 'wide'}.mp4?v=5` : '';
      if (next === source) {
        if (retry && source && video.paused) video.play().catch(() => {});
        return;
      }
      if (video.readyState >= 1) resumeAt = video.currentTime;
      stopFrames();
      previousFrame = -1;
      video.pause();
      source = next;
      if (source) {
        video.src = source;
        video.play().catch(() => {});
      } else {
        // Release the decoder. The texture keeps the last frame, so a pause stays put.
        video.removeAttribute('src');
        video.load();
      }
    },
    release() {
      stopFrames();
      video.pause();
      video.removeAttribute('src');
      video.load();
      video.remove();
    },
  };
}
