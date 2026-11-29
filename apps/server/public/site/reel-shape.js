// Preserve each corner's camera-space w so CSS interpolation matches the textured 3D plane.
export function createReelShape(link) {
  const projection = {};
  const matrix = new Float64Array(16);
  matrix[10] = matrix[15] = 1;
  let previousModel;
  let previousIndex;
  let previousPosition;

  function place(model, index, position) {
    if (model === previousModel && index === previousIndex && position === previousPosition) return;
    if (model !== previousModel) {
      link.style.width = model.cardWidth + 'px';
      link.style.height = model.cardHeight + 'px';
    }
    previousModel = model;
    previousIndex = index;
    previousPosition = position;
    model.project(index, position, projection);
    link.classList.toggle('reel-culled', !projection.visible);
    if (!projection.visible) return;

    const [a, b, , d] = projection.corners;
    const horizontal = b.w / a.w;
    const vertical = d.w / a.w;
    matrix[0] = (b.x * horizontal - a.x) / model.cardWidth;
    matrix[1] = (b.y * horizontal - a.y) / model.cardWidth;
    matrix[3] = (horizontal - 1) / model.cardWidth;
    matrix[4] = (d.x * vertical - a.x) / model.cardHeight;
    matrix[5] = (d.y * vertical - a.y) / model.cardHeight;
    matrix[7] = (vertical - 1) / model.cardHeight;
    matrix[12] = a.x;
    matrix[13] = a.y;
    link.style.transform = 'matrix3d(' + matrix.join(',') + ')';
    link.style.zIndex = Math.round(1e8 / (1 + projection.depth / model.cardWidth));
  }

  function reset() {
    previousModel = undefined;
    link.classList.remove('reel-culled');
    for (const name of ['width', 'height', 'transform', 'z-index']) link.style.removeProperty(name);
  }
  return { projection, place, reset };
}
