// The archipelago's heightfield: island shapes, the volcano's crater, flattened airfield pads, and the
// mesh and colours the renderer draws. Heights are metres above the sea; heightAt is what the flight
// model flies over.

import { WORLD } from './config.js';
import { AIRFIELDS, runwayCoords } from './airfields.js';
import { clamp, lerp, smoothstep, DEG } from './math3d.js';
import { fbm, ridged, valueNoise } from './noise.js';
import { VILLAGES, VILLAGE_TERRACE, LIGHTHOUSE } from './villages.js';

// Each island is an ellipse (centre, half-axes, rotation) with a shelf height and a summit height.
export const ISLANDS = [
  { name: 'Cinder Island', x: 0, z: 900, ax: 2950, az: 2450, rot: 0, shelf: 20, peak: 34, power: 1.0, seed: 3 },
  { name: 'Cinder Tor', x: 700, z: 1750, ax: 1500, az: 1300, rot: 25, shelf: 0, peak: 330, power: 1.7, seed: 9, hill: true },
  { name: 'Mount Ember', x: -3600, z: -3000, ax: 2350, az: 2350, rot: 0, shelf: 14, peak: 900, power: 2.3, seed: 21, volcano: true },
  { name: 'Sawtooth', x: 4050, z: -2300, ax: 2750, az: 850, rot: 70, shelf: 12, peak: 560, power: 1.25, seed: 37, ridge: true },
  { name: 'Tern Key', x: 3300, z: 3300, ax: 1150, az: 760, rot: 50, shelf: 9, peak: 16, power: 1.0, seed: 51 },
  { name: 'Gull Rock', x: -2700, z: 2900, ax: 560, az: 480, rot: 10, shelf: 8, peak: 110, power: 1.5, seed: 63 },
  { name: 'Lantern Rock', x: LIGHTHOUSE.x, z: LIGHTHOUSE.z, ax: 300, az: 260, rot: 0, shelf: 8, peak: 26, power: 1.2, seed: 71 },
  { name: 'Skerry', x: 1250, z: -4500, ax: 420, az: 340, rot: 40, shelf: 7, peak: 70, power: 1.4, seed: 83 },
  { name: 'Far Stack', x: -5200, z: 800, ax: 620, az: 520, rot: 0, shelf: 8, peak: 170, power: 1.6, seed: 97 },
  { name: 'East Holm', x: 5300, z: 1300, ax: 460, az: 380, rot: 15, shelf: 7, peak: 80, power: 1.4, seed: 113 },
];

const N = WORLD.cells;
const heights = new Float32Array((N + 1) * (N + 1));
let built = false;

function islandHeight(island, x, z) {
  const r = island.rot * DEG;
  const dx = x - island.x;
  const dz = z - island.z;
  const u = (dx * Math.cos(r) + dz * Math.sin(r)) / island.ax;
  const v = (-dx * Math.sin(r) + dz * Math.cos(r)) / island.az;
  let d = Math.hypot(u, v);
  if (d > 1.35) return -999;
  d += (fbm(x * 0.0013 + island.seed, z * 0.0013 - island.seed, 3) - 0.5) * 0.42;
  const core = smoothstep(0.92, 0, d);
  const rough = island.ridge
    ? 0.35 + 1.25 * ridged(x * 0.0017 + island.seed, z * 0.0017, 4)
    : 0.62 + 0.76 * fbm(x * 0.0021 + island.seed, z * 0.0021 + 4.2, 4);
  let h = -12;
  if (!island.hill) h += (island.shelf + 12) * smoothstep(1.04, 0.84, d);
  else if (core <= 0) return -999;
  h += island.peak * Math.pow(core, island.power) * rough;
  if (island.volcano) h -= 260 * smoothstep(0.2, 0.02, d); // the crater
  return island.hill ? h + 12 + island.shelf : h;
}

function rawHeight(x, z) {
  let h = -30 + 9 * fbm(x * 0.0007 + 40, z * 0.0007 + 12, 3);
  let hill = 0;
  for (const island of ISLANDS) {
    const ih = islandHeight(island, x, z);
    if (ih === -999) continue;
    if (island.hill) hill = Math.max(hill, ih);
    else h = Math.max(h, ih);
  }
  if (h > 2) h += hill;
  h += (valueNoise(x * 0.012, z * 0.012) - 0.5) * (h > 3 ? 2.2 : 0.8);
  // Level the ground under and around each runway.
  for (const field of AIRFIELDS) {
    const { along, across } = runwayCoords(field, x, z);
    const w =
      smoothstep(field.length / 2 + 430, field.length / 2 + 190, Math.abs(along)) * smoothstep(340, 150, Math.abs(across));
    if (w > 0) h = lerp(h, field.elevation, w);
  }
  // And a terrace for each village square.
  for (const village of VILLAGES) {
    const w = smoothstep(VILLAGE_TERRACE.outer, VILLAGE_TERRACE.inner, Math.hypot(x - village.x, z - village.z));
    if (w > 0) h = lerp(h, village.elevation, w);
  }
  return h;
}

export function buildHeightfield() {
  if (built) return;
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      heights[j * (N + 1) + i] = rawHeight(i * WORLD.cell - WORLD.half, j * WORLD.cell - WORLD.half);
    }
  }
  built = true;
}

// Bilinear height of the terrain at a world position; below the sea it is the sea floor.
export function heightAt(x, z) {
  const gx = clamp((x + WORLD.half) / WORLD.cell, 0, N - 0.001);
  const gz = clamp((z + WORLD.half) / WORLD.cell, 0, N - 0.001);
  const i = Math.floor(gx);
  const j = Math.floor(gz);
  const fx = gx - i;
  const fz = gz - j;
  const k = j * (N + 1) + i;
  const top = heights[k] + (heights[k + 1] - heights[k]) * fx;
  const bottom = heights[k + N + 1] + (heights[k + N + 2] - heights[k + N + 1]) * fx;
  return top + (bottom - top) * fz;
}

// The surface an aircraft meets: the ground, or the sea where the ground is under water.
export const surfaceHeight = (x, z) => Math.max(heightAt(x, z), WORLD.seaLevel);

export function slopeAt(x, z) {
  const e = WORLD.cell * 0.6;
  return Math.hypot(heightAt(x + e, z) - heightAt(x - e, z), heightAt(x, z + e) - heightAt(x, z - e)) / (2 * e);
}

const SAND = [0.87, 0.78, 0.57];
const GRASS_LOW = [0.33, 0.5, 0.22];
const GRASS_HIGH = [0.52, 0.56, 0.27];
const ROCK = [0.5, 0.44, 0.39];
const BASALT = [0.27, 0.22, 0.22];
const ASH = [0.42, 0.26, 0.2];
const SNOW = [0.95, 0.95, 0.97];
const SEABED = [0.78, 0.76, 0.56];
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

function groundColour(x, z, h, slope) {
  if (h < 0.4) return mix3(SEABED, [0.2, 0.34, 0.36], smoothstep(0, -16, h));
  const patch = fbm(x * 0.004, z * 0.004, 3);
  let c = mix3(GRASS_LOW, GRASS_HIGH, clamp(patch * 1.4 - 0.2 + h / 500, 0, 1));
  c = mix3(SAND, c, smoothstep(2.2, 7, h + patch * 3));
  c = mix3(c, ROCK, smoothstep(0.42, 0.8, slope + h / 1400));
  const volcano = ISLANDS[2];
  const ember = smoothstep(2500, 700, Math.hypot(x - volcano.x, z - volcano.z)) * smoothstep(120, 420, h);
  c = mix3(c, mix3(BASALT, ASH, patch), ember);
  if (!ember) c = mix3(c, SNOW, smoothstep(440, 520, h - slope * 60 + patch * 40));
  const shade = 0.9 + 0.2 * valueNoise(x * 0.03, z * 0.03);
  return [c[0] * shade, c[1] * shade, c[2] * shade];
}

// Vertex positions, colours and triangle indices of the whole heightfield.
export function buildTerrainMesh() {
  buildHeightfield();
  const count = (N + 1) * (N + 1);
  const positions = new Float32Array(count * 3);
  const colours = new Float32Array(count * 3);
  for (let j = 0; j <= N; j++) {
    for (let i = 0; i <= N; i++) {
      const k = j * (N + 1) + i;
      const x = i * WORLD.cell - WORLD.half;
      const z = j * WORLD.cell - WORLD.half;
      const h = heights[k];
      positions.set([x, h, z], k * 3);
      colours.set(groundColour(x, z, h, slopeAt(x, z)), k * 3);
    }
  }
  const indices = new Uint32Array(N * N * 6);
  let o = 0;
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const a = j * (N + 1) + i;
      const b = a + 1;
      const c = a + N + 1;
      const d = c + 1;
      if ((i + j) & 1) indices.set([a, c, b, b, c, d], o);
      else indices.set([a, c, d, a, d, b], o);
      o += 6;
    }
  }
  return { positions, colours, indices };
}

// The heightfield near sea level as bytes, for the water shader's shallows and surf (-32 m to +32 m).
export function buildDepthTexture() {
  buildHeightfield();
  const bytes = new Uint8Array((N + 1) * (N + 1));
  for (let k = 0; k < bytes.length; k++) bytes[k] = clamp(Math.round(((heights[k] + 32) / 64) * 255), 0, 255);
  return { bytes, size: N + 1 };
}
