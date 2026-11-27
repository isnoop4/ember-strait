// GLSL sources. One shared block gives every pass the same sky gradient, sunlight and haze, so terrain,
// sea, aircraft and sky sit in one light.

const ATMOSPHERE = `
uniform vec3 uSunDir;
uniform vec3 uSunColour;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHaze;
uniform vec3 uAmbientSky;
uniform vec3 uAmbientGround;
uniform vec3 uEye;
uniform float uFogDensity;
uniform float uTime;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x), mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm4(vec2 p) {
  float s = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    s += a * vnoise(p);
    p = p * 2.03 + vec2(17.1, -9.7);
    a *= 0.5;
  }
  return s / 0.9375;
}
vec3 skyGradient(vec3 d) {
  float up = clamp(d.y, 0.0, 1.0);
  vec3 c = mix(uHorizon, uZenith, pow(up, 0.48));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColour * (0.2 * pow(s, 5.0) + 0.45 * pow(s, 48.0));
  return mix(c, uHaze, 0.65 * pow(1.0 - up, 10.0));
}
vec3 sunLight(vec3 albedo, vec3 n) {
  float d = max(dot(n, uSunDir), 0.0);
  vec3 ambient = mix(uAmbientGround, uAmbientSky, n.y * 0.5 + 0.5);
  return albedo * (ambient + uSunColour * d);
}
vec3 applyHaze(vec3 colour, vec3 worldPos) {
  vec3 v = worldPos - uEye;
  float dist = length(v);
  float thin = 0.3 + 0.7 * exp(-max(worldPos.y, 0.0) * 0.0025);
  float f = 1.0 - exp(-dist * uFogDensity * thin);
  vec3 hazeColour = skyGradient(normalize(vec3(v.x, 0.03 * dist, v.z)));
  return mix(colour, hazeColour, f);
}
`;

export const SKY_VERTEX = `#version 300 es
in vec2 aCorner;
out vec2 vNdc;
void main() {
  vNdc = aCorner;
  gl_Position = vec4(aCorner, 0.9999, 1.0);
}`;

export const SKY_FRAGMENT = `#version 300 es
precision highp float;
${ATMOSPHERE}
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform vec2 uTanFov;
uniform vec3 uCloudLit;
uniform vec3 uCloudShade;
uniform float uCloudCover;
in vec2 vNdc;
out vec4 fragColour;
void main() {
  vec3 d = normalize(uCamForward + uCamRight * vNdc.x * uTanFov.x + uCamUp * vNdc.y * uTanFov.y);
  vec3 c = skyGradient(d);
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunColour * 1.6 * smoothstep(0.99915, 0.9996, s);
  if (d.y > 0.004) {
    vec2 uv = d.xz / (d.y + 0.07) * 0.85 + vec2(uTime * 0.004, uTime * 0.0015);
    float n = fbm4(uv);
    float towardSun = fbm4(uv + uSunDir.xz * 0.22);
    float cover = smoothstep(uCloudCover, uCloudCover + 0.26, n);
    float lit = clamp(0.55 + (n - towardSun) * 3.2, 0.0, 1.0);
    vec3 cloud = mix(uCloudShade, uCloudLit, lit) + uSunColour * 0.35 * pow(s, 10.0);
    c = mix(c, cloud, cover * 0.92 * smoothstep(0.004, 0.14, d.y));
  }
  fragColour = vec4(c, 1.0);
}`;

export const TERRAIN_VERTEX = `#version 300 es
in vec3 aPosition;
in vec3 aColour;
uniform mat4 uViewProj;
out vec3 vWorld;
out vec3 vColour;
void main() {
  vWorld = aPosition;
  vColour = aColour;
  gl_Position = uViewProj * vec4(aPosition, 1.0);
}`;

export const TERRAIN_FRAGMENT = `#version 300 es
precision highp float;
${ATMOSPHERE}
in vec3 vWorld;
in vec3 vColour;
out vec4 fragColour;
void main() {
  vec3 n = normalize(cross(dFdx(vWorld), dFdy(vWorld)));
  if (n.y < 0.0) n = -n;
  // Meadow patches, then finer grain, so the ground has texture at every height.
  float meadow = vnoise(vWorld.xz * 0.013);
  float grain = 0.76 + 0.3 * meadow + 0.18 * vnoise(vWorld.xz * 0.11) + 0.08 * vnoise(vWorld.xz * 0.9);
  vec3 albedo = vColour * grain;
  float grassy = step(vColour.r, vColour.g);
  float dry = smoothstep(0.52, 0.7, vnoise(vWorld.xz * 0.0045 + 7.0));
  albedo = mix(albedo, albedo * vec3(1.22, 1.08, 0.72), dry * grassy * 0.4);
  albedo *= mix(0.72, 1.0, smoothstep(0.2, 1.6, vWorld.y));
  vec3 c = sunLight(albedo, n);
  fragColour = vec4(applyHaze(c, vWorld), 1.0);
}`;

export const MESH_VERTEX = `#version 300 es
in vec3 aPosition;
in vec3 aNormal;
in vec4 aColour;
uniform mat4 uViewProj;
uniform mat4 uModel;
out vec3 vWorld;
out vec3 vNormal;
out vec4 vColour;
void main() {
  vec4 world = uModel * vec4(aPosition, 1.0);
  vWorld = world.xyz;
  vNormal = mat3(uModel) * aNormal;
  vColour = aColour;
  gl_Position = uViewProj * world;
}`;

export const MESH_FRAGMENT = `#version 300 es
precision highp float;
${ATMOSPHERE}
uniform vec3 uTint;
uniform float uGloss;
uniform float uGlowBoost;
uniform float uAlpha;
in vec3 vWorld;
in vec3 vNormal;
in vec4 vColour;
out vec4 fragColour;
void main() {
  vec3 n = normalize(vNormal);
  if (!gl_FrontFacing) n = -n;
  vec3 albedo = vColour.rgb * uTint;
  vec3 c = sunLight(albedo, n);
  vec3 v = normalize(uEye - vWorld);
  c += uSunColour * uGloss * pow(max(dot(reflect(-uSunDir, n), v), 0.0), 28.0);
  c += uAmbientSky * uGloss * 0.5 * pow(1.0 - max(dot(n, v), 0.0), 3.0);
  float glow = vColour.a;
  c = mix(c, albedo * (1.0 + uGlowBoost), glow);
  fragColour = vec4(applyHaze(c, vWorld) * uAlpha, uAlpha);
}`;

export const WATER_VERTEX = `#version 300 es
in vec2 aCorner;
uniform mat4 uViewProj;
uniform float uExtent;
out vec3 vWorld;
void main() {
  vWorld = vec3(aCorner.x * uExtent, 0.0, aCorner.y * uExtent);
  gl_Position = uViewProj * vec4(vWorld, 1.0);
}`;

export const WATER_FRAGMENT = `#version 300 es
precision highp float;
${ATMOSPHERE}
uniform sampler2D uDepthMap;
uniform float uWorldSize;
uniform vec3 uShallow;
uniform vec3 uDeep;
in vec3 vWorld;
out vec4 fragColour;
float swell(vec2 p) {
  return vnoise(p * 0.045 + uTime * vec2(0.5, 0.2)) + 0.55 * vnoise(p * 0.12 - uTime * vec2(0.3, 0.7)) + 1.4 * vnoise(p * 0.007 + uTime * 0.08);
}
void main() {
  vec2 uv = vWorld.xz / uWorldSize + 0.5;
  float ground = -30.0;
  if (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ground = texture(uDepthMap, uv).r * 64.0 - 32.0;
  float depth = -ground;
  float dist = length(vWorld - uEye);
  float e = 1.5;
  float w0 = swell(vWorld.xz);
  float strength = mix(0.5, 0.07, smoothstep(150.0, 7000.0, dist));
  vec3 n = normalize(vec3((w0 - swell(vWorld.xz + vec2(e, 0.0))) * strength, 1.0, (w0 - swell(vWorld.xz + vec2(0.0, e))) * strength));
  vec3 v = normalize(uEye - vWorld);
  float fresnel = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y) + 0.02;
  vec3 body = mix(uShallow, uDeep, smoothstep(0.3, 24.0, depth)) * (uAmbientSky * 1.1 + uSunColour * 0.55 * max(uSunDir.y, 0.15));
  vec3 c = mix(body, skyGradient(normalize(r)), fresnel * 0.9);
  float glint = max(dot(normalize(r), uSunDir), 0.0);
  c += uSunColour * (2.2 * pow(glint, 260.0) + 0.3 * pow(glint, 24.0));
  float shore = smoothstep(2.6, 0.15, depth);
  float surf = shore * smoothstep(0.42, 0.8, vnoise(vWorld.xz * 0.3 + uTime * 0.4) * 0.6 + shore * 0.55 + 0.25 * sin(depth * 2.4 - uTime * 1.5));
  c = mix(c, vec3(0.97, 0.97, 0.94) * (uAmbientSky + uSunColour * 0.6), surf * 0.9);
  float alpha = mix(0.5, 1.0, smoothstep(0.0, 4.5, depth));
  fragColour = vec4(applyHaze(c, vWorld), alpha);
}`;

export const SPRITE_VERTEX = `#version 300 es
in vec3 aCentre;
in vec3 aOffset;
in vec2 aUv;
in vec4 aColour;
in float aShape;
uniform mat4 uViewProj;
out vec2 vUv;
out vec4 vColour;
out float vShape;
void main() {
  vUv = aUv;
  vColour = aColour;
  vShape = aShape;
  gl_Position = uViewProj * vec4(aCentre + aOffset, 1.0);
}`;

// Shapes: 0 soft light, 1 puff of smoke or spray, 2 hard disc, 3 spinning propeller disc.
export const SPRITE_FRAGMENT = `#version 300 es
precision highp float;
in vec2 vUv;
in vec4 vColour;
in float vShape;
out vec4 fragColour;
void main() {
  float d = length(vUv);
  float a;
  if (vShape < 0.5) a = pow(max(1.0 - d, 0.0), 2.2) + 0.6 * pow(max(1.0 - d * 3.0, 0.0), 2.0);
  else if (vShape < 1.5) a = smoothstep(1.0, 0.35, d);
  else if (vShape < 2.5) a = smoothstep(1.0, 0.9, d);
  else a = smoothstep(1.0, 0.96, d) * (0.25 + 0.75 * smoothstep(0.35, 1.0, d));
  fragColour = vec4(vColour.rgb * vColour.a * a, vColour.a * a);
}`;
