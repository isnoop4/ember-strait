// Everything that stands on the islands and never moves: runway paint, hangars and the tower, village
// houses and drop targets, the lighthouse, the lava lake and the forests. Built once into one mesh, with
// a list of lamps the frame loop turns into glowing sprites.

import { AIRFIELDS, runwayCoords } from './airfields.js';
import { WORLD } from './config.js';
import { DEG } from './math3d.js';
import { MeshBuilder } from './gl/meshBuilder.js';
import { fbm, hash2, seededRandom } from './noise.js';
import { heightAt, slopeAt, ISLANDS } from './terrain.js';
import { DROP_TARGET, LIGHTHOUSE, VILLAGES } from './villages.js';

const ASPHALT = [0.2, 0.2, 0.22];
const PAINT = [0.93, 0.93, 0.9];
const CONCRETE = [0.62, 0.6, 0.56];
const WALL = [0.9, 0.86, 0.76];
const ROOF = [0.66, 0.25, 0.15];
const VERMILION = [0.88, 0.27, 0.12];
const WARM_LAMP = [1, 0.86, 0.55];

function addGabledBuilding(b, cx, cz, width, depth, wallHeight, roofHeight, wall, roof) {
  b.box(cx, wallHeight / 2, cz, width, wallHeight, depth, wall);
  const x0 = cx - width / 2 - 0.4, x1 = cx + width / 2 + 0.4, z0 = cz - depth / 2 - 0.4, z1 = cz + depth / 2 + 0.4;
  const y0 = wallHeight, y1 = wallHeight + roofHeight;
  b.quad([x0, y0, z0], [x0, y0, z1], [cx, y1, z1], [cx, y1, z0], roof);
  b.quad([cx, y1, z0], [cx, y1, z1], [x1, y0, z1], [x1, y0, z0], roof);
  b.triangle([x0, y0, z0], [cx, y1, z0], [x1, y0, z0], wall);
  b.triangle([x0, y0, z1], [x1, y0, z1], [cx, y1, z1], wall);
}

// Runway paint, apron, hangars, tower and lamps of one airfield. Local frame: -z along the runway heading.
function addAirfield(b, field, lamps, papis) {
  const L = field.length, W = field.width;
  b.place(field.x, field.elevation, field.z, field.heading * DEG);
  b.groundRect(0, 0.3, 0, W, L, ASPHALT);
  b.groundRect(0, 0.26, 0, W + 14, L + 60, [0.36, 0.42, 0.24]);
  for (let z = -L / 2 + 80; z <= L / 2 - 80; z += 50) b.groundRect(0, 0.45, z, 0.9, 24, PAINT);
  for (const s of [-1, 1]) {
    b.groundRect(s * (W / 2 - 0.9), 0.45, 0, 0.7, L - 8, PAINT);
    for (let k = 0; k < 8; k++) b.groundRect((k - 3.5) * (W / 9), 0.45, s * (L / 2 - 20), W / 16, 26, PAINT);
    for (const side of [-1, 1]) b.groundRect(side * W * 0.22, 0.45, s * (L / 2 - 150), W * 0.14, 42, PAINT);
  }
  // Apron on the right of the runway heading, with a taxi link.
  const ax = W / 2 + 62;
  b.groundRect(W / 2 + 14, 0.28, 0, 30, 26, ASPHALT);
  b.groundRect(ax, 0.28, 0, 70, 170, [0.27, 0.27, 0.29]);
  b.groundRect(ax, 0.42, 0, 0.6, 150, [0.9, 0.75, 0.15]);
  addGabledBuilding(b, ax + 58, -45, 30, 36, 9, 5, WALL, ROOF);
  addGabledBuilding(b, ax + 58, 10, 30, 36, 9, 5, WALL, [0.18, 0.36, 0.4]);
  b.box(ax + 42.8, 4, -45, 0.6, 8, 24, [0.2, 0.22, 0.25]);
  b.box(ax + 42.8, 4, 10, 0.6, 8, 24, [0.2, 0.22, 0.25]);
  b.box(ax + 52, 8, 62, 7, 16, 7, CONCRETE);
  b.box(ax + 52, 18.2, 62, 11, 4.4, 11, [0.25, 0.55, 0.6], 0.55);
  b.box(ax + 52, 20.8, 62, 12.5, 0.8, 12.5, VERMILION);
  b.tube([ax + 20, 0, 78], [ax + 20, 7, 78], 3.2, 3.2, 10, [0.92, 0.92, 0.9]);
  b.tube([ax + 28, 0, 78], [ax + 28, 7, 78], 3.2, 3.2, 10, [0.92, 0.92, 0.9]);
  // Windsock.
  b.tube([-W / 2 - 16, 0, L / 2 - 110], [-W / 2 - 16, 8, L / 2 - 110], 0.15, 0.12, 5, PAINT, 0, false);
  b.tube([-W / 2 - 16, 7.8, L / 2 - 110], [-W / 2 - 10.5, 7.2, L / 2 - 112], 0.8, 0.3, 6, [1, 0.5, 0.1], 0.2, false);
  for (let z = -L / 2; z <= L / 2 + 1; z += 60) {
    for (const s of [-1, 1]) lamps.push({ position: b.toWorld([s * (W / 2 + 1.5), 0.9, z]), colour: WARM_LAMP, radius: 1.3 });
  }
  for (const s of [-1, 1]) {
    for (let k = 0; k < 7; k++) {
      const x = (k - 3) * (W / 6.4);
      // Seen from the approach, the near end shows green; the far end shows red.
      lamps.push({ position: b.toWorld([x, 0.9, s * (L / 2 + 3)]), colour: [0.2, 1, 0.45], radius: 1.4, facing: s, field });
    }
    // The four lamps of the approach-slope indicator, left of the aiming point.
    const dirSign = s === 1 ? 1 : -1; // local +z end is the threshold for landing along the heading
    const aimZ = s * (L / 2 - 150);
    papis.push({
      field, dirSign,
      aim: b.toWorld([0, 0, aimZ]),
      lamps: [0, 1, 2, 3].map((k) => b.toWorld([-s * (W / 2 + 12 + k * 6), 1.2, aimZ])),
    });
  }
  lamps.push({ position: b.toWorld([ax + 52, 22.5, 62]), colour: [1, 0.3, 0.2], radius: 2.2, blink: 1.4 });
  lamps.push({ position: b.toWorld([ax + 40, 9.5, -45]), colour: WARM_LAMP, radius: 3 });
  lamps.push({ position: b.toWorld([ax + 40, 9.5, 10]), colour: WARM_LAMP, radius: 3 });
}

function addVillage(b, village, lamps) {
  const random = seededRandom(village.seed * 977);
  b.place(village.x, village.elevation, village.z, 0);
  b.groundRing(0, 0.35, 0, 0, DROP_TARGET.outer + 6, 28, [0.78, 0.7, 0.55]);
  b.groundRing(0, 0.5, 0, DROP_TARGET.outer - 5, DROP_TARGET.outer, 28, VERMILION, 0.35);
  b.groundRing(0, 0.5, 0, DROP_TARGET.inner - 4, DROP_TARGET.inner, 24, PAINT, 0.2);
  b.groundRing(0, 0.5, 0, 0, DROP_TARGET.bullseye, 16, VERMILION, 0.5);
  for (let k = 0; k < 18; k++) {
    const angle = (k / 18) * Math.PI * 2 + random() * 0.25;
    const radius = 62 + random() * 62;
    const x = village.x + Math.cos(angle) * radius;
    const z = village.z + Math.sin(angle) * radius;
    const ground = heightAt(x, z);
    if (ground < 2.5) continue;
    b.place(x, ground - 0.4, z, random() * Math.PI);
    const width = 7 + random() * 4, depth = 9 + random() * 5;
    const roof = random() < 0.25 ? [0.2, 0.4, 0.45] : [ROOF[0] + random() * 0.1, ROOF[1], ROOF[2]];
    addGabledBuilding(b, 0, 0, width, depth, 4.2 + random() * 1.5, 2.8, WALL, roof);
    if (k % 3 === 0) lamps.push({ position: [x, ground + 4.5, z], colour: WARM_LAMP, radius: 1.6 });
  }
  // The post hall with its signal tower beside the square.
  b.place(village.x + 48, village.elevation, village.z - 30, 0.4);
  addGabledBuilding(b, 0, 0, 12, 18, 6.5, 3.6, [0.95, 0.9, 0.8], VERMILION);
  b.box(8, 8, -6, 4, 16, 4, [0.95, 0.9, 0.8]);
  b.cone(8, 16, -6, 3.4, 6, 4, VERMILION, Math.PI / 4);
  lamps.push({ position: [village.x, village.elevation + 2, village.z], colour: [1, 0.55, 0.2], radius: 4, village: village.id });
}

function addLighthouse(b, lamps) {
  const base = heightAt(LIGHTHOUSE.x, LIGHTHOUSE.z);
  b.place(LIGHTHOUSE.x, base - 1, LIGHTHOUSE.z, 0);
  const bands = 5;
  for (let k = 0; k < bands; k++) {
    const y0 = (k / bands) * 26, y1 = ((k + 1) / bands) * 26;
    b.tube([0, y0, 0], [0, y1, 0], 4.4 - k * 0.38, 4.4 - (k + 1) * 0.38, 10, k % 2 ? VERMILION : PAINT, 0, false);
  }
  b.tube([0, 26, 0], [0, 27, 0], 3.6, 3.6, 10, [0.18, 0.2, 0.22]);
  b.tube([0, 27, 0], [0, 30.5, 0], 1.9, 1.9, 8, [1, 0.9, 0.6], 1);
  b.cone(0, 30.5, 0, 2.6, 3, 8, [0.18, 0.2, 0.22]);
  b.box(9, 2.5, 3, 8, 5, 7, WALL);
  lamps.push({ position: [LIGHTHOUSE.x, base + 28, LIGHTHOUSE.z], colour: [1, 0.92, 0.65], radius: 7, sweep: 5 });
}

function nearAirfield(x, z) {
  for (const field of AIRFIELDS) {
    const { along, across } = runwayCoords(field, x, z);
    if (Math.abs(along) < field.length / 2 + 330 && Math.abs(across) < 230) return true;
  }
  return false;
}

// Conifers scattered where the forest noise is dense, the ground is gentle and nothing is built.
function addForests(b) {
  b.place(0, 0, 0, 0);
  const step = 34;
  const greens = [[0.15, 0.33, 0.17], [0.2, 0.39, 0.18], [0.28, 0.43, 0.17], [0.12, 0.28, 0.2]];
  let count = 0;
  for (let gz = -WORLD.half; gz < WORLD.half; gz += step) {
    for (let gx = -WORLD.half; gx < WORLD.half; gx += step) {
      const pick = hash2(gx * 0.37 + 5, gz * 0.37 - 3);
      const x = gx + pick * step, z = gz + hash2(gx * 0.11 - 8, gz * 0.11 + 2) * step;
      const h = heightAt(x, z);
      if (h < 5 || h > 380) continue;
      const density = fbm(x * 0.0019 + 7, z * 0.0019 - 3, 3);
      if (density < 0.47 || pick > (density - 0.47) * 9) continue;
      if (slopeAt(x, z) > 0.55 || nearAirfield(x, z)) continue;
      if (VILLAGES.some((v) => Math.hypot(x - v.x, z - v.z) < 135)) continue;
      const size = 0.8 + hash2(gx * 0.7, gz * 0.7) * 0.7;
      const colour = greens[Math.floor(hash2(gx * 1.3, gz * 1.3) * greens.length)];
      b.cone(x, h - 0.5, z, 4.6 * size, 13 * size, 5, colour, pick * 6);
      count++;
    }
  }
  return count;
}

export const CRATER = { x: ISLANDS[2].x, z: ISLANDS[2].z, y: 0 };

// Returns { mesh, lamps, papis, treeCount } for the renderer and the frame loop.
export function buildScenery() {
  const b = new MeshBuilder();
  const lamps = [];
  const papis = [];
  for (const field of AIRFIELDS) addAirfield(b, field, lamps, papis);
  for (const village of VILLAGES) addVillage(b, village, lamps);
  addLighthouse(b, lamps);
  CRATER.y = heightAt(CRATER.x, CRATER.z);
  b.place(CRATER.x, CRATER.y, CRATER.z, 0);
  b.groundRing(0, 6, 0, 0, 150, 18, [1, 0.38, 0.08], 1);
  const treeCount = addForests(b);
  return { mesh: b.build(), lamps, papis, treeCount };
}
