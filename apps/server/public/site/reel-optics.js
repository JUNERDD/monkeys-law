export const reelVertex = `
attribute vec3 point;
uniform vec2 viewport;
varying highp vec3 filmColumn;
varying highp float screenX;
void main() {
  float y = point.y - viewport.y * .5;
  filmColumn = vec3(point.z, y, abs(y));
  screenX = point.x / viewport.x;
  gl_Position = vec4(point.xy / viewport * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
}`;

export const reelFragment = `
precision highp float;
uniform sampler2D plate;
uniform vec4 crop;
uniform vec2 fit;
uniform float paneWidth;
uniform vec2 lens;
uniform float focused;
varying highp vec3 filmColumn;
varying highp float screenX;

vec4 sampleCell(vec2 p) {
  return texture2D(plate, crop.zw + crop.xy * clamp(p, 0., 1.));
}

void main() {
  // Both triangles in a column share the same vertical mapping through the curved surface.
  vec2 frameUV = vec2(filmColumn.x, .5 + .5 * filmColumn.y / max(.0001, filmColumn.z));
  vec2 border = min(frameUV, 1. - frameUV) * vec2(paneWidth, 2. * filmColumn.z);
  float edge = min(border.x, border.y);
  if (focused > .5 && edge < 4.) {
    gl_FragColor = edge < 2. ? vec4(.04, .05, .06, 1.) : vec4(1.);
    return;
  }

  vec2 uv = (frameUV - .5) / fit + .5;
  if (min(uv.x, uv.y) < 0. || max(uv.x, uv.y) > 1.) {
    gl_FragColor = vec4(.047, .051, .063, 1.);
    return;
  }
  float side = min(screenX, 1. - screenX);
  vec2 margin = min(uv, 1. - uv);
  // Keep the game’s top status strip and lower party, map and boss panels optically flat.
  if (side >= lens.x || lens.y <= 0. || margin.x <= .018 || uv.y <= .125 || uv.y >= .78) {
    gl_FragColor = sampleCell(uv);
    return;
  }

  // The optical surface is stationary in screen space. The film moves underneath it.
  float rim = 1. - smoothstep(.025, lens.x, side);
  float towardsCenter = screenX < .5 ? 1. : -1.;
  float y = uv.y * 2. - 1.;
  float facetAxis = side / lens.x - (.43 + .108 * y);
  float facet = 1. - smoothstep(.006, .126, abs(facetAxis));
  // Pin all four sides of the original rectangle. All sampled channels meet there.
  vec2 envelope = 4. * uv * (1. - uv);
  float borderFade = smoothstep(.125, .25, uv.y) * (1. - smoothstep(.65, .78, uv.y))
                   * smoothstep(.018, .085, margin.x);
  float window = envelope.x * envelope.y * borderFade * lens.y;
  vec2 bent = uv + window * vec2(
    towardsCenter * ((.147 - .037 * y * y) * rim + .044 * facet),
    -y * (.177 * rim + .025 * facet)
  );
  vec2 dispersion = vec2(towardsCenter, -.17 * y) * window * (.0135 * rim + .006 * facet);
  vec3 color = vec3(
    sampleCell(bent + dispersion).r,
    sampleCell(bent - .67 * dispersion).g,
    sampleCell(bent - dispersion).b
  );
  float seam = 1. - smoothstep(.003, .014, abs(facetAxis + .065));
  color += vec3(.085, .13, .15) * seam * window;
  gl_FragColor = vec4(color, 1.);
}`;
