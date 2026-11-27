// Deterministic value noise: the terrain, the forests and the sea floor all come from these functions,
// so the archipelago is the same on every machine and in every run.

function hashInt(x, y) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export const hash2 = (x, y) => hashInt(Math.floor(x), Math.floor(y));

export function valueNoise(x, y) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hashInt(xi, yi);
  const b = hashInt(xi + 1, yi);
  const c = hashInt(xi, yi + 1);
  const d = hashInt(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

// Fractal noise in 0..1.
export function fbm(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * valueNoise(x, y);
    norm += amp;
    x = x * 2.03 + 17.1;
    y = y * 2.03 - 9.7;
    amp *= 0.5;
  }
  return sum / norm;
}

// Ridged noise in 0..1: sharp crests for the Sawtooth range.
export function ridged(x, y, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(valueNoise(x, y) * 2 - 1);
    sum += amp * n * n;
    norm += amp;
    x = x * 2.1 + 5.3;
    y = y * 2.1 + 11.9;
    amp *= 0.5;
  }
  return sum / norm;
}

// A small seeded generator for scattering trees and houses.
export function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
