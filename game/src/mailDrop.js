// Mail sacks: released from the hatch, they keep the aircraft's speed, fall, and are scored by how close
// to a village's bullseye they land. Low and slow is accurate; high and fast scatters the post.

import { GRAVITY } from './config.js';
import { headingVector } from './math3d.js';
import { heightAt } from './terrain.js';
import { DROP_TARGET } from './villages.js';

export function releaseSack(aircraft, wind) {
  const dir = headingVector(aircraft.heading);
  const horizontal = Math.cos(aircraft.climbAngle) * aircraft.speed;
  return {
    position: [aircraft.position[0], aircraft.position[1] - 1.2, aircraft.position[2]],
    velocity: [dir[0] * horizontal + wind[0], aircraft.verticalSpeed - 1.5, dir[2] * horizontal + wind[2]],
    age: 0,
    landed: null,
  };
}

// Moves a falling sack; sets sack.landed = { x, z, inSea } when it reaches the surface.
export function stepSack(sack, dt) {
  if (sack.landed) return;
  const drag = Math.exp(-0.35 * dt);
  sack.velocity[0] *= drag;
  sack.velocity[2] *= drag;
  sack.velocity[1] = Math.max(sack.velocity[1] - GRAVITY * dt, -42);
  for (let k = 0; k < 3; k++) sack.position[k] += sack.velocity[k] * dt;
  sack.age += dt;
  const ground = heightAt(sack.position[0], sack.position[2]);
  if (sack.position[1] <= Math.max(ground, 0)) {
    sack.position[1] = Math.max(ground, 0) + 0.4;
    sack.landed = { x: sack.position[0], z: sack.position[2], inSea: ground < 0.3 };
  }
}

// Points and a word for a sack that landed `metres` from the bullseye; null when it missed the square.
export function scoreDrop(metres) {
  if (metres <= DROP_TARGET.bullseye) return { points: 300, word: 'Bullseye' };
  if (metres <= DROP_TARGET.inner) return { points: 220, word: 'On the square' };
  if (metres <= DROP_TARGET.outer) return { points: 140, word: 'Delivered' };
  if (metres <= DROP_TARGET.outer * 2) return { points: 50, word: 'In the street' };
  return null;
}
