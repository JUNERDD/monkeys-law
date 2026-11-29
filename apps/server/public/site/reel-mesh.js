const divisions = 48;
const vertex = `
attribute vec4 point;
uniform vec2 viewport;
varying vec2 uv;
void main() {
  uv = point.zw;
  gl_Position = vec4(point.xy / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;
const fragment = `
precision mediump float;
uniform sampler2D plate;
uniform vec4 crop;
uniform vec2 size;
uniform float focused;
varying vec2 uv;
void main() {
  vec2 edges = min(uv, 1. - uv) * size;
  float edge = min(edges.x, edges.y);
  gl_FragColor = texture2D(plate, crop.zw + uv * crop.xy);
  if (focused > .5 && edge < 4.) {
    gl_FragColor = edge < 2. ? vec4(.08, .08, .08, 1.) : vec4(1.);
  }
}`;

export function reelGeometry(width, height, count) {
  const mobile = width <= 600;
  const bend = width * (mobile ? 0.18 : 0.38);
  const compression = (width - bend) * 0.035;
  const gap = Math.max(9, Math.min(18, width * 0.0085));
  const normal = Math.max(width * 0.295, Math.min(width * 0.76, 375));
  const end = width + compression;
  const pitch = Math.max(normal + gap, end / (count - 1));
  const plate = pitch - gap;
  const flat = Math.min(plate * (10 / 16), height * 0.88);
  const gain = Math.min(mobile ? 0.31 : 0.38, (height - 4) / flat - 1);
  function screenX(world) {
    const t = Math.min(1, Math.max(0, (world - bend) / (end - bend)));
    return world - compression * t ** 3;
  }
  function halfHeight(x) {
    const t = Math.min(1, Math.max(0, (x - bend) / (width - bend)));
    return (flat / 2) * (1 + gain * t ** 3);
  }
  const upper = [];
  const lower = [];
  for (let i = 0; i <= divisions; i++) {
    const x = (i / divisions) * width;
    const half = halfHeight(x);
    upper.push(`${x}px ${height / 2 - half}px`);
    lower.unshift(`${x}px ${height / 2 + half}px`);
  }
  const clip = `polygon(${[...upper, ...lower].join(',')})`;
  return { width, height, end, pitch, flat, plate, screenX, halfHeight, clip };
}

export function createReelMesh(canvas, images) {
  const gl = canvas.getContext('webgl', { antialias: true, depth: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const vertices = new Float32Array((divisions + 1) * 8);
  const point = gl.getAttribLocation(program, 'point');
  gl.enableVertexAttribArray(point);
  const buffers = images.map(() => {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    return buffer;
  });
  const previous = new Float64Array(images.length);
  const viewport = gl.getUniformLocation(program, 'viewport');
  const crop = gl.getUniformLocation(program, 'crop');
  const size = gl.getUniformLocation(program, 'size');
  const focused = gl.getUniformLocation(program, 'focused');
  function texture(image) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    if (image) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    return tex;
  }
  const posters = images.map((image) => texture(image));
  const film = texture();

  function resize(model) {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(model.width * ratio);
    canvas.height = Math.round(model.height * ratio);
    previous.fill(NaN);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(viewport, model.width, model.height);
    gl.uniform2f(size, model.plate, model.flat);
  }
  function upload(video) {
    gl.bindTexture(gl.TEXTURE_2D, film);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, video);
  }
  function project(model, left) {
    // Each column projects a different point on the wall, including both edges of a single image.
    for (let col = 0; col <= divisions; col++) {
      const u = col / divisions;
      const x = model.screenX(left + u * model.plate);
      const half = model.halfHeight(x);
      const k = col * 8;
      vertices[k] = vertices[k + 4] = x;
      vertices[k + 1] = model.height / 2 - half;
      vertices[k + 5] = model.height / 2 + half;
      vertices[k + 2] = vertices[k + 6] = u;
      vertices[k + 3] = 0;
      vertices[k + 7] = 1;
    }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
  }
  function paint(model, index, left, focus, video, cell) {
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[index]);
    gl.vertexAttribPointer(point, 4, gl.FLOAT, false, 0, 0);
    if (previous[index] !== left) {
      project(model, left);
      previous[index] = left;
    }
    const w = video ? video.videoWidth / 4 : images[index].naturalWidth;
    const h = video ? video.videoHeight / 2 : images[index].naturalHeight;
    const relative = model.plate / model.flat / (w / h);
    const sx = Math.min(1, relative) * (1 - 1 / w);
    const sy = Math.min(1, 1 / relative) * (1 - 1 / h);
    // Half-texel insets keep linear filtering inside each film in the 4 × 2 texture.
    const cols = video ? 4 : 1;
    const rows = video ? 2 : 1;
    const col = video ? cell % cols : 0;
    const row = video ? Math.floor(cell / cols) : 0;
    gl.uniform4f(
      crop,
      sx / cols,
      sy / rows,
      (col + (1 - sx) / 2) / cols,
      (row + (1 - sy) / 2) / rows,
    );
    gl.uniform1f(focused, focus ? 1 : 0);
    gl.bindTexture(gl.TEXTURE_2D, video ? film : posters[index]);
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
  let time = -1;
  let playing;
  function report(value) {
    if (value === playing) return;
    playing = value;
    emitReel('playing', value);
  }
  report(false);

  function frame() {
    callback = 0;
    if (!source || video.paused) return;
    if (video.readyState >= 2 && video.currentTime !== time) {
      time = video.currentTime;
      onFrame(video);
    }
    callback = video.requestVideoFrameCallback?.(frame) ?? requestAnimationFrame(frame);
  }
  video.addEventListener('playing', () => {
    if (!source || video.paused) return;
    report(true);
    if (!callback) frame();
  });
  for (const event of ['error', 'pause']) video.addEventListener(event, () => report(false));
  video.addEventListener('loadedmetadata', () => {
    if (resumeAt && video.duration) video.currentTime = resumeAt % video.duration;
  });
  return (enabled, width, retry = false) => {
    const next = enabled ? `/site/motion/reel-${width <= 700 ? 'small' : 'wide'}.mp4` : '';
    if (next === source) {
      if (retry && source && video.paused) video.play().catch(() => report(false));
      return;
    }
    source = next;
    if (video.readyState >= 1) resumeAt = video.currentTime;
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = 0;
    time = -1;
    video.pause();
    report(false);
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
