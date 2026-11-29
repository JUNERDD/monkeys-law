// The recordings hang on the inside wall of a regular polygonal drum. The browser renders the
// drum with a real CSS perspective camera: every frame keeps its rigid 16:9 rectangle, and only
// the camera position decides how the wall curves around the viewer.

const tau = 2 * Math.PI;
export const reelAspect = 9 / 16;
const gapRatio = 0.018;
// Distance from the camera to the wall in front of it, as a fraction of the drum's apothem.
// Values below 1 place the camera between the drum's axis and the front wall; higher values
// step back towards the axis when a very wide, short viewport would otherwise wrap too far.
const viewerSteps = [0.8, 0.95, 1.15, 1.45, 1.9, 2.6];
const maxReachSteps = 2.15;

export const wrap = (value, length) => ((value % length) + length) % length;

export function wrapAngle(angle) {
  return angle - tau * Math.round(angle / tau);
}

function preferredReach(width) {
  // How many card pitches from the centre the viewport edge reaches.
  if (width < 680) return 0.8;
  if (width < 1000) return 1.22;
  return 1.46;
}

function drum(count, viewerRatio) {
  const step = tau / count;
  const pitch = 1 + gapRatio;
  const apothem = pitch / (2 * Math.tan(step / 2));
  const viewer = viewerRatio * apothem;
  const behind = apothem - viewer;
  // Unit space: the card is one unit wide and the front wall renders at scale 1.
  function locate(angle) {
    const facet = Math.round(angle / step);
    const psi = facet * step;
    const along = ((angle - psi) / step) * pitch;
    const x = apothem * Math.sin(psi) + along * Math.cos(psi);
    const depth = apothem * Math.cos(psi) - along * Math.sin(psi) - behind;
    return { x: (viewer * x) / depth, scale: viewer / depth, depth };
  }
  // The wall turns edge-on to the camera where its depth reaches zero.
  const horizon = Math.acos(Math.max(-1, Math.min(1, behind / apothem)));
  function reachFor(halfWidth) {
    let low = 0;
    let high = Math.min(Math.PI - step, horizon + step);
    for (let i = 0; i < 48; i++) {
      const mid = (low + high) / 2;
      const point = locate(mid);
      if (point.depth > 0 && point.x < halfWidth) low = mid;
      else high = mid;
    }
    return low;
  }
  return { step, pitch, apothem, viewer, horizon, locate, reachFor };
}

export function reelGeometry(width, height, count) {
  const safeWidth = Math.max(1, width);
  const safeHeight = Math.max(1, height);
  const room = safeHeight * 0.92;
  let model;
  for (const ratio of viewerSteps) {
    const ring = drum(count, ratio);
    const wanted = preferredReach(safeWidth) * ring.step;
    let cardWidth = safeWidth / 2 / ring.locate(wanted).x;
    // Every completely visible frame, including the far edge of each neighbour, fits the stage.
    const settled = Math.min(wanted, 1.5 * ring.step);
    const tallest = reelAspect * ring.locate(settled).scale;
    cardWidth = Math.min(cardWidth, room / tallest);
    const reach = ring.reachFor(safeWidth / 2 / cardWidth);
    model = { ring, ratio, cardWidth, reach };
    if (reach <= maxReachSteps * ring.step) break;
  }
  const { ring, cardWidth, reach } = model;
  const cardHeight = cardWidth * reelAspect;
  const cull = Math.min(Math.PI, reach + ring.step * 0.75);

  function angleOf(index, position) {
    return wrapAngle((index - position) * ring.step);
  }

  return {
    width: safeWidth,
    height: safeHeight,
    count,
    step: ring.step,
    viewerRatio: model.ratio,
    cardWidth,
    cardHeight,
    gap: cardWidth * gapRatio,
    apothem: ring.apothem * cardWidth,
    perspective: ring.viewer * cardWidth,
    reach,
    cull,
    // Screen pixels that move one recording past the centre while dragging.
    pixelsPerCard: cardWidth * ring.pitch,
    angleOf,
    visible: (angle) => Math.abs(angle) < cull,
    // Screen-space position and magnification of a point on the wall, in CSS pixels.
    project(angle) {
      const point = ring.locate(angle);
      return { x: point.x * cardWidth, scale: point.scale, depth: point.depth * cardWidth };
    },
    // The wall angle under a screen point measured from the drum's centre, or null when the
    // point misses the wall. Browsers disagree on hit testing a camera inside a 3D drum, so the
    // stage resolves clicks from the same projection that places the frames.
    pick(x, y) {
      const limit = Math.min(cull, ring.horizon - 1e-3);
      let low = -limit;
      let high = limit;
      for (let i = 0; i < 40; i++) {
        const mid = (low + high) / 2;
        if (ring.locate(mid).x * cardWidth < x) low = mid;
        else high = mid;
      }
      const angle = (low + high) / 2;
      const point = ring.locate(angle);
      if (Math.abs(point.x * cardWidth - x) > 1) return null;
      return Math.abs(y) <= (cardHeight * point.scale) / 2 ? angle : null;
    },
  };
}
