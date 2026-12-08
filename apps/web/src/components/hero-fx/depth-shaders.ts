// GLSL ES 3.00 for the hero relief: a grid mesh whose vertices slide with the depth map (near points move against the pose,
// like a camera moving past them), then a cheap relight from normals derived from the depth's slope. Same idea as the
// LiteRT "Page 3D" demo, with a screen-space shift instead of a full unprojection (the pose is small) and a 50-line renderer.

export const VERTEX_SHADER = `#version 300 es
precision highp float;
in vec2 aPos;                 // 0..1 over the box, y down
uniform sampler2D uDepth;     // 0 far .. 1 near
uniform vec2 uUvScale;        // box uv -> depth uv (object-fit: cover)
uniform vec2 uUvOffset;
uniform vec2 uPose;           // -1..1, x right, y down
uniform float uAmp;           // how far the nearest point slides, in clip units
uniform float uAnchor;        // the depth that stays still
uniform float uZoom;          // slight over-scan so the slid edges stay covered
uniform vec2 uTexel;          // one depth texel in depth uv
out vec2 vUv;
out vec2 vDepthUv;
// A 3x3 blur, 3 texels apart: the raw map has hard steps at every silhouette, and a mesh vertex that sits on one tears the
// photo into jagged stair-steps when it slides. Softened, the edge becomes a short ramp the mesh follows smoothly.
float softDepth(vec2 uv) {
  float sum = 0.0;
  for (int i = -1; i <= 1; i++) {
    for (int j = -1; j <= 1; j++) {
      sum += texture(uDepth, uv + vec2(float(i), float(j)) * uTexel * 3.0).r;
    }
  }
  return sum / 9.0;
}
void main() {
  vec2 depthUv = aPos * uUvScale + uUvOffset;
  float z = softDepth(depthUv) - uAnchor;
  vec2 ndc = vec2(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0);
  vec2 shift = vec2(-uPose.x, uPose.y) * uAmp * z;
  gl_Position = vec4(ndc * uZoom + shift, 0.0, 1.0);
  vUv = aPos;
  vDepthUv = depthUv;
}`

export const FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uTex;       // the photo (already cropped like the <img>, recolour included)
uniform sampler2D uDepth;
uniform vec2 uTexel;          // one depth texel in depth uv
uniform vec2 uPose;
uniform float uAspect;        // box width / height
uniform vec3 uTint;           // glare colour (the paint, lightened)
uniform float uLight;         // cursor light 0..1
uniform vec2 uLightPos;       // 0..1 over the box
uniform float uGlare;         // 0..1
in vec2 vUv;
in vec2 vDepthUv;
out vec4 outColor;
void main() {
  vec3 color = texture(uTex, vUv).rgb;
  float l = texture(uDepth, vDepthUv - vec2(uTexel.x * 2.0, 0.0)).r;
  float r = texture(uDepth, vDepthUv + vec2(uTexel.x * 2.0, 0.0)).r;
  float t = texture(uDepth, vDepthUv - vec2(0.0, uTexel.y * 2.0)).r;
  float b = texture(uDepth, vDepthUv + vec2(0.0, uTexel.y * 2.0)).r;
  vec3 n = normalize(vec3((l - r) * 5.0, (t - b) * 5.0, 1.0));

  // Glare: a soft specular lobe that slides with the pose and catches the slopes, tinted with the paint.
  vec3 toLight = normalize(vec3(uPose.x * 0.9, uPose.y * 0.9, 1.0));
  vec3 h = normalize(toLight + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(n, h), 0.0), 36.0);
  color += uTint * spec * 0.55 * uGlare;

  // Cursor light: dims the photo to an ambient level and lights the slopes near the cursor (Lambert + falloff).
  vec2 d2 = (uLightPos - vUv) * vec2(uAspect, 1.0);
  vec3 lightDir = normalize(vec3(d2, 0.32));
  float diffuse = max(dot(n, lightDir), 0.0);
  float falloff = 1.0 / (1.0 + 7.0 * dot(d2, d2));
  float lit = 0.32 + diffuse * falloff * 1.7;
  color = mix(color, color * lit * vec3(1.0, 0.94, 0.82), uLight);
  outColor = vec4(color, 1.0);
}`
