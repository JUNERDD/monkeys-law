import { reelFragment, reelVertex } from './reel-optics.js?v=9';
import { reelGeometry, reelSegments } from './reel-geometry.js?v=9';
export { reelGeometry, reelSegments };

export function createReelMesh(canvas, images) {
  const gl = canvas.getContext('webgl', { antialias: true, depth: true, stencil: false });
  if (
    !gl?.getContextAttributes()?.depth ||
    !gl.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision
  )
    return null;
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
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.enable(gl.CULL_FACE);
  gl.cullFace(gl.BACK);
  gl.frontFace(gl.CCW);
  gl.clearColor(0, 0, 0, 0);
  const vertexCount = (reelSegments + 1) * 2;
  const floatsPerVertex = 7;
  const stride = floatsPerVertex * Float32Array.BYTES_PER_ELEMENT;
  const vertices = new Float32Array(vertexCount * floatsPerVertex);
  const point = gl.getAttribLocation(program, 'clipPoint');
  const uv = gl.getAttribLocation(program, 'sourceColumn');
  gl.enableVertexAttribArray(point);
  gl.enableVertexAttribArray(uv);
  const buffers = images.map(() => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    return buffer;
  });
  const previous = new Float64Array(images.length);
  const screenWidth = gl.getUniformLocation(program, 'screenWidth');
  const crop = gl.getUniformLocation(program, 'crop');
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
  poster.fillStyle = '#000';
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
    gl.uniform1f(screenWidth, canvas.width);
    gl.uniform2f(lens, model.width < 680 ? 0.31 : 0.245, model.width < 680 ? 1.1 : 1);
  }
  function upload(video) {
    const w = video.videoWidth;
    const h = video.videoHeight;
    if (w > limit || h + sheet.height > limit) return;
    if (w !== movieWidth || h !== movieHeight) allocate(w, h);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }
  function vertex(at, p, span) {
    vertices[at] = p.clipX;
    vertices[at + 1] = p.clipY;
    vertices[at + 2] = p.clipZ;
    vertices[at + 3] = p.w;
    vertices[at + 4] = p.u;
    vertices[at + 5] = p.v;
    vertices[at + 6] = span;
  }
  function paint(model, index, projection, _focus, video, cell) {
    if (!projection.visible) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index]);
    if (previous[index] !== projection.angle) {
      for (let i = 0; i <= reelSegments; i++) {
        const { top, bottom } = projection.columns[i];
        const at = i * 2 * floatsPerVertex;
        const span = top.clipY - bottom.clipY;
        vertex(at, top, span);
        vertex(at + floatsPerVertex, bottom, span);
      }
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
      previous[index] = projection.angle;
    }
    gl.vertexAttribPointer(point, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribPointer(uv, 3, gl.FLOAT, false, stride, 4 * Float32Array.BYTES_PER_ELEMENT);
    const live =
      video &&
      movieWidth === video.videoWidth &&
      movieHeight === video.videoHeight &&
      cell >= 0 &&
      cell < atlasColumns * movieRows;
    const tile = live ? cell : index;
    const w = live ? movieWidth / atlasColumns : posterCellWidth;
    const h = live ? movieHeight / movieRows : posterCellHeight;
    const relative = w / h / (model.cardWidth / model.cardHeight);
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
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, vertexCount);
  }
  return {
    resize,
    upload,
    paint,
    clear: () => gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT),
  };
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
