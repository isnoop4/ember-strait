// Particles: the volcano's plume, engine smoke from a damaged aircraft, dust and tyre smoke on touchdown,
// spray, and the fireball of a crash. Each is a soft sprite that drifts, grows and fades.

import { SHAPE } from './gl/spriteBatch.js';

const LIMIT = 900;

export function createEffects() {
  return { particles: [], plumeClock: 0, smokeClock: 0 };
}

function spawn(effects, position, velocity, life, size, growth, colour, alpha, additive = false) {
  if (effects.particles.length >= LIMIT) effects.particles.shift();
  effects.particles.push({ position: position.slice(), velocity, life, age: 0, size, growth, colour, alpha, additive });
}

const spread = (amount) => (Math.random() - 0.5) * 2 * amount;

export function emitPlume(effects, crater, wind, dt) {
  effects.plumeClock += dt;
  while (effects.plumeClock > 0.16) {
    effects.plumeClock -= 0.16;
    const p = [crater.x + spread(70), crater.y + 20, crater.z + spread(70)];
    spawn(effects, p, [wind[0] * 2 + spread(3), 20 + Math.random() * 9, wind[2] * 2 + spread(3)], 24, 55, 16, [0.5, 0.42, 0.42], 0.5);
    if (Math.random() < 0.5) spawn(effects, p, [spread(6), 26, spread(6)], 2.6, 40, 10, [1, 0.42, 0.1], 0.5, true);
  }
}

export function emitEngineSmoke(effects, position, damage, dt) {
  if (damage < 0.3) return;
  effects.smokeClock += dt;
  const gap = 0.09 - damage * 0.05;
  while (effects.smokeClock > gap) {
    effects.smokeClock -= gap;
    const shade = 0.34 - damage * 0.22;
    spawn(effects, position, [spread(1.2), 1.5 + spread(1), spread(1.2)], 2.4, 0.9, 2.6, [shade, shade, shade], 0.4 + damage * 0.3);
  }
}

export function emitTouchdown(effects, position, sinkFpm) {
  const count = Math.min(6 + Math.floor(sinkFpm / 40), 26);
  for (let k = 0; k < count; k++) {
    spawn(effects, [position[0] + spread(1.6), position[1] - 1.3, position[2] + spread(1.6)], [spread(4), 1 + Math.random() * 2, spread(4)], 1.5, 0.8, 2.2, [0.86, 0.84, 0.8], 0.5);
  }
}

export function emitCrash(effects, position, onWater) {
  for (let k = 0; k < 46; k++) {
    const v = [spread(22), Math.random() * 26, spread(22)];
    if (onWater) spawn(effects, position, v, 2.2, 2.5, 5, [0.92, 0.97, 1], 0.7);
    else {
      spawn(effects, position, v, 1.2 + Math.random(), 3, 9, [1, 0.5 + Math.random() * 0.3, 0.12], 0.9, true);
      spawn(effects, position, [v[0] * 0.4, 6 + v[1] * 0.5, v[2] * 0.4], 5 + Math.random() * 3, 4, 6, [0.13, 0.12, 0.12], 0.75);
    }
  }
}

// A burning wreck: flames at the nose and a column of black smoke.
export function emitWreckFire(effects, position, dt) {
  effects.smokeClock += dt;
  while (effects.smokeClock > 0.07) {
    effects.smokeClock -= 0.07;
    const at = [position[0] + spread(1.5), position[1], position[2] + spread(1.5)];
    spawn(effects, at, [spread(1), 3 + Math.random() * 2, spread(1)], 0.9, 1.6, 1.5, [1, 0.55 + Math.random() * 0.25, 0.15], 0.8, true);
    spawn(effects, at, [spread(1.5), 6 + Math.random() * 3, spread(1.5)], 7, 2, 2.6, [0.1, 0.1, 0.1], 0.7);
  }
}

export function emitSplash(effects, position) {
  for (let k = 0; k < 10; k++) spawn(effects, position, [spread(4), 4 + Math.random() * 6, spread(4)], 1.1, 0.7, 2, [0.92, 0.97, 1], 0.7);
}

export function emitDust(effects, position) {
  for (let k = 0; k < 8; k++) spawn(effects, position, [spread(3), 1 + Math.random() * 3, spread(3)], 1.4, 0.8, 2.4, [0.82, 0.74, 0.6], 0.6);
}

export function stepEffects(effects, dt) {
  const alive = [];
  for (const p of effects.particles) {
    p.age += dt;
    if (p.age >= p.life) continue;
    p.position[0] += p.velocity[0] * dt;
    p.position[1] += p.velocity[1] * dt;
    p.position[2] += p.velocity[2] * dt;
    p.velocity[1] -= (p.additive ? 0 : 0.4) * dt;
    p.size += p.growth * dt;
    alive.push(p);
  }
  effects.particles = alive;
}

export function drawEffects(effects, batch) {
  for (const p of effects.particles) {
    const t = p.age / p.life;
    const fade = Math.min(t * 8, 1) * (1 - t) * (1 - t);
    batch.billboard(p.position, p.size, p.colour, p.alpha * fade, p.additive ? SHAPE.LIGHT : SHAPE.PUFF, p.additive);
  }
}
