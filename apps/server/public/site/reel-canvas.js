// Each pair of triangles maps one complete source strip to its projected top and bottom.
function band(context, source, sx, sw, sh, left, right, ratio) {
  const x = Math.round(left.x * ratio) / ratio;
  const end = Math.round(right.x * ratio) / ratio;
  const width = end - x;
  if (width <= 0) return;
  context.save();
  context.transform(width, right.top - left.top, 0, left.height, x, left.top);
  context.drawImage(source, sx, 0, sw, sh, 0, 0, 1, 1);
  context.restore();
  if (Math.abs(right.height - left.height) < 0.12) return;
  context.save();
  context.beginPath();
  context.moveTo(x, left.bottom);
  context.lineTo(end, right.top);
  context.lineTo(end, right.bottom);
  context.closePath();
  context.clip();
  context.transform(
    width,
    right.bottom - left.bottom,
    0,
    right.height,
    x,
    left.bottom - right.height,
  );
  context.drawImage(source, sx, 0, sw, sh, 0, 0, 1, 1);
  context.restore();
}

function project(context, shape, source, ratio, first = 0, last = shape.columns.length - 1) {
  const { columns } = shape;
  const count = columns.length - 1;
  const width = source.naturalWidth || source.width;
  const height = source.naturalHeight || source.height;
  if (!width || !height) return;
  let start = first;
  while (start < last) {
    let end = start + 1;
    // Every destination pixel receives a contiguous source interval, even on an edge-on film.
    while (
      end < last &&
      (columns[end].x - columns[start].x < 1 / ratio ||
        columns[end + 1].height - columns[start].height < 0.25)
    )
      end++;
    if (columns[last].x - columns[end].x < 1 / ratio) end = last;
    band(
      context,
      source,
      (width * start) / count,
      (width * (end - start)) / count,
      height,
      columns[start],
      columns[end],
      ratio,
    );
    start = end;
  }
}

function trace(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].top);
  for (const point of points) ctx.lineTo(point.x, point.top);
  for (let i = points.length - 1; i >= 0; i--) ctx.lineTo(points[i].x, points[i].bottom);
  ctx.closePath();
}

function facet(ctx, shape, source, ratio, start, color) {
  const cols = shape.columns;
  const end = start + 2;
  const a = cols[start],
    b = cols[end],
    c = cols[end + 1],
    d = cols[start + 1];
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(a.x, a.top + a.height * 0.68);
  ctx.lineTo(b.x, b.top + b.height * 0.68);
  ctx.lineTo(c.x, c.top + c.height * 0.23);
  ctx.lineTo(d.x, d.top + d.height * 0.23);
  ctx.closePath();
  ctx.clip();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = 0.55;
  ctx.translate(-shape.box.width * 0.012, -shape.box.height * 0.01);
  project(ctx, shape, source, ratio, start, Math.min(cols.length - 1, end + 2));
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.4;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, a.top + a.height * 0.68);
  ctx.lineTo(d.x, d.top + d.height * 0.23);
  ctx.stroke();
  ctx.restore();
}

export function createReelCanvas(root, shapes, video) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  const frame = document.createElement('canvas');
  const capture = frame.getContext('2d', { alpha: false });
  if (!ctx || !capture) return null;
  canvas.className = 'reel-native-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  root.after(canvas);
  root.classList.add('reel-projected');
  for (const shape of shapes) shape.image = shape.link.querySelector('img');

  let ratio = 1;
  let visible = false;
  let pending = 0;
  let callback = 0;
  let previousFrame = -1;
  let live = null;
  let full = true;
  function paint(shape) {
    if (!shape.box.width) return;
    const source = shape === live ? frame : shape.image;
    if (source === shape.image && !source.naturalWidth) return;
    ctx.save();
    trace(ctx, shape.columns);
    ctx.clip();
    project(ctx, shape, source, ratio);
    const last = shape.columns.length - 1;
    if (shape.columns[last].height - shape.columns[0].height > 3) {
      facet(ctx, shape, source, ratio, Math.round(last * 0.08), '#8de3e8');
      facet(ctx, shape, source, ratio, Math.round(last * 0.84), '#ff9786');
    }
    if (document.activeElement === shape.link && shape.link.matches(':focus-visible')) {
      trace(ctx, shape.columns);
      ctx.strokeStyle = '#ffd186';
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    ctx.restore();
  }
  function draw() {
    pending = 0;
    if (!visible) return;
    if (full) {
      ctx.clearRect(0, 0, canvas.width / ratio, canvas.height / ratio);
      for (const shape of shapes) paint(shape);
    } else if (live) {
      const box = live.box;
      ctx.clearRect(box.left - 1, box.top - 1, box.width + 2, box.height + 2);
      paint(live);
    }
    full = false;
  }
  function redraw(all = true) {
    full ||= all;
    if (visible && !pending) pending = requestAnimationFrame(draw);
  }
  function tick(_now, metadata) {
    callback = 0;
    if (!visible || video.paused || !video.parentElement) return;
    const id = metadata?.mediaTime ?? Math.floor(video.currentTime * 20);
    if (video.readyState >= 2 && previousFrame !== id) {
      previousFrame = id;
      live = shapes.find((shape) => shape.link === video.parentElement);
      if (live?.box.width) {
        if (frame.width !== video.videoWidth || frame.height !== video.videoHeight) {
          frame.width = video.videoWidth;
          frame.height = video.videoHeight;
        }
        // Convert each decoder frame once. The triangles reuse this canvas snapshot.
        capture.drawImage(video, 0, 0);
        redraw(false);
      }
    }
    callback = video.requestVideoFrameCallback?.(tick) ?? requestAnimationFrame(tick);
  }
  function stopVideo() {
    if (video.cancelVideoFrameCallback) video.cancelVideoFrameCallback(callback);
    else cancelAnimationFrame(callback);
    callback = 0;
    previousFrame = -1;
    if (live) redraw();
    live = null;
  }
  video.addEventListener('playing', () => {
    if (!callback) tick();
  });
  for (const event of ['pause', 'emptied']) video.addEventListener(event, stopVideo);
  root.addEventListener('load', () => redraw(), true);
  for (const event of ['focusin', 'focusout']) root.addEventListener(event, () => redraw());
  return {
    redraw,
    resize(model) {
      ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(model.width * ratio);
      canvas.height = Math.round(model.height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      redraw();
    },
    show(value) {
      if (value === visible) return;
      visible = value;
      if (visible) {
        redraw();
        if (!callback && !video.paused) tick();
      } else {
        stopVideo();
        cancelAnimationFrame(pending);
        pending = 0;
      }
    },
  };
}
