// The fallback samples each destination pixel from the projected film. Adjacent strips
// share a single raster, so their boundaries never introduce gaps or doubled opacity.
function mixPixels(a, b, t) {
  const s = 256 - t;
  const rb = (a & 0xff00ff) * s + (b & 0xff00ff) * t;
  const g = (a & 0xff00) * s + (b & 0xff00) * t;
  return 0xff000000 | ((rb >>> 8) & 0xff00ff) | ((g >>> 8) & 0xff00);
}

function refract(u, x) {
  const edge = Math.max(0, 1 - Math.min(x, 1 - x) / 0.24);
  const bend = 0.014 * edge * edge * (3 - 2 * edge);
  return u + (x < 0.5 ? bend : -bend) * 4 * u * (1 - u);
}

function paintColumn(output, texture, x, u, top, bottom) {
  const first = Math.max(0, Math.floor(top));
  const last = Math.min(output.height, Math.ceil(bottom));
  if (first >= last) return;
  const { pixels, width, height } = texture;
  const sx = Math.max(0, Math.min(width - 1, u * width - 0.5));
  const lo = Math.floor(sx);
  const hi = Math.min(width - 1, lo + 1);
  const blend = Math.round((sx - lo) * 256);
  const step = height / (bottom - top);
  let sy = (first + 0.5 - top) * step - 0.5;
  let offset = first * output.width + x;
  let previous = -2;
  let above;
  let below;
  for (let y = first; y < last; y++) {
    const sample = Math.min(height - 1, Math.max(0, sy));
    const row = Math.floor(sample);
    if (row !== previous) {
      const a = row * width;
      const b = Math.min(height - 1, row + 1) * width;
      above = row === previous + 1 ? below : mixPixels(pixels[a + lo], pixels[a + hi], blend);
      below = mixPixels(pixels[b + lo], pixels[b + hi], blend);
      previous = row;
    }
    output.pixels[offset] = mixPixels(above, below, Math.round((sample - row) * 256));
    sy += step;
    offset += output.width;
  }
  const a = first * output.width + x;
  const b = (last - 1) * output.width + x;
  const topAlpha = Math.min(1, first + 1 - top);
  const bottomAlpha = Math.min(1, bottom - last + 1);
  output.pixels[a] = (output.pixels[a] & 0xffffff) | (Math.round(topAlpha * 255) << 24);
  output.pixels[b] = (output.pixels[b] & 0xffffff) | (Math.round(bottomAlpha * 255) << 24);
}

function paintPlate(output, texture, columns, scale) {
  for (let i = 1; i < columns.length; i++) {
    const left = columns[i - 1];
    const right = columns[i];
    const x0 = left.top.x * scale;
    const x1 = right.top.x * scale;
    const start = Math.max(0, Math.ceil(x0 - 0.5));
    const end = Math.min(output.width, Math.ceil(x1 - 0.5));
    if (end <= start) continue;
    const step = 1 / (x1 - x0);
    const iw0 = 1 / left.top.w;
    const iw1 = 1 / right.top.w;
    const u0 = left.top.u * iw0;
    const u1 = right.top.u * iw1;
    const top = left.top.y * scale;
    const bottom = left.bottom.y * scale;
    const dt = right.top.y * scale - top;
    const db = right.bottom.y * scale - bottom;
    for (let x = start; x < end; x++) {
      const f = (x + 0.5 - x0) * step;
      const u = (u0 + f * (u1 - u0)) / (iw0 + f * (iw1 - iw0));
      paintColumn(
        output,
        texture,
        x,
        refract(u, (x + 0.5) / output.width),
        top + f * dt,
        bottom + f * db,
      );
    }
  }
}

export function createNativeProjection(root, links) {
  const canvas = document.createElement('canvas');
  canvas.className = 'reel-native-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  const reader = document.createElement('canvas').getContext('2d', {
    alpha: false,
    willReadFrequently: true,
  });
  const images = links.map((link) => link.querySelector('img'));
  const textures = [];
  const order = [];
  const controller = new AbortController();
  let shapes;
  let activeTexture;
  let activeIndex = -1;
  let frameTime = -1;
  let frameSource = '';
  let output;
  let resolutionLimit = 1366;
  let slowFrames = 0;
  let request = 0;
  if (ctx && reader) {
    root.prepend(canvas);
    root.classList.add('reel-composited');
  }

  function texture(source, width, height) {
    if (reader.canvas.width !== width || reader.canvas.height !== height) {
      reader.canvas.width = width;
      reader.canvas.height = height;
    }
    reader.drawImage(source, 0, 0, width, height);
    const pixels = new Uint32Array(reader.getImageData(0, 0, width, height).data.buffer);
    return { width, height, pixels };
  }
  function poster(index) {
    const image = images[index];
    if (!textures[index] && image.complete && image.naturalWidth) {
      const width = Math.min(640, image.naturalWidth);
      const height = Math.max(1, Math.round((image.naturalHeight * width) / image.naturalWidth));
      textures[index] = texture(image, width, height);
    }
    return textures[index];
  }
  function draw() {
    request = 0;
    if (!ctx || !reader || !shapes || document.hidden || !root.clientWidth || !root.clientHeight)
      return;
    const start = performance.now();
    const width = Math.min(
      resolutionLimit,
      Math.round(root.clientWidth * Math.min(devicePixelRatio || 1, 1.5)),
    );
    const scale = width / root.clientWidth;
    const height = Math.max(1, Math.round(root.clientHeight * scale));
    if (!output || output.width !== width || output.height !== height) {
      canvas.width = width;
      canvas.height = height;
      const image = ctx.createImageData(width, height);
      output = { width, height, image, pixels: new Uint32Array(image.data.buffer) };
    } else output.pixels.fill(0);
    order.length = 0;
    for (let i = 0; i < shapes.length; i++) if (shapes[i].projection.visible) order.push(i);
    order.sort((a, b) => shapes[b].projection.depth - shapes[a].projection.depth);
    for (const i of order) {
      const sample = (i === activeIndex && activeTexture) || poster(i);
      if (sample) paintPlate(output, sample, shapes[i].projection.columns, scale);
    }
    ctx.putImageData(output.image, 0, 0);
    slowFrames = performance.now() - start > 13 ? slowFrames + 1 : 0;
    if (slowFrames === 4) {
      resolutionLimit = Math.max(Math.min(root.clientWidth, 620), Math.floor(width * 0.8));
      slowFrames = 0;
    }
  }
  function paint(poses, video = null, index = -1, frameId = -1, defer = false) {
    shapes = poses;
    activeIndex = index;
    if (reader && video?.videoWidth && video.readyState >= 2) {
      if (frameTime !== frameId || frameSource !== video.currentSrc) {
        activeTexture = texture(video, video.videoWidth, video.videoHeight);
        frameTime = frameId;
        frameSource = video.currentSrc;
      }
    } else {
      activeTexture = null;
      frameTime = -1;
      frameSource = '';
    }
    if (defer) {
      if (!request) request = requestAnimationFrame(draw);
    } else {
      cancelAnimationFrame(request);
      draw();
    }
  }
  for (const image of images)
    image.addEventListener(
      'load',
      () => {
        if (!request && shapes && !document.hidden) request = requestAnimationFrame(draw);
      },
      { signal: controller.signal },
    );
  function reset() {
    controller.abort();
    cancelAnimationFrame(request);
    root.classList.remove('reel-composited');
    canvas.remove();
  }
  return { paint, reset, available: !!ctx && !!reader };
}
