export const reelSegments = 32;

const cardWidth = 320;
const cardHeight = 180;
const pitch = cardWidth + 3;
const tau = 2 * Math.PI;

// The stationary viewing surface unwraps camera rays into a panorama. A slight blend where
// its facets meet keeps a moving image continuous as it crosses the optical axis of a facet.
function panoramicLens(slots, step, radius, cameraZ, field, limit) {
  const facets = Array.from({ length: slots }, (_, index) => {
    const angle = (index - (slots - 1) / 2) * step;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const edge = (radius * sin + pitch * 0.5 * cos) / (cameraZ - radius * cos + pitch * 0.5 * sin);
    function unwrap(ray) {
      const along = (cameraZ * ray - radius * (cos * ray + sin)) / (cos - ray * sin);
      return 0.5 + (index - (slots - 1) / 2 + along / pitch) / field;
    }
    return { edge, unwrap };
  });
  const blend = limit * 0.06;
  return {
    limit,
    coordinate(ray) {
      for (let i = 0; i < slots - 1; i++) {
        const facet = facets[i];
        const distance = ray - facet.edge;
        if (distance <= -blend) return facet.unwrap(ray);
        if (distance < blend) {
          const t = (distance + blend) / (2 * blend);
          const mix = t * t * (3 - 2 * t);
          const first = facet.unwrap(ray);
          return first + (facets[i + 1].unwrap(ray) - first) * mix;
        }
      }
      return facets[slots - 1].unwrap(ray);
    },
  };
}

export function reelGeometry(width, height, count) {
  const preferredSlots = width < 680 ? 1 : width < 1000 ? 2 : 3;
  const gain = width < 680 ? 0.57 : 1;
  const power = width < 680 ? 10 : 12;
  const shoulder = 0.35;
  const rim = 1 - shoulder;
  const rimArea = rim / (power + 1);
  const scale = 1 / (1 + gain * (shoulder / 4 + rimArea));
  const pictureAspect = (cardHeight / pitch) * scale;
  // Short displays reveal adjoining films at the edges rather than shrinking the strip into the center.
  const capacity = Math.max(1, Math.min(5, Math.floor(count / 3)));
  const required = (width * pictureAspect * (1 + gain)) / Math.max(1, height - 12);
  const field = Math.min(capacity, Math.max(preferredSlots, required));
  const slots = Math.floor(field);
  const step = tau / Math.max(3, count);
  const radius = pitch / (2 * Math.tan(step / 2));
  const outerRadius = Math.hypot(radius, pitch / 2);
  const shoulderAngle = ((slots - 1) * step) / 2;
  const halfPlate = ((field - slots + 1) * pitch) / 2;
  const edgeX = radius * Math.sin(shoulderAngle) + halfPlate * Math.cos(shoulderAngle);
  const edgeZ = radius * Math.cos(shoulderAngle) - halfPlate * Math.sin(shoulderAngle);
  let cameraZ = outerRadius / Math.cos((slots * step) / 2);
  if (field > slots) {
    // Aim the outer corner of the next rigid panel into the extended panoramic field.
    const angle = ((slots + 2) * step) / 2;
    const tipX = outerRadius * Math.sin(angle);
    const tipZ = outerRadius * Math.cos(angle);
    cameraZ = (tipX * edgeZ - edgeX * tipZ) / (tipX - edgeX);
  }
  const lens = panoramicLens(slots, step, radius, cameraZ, field, edgeX / (cameraZ - edgeZ));
  const near = (cameraZ - outerRadius) / 2;
  const far = cameraZ + outerRadius + cardWidth;
  const zScale = (far + near) / (far - near);
  const zOffset = (-2 * near * far) / (far - near);
  const heightPerWidth = pictureAspect / field;
  const span = Math.max(1, Math.min(width, (height - 12) / (heightPerWidth * (1 + gain))));
  const inset = (width - span) / 2;
  const baseHeight = span * heightPerWidth;
  const poses = Array.from({ length: count }, () => ({}));
  let lastPosition;
  let rayScale;
  let rayOffset;

  function poseRing(position) {
    if (position === lastPosition) return;
    lastPosition = position;
    let from = Infinity;
    let to = -Infinity;
    for (let i = 0; i < count; i++) {
      const p = poses[i];
      const offset = i - position - (slots - 1) / 2;
      p.angle = count > 1 ? (offset - count * Math.round(offset / count)) * step : 0;
      p.sin = Math.sin(p.angle);
      p.cos = Math.cos(p.angle);
      p.x = radius * p.sin;
      p.z = radius * p.cos;
      p.depth = cameraZ - p.z;
      const normalDotEye = cameraZ * p.cos - radius;
      p.front = normalDotEye > 0;
      p.facing = normalDotEye / Math.hypot(p.x, p.depth);
      if (!p.front) continue;
      const dx = (pitch / 2) * p.cos;
      const dz = (pitch / 2) * p.sin;
      from = Math.min(from, (p.x - dx) / (p.depth - dz));
      to = Math.max(to, (p.x + dx) / (p.depth + dz));
    }
    // Fit the silhouette once for the entire ring, including the slivers at both tangencies.
    // Every film uses the same aperture and retains its uncut texture and rigid world corners.
    rayScale = (2 * lens.limit) / (to - from);
    rayOffset = -(from + to) * 0.5 * rayScale;
  }

  function column(pose, u, { top, bottom }) {
    const local = (u - 0.5) * cardWidth;
    const worldX = pose.x + local * pose.cos;
    const worldZ = pose.z - local * pose.sin;
    const w = cameraZ - worldZ;
    const t = pose.front ? lens.coordinate((worldX / w) * rayScale + rayOffset) : 0.5;
    const cubic = t * t * t;
    const edge = t ** power;
    // Integrating the same magnification in X preserves the local picture aspect on the curved screen.
    const x = inset + span * scale * t * (1 + gain * ((shoulder / 4) * cubic + rimArea * edge));
    const h = baseHeight * (1 + gain * (shoulder * cubic + rim * edge));
    top.u = bottom.u = u;
    top.worldX = bottom.worldX = worldX;
    top.worldZ = bottom.worldZ = worldZ;
    top.x = bottom.x = x;
    top.y = (height - h) / 2;
    bottom.y = (height + h) / 2;
    top.w = bottom.w = w;
    top.clipX = bottom.clipX = ((2 * x) / width - 1) * w;
    top.clipY = (h / height) * w;
    bottom.clipY = -top.clipY;
    top.clipZ = bottom.clipZ = zScale * w + zOffset;
  }

  function project(index, position, out = {}) {
    poseRing(position);
    const pose = poses[index];
    out.angle = pose.angle;
    out.depth = pose.depth;
    out.facing = pose.facing;
    out.frontFacing = out.visible = pose.front;
    if (!out.columns) {
      out.columns = Array.from({ length: reelSegments + 1 }, () => ({
        top: { v: 0, worldY: cardHeight / 2 },
        bottom: { v: 1, worldY: -cardHeight / 2 },
      }));
      const first = out.columns[0];
      const last = out.columns[reelSegments];
      out.corners = [first.top, last.top, last.bottom, first.bottom];
    }
    const stride = pose.front ? 1 : reelSegments;
    for (let i = 0; i <= reelSegments; i += stride) {
      column(pose, i / reelSegments, out.columns[i]);
    }
    const [a, b, c] = out.corners;
    out.left = a.x;
    out.top = b.y;
    out.width = b.x - a.x;
    out.height = c.y - b.y;
    return out;
  }
  return {
    width,
    height,
    count,
    slots,
    pitch: width / slots,
    cardWidth,
    cardHeight,
    radius,
    cameraZ,
    project,
  };
}
