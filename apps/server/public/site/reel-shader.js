// Every recording is a curved panel cut from one cylinder. The camera sits inside the cylinder,
// so the GPU's perspective projection alone produces the wrap-around wall. Near the left and right
// edges of the viewport the image then passes through a thick glass rim: the vertex shader bulges
// the silhouette and the fragment shader refracts and splits the picture.
export const reelVertex = `
attribute vec2 corner;
uniform float cardAngle;
uniform float span;
uniform float radius;
uniform float axisZ;
uniform float halfHeight;
uniform float mirror;
uniform float floorGap;
uniform mat4 projection;
uniform vec3 lens;
varying vec2 uv;
void main() {
  float theta = cardAngle + (corner.x - 0.5) * span;
  float y = halfHeight * (1.0 - 2.0 * corner.y);
  if (mirror > 0.5) y = -2.0 * halfHeight - floorGap - y;
  vec4 clip = projection * vec4(radius * sin(theta), y, axisZ - radius * cos(theta), 1.0);
  float side = 0.5 - 0.5 * abs(clip.x / clip.w);
  float rim = 1.0 - smoothstep(0.0, lens.x, side);
  float ndcY = clip.y / clip.w;
  clip.y = (lens.z + (ndcY - lens.z) * (1.0 + lens.y * rim * rim)) * clip.w;
  gl_Position = clip;
  uv = corner;
}`;

export const reelFragment = `
precision highp float;
uniform sampler2D plate;
uniform vec4 crop;
uniform vec2 fit;
uniform vec2 screen;
uniform vec2 cardPixels;
uniform float lensZone;
uniform float tone;
uniform float focus;
uniform float mirror;
varying vec2 uv;

vec3 sampleCell(vec2 p) {
  return texture2D(plate, crop.zw + crop.xy * clamp(p, 0.0, 1.0)).rgb;
}

void main() {
  vec2 q = abs(uv - 0.5) * cardPixels - (cardPixels * 0.5 - 4.0);
  float corner = length(max(q, 0.0)) - 4.0;
  float alpha = 1.0 - smoothstep(-0.75, 0.75, corner);
  vec2 p = (uv - 0.5) / fit + 0.5;
  float x = gl_FragCoord.x / screen.x;
  float side = min(x, 1.0 - x);
  float rim = 1.0 - smoothstep(0.0, lensZone, side);
  float amount = rim * rim;
  float dir = x < 0.5 ? 1.0 : -1.0;
  float y = 2.0 * p.y - 1.0;
  vec2 envelope = 4.0 * p * (1.0 - p);
  amount *= envelope.x * envelope.y;
  vec2 bent = p + vec2(dir * 0.07, -0.08 * y) * amount;
  vec2 spread = vec2(dir, -0.25 * y) * 0.007 * amount;
  vec3 color = vec3(
    sampleCell(bent + spread).r,
    sampleCell(bent).g,
    sampleCell(bent - spread).b
  );
  if (min(p.x, p.y) < 0.0 || max(p.x, p.y) > 1.0) color = vec3(0.0);
  color *= 1.0 - tone;
  // A faint sheen where the glass rim catches the light.
  color += vec3(1.0, 0.92, 0.8) * 0.07 * amount * (1.0 - abs(y));
  vec2 edge = min(uv, 1.0 - uv) * cardPixels;
  float ring = focus * (1.0 - smoothstep(2.5, 4.0, min(edge.x, edge.y)));
  color = mix(color, vec3(0.95, 0.72, 0.4), ring);
  if (mirror > 0.5) alpha *= 0.2 * smoothstep(0.45, 1.0, uv.y);
  gl_FragColor = vec4(color * alpha, alpha);
}`;
