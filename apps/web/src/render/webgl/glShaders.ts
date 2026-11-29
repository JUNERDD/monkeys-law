export const MAX_SHOCKWAVES = 4;

/**
 * Zero-VBO fullscreen triangle vertex shader using `gl_VertexID` (0, 1, 2).
 * Outputs normalized UV `[0, 1]^2` with `(0, 0)` at bottom-left and `(1, 1)` at top-right.
 */
export const FULLSCREEN_VERT_SRC = `#version 300 es
precision highp float;

out vec2 vUv;

void main() {
  vec2 pos = vec2(
    gl_VertexID == 1 ? 3.0 : -1.0,
    gl_VertexID == 2 ? 3.0 : -1.0
  );
  vUv = pos * 0.5 + 0.5;
  gl_Position = vec4(pos, 0.0, 1.0);
}
`;

/**
 * Fast single-pass blit fragment shader used when runtime `FpsGovernor` steps down
 * below `'high'` tier (skips Emissive FBO, Dual-Kawase bloom, and shockwave refraction).
 */
export const PASSTHROUGH_BLIT_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uScene;

in vec2 vUv;
out vec4 fragColor;

void main() {
  fragColor = vec4(texture(uScene, vUv).rgb, 1.0);
}
`;

/**
 * GPU instanced emissive quad vertex shader (`drawArraysInstanced`, `TRIANGLE_STRIP`, 4 verts).
 * Renders both 2D additive point lights (`kind = 0`) and emissive sparks/shock-sparks (`kind = 1, 2`)
 * in one zero-GC instanced draw call into the half-resolution Emissive FBO.
 */
export const INSTANCED_EMISSIVE_VERT_SRC = `#version 300 es
precision highp float;

layout(location = 0) in vec4 aPosSize; // xy = UV center [0,1], zw = half-extents in CSS px
layout(location = 1) in vec4 aColor;   // rgb = linear/sRGB tint, a = emissive intensity
layout(location = 2) in vec2 aMeta;    // x = rotation radians, y = shape kind (0=light, 1=spark, 2=split spark)

uniform vec2 uViewportInv; // vec2(1.0 / cssWidth, 1.0 / cssHeight)

out vec2 vLocal;
out vec4 vColor;
out float vKind;

void main() {
  float cx = (gl_VertexID & 1) == 0 ? -1.0 : 1.0;
  float cy = (gl_VertexID & 2) == 0 ? -1.0 : 1.0;
  vec2 corner = vec2(cx, cy);

  vec2 localPx = corner * aPosSize.zw;
  float c = cos(aMeta.x);
  float s = sin(aMeta.x);
  vec2 rotPx = vec2(
    localPx.x * c - localPx.y * s,
    localPx.x * s + localPx.y * c
  );

  vec2 ndcCenter = aPosSize.xy * 2.0 - 1.0;
  vec2 ndcOffset = rotPx * uViewportInv * 2.0;

  vLocal = corner;
  vColor = aColor;
  vKind = aMeta.y;
  gl_Position = vec4(ndcCenter + ndcOffset, 0.0, 1.0);
}
`;

/**
 * Procedural emissive fragment shader for instanced lights & sparks.
 * Draws purely into the dedicated Emissive FBO so cel-shaded white eyes, speech bubbles,
 * and UI overlays never bleed threshold bloom.
 */
export const INSTANCED_EMISSIVE_FRAG_SRC = `#version 300 es
precision highp float;

in vec2 vLocal;
in vec4 vColor;
in float vKind;

out vec4 fragColor;

void main() {
  if (vKind < 0.5) {
    // Spill on nearby surfaces. The visible emitter and its hot edge live in the cel scene.
    float distanceSq = dot(vLocal, vLocal);
    if (distanceSq >= 1.0) discard;
    float edge = 1.0 - distanceSq;
    float spill = edge * edge * edge / (1.0 + 3.5 * distanceSq);
    fragColor = vec4(vColor.rgb * (spill * vColor.a * 0.54), 1.0);
    return;
  }

  // A widening molten head sheds a curved tail in the local velocity direction.
  float u = vLocal.x * 0.5 + 0.5;
  float axis = 0.23 * (1.0 - u) * (1.0 - u) - 0.07;
  float width = mix(0.065, 0.38, u);
  float body = 1.0 - smoothstep(width * 0.13, width, abs(vLocal.y - axis));
  float tips = smoothstep(0.015, 0.46, u) * (1.0 - smoothstep(0.68, 0.98, u));
  float heat = body * tips;
  if (vKind > 1.5) {
    float tornEdge = axis - (0.68 - u) * (0.68 - u) * 1.9;
    float split = 1.0 - smoothstep(0.025, 0.16, abs(vLocal.y - tornEdge));
    heat = max(heat, split * smoothstep(0.05, 0.44, u) * (1.0 - smoothstep(0.51, 0.72, u)) * 0.76);
  }
  if (heat <= 0.002) discard;
  vec3 hotTint = mix(vColor.rgb, vec3(1.0, 0.93, 0.78), heat * u * 0.7);
  fragColor = vec4(hotTint * heat * vColor.a, 1.0);
}
`;

/**
 * Dual-Kawase 5-tap downsample blur pass (half-res Emissive FBO -> quarter-res FBO).
 */
export const KAWASE_DOWN_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform vec2 uHalfPixel;
uniform float uOffset;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 d = uHalfPixel * uOffset;
  vec3 sum = texture(uTex, vUv).rgb * 4.0;
  sum += texture(uTex, vUv - d).rgb;
  sum += texture(uTex, vUv + d).rgb;
  sum += texture(uTex, vUv + vec2(d.x, -d.y)).rgb;
  sum += texture(uTex, vUv - vec2(d.x, -d.y)).rgb;
  fragColor = vec4(sum * 0.125, 1.0);
}
`;

/**
 * Dual-Kawase 8-tap tent upsample blur pass (quarter-res FBO -> half-res Bloom FBO).
 */
export const KAWASE_UP_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uTex;
uniform vec2 uHalfPixel;
uniform float uOffset;

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 d = uHalfPixel * uOffset;
  vec3 sum = vec3(0.0);
  sum += texture(uTex, vUv + vec2(-d.x * 2.0, 0.0)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x, d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(0.0, d.y * 2.0)).rgb;
  sum += texture(uTex, vUv + vec2(d.x, d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(d.x * 2.0, 0.0)).rgb;
  sum += texture(uTex, vUv + vec2(d.x, -d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(0.0, -d.y * 2.0)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x, -d.y)).rgb * 2.0;
  fragColor = vec4(sum * (1.0 / 12.0), 1.0);
}
`;

/**
 * Final Hybrid WebGL2 composite shader:
 * - Samples the razor-sharp 2D vector-cel scene texture (`uScene`)
 * - Applies up to 4 localized, directional impact fronts in screen space
 * - Applies decaying radial KO / heavy-hit chromatic aberration punch
 * - Additively composites the Dual-Kawase Emissive Bloom (`uBloom`) with soft highlight rolloff
 * - Applies subtle dynamic lighting tint and optional edge vignette (`profile.enableBackdropVignette`)
 */
export const COMPOSITE_FRAG_SRC = `#version 300 es
precision highp float;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uAspect;
uniform float uBloomIntensity;
uniform float uChromaStrength;
uniform vec4 uLightTint;
uniform vec4 uVignette;
uniform int uShockwaveCount;
uniform vec4 uShockwaves[${MAX_SHOCKWAVES}];
uniform vec4 uShockwaveParams[${MAX_SHOCKWAVES}];

in vec2 vUv;
out vec4 fragColor;

void main() {
  vec2 uvOffset = vec2(0.0);
  float shockHighlight = 0.0;

  for (int i = 0; i < ${MAX_SHOCKWAVES}; i++) {
    if (i >= uShockwaveCount) break;
    vec4 sw = uShockwaves[i];
    vec4 params = uShockwaveParams[i];
    vec2 delta = vUv - sw.xy;
    vec2 aspectDelta = vec2(delta.x * uAspect, delta.y);
    vec2 axis = params.zw;
    vec2 tangent = vec2(-axis.y, axis.x);
    float forward = dot(aspectDelta, axis);
    float breadth = max(0.014, params.x) + sw.z * 0.72;
    float across = dot(aspectDelta, tangent) / breadth;
    // A compressed lip travels away from contact with a long trailing shoulder on one side.
    if (forward <= 0.0 || across <= -1.0 || across >= 0.64) continue;
    float shoulder = smoothstep(-1.0, -0.31, across) * (1.0 - smoothstep(0.14, 0.64, across));
    float crest = sw.z * (1.0 - 0.43 * across * across + 0.12 * across);
    float profile = (forward - crest) / max(0.014, params.x);
    float pressure = exp(-profile * profile) * shoulder * smoothstep(0.0, params.x * 0.62, forward);
    vec2 shear = axis * profile + tangent * (0.20 + 0.63 * across);
    uvOffset -= vec2(shear.x / max(uAspect, 0.001), shear.y) * pressure * sw.w;
    shockHighlight += pressure * params.y * smoothstep(-0.24, 0.45, profile);
  }

  vec2 sampleUv = clamp(vUv + uvOffset, vec2(0.0005), vec2(0.9995));
  vec3 sceneColor;

  if (uChromaStrength > 0.0001) {
    vec2 fromCenter = sampleUv - vec2(0.5);
    float radial = length(fromCenter);
    vec2 caShift = fromCenter * (uChromaStrength * (0.45 + radial * 1.15));
    float r = texture(uScene, clamp(sampleUv + caShift, vec2(0.0005), vec2(0.9995))).r;
    float g = texture(uScene, sampleUv).g;
    float b = texture(uScene, clamp(sampleUv - caShift, vec2(0.0005), vec2(0.9995))).b;
    sceneColor = vec3(r, g, b);
  } else {
    sceneColor = texture(uScene, sampleUv).rgb;
  }

  vec3 bloom = texture(uBloom, sampleUv).rgb;
  float luma = dot(sceneColor, vec3(0.299, 0.587, 0.114));
  float inkProtect = smoothstep(0.06, 0.24, luma);
  vec3 bloomContrib = ((bloom * uBloomIntensity) / (vec3(1.0) + bloom * 0.65)) * mix(0.36, 1.0, inkProtect);
  vec3 material = mix(vec3(0.38), sceneColor, 0.46) * (vec3(1.0) - sceneColor * 0.62);
  vec3 color = sceneColor + bloomContrib * material;
  color += material * inkProtect * min(shockHighlight, 1.0) * 0.065;

  if (uLightTint.a > 0.001) {
    vec3 tinted = color * mix(vec3(1.0), uLightTint.rgb, 0.55) + uLightTint.rgb * 0.035;
    color = mix(color, tinted, clamp(uLightTint.a, 0.0, 0.25));
  }

  if (uVignette.a > 0.001) {
    vec2 centered = (vUv - vec2(0.5)) * vec2(1.06, 1.0);
    float vig = smoothstep(0.45, 0.88, length(centered)) * uVignette.a;
    color = mix(color, uVignette.rgb, clamp(vig, 0.0, 0.42));
  }

  fragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;
