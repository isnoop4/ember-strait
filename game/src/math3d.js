// Small vector and matrix helpers for the renderer and the flight model. Vectors are [x, y, z] arrays,
// matrices are column-major Float32Array(16). World axes: x east, y up, z south.

export const DEG = Math.PI / 180;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (current, target, rate, dt) => current + (target - current) * (1 - Math.exp(-rate * dt));
export const wrapPi = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  return (a < 0 ? a + 2 * Math.PI : a) - Math.PI;
};
export const wrap360 = (d) => ((d % 360) + 360) % 360;

export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const addScaled = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const length = (a) => Math.hypot(a[0], a[1], a[2]);
export const normalize = (a) => {
  const l = length(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const distance = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// Heading is degrees clockwise from north; north is -z.
export const headingVector = (headingRad) => [Math.sin(headingRad), 0, -Math.cos(headingRad)];
export const headingOf = (dx, dz) => Math.atan2(dx, -dz);

// Body axes of an aircraft from heading, pitch and roll (right roll positive).
export function bodyAxes(heading, pitch, roll) {
  const cp = Math.cos(pitch);
  const forward = [Math.sin(heading) * cp, Math.sin(pitch), -Math.cos(heading) * cp];
  const levelRight = [Math.cos(heading), 0, Math.sin(heading)];
  const levelUp = cross(levelRight, forward);
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  const right = [levelRight[0] * cr - levelUp[0] * sr, levelRight[1] * cr - levelUp[1] * sr, levelRight[2] * cr - levelUp[2] * sr];
  const up = [levelUp[0] * cr + levelRight[0] * sr, levelUp[1] * cr + levelRight[1] * sr, levelUp[2] * cr + levelRight[2] * sr];
  return { forward, right, up };
}

export function mat4Identity() {
  const m = new Float32Array(16);
  m[0] = m[5] = m[10] = m[15] = 1;
  return m;
}

export function mat4Perspective(fovY, aspect, near, far) {
  const f = 1 / Math.tan(fovY / 2);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) / (near - far);
  m[11] = -1;
  m[14] = (2 * far * near) / (near - far);
  return m;
}

export function mat4LookAt(eye, target, up) {
  const back = normalize(sub(eye, target));
  const right = normalize(cross(up, back));
  const trueUp = cross(back, right);
  const m = new Float32Array(16);
  m[0] = right[0]; m[4] = right[1]; m[8] = right[2]; m[12] = -dot(right, eye);
  m[1] = trueUp[0]; m[5] = trueUp[1]; m[9] = trueUp[2]; m[13] = -dot(trueUp, eye);
  m[2] = back[0]; m[6] = back[1]; m[10] = back[2]; m[14] = -dot(back, eye);
  m[15] = 1;
  return m;
}

export function mat4Multiply(a, b) {
  const m = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      m[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return m;
}

// Model matrix of a body whose local axes are +x right, +y up, -z forward.
export function mat4FromAxes(right, up, forward, position, size = 1) {
  const m = new Float32Array(16);
  m[0] = right[0] * size; m[1] = right[1] * size; m[2] = right[2] * size;
  m[4] = up[0] * size; m[5] = up[1] * size; m[6] = up[2] * size;
  m[8] = -forward[0] * size; m[9] = -forward[1] * size; m[10] = -forward[2] * size;
  m[12] = position[0]; m[13] = position[1]; m[14] = position[2];
  m[15] = 1;
  return m;
}

// Projects a world point with a view-projection matrix to pixel coordinates.
export function projectToScreen(viewProj, p, width, height) {
  const x = viewProj[0] * p[0] + viewProj[4] * p[1] + viewProj[8] * p[2] + viewProj[12];
  const y = viewProj[1] * p[0] + viewProj[5] * p[1] + viewProj[9] * p[2] + viewProj[13];
  const w = viewProj[3] * p[0] + viewProj[7] * p[1] + viewProj[11] * p[2] + viewProj[15];
  const behind = w <= 0.01;
  const iw = 1 / (behind ? 0.01 : w);
  return { x: (x * iw * 0.5 + 0.5) * width, y: (0.5 - y * iw * 0.5) * height, behind, depth: w };
}
