const svgNamespace = 'http://www.w3.org/2000/svg';

export function createReelShape(link) {
  const projection = {};
  const outline = [];
  let path = '';
  let focusRing;
  let previousModel;
  let previousIndex;
  let previousPosition;

  function focus() {
    if (!link.matches(':focus-visible') || focusRing) return;
    const svg = document.createElementNS(svgNamespace, 'svg');
    svg.setAttribute('class', 'reel-focus-ring');
    svg.setAttribute('aria-hidden', 'true');
    focusRing = document.createElementNS(svgNamespace, 'path');
    focusRing.setAttribute('d', path);
    svg.append(focusRing);
    link.append(svg);
  }
  function blur() {
    focusRing?.parentNode.remove();
    focusRing = null;
  }
  link.addEventListener('focus', focus);
  link.addEventListener('blur', blur);

  function place(model, index, position) {
    if (model === previousModel && index === previousIndex && position === previousPosition) return;
    previousModel = model;
    previousIndex = index;
    previousPosition = position;
    model.project(index, position, projection);
    link.classList.toggle('reel-culled', !projection.visible);
    if (!projection.visible) return;

    const { left, top, width, height, columns } = projection;
    for (let i = 0; i < columns.length; i++) {
      const column = columns[i];
      const x = (column.top.x - left).toFixed(2) + ' ';
      outline[i] = x + (column.top.y - top).toFixed(2);
      outline[2 * columns.length - i - 1] = x + (column.bottom.y - top).toFixed(2);
    }
    path = 'M' + outline.join('L') + 'Z';
    link.style.width = width + 'px';
    link.style.height = height + 'px';
    link.style.transform = 'translate(' + left + 'px,' + top + 'px)';
    link.style.clipPath = 'path("' + path + '")';
    link.style.zIndex = Math.round(1e8 / (1 + projection.depth / model.cardWidth));
    focusRing?.setAttribute('d', path);
    if (!focusRing && document.activeElement === link) focus();
  }
  function reset() {
    blur();
    link.removeEventListener('focus', focus);
    link.removeEventListener('blur', blur);
    link.classList.remove('reel-culled');
    for (const name of ['width', 'height', 'transform', 'clip-path', 'z-index'])
      link.style.removeProperty(name);
  }
  return { projection, place, reset };
}
