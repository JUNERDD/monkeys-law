import { reelFragment, reelVertex } from './reel-optics.js?v=5';

export function reelFootprint(model, nominalLeft, out = {}) {
  const left = Math.min(model.width, Math.max(0, nominalLeft));
  const right = Math.min(model.width, nominalLeft + model.plate);
  const width = right - left >= 2 ? right - left : 0;
  out.left = left;
  out.width = width;
  out.height = (width * 9) / 16;
  out.top = (model.height - out.height) / 2;
  return out;
}

export function reelGeometry(width, height, count) {
  const slots = Math.max(1, Math.min(count, width < 680 ? 1 : width < 1000 ? 2 : 3));
  const pitch = width / slots;
  const gutter = Math.max(10, Math.min(20, width * 0.011));
  const plate = Math.max(1, Math.min(pitch - gutter, ((height - 12) * 16) / 9));
  const flat = (plate * 9) / 16;
  const restOffset = (pitch - plate) / 2;
  const clip = `inset(${(height - flat) / 2}px 0)`;
  const model = {
    width,
    height,
    slots,
    pitch,
    flat,
    plate,
    restOffset,
    end: width,
    clip,
    footprint: (left, out) => reelFootprint(model, left, out),
  };
  return model;
}

export function createReelMesh(canvas, images) {
  const gl = canvas.getContext('webgl', { antialias: false, depth: false, stencil: false });
  if (!gl?.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, reelVertex],
    [gl.FRAGMENT_SHADER, reelFragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const vertices = new Float32Array([0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 1]);
  const point = gl.getAttribLocation(program, 'point');
  gl.enableVertexAttribArray(point);
  const buffers = images.map(() => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    return buffer;
  });
  const previous = new Float64Array(images.length);
  const footprints = images.map(() => ({}));
  const viewport = gl.getUniformLocation(program, 'viewport');
  const crop = gl.getUniformLocation(program, 'crop');
  const size = gl.getUniformLocation(program, 'size');
  const focused = gl.getUniformLocation(program, 'focused');
  const fit = gl.getUniformLocation(program, 'fit');
  const lens = gl.getUniformLocation(program, 'lens');
  const atlasColumns = 4;
  const atlasRows = Math.ceil(images.length / atlasColumns);
  const posterCellWidth = document.documentElement.clientWidth <= 700 ? 288 : 448;
  const posterCellHeight = (posterCellWidth * 9) / 16;
  const sheet = document.createElement('canvas');
  sheet.width = atlasColumns * posterCellWidth;
  sheet.height = atlasRows * posterCellHeight;
  const poster = sheet.getContext('2d', { alpha: false });
  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  if (!poster || Math.max(sheet.width, sheet.height * 2) > limit) return null;
  poster.fillStyle = '#0c0d10';
  poster.fillRect(0, 0, sheet.width, sheet.height);
  images.forEach((image, index) => {
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    const scale = Math.min(posterCellWidth / w, posterCellHeight / h);
    const x = (index % atlasColumns) * posterCellWidth + (posterCellWidth - w * scale) / 2;
    const y =
      Math.floor(index / atlasColumns) * posterCellHeight + (posterCellHeight - h * scale) / 2;
    poster.drawImage(image, x, y, w * scale, h * scale);
  });
  const atlas = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, atlas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  let movieWidth = 0;
  let movieHeight = 0;
  let movieRows = atlasRows;
  let textureWidth = sheet.width;
  let textureHeight = sheet.height;

  function allocate(width, height) {
    movieWidth = width;
    movieHeight = height;
    if (width) {
      const cellHeight = (width / atlasColumns) * (9 / 16);
      const rows = Math.max(1, Math.round(height / cellHeight));
      movieRows = Math.abs(height / rows - cellHeight) < 1 ? rows : atlasRows;
    }
    textureWidth = Math.max(sheet.width, width);
    textureHeight = sheet.height + height;
    // Live frames and stills occupy separate rows of one texture. Changing a frame never uploads the stills again.
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      textureWidth,
      textureHeight,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      null,
    );
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, movieHeight, gl.RGBA, gl.UNSIGNED_BYTE, sheet);
  }
  allocate(0, 0);

  function resize(model) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(model.width * ratio);
    canvas.height = Math.round(model.height * ratio);
    previous.fill(NaN);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewport, model.width, model.height);
    gl.uniform2f(size, model.plate, model.flat);
    gl.uniform2f(lens, model.slots === 1 ? 0.31 : 0.245, model.slots === 1 ? 1.38 : 1.0);
  }
  function upload(video) {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w > limit || h + sheet.height > limit) return;
    if (w !== movieWidth || h !== movieHeight) allocate(w, h);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }
  function project({ left, top, width, height }) {
    vertices[0] = vertices[4] = left;
    vertices[8] = vertices[12] = left + width;
    vertices[1] = vertices[9] = top;
    vertices[5] = vertices[13] = top + height;
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
  }
  function paint(model, index, left, focus, video, cell) {
    const footprint = footprints[index];
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index]);
    if (previous[index] !== left) {
      model.footprint(left, footprint);
      if (footprint.width) project(footprint);
      previous[index] = left;
    }
    if (!footprint.width) return;
    gl.vertexAttribPointer(point, 4, gl.FLOAT, false, 0, 0);
    gl.uniform2f(size, footprint.width, footprint.height);
    const live =
      video &&
      movieWidth === video.videoWidth &&
      movieHeight === video.videoHeight &&
      cell >= 0 &&
      cell < atlasColumns * movieRows;
    const tile = live ? cell : index;
    const w = live ? movieWidth / atlasColumns : posterCellWidth;
    const h = live ? movieHeight / movieRows : posterCellHeight;
    const relative = w / h / (model.plate / model.flat);
    gl.uniform2f(fit, Math.min(1, relative), Math.min(1, 1 / relative));
    const x = (tile % atlasColumns) * w;
    const y = Math.floor(tile / atlasColumns) * h + (live ? 0 : movieHeight);
    // The first and last source pixels remain visible, with no linear sampling across cells.
    gl.uniform4f(
      crop,
      (w - 1) / textureWidth,
      (h - 1) / textureHeight,
      (x + 0.5) / textureWidth,
      (y + 0.5) / textureHeight,
    );
    gl.uniform1f(focused, focus ? 1 : 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertices.length / 4);
  }
  return { resize, upload, paint, clear: () => gl.clear(gl.COLOR_BUFFER_BIT) };
}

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
        !location.hash.startsWith('#frame/'),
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

export function createReelVideo(className) {
  const video = document.createElement('video');
  video.className = className;
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.loop = true;
  video.preload = 'none';
  video.setAttribute('aria-hidden', 'true');
  return video;
}

export function createReelFilm(root, onFrame) {
  const video = createReelVideo('reel-preview');
  root.append(video);
  let source = '';
  let callback = 0;
  let resumeAt = 0;
  let previousFrame = -1;
  function frame(_now, metadata) {
    callback = 0;
    if (!source || video.paused) return;
    // The fallback follows the 20 fps atlas clock. Some decoders report completed frames in batches.
    const id = metadata?.mediaTime ?? Math.floor(video.currentTime * 20);
    if (video.readyState >= 2 && id !== previousFrame) {
      previousFrame = id;
      onFrame(video);
    }
    callback = video.requestVideoFrameCallback?.(frame) ?? requestAnimationFrame(frame);
  }
  video.addEventListener('playing', () => {
    if (!source || video.paused) return;
    if (!callback) frame();
  });
  video.addEventListener('loadedmetadata', () => {
    if (resumeAt && video.duration) video.currentTime = resumeAt % video.duration;
  });
  return (enabled, width, retry = false) => {
    const next = enabled ? `/site/motion/reel-${width <= 700 ? 'small' : 'wide'}.mp4?v=5` : '';
    if (next === source) {
      if (retry && source && video.paused) video.play().catch(() => {});
      return;
    }
    source = next;
    if (video.readyState >= 1) resumeAt = video.currentTime;
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = 0;
    previousFrame = -1;
    video.pause();
    onFrame(null);
    if (source) {
      video.src = source;
      video.play().catch(() => {});
    } else {
      video.removeAttribute('src');
      video.load();
    }
  };
}
