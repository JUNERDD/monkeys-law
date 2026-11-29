import { reelFragment, reelVertex } from './reel-shader.js?v=1';

const segments = 48;
const atlasColumns = 4;
const floorGap = 12;

function link(gl) {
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
  if (gl.getProgramParameter(program, gl.LINK_STATUS)) return program;
  gl.deleteProgram(program);
  return null;
}

// Stills fill a 4-column sheet below the rows reserved for the live atlas film, so a new film
// frame never re-uploads the stills.
function posterSheet(images, cellWidth) {
  const cellHeight = (cellWidth * 9) / 16;
  const rows = Math.ceil(images.length / atlasColumns);
  const sheet = document.createElement('canvas');
  sheet.width = atlasColumns * cellWidth;
  sheet.height = rows * cellHeight;
  const context = sheet.getContext('2d', { alpha: false });
  if (!context) return null;
  context.fillStyle = '#000';
  context.fillRect(0, 0, sheet.width, sheet.height);
  images.forEach((image, index) => {
    const w = image.naturalWidth || image.width;
    const h = image.naturalHeight || image.height;
    const scale = Math.min(cellWidth / w, cellHeight / h);
    const x = (index % atlasColumns) * cellWidth + (cellWidth - w * scale) / 2;
    const y = Math.floor(index / atlasColumns) * cellHeight + (cellHeight - h * scale) / 2;
    context.drawImage(image, x, y, w * scale, h * scale);
  });
  return { sheet, cellWidth, cellHeight };
}

export function createReelRenderer(canvas, images) {
  const gl = canvas.getContext('webgl', { antialias: true, depth: false, stencil: false });
  if (!gl?.getShaderPrecisionFormat(gl.FRAGMENT_SHADER, gl.HIGH_FLOAT)?.precision) return null;
  const program = link(gl);
  if (!program) return null;
  gl.useProgram(program);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.clearColor(0, 0, 0, 0);
  const strip = new Float32Array((segments + 1) * 4);
  for (let i = 0; i <= segments; i++) strip.set([i / segments, 0, i / segments, 1], i * 4);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, strip, gl.STATIC_DRAW);
  const corner = gl.getAttribLocation(program, 'corner');
  gl.enableVertexAttribArray(corner);
  gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
  const uniform = new Proxy(
    {},
    { get: (cache, name) => (cache[name] ??= gl.getUniformLocation(program, name)) },
  );

  const limit = gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const posters = posterSheet(images, document.documentElement.clientWidth <= 700 ? 288 : 448);
  if (!posters || Math.max(posters.sheet.width, posters.sheet.height * 2) > limit) return null;
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const name of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.CLAMP_TO_EDGE);
  for (const name of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, name, gl.LINEAR);
  const film = { width: 0, height: 0, rows: 0, live: false };
  let textureWidth = 0;
  let textureHeight = 0;

  function allocate(width, height) {
    film.width = width;
    film.height = height;
    film.rows = width ? Math.max(1, Math.round(height / ((width / atlasColumns) * (9 / 16)))) : 0;
    film.live = false;
    textureWidth = Math.max(posters.sheet.width, width);
    textureHeight = posters.sheet.height + height;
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
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, height, gl.RGBA, gl.UNSIGNED_BYTE, posters.sheet);
  }
  allocate(0, 0);

  let model;
  function resize(next) {
    model = next;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(model.width * ratio);
    canvas.height = Math.round(model.height * ratio);
    gl.viewport(0, 0, canvas.width, canvas.height);
    // A pinhole camera whose focal length equals the distance to the front of the drum, so the
    // front panel renders at the same pixel size as its CSS hit target.
    const focal = model.perspective;
    const radius = model.pixelsPerCard / model.step;
    const near = 2;
    const far = radius * 2 + focal * 4;
    const centre = 0.06;
    gl.uniformMatrix4fv(uniform.projection, false, [
      (2 * focal) / model.width,
      0,
      0,
      0,
      0,
      (2 * focal) / model.height,
      0,
      0,
      0,
      -centre,
      (far + near) / (near - far),
      -1,
      0,
      0,
      (2 * far * near) / (near - far),
      0,
    ]);
    gl.uniform1f(uniform.radius, radius);
    gl.uniform1f(uniform.axisZ, radius - focal);
    gl.uniform1f(uniform.span, model.cardWidth / radius);
    gl.uniform1f(uniform.halfHeight, model.cardHeight / 2);
    gl.uniform1f(uniform.floorGap, floorGap);
    const zone = model.width < 680 ? 0.3 : 0.24;
    gl.uniform3f(uniform.lens, zone, model.width < 680 ? 0.16 : 0.12, centre);
    gl.uniform1f(uniform.lensZone, zone);
    gl.uniform2f(uniform.screen, canvas.width, canvas.height);
    gl.uniform2f(uniform.cardPixels, model.cardWidth, model.cardHeight);
  }

  function upload(video) {
    const { videoWidth: w, videoHeight: h } = video;
    if (!w || !h || w > limit || h + posters.sheet.height > limit) return;
    if (w !== film.width || h !== film.height) allocate(w, h);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, video);
    film.live = true;
  }

  function crop(index, cell) {
    const live = film.live && cell >= 0 && cell < atlasColumns * film.rows;
    const tile = live ? cell : index;
    const w = live ? film.width / atlasColumns : posters.cellWidth;
    const h = live ? film.height / film.rows : posters.cellHeight;
    const x = (tile % atlasColumns) * w;
    const y = Math.floor(tile / atlasColumns) * h + (live ? 0 : film.height);
    const relative = w / h / (16 / 9);
    gl.uniform2f(uniform.fit, Math.min(1, relative), Math.min(1, 1 / relative));
    // Keep the first and last source pixels without sampling across neighbouring cells.
    gl.uniform4f(
      uniform.crop,
      (w - 1) / textureWidth,
      (h - 1) / textureHeight,
      (x + 0.5) / textureWidth,
      (y + 0.5) / textureHeight,
    );
  }

  /** @param {{ index: number, cell: number, angle: number, tone: number, focus: boolean }[]} panels */
  function draw(panels) {
    if (!model) return;
    gl.clear(gl.COLOR_BUFFER_BIT);
    for (const panel of panels) {
      crop(panel.index, panel.cell);
      gl.uniform1f(uniform.cardAngle, panel.angle);
      gl.uniform1f(uniform.tone, panel.tone);
      for (const mirror of [1, 0]) {
        gl.uniform1f(uniform.mirror, mirror);
        gl.uniform1f(uniform.focus, mirror ? 0 : Number(panel.focus));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, (segments + 1) * 2);
      }
    }
  }

  return { resize, upload, draw, lost: () => gl.isContextLost() };
}
