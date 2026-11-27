// Builds flat-shaded triangle meshes out of simple solids (boxes, cones, cylinders, lofts, tori), each
// vertex carrying position, face normal and colour. The aircraft, the airfields, the villages, the trees
// and the target rings are all made with it.

import { cross, normalize, sub } from '../math3d.js';

export const VERTEX_FLOATS = 10; // position 3, normal 3, colour 3, glow 1

export class MeshBuilder {
  constructor() {
    this.vertices = [];
    this.indices = [];
    this.count = 0;
    this.origin = [0, 0, 0];
    this.cosYaw = 1;
    this.sinYaw = 0;
  }

  // Everything added afterwards is rotated about the vertical axis and moved to this place.
  place(x, y, z, yaw = 0) {
    this.origin = [x, y, z];
    this.cosYaw = Math.cos(yaw);
    this.sinYaw = Math.sin(yaw);
    return this;
  }

  toWorld(p) {
    return [
      this.origin[0] + p[0] * this.cosYaw - p[2] * this.sinYaw,
      this.origin[1] + p[1],
      this.origin[2] + p[0] * this.sinYaw + p[2] * this.cosYaw,
    ];
  }

  pushVertex(p, n, colour, glow) {
    this.vertices.push(p[0], p[1], p[2], n[0], n[1], n[2], colour[0], colour[1], colour[2], glow);
    return this.count++;
  }

  triangle(a, b, c, colour, glow = 0) {
    const A = this.toWorld(a);
    const B = this.toWorld(b);
    const C = this.toWorld(c);
    const n = normalize(cross(sub(B, A), sub(C, A)));
    const i = this.pushVertex(A, n, colour, glow);
    this.pushVertex(B, n, colour, glow);
    this.pushVertex(C, n, colour, glow);
    this.indices.push(i, i + 1, i + 2);
  }

  // Corners in counter-clockwise order seen from the lit side.
  quad(a, b, c, d, colour, glow = 0) {
    const A = this.toWorld(a);
    const B = this.toWorld(b);
    const C = this.toWorld(c);
    const D = this.toWorld(d);
    let n = cross(sub(B, A), sub(D, A));
    if (Math.hypot(n[0], n[1], n[2]) < 1e-9) n = cross(sub(C, B), sub(D, B));
    n = normalize(n);
    const i = this.pushVertex(A, n, colour, glow);
    this.pushVertex(B, n, colour, glow);
    this.pushVertex(C, n, colour, glow);
    this.pushVertex(D, n, colour, glow);
    this.indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
  }

  // Eight corners: the bottom face counter-clockwise seen from above (0-3), then the top face (4-7).
  hexahedron(p, colour, glow = 0, topColour = colour) {
    this.quad(p[4], p[7], p[6], p[5], topColour, glow);
    this.quad(p[0], p[1], p[2], p[3], colour, glow);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(p[i], p[i + 4], p[j + 4], p[j], colour, glow);
    }
  }

  box(cx, cy, cz, sx, sy, sz, colour, glow = 0, topColour = colour) {
    const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
    this.hexahedron(
      [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0]],
      colour, glow, topColour,
    );
  }

  // A flat rectangle on the ground: along z (length) and x (width), centred.
  groundRect(cx, y, cz, width, length, colour, glow = 0) {
    const w = width / 2, l = length / 2;
    this.quad([cx - w, y, cz - l], [cx - w, y, cz + l], [cx + w, y, cz + l], [cx + w, y, cz - l], colour, glow);
  }

  groundRing(cx, y, cz, inner, outer, segments, colour, glow = 0) {
    for (let i = 0; i < segments; i++) {
      const a0 = (i / segments) * Math.PI * 2, a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0), c1 = Math.cos(a1), s1 = Math.sin(a1);
      this.quad(
        [cx + c0 * inner, y, cz + s0 * inner], [cx + c0 * outer, y, cz + s0 * outer],
        [cx + c1 * outer, y, cz + s1 * outer], [cx + c1 * inner, y, cz + s1 * inner], colour, glow,
      );
    }
  }

  cone(cx, baseY, cz, radius, height, sides, colour, turn = 0) {
    const tip = [cx, baseY + height, cz];
    for (let i = 0; i < sides; i++) {
      const a0 = turn + (i / sides) * Math.PI * 2, a1 = turn + ((i + 1) / sides) * Math.PI * 2;
      this.triangle(
        [cx + Math.cos(a1) * radius, baseY, cz + Math.sin(a1) * radius],
        [cx + Math.cos(a0) * radius, baseY, cz + Math.sin(a0) * radius], tip, colour,
      );
    }
  }

  // A tapered tube between two points, with optional end caps.
  tube(p0, p1, r0, r1, sides, colour, glow = 0, caps = true) {
    const axis = normalize(sub(p1, p0));
    const ref = Math.abs(axis[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const u = normalize(cross(axis, ref));
    const v = cross(axis, u);
    const ring = (p, r, a) => [
      p[0] + (u[0] * Math.cos(a) + v[0] * Math.sin(a)) * r,
      p[1] + (u[1] * Math.cos(a) + v[1] * Math.sin(a)) * r,
      p[2] + (u[2] * Math.cos(a) + v[2] * Math.sin(a)) * r,
    ];
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2, a1 = ((i + 1) / sides) * Math.PI * 2;
      this.quad(ring(p0, r0, a0), ring(p0, r0, a1), ring(p1, r1, a1), ring(p1, r1, a0), colour, glow);
      if (caps) {
        if (r0 > 0.001) this.triangle(p0, ring(p0, r0, a1), ring(p0, r0, a0), colour, glow);
        if (r1 > 0.001) this.triangle(p1, ring(p1, r1, a0), ring(p1, r1, a1), colour, glow);
      }
    }
  }

  // A body lofted along -z (nose) to +z (tail) through elliptical stations {z, halfWidth, halfHeight, y}.
  // colourOf(stationIndex, sideIndex, sides) picks each panel's colour.
  loft(stations, sides, colourOf) {
    const point = (s, k) => {
      const a = (k / sides) * Math.PI * 2;
      const c = Math.cos(a), sn = Math.sin(a);
      // A slightly squared ellipse, flatter on the belly.
      const sq = (t) => Math.sign(t) * Math.pow(Math.abs(t), 0.82);
      return [sq(sn) * s.halfWidth, s.y + sq(c) * s.halfHeight * (c < 0 ? 0.9 : 1), s.z];
    };
    for (let i = 0; i < stations.length - 1; i++) {
      for (let k = 0; k < sides; k++) {
        const [colour, glow = 0] = colourOf(i, k, sides);
        this.quad(point(stations[i], k), point(stations[i], k + 1), point(stations[i + 1], k + 1), point(stations[i + 1], k), colour, glow);
      }
    }
  }

  // A ring standing in the local x-y plane, its axis along z.
  torus(major, minor, segments, sides, colour, glow = 0) {
    const point = (i, k) => {
      const a = (i / segments) * Math.PI * 2, b = (k / sides) * Math.PI * 2;
      const r = major + Math.cos(b) * minor;
      return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * minor];
    };
    for (let i = 0; i < segments; i++) {
      for (let k = 0; k < sides; k++) {
        this.quad(point(i, k), point(i + 1, k), point(i + 1, k + 1), point(i, k + 1), colour, glow);
      }
    }
  }

  build() {
    return { vertices: new Float32Array(this.vertices), indices: new Uint32Array(this.indices) };
  }
}
