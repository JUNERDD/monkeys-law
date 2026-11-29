export const reelVertex = `
attribute vec4 clipPoint;
attribute vec3 sourceColumn;
varying highp vec3 filmColumn;
void main() {
  gl_Position = clipPoint;
  filmColumn = vec3(sourceColumn.x, sourceColumn.y * sourceColumn.z, sourceColumn.z);
}`;

export const reelFragment = `
precision highp float;
uniform sampler2D plate;
uniform vec4 crop;
uniform vec2 fit;
uniform vec2 lens;
uniform float screenWidth;
varying highp vec3 filmColumn;

vec4 sampleCell(vec2 p) {
  return texture2D(plate, crop.zw + crop.xy * clamp(p, 0., 1.));
}

void main() {
  // Divide the interpolated vertical distance by the column's span, so both triangles
  // agree on the source row even where the viewing surface changes magnification.
  vec2 filmUV = vec2(filmColumn.x, filmColumn.y / filmColumn.z);
  vec2 uv = (filmUV - .5) / fit + .5;
  if (min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) {
    gl_FragColor = vec4(0., 0., 0., 1.);
    return;
  }
  float x = gl_FragCoord.x / screenWidth;
  float side = min(x, 1. - x);
  float edge = min(uv.x, 1. - uv.x);
  if (side >= lens.x || lens.y <= 0. || edge <= .018 || uv.y <= .125 || uv.y >= .78) {
    gl_FragColor = sampleCell(uv);
    return;
  }
  // Only the lookup coordinates move. Uniform artwork stays uniform at every view angle.
  float rim = (1. - smoothstep(0., lens.x, side)) * lens.y;
  float guard = smoothstep(.018, .085, edge) * smoothstep(.125, .25, uv.y)
              * (1. - smoothstep(.65, .78, uv.y));
  vec2 envelope = 4. * uv * (1. - uv);
  float amount = rim * guard * envelope.x * envelope.y;
  float dir = x < .5 ? 1. : -1.;
  float y = 2. * uv.y - 1.;
  vec2 bent = uv + vec2(dir * .055, -.065 * y) * amount;
  vec2 spread = vec2(dir, -.15 * y) * .0045 * amount;
  gl_FragColor = vec4(sampleCell(bent + spread).r, sampleCell(bent).g, sampleCell(bent - spread).b, 1.);
}`;
