export const reelSegments = 32;
const shoulder = 0.35;
const rim = 1 - shoulder;

// The shallow cubic shoulder opens into the steeper right edge. Integrating its
// magnification for X keeps the film's local pixel aspect correct along the optical axis.
function projectedX(model, world) {
  const t = world / model.width;
  return (
    world *
    model.scale *
    (1 + model.gain * ((shoulder / 4) * t ** 3 + model.rimArea * t ** model.power))
  );
}
function magnification(model, world) {
  const t = world / model.width;
  return model.scale * (1 + model.gain * (shoulder * t ** 3 + rim * t ** model.power));
}

export function reelFootprint(model, nominalLeft, out = {}) {
  const start = Math.min(model.width, Math.max(0, nominalLeft));
  let end = Math.max(start, Math.min(model.width, nominalLeft + model.plate));
  const left = projectedX(model, start);
  let width = projectedX(model, end) - left;
  if (width < 2) {
    width = 0;
    end = start;
  }
  out.start = start;
  out.span = end - start;
  out.left = left;
  out.width = width;
  out.height = width ? model.flat * magnification(model, end) : 0;
  out.top = (model.height - out.height) / 2;
  return out;
}

export function reelColumn(model, box, u, out = {}) {
  const world = box.start + box.span * u;
  // As an edge film turns away, the complete source fits into its remaining horizontal span.
  // Its upper and lower edges still follow the same screen-space curve as every other film.
  const height = box.span ? model.flat * magnification(model, world) : 0;
  out.x = projectedX(model, world);
  out.top = (model.height - height) / 2;
  out.bottom = (model.height + height) / 2;
  out.height = height;
  return out;
}

export function reelGeometry(width, height, count) {
  const slots = Math.max(1, Math.min(count, width < 680 ? 1 : width < 1000 ? 2 : 3));
  const pitch = width / slots;
  const gutter = Math.max(10, Math.min(20, width * 0.011));
  const gain = width < 680 ? 0.57 : 1;
  const power = width < 680 ? 10 : 12;
  const rimArea = rim / (power + 1);
  const scale = 1 / (1 + gain * (shoulder / 4 + rimArea));
  const maximum = scale * (1 + gain);
  const plate = Math.max(1, Math.min(pitch - gutter, ((height - 12) * 16) / (9 * maximum)));
  const model = {
    width,
    height,
    slots,
    pitch,
    plate,
    gain,
    power,
    rimArea,
    scale,
    flat: (plate * 9) / 16,
    restOffset: (pitch - plate) / 2,
    end: width,
    segments: reelSegments,
    footprint: (left, out) => reelFootprint(model, left, out),
    column: (box, u, out) => reelColumn(model, box, u, out),
  };
  return model;
}
