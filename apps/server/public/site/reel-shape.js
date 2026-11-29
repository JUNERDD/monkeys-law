// Browser hit testing and the 2D projection follow the same source columns as the GPU.
export function createReelShape(link) {
  const box = {};
  const columns = [];
  const outline = [];
  let previous;
  let position;
  let displayed;

  function place(model, nominal, nativeWidth = 0, nativeHeight = 0) {
    if (model === previous && nominal === position) return;
    previous = model;
    position = nominal;
    model.footprint(nominal, box);
    if (!box.width) {
      if (displayed !== false) link.style.transform = 'scale(0)';
      displayed = false;
      return;
    }
    displayed = true;
    const { left, top, width, height } = box;
    if (nativeWidth) {
      link.style.transform = `translateX(${left - nominal}px) scale(${width / nativeWidth}, ${height / nativeHeight})`;
    } else {
      link.style.width = width + 'px';
      link.style.height = height + 'px';
      link.style.transform = `translate(${left}px, ${top}px)`;
    }
    const last = model.segments;
    for (let i = 0; i <= last; i++) {
      const point = (columns[i] ??= {});
      model.column(box, i / last, point);
    }
    if (Math.abs(columns[0].height - columns[last].height) < 0.15) {
      link.style.clipPath = '';
      return;
    }
    for (let i = 0; i <= last; i++) {
      const point = columns[i];
      const x = (((point.x - left) * 100) / width).toFixed(3) + '% ';
      outline[i] = x + (((point.top - top) * 100) / height).toFixed(3) + '%';
      outline[2 * last + 1 - i] = x + (((point.bottom - top) * 100) / height).toFixed(3) + '%';
    }
    link.style.clipPath = 'polygon(' + outline.join(',') + ')';
  }
  function reset() {
    for (const key of ['width', 'height', 'transform', 'clip-path']) link.style.removeProperty(key);
  }
  return { link, box, columns, place, reset };
}
