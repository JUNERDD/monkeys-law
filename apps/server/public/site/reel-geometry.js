const cardWidth = 320;
const cardHeight = 180;
const gap = 3;
const tau = 2 * Math.PI;

export function reelGeometry(width, height, count) {
  const slots = Math.max(1, Math.min(count, width < 680 ? 1 : width < 1000 ? 2 : 3));
  const mainSlot = Math.floor((slots - 1) / 2);
  const step = tau / Math.max(1, count);
  // The panels are tangents to a regular polygon. Their dimensions never vary with depth.
  const radius = (cardWidth + gap) / (2 * Math.tan(Math.PI / Math.max(3, count)));
  const outerRadius = Math.hypot(radius, cardWidth / 2);
  const narrow = width < 680;
  const aspect = width / Math.max(height, 1);
  const yaw = narrow ? (aspect > 1.4 ? -0.14 : -0.075) : width < 1000 ? -0.22 : -0.34;
  const sinYaw = Math.sin(yaw);
  const cosYaw = Math.cos(yaw);
  const distance = narrow ? (aspect > 1.4 ? 0.25 : 0.105) : width < 1000 ? 0.36 : 0.56;
  const cameraZ = Math.max(
    radius * (1 + distance + Math.min(3, Math.max(0, aspect - 2.7)) * 0.4),
    (outerRadius + cardWidth * 0.06) / cosYaw,
  );
  const nearestDepth = cameraZ * cosYaw - outerRadius;
  const near = nearestDepth * 0.5;
  const far = cameraZ * cosYaw + outerRadius + cardWidth;
  // Fit the full angular silhouette, including the corners as they swing past the tangent.
  const halfAngle = Math.asin(outerRadius / cameraZ);
  const leftSlope = Math.tan(-halfAngle - yaw);
  const rightSlope = Math.tan(halfAngle - yaw);
  const focal = Math.min(
    Math.max(1, width - 10) / (rightSlope - leftSlope),
    (Math.max(1, height - 12) * nearestDepth) / cardHeight,
  );
  const origin = (width - focal * (leftSlope + rightSlope)) / 2;
  const clipOffset = (2 * origin) / width - 1;
  const clipScaleX = (2 * focal) / width;
  const clipScaleY = (2 * focal) / height;
  const depthScale = (far + near) / (far - near);
  const depthOffset = (-2 * far * near) / (far - near);

  function project(index, position, out = {}) {
    const phase = count > 1 ? ((index - position - mainSlot) % count) * step : 0;
    const angle = phase - yaw * 0.48;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const centerX = radius * sin;
    const centerZ = radius * cos;
    out.angle = angle;
    out.depth = sinYaw * centerX + cosYaw * (cameraZ - centerZ);
    const normalDotEye = cameraZ * cos - radius;
    out.facing = normalDotEye / Math.hypot(centerX, cameraZ - centerZ);
    out.frontFacing = normalDotEye > 0;
    const corners = (out.corners ??= [{}, {}, {}, {}]);
    let left = Infinity;
    let right = -Infinity;
    let top = Infinity;
    let bottom = -Infinity;
    for (let i = 0; i < 4; i++) {
      const p = corners[i];
      const u = i === 1 || i === 2 ? 1 : 0;
      const v = i >= 2 ? 1 : 0;
      const localX = (u - 0.5) * cardWidth;
      p.u = u;
      p.v = v;
      p.worldX = centerX + localX * cos;
      p.worldY = (0.5 - v) * cardHeight;
      p.worldZ = centerZ - localX * sin;
      const forward = cameraZ - p.worldZ;
      const eyeX = cosYaw * p.worldX - sinYaw * forward;
      p.w = sinYaw * p.worldX + cosYaw * forward;
      p.clipX = clipOffset * p.w + clipScaleX * eyeX;
      p.clipY = clipScaleY * p.worldY;
      p.clipZ = depthScale * p.w + depthOffset;
      p.x = (1 + p.clipX / p.w) * width * 0.5;
      p.y = (1 - p.clipY / p.w) * height * 0.5;
      left = Math.min(left, p.x);
      right = Math.max(right, p.x);
      top = Math.min(top, p.y);
      bottom = Math.max(bottom, p.y);
    }
    out.left = left;
    out.top = top;
    out.width = right - left;
    out.height = bottom - top;
    out.visible = out.frontFacing && right > 0 && left < width && bottom > 0 && top < height;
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
    focal,
    cameraZ,
    yaw,
    project,
  };
}
