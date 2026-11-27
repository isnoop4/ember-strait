// Target rings: lays a course of rings along a list of waypoints, tells whether the aircraft flew
// through, clipped or missed the next one, and gives each ring its model matrix.

import { mat4FromAxes, normalize } from './math3d.js';
import { MeshBuilder } from './gl/meshBuilder.js';
import { surfaceHeight } from './terrain.js';

export const RING = { radius: 26, tube: 1.7, clearance: 16 };

// points: [x, z, altitude]. Each ring faces along the course and is lifted clear of the ground.
export function layRingCourse(points, start, radius = RING.radius) {
  const path = [start, ...points.map((p) => [p[0], p[2], p[1]])];
  const rings = [];
  for (let i = 1; i < path.length; i++) {
    const before = path[i - 1];
    const here = path[i];
    const after = path[i + 1] || [here[0] * 2 - before[0], here[1], here[2] * 2 - before[2]];
    const axis = normalize([after[0] - before[0], 0, after[2] - before[2]]);
    const y = Math.max(here[1], surfaceHeight(here[0], here[2]) + radius + RING.clearance);
    rings.push({ index: i - 1, position: [here[0], y, here[2]], axis, radius, state: 'ahead' });
  }
  return rings;
}

// Did the aircraft cross the ring's plane this step? Returns 'passed', 'clipped', 'missed' or null.
export function checkRingPassage(ring, previous, current) {
  const side = (p) => (p[0] - ring.position[0]) * ring.axis[0] + (p[2] - ring.position[2]) * ring.axis[2];
  const a = side(previous);
  const b = side(current);
  if (a >= 0 || b < 0) return null;
  const t = a / (a - b);
  const hit = [0, 1, 2].map((k) => previous[k] + (current[k] - previous[k]) * t);
  const miss = Math.hypot(hit[0] - ring.position[0], hit[1] - ring.position[1], hit[2] - ring.position[2]);
  if (miss < ring.radius - RING.tube - 2.5) return 'passed';
  if (miss < ring.radius + RING.tube + 4) return 'clipped';
  return miss < ring.radius * 5 ? 'missed' : null;
}

export function ringModelMatrix(ring, scale = 1) {
  const right = [-ring.axis[2], 0, ring.axis[0]];
  return mat4FromAxes(right, [0, 1, 0], ring.axis, ring.position, (ring.radius / RING.radius) * scale);
}

// The ring itself and a fatter, fainter copy used as its glow.
export function buildRingMeshes() {
  const solid = new MeshBuilder();
  solid.torus(RING.radius, RING.tube, 40, 8, [1, 0.74, 0.22], 0.85);
  for (let k = 0; k < 8; k++) {
    // Eight dark chevrons round the rim give the ring a direction and a sense of scale.
    const a = (k / 8) * Math.PI * 2;
    solid.box(Math.cos(a) * RING.radius, Math.sin(a) * RING.radius, 0, 4.2, 4.2, 4.2, [0.8, 0.2, 0.08], 0.25);
  }
  const glow = new MeshBuilder();
  glow.torus(RING.radius, RING.tube * 2.6, 40, 8, [1, 0.6, 0.15], 1);
  return { solid: solid.build(), glow: glow.build() };
}
