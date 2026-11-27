// The Pipit: a high-wing, single-engine mail plane on tricycle gear, built from lofted and boxed parts.
// Local axes: +x right wing, +y up, -z nose. Also exports where its lights, propeller and wheels sit.

import { MeshBuilder } from './meshBuilder.js';
import { mat4Multiply } from '../math3d.js';

const CREAM = [0.95, 0.91, 0.82];
const VERMILION = [0.88, 0.27, 0.12];
const TEAL = [0.06, 0.34, 0.4];
const GLASS = [0.1, 0.17, 0.24];
const METAL = [0.62, 0.64, 0.67];
const TYRE = [0.09, 0.09, 0.1];
const DARK = [0.16, 0.17, 0.2];

export const PIPIT_POINTS = {
  propHub: [0, 0, -4.02],
  propRadius: 1.12,
  navLeft: [-5.45, 1.16, -0.2],
  navRight: [5.45, 1.16, -0.2],
  tailLight: [0, 0.34, 4.62],
  beacon: [0, 1.98, 4.3],
  landingLight: [0, -0.62, -3.2],
  exhaust: [0.42, -0.5, -2.9],
  pilotEye: [-0.22, 0.52, -0.95],
};

const FUSELAGE = [
  { z: -3.58, halfWidth: 0.3, halfHeight: 0.3, y: 0 },
  { z: -3.3, halfWidth: 0.55, halfHeight: 0.52, y: 0 },
  { z: -2.3, halfWidth: 0.62, halfHeight: 0.62, y: 0.04 },
  { z: -1.25, halfWidth: 0.64, halfHeight: 0.8, y: 0.18 },
  { z: 0.25, halfWidth: 0.62, halfHeight: 0.82, y: 0.2 },
  { z: 1.3, halfWidth: 0.54, halfHeight: 0.68, y: 0.16 },
  { z: 2.7, halfWidth: 0.4, halfHeight: 0.48, y: 0.14 },
  { z: 4.25, halfWidth: 0.17, halfHeight: 0.25, y: 0.2 },
  { z: 4.6, halfWidth: 0.03, halfHeight: 0.05, y: 0.22 },
];

// Paint scheme of the fuselage panels: vermilion cowl, cream body, glazing, a cheat line and a teal belly.
function fuselagePaint(station, side, sides) {
  const angle = ((side + 0.5) / sides) * 360; // 0 top, 90 right, 180 belly, 270 left
  const flank = angle > 180 ? 360 - angle : angle;
  if (station <= 1) return [station === 0 ? METAL : VERMILION];
  if (station === 2 && flank < 75) return [GLASS];
  if (station === 3 && flank > 32 && flank < 100) return [GLASS];
  if (flank > 135) return [TEAL];
  if (flank > 100) return [VERMILION];
  return [CREAM];
}

// One tapered wing or tail surface from root to tip; each end is {x, y, leading, trailing, thickness}.
function addPanel(b, root, tip, colour, topColour = colour) {
  const corner = (e, z, dy) => [e.x, e.y + dy * e.thickness * 0.5, z];
  b.hexahedron(
    [
      corner(root, root.leading, -1), corner(root, root.trailing, -1), corner(tip, tip.trailing, -1), corner(tip, tip.leading, -1),
      corner(root, root.leading, 1), corner(root, root.trailing, 1), corner(tip, tip.trailing, 1), corner(tip, tip.leading, 1),
    ],
    colour, 0, topColour,
  );
}

const between = (a, b, t) => ({
  x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t,
  leading: a.leading + (b.leading - a.leading) * t, trailing: a.trailing + (b.trailing - a.trailing) * t,
  thickness: a.thickness + (b.thickness - a.thickness) * t,
});

function addWings(b) {
  for (const s of [-1, 1]) {
    const root = { x: s * 0.3, y: 1.0, leading: -1.08, trailing: 0.56, thickness: 0.22 };
    const tip = { x: s * 5.45, y: 1.2, leading: -0.74, trailing: 0.38, thickness: 0.1 };
    const band = between(root, tip, 0.16);
    const outer = between(root, tip, 0.8);
    addPanel(b, root, band, TEAL);
    addPanel(b, band, outer, CREAM);
    addPanel(b, outer, tip, VERMILION);
    // Flap and aileron as a darker trailing strip, and the lift strut.
    const flapIn = between(root, tip, 0.1), flapOut = between(root, tip, 0.92);
    addPanel(b, { ...flapIn, leading: flapIn.trailing - 0.02, trailing: flapIn.trailing + 0.3, thickness: 0.07, y: flapIn.y - 0.03 },
      { ...flapOut, leading: flapOut.trailing - 0.02, trailing: flapOut.trailing + 0.22, thickness: 0.05, y: flapOut.y - 0.02 }, [0.84, 0.8, 0.72]);
    b.tube([s * 0.6, -0.4, -0.3], [s * 2.75, 1.0, -0.32], 0.055, 0.045, 5, METAL, 0, false);
    b.tube([s * 0.6, -0.4, 0.15], [s * 2.75, 1.0, 0.1], 0.04, 0.035, 5, METAL, 0, false);
  }
}

function addTail(b) {
  for (const s of [-1, 1]) {
    const root = { x: s * 0.06, y: 0.34, leading: 3.4, trailing: 4.4, thickness: 0.1 };
    const tip = { x: s * 2.0, y: 0.38, leading: 3.85, trailing: 4.42, thickness: 0.05 };
    const outer = between(root, tip, 0.78);
    addPanel(b, root, outer, CREAM);
    addPanel(b, outer, tip, VERMILION);
  }
  // Fin and rudder: a swept blade standing on the tail cone.
  const fin = (y, leading, trailing, t) => [[-t, y, leading], [-t, y, trailing], [t, y, trailing], [t, y, leading]];
  b.hexahedron([...fin(0.3, 3.05, 4.5, 0.1), ...fin(1.55, 3.95, 4.62, 0.06)], TEAL);
  b.hexahedron([...fin(1.55, 3.95, 4.62, 0.065), ...fin(1.95, 4.2, 4.66, 0.04)], VERMILION);
  b.hexahedron([...fin(0.45, 4.5, 4.78, 0.035), ...fin(1.5, 4.62, 4.84, 0.025)], CREAM);
}

function addUndercarriage(b) {
  for (const s of [-1, 1]) {
    b.tube([s * 0.5, -0.55, -0.55], [s * 1.28, -1.26, -0.5], 0.075, 0.06, 5, METAL, 0, false);
    b.tube([s * 1.14, -1.3, -0.5], [s * 1.44, -1.3, -0.5], 0.32, 0.32, 10, TYRE);
    b.tube([s * 1.44, -1.3, -0.5], [s * 1.47, -1.3, -0.5], 0.15, 0.13, 8, METAL);
    // Wheel spat.
    b.hexahedron([
      [s * 1.1, -1.2, -1.0], [s * 1.1, -1.2, 0.1], [s * 1.5, -1.2, 0.1], [s * 1.5, -1.2, -1.0],
      [s * 1.16, -0.92, -0.8], [s * 1.16, -0.98, -0.1], [s * 1.44, -0.98, -0.1], [s * 1.44, -0.92, -0.8],
    ], VERMILION);
  }
  b.tube([0, -0.45, -2.75], [0, -1.32, -2.85], 0.06, 0.05, 5, METAL, 0, false);
  b.tube([-0.1, -1.34, -2.85], [0.1, -1.34, -2.85], 0.28, 0.28, 10, TYRE);
}

function addFittings(b) {
  b.tube([0, 0, -3.58], [0, 0, -4.08], 0.29, 0.03, 10, CREAM); // spinner
  b.tube([0.42, -0.42, -3.1], [0.46, -0.55, -2.6], 0.06, 0.06, 5, DARK, 0, false); // exhaust stack
  b.tube([0, 1.02, 0.9], [0, 1.5, 1.15], 0.025, 0.015, 4, DARK, 0, false); // aerial
  b.tube([-3.6, 1.05, -0.9], [-3.6, 1.05, -1.5], 0.025, 0.02, 4, METAL, 0, false); // pitot tube
  b.box(0, 1.14, -0.3, 1.3, 0.1, 1.5, CREAM); // wing centre section over the cabin
  b.box(0, -0.2, 0.9, 0.5, 0.5, 0.9, [0.55, 0.38, 0.22]); // mail hatch
  // Lamps as small glowing blocks; their halos are sprites drawn each frame.
  b.box(-5.45, 1.16, -0.25, 0.1, 0.08, 0.3, [1, 0.15, 0.1], 1);
  b.box(5.45, 1.16, -0.25, 0.1, 0.08, 0.3, [0.1, 1, 0.3], 1);
  b.box(0, 1.98, 4.3, 0.08, 0.1, 0.12, [1, 0.2, 0.15], 1);
}

export function buildPipitMesh() {
  const b = new MeshBuilder();
  b.loft(FUSELAGE, 12, fuselagePaint);
  addWings(b);
  addTail(b);
  addUndercarriage(b);
  addFittings(b);
  return b.build();
}

// Two blades around the hub, drawn only while the engine turns slowly.
export function buildPropellerMesh() {
  const b = new MeshBuilder();
  for (const s of [-1, 1]) {
    b.hexahedron([
      [-0.09, s * 0.12, 0.02], [-0.09, s * 0.12, -0.02], [0.09, s * 0.12, -0.02], [0.09, s * 0.12, 0.02],
      [-0.05, s * 1.05, 0.04], [-0.05, s * 1.05, 0], [0.07, s * 1.05, 0], [0.07, s * 1.05, 0.04],
    ], DARK, 0, [0.95, 0.75, 0.1]);
  }
  return b.build();
}

// Places the propeller on the aircraft's nose at a blade angle.
export function propellerMatrix(aircraftModel, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  const h = PIPIT_POINTS.propHub;
  const local = new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, h[0], h[1], h[2], 1]);
  return mat4Multiply(aircraftModel, local);
}
