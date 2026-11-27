// The two airfields of the Ember Strait and the geometry of their runways: where the centreline runs,
// how far a point is along and across it, and what kind of surface the wheels are on.

import { DEG } from './math3d.js';

export const AIRFIELDS = [
  { id: 'CDR', name: 'Cinder Field', x: -100, z: -650, elevation: 14, heading: 90, length: 1000, width: 30 },
  { id: 'TRN', name: 'Tern Key Strip', x: 3300, z: 3300, elevation: 9, heading: 140, length: 620, width: 22 },
];

for (const field of AIRFIELDS) {
  const h = field.heading * DEG;
  field.dir = [Math.sin(h), 0, -Math.cos(h)]; // unit vector along the runway heading
  field.side = [Math.cos(h), 0, Math.sin(h)]; // unit vector to the right of it
  const tens = Math.round(field.heading / 10) % 36 || 36;
  const back = ((tens + 17) % 36) + 1;
  field.designators = [String(tens).padStart(2, '0'), String(back).padStart(2, '0')];
}

export const fieldById = (id) => AIRFIELDS.find((f) => f.id === id);

// Metres along the runway heading and to the right of the centreline, from the runway's midpoint.
export function runwayCoords(field, x, z) {
  const dx = x - field.x;
  const dz = z - field.z;
  return { along: dx * field.dir[0] + dz * field.dir[2], across: dx * field.side[0] + dz * field.side[2] };
}

export function runwayPoint(field, along, across = 0, lift = 0) {
  return [
    field.x + field.dir[0] * along + field.side[0] * across,
    field.elevation + lift,
    field.z + field.dir[2] * along + field.side[2] * across,
  ];
}

// 'runway', 'grass' (the mown strip and apron beside it, safe to roll on) or null.
export function airfieldSurface(x, z) {
  for (const field of AIRFIELDS) {
    const { along, across } = runwayCoords(field, x, z);
    const a = Math.abs(along);
    const c = Math.abs(across);
    if (a <= field.length / 2 && c <= field.width / 2) return { kind: 'runway', field, along, across };
    if (a <= field.length / 2 + 150 && c <= 120) return { kind: 'grass', field, along, across };
  }
  return null;
}

// The landing direction that best matches a heading: +1 along field.dir, -1 against it.
export function landingDirection(field, headingRad) {
  const along = Math.sin(headingRad) * field.dir[0] + -Math.cos(headingRad) * field.dir[2];
  return along >= 0 ? 1 : -1;
}
