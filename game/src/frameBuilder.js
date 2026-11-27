// Turns the state of a flight into the list of things the renderer draws this frame: the scenery, the
// aircraft and its propeller, the rings, falling mail, lamps, shadow and particles.

import { drawEffects } from './effects.js';
import { buildPipitMesh, buildPropellerMesh, propellerMatrix } from './gl/aircraftModel.js';
import { MeshBuilder } from './gl/meshBuilder.js';
import { SpriteBatch, SHAPE } from './gl/spriteBatch.js';
import { drawAircraftLights, drawLamps, drawPropDisc } from './lamps.js';
import { bodyAxes, mat4FromAxes, mat4Identity } from './math3d.js';
import { buildRingMeshes, ringModelMatrix } from './ringCourse.js';
import { buildScenery } from './scenery.js';
import { buildDepthTexture, buildHeightfield, buildTerrainMesh, heightAt, surfaceHeight } from './terrain.js';

function buildSackMesh() {
  const b = new MeshBuilder();
  b.box(0, 0, 0, 1.5, 1.2, 2, [0.72, 0.56, 0.34], 0, [0.88, 0.27, 0.12]);
  return b.build();
}

// Builds the heightfield and every mesh once, and hands them to the renderer.
export function buildWorld(renderer) {
  buildHeightfield();
  renderer.setTerrain(buildTerrainMesh());
  renderer.setDepthMap(buildDepthTexture());
  const scenery = buildScenery();
  const rings = buildRingMeshes();
  return {
    scenery,
    sceneryMesh: renderer.createMesh(scenery.mesh),
    pipit: renderer.createMesh(buildPipitMesh()),
    propeller: renderer.createMesh(buildPropellerMesh()),
    ring: renderer.createMesh(rings.solid),
    ringGlow: renderer.createMesh(rings.glow),
    sack: renderer.createMesh(buildSackMesh()),
    sprites: new SpriteBatch(),
    identity: mat4Identity(),
  };
}

const RING_TINTS = { next: [1.25, 1.1, 0.8], later: [0.75, 0.62, 0.5], passed: [0.5, 1.6, 0.6], clipped: [1.6, 0.4, 0.3], missed: [0.5, 0.5, 0.55] };

function addRings(world, run, time, solids, glows) {
  run.rings.forEach((ring, k) => {
    if (ring.state !== 'ahead') {
      // A ring just flown swells and fades.
      if (ring.stateClock > 0.7) return;
      const t = ring.stateClock / 0.7;
      glows.push({ mesh: world.ring, model: ringModelMatrix(ring, 1 + t * 0.5), tint: RING_TINTS[ring.state], alpha: 1 - t });
      return;
    }
    const next = k === run.nextRing;
    if (!next && k > run.nextRing + 3) return;
    const model = ringModelMatrix(ring);
    solids.push({ mesh: world.ring, model, tint: next ? RING_TINTS.next : RING_TINTS.later, gloss: 0.4 });
    glows.push({ mesh: world.ringGlow, model, tint: [1, 1, 1], alpha: next ? 0.2 + 0.1 * Math.sin(time * 5) : 0.06 });
  });
}

function addShadow(sprites, aircraft, environment) {
  const ground = heightAt(aircraft.position[0], aircraft.position[2]);
  if (ground < 0.3) return;
  const agl = aircraft.position[1] - ground;
  // The shadow slides away from the sun as the aircraft climbs.
  const sun = environment.sunDir;
  const reach = Math.min(agl / Math.max(sun[1], 0.15), 400);
  const x = aircraft.position[0] - sun[0] * reach, z = aircraft.position[2] - sun[2] * reach;
  const y = surfaceHeight(x, z) + 0.55;
  const fade = Math.max(0, 1 - agl / 260);
  if (fade <= 0) return;
  sprites.groundDecal([x, y, z], 5.6, 1.3, aircraft.heading, [0, 0, 0], 0.5 * fade);
  sprites.groundDecal([x, y, z], 0.9, 4.2, aircraft.heading, [0, 0, 0], 0.5 * fade);
}

// view: what describeFlight returned. Returns the frame for Renderer.render.
export function buildFrame(world, flight, view, time) {
  const { aircraft } = flight;
  const camera = view.camera;
  const solids = [{ mesh: world.sceneryMesh, model: world.identity, gloss: 0.1 }];
  const glows = [];
  const sprites = world.sprites;
  sprites.begin(camera.right, camera.up);
  const lampLevel = flight.environment.lampLevel;

  addRings(world, flight.run, time, solids, glows);
  const axes = bodyAxes(aircraft.heading, aircraft.attitude, aircraft.roll);
  const cockpit = view.view === 'cockpit';
  if (!aircraft.crashed) {
    addShadow(sprites, aircraft, flight.environment);
    if (!cockpit) {
      const model = mat4FromAxes(axes.right, axes.up, axes.forward, aircraft.position);
      solids.push({ mesh: world.pipit, model, gloss: 0.55 });
      if (aircraft.rpm < 0.5) solids.push({ mesh: world.propeller, model: propellerMatrix(model, aircraft.propAngle), gloss: 0.3 });
      drawPropDisc(sprites, aircraft, axes);
      drawAircraftLights(sprites, aircraft, axes, lampLevel, time);
    }
  }
  if (aircraft.crashed && aircraft.crashed.cause !== 'water') {
    // The wreck: nose in the dirt, one wing down, scorched.
    const wreck = bodyAxes(aircraft.heading, -0.3, 0.45);
    const rest = [aircraft.position[0], surfaceHeight(aircraft.position[0], aircraft.position[2]) + 1.1, aircraft.position[2]];
    solids.push({ mesh: world.pipit, model: mat4FromAxes(wreck.right, wreck.up, wreck.forward, rest), gloss: 0, tint: [0.34, 0.3, 0.28] });
  }
  for (const sack of flight.sacks) {
    const s = sack.landed ? 0 : sack.age * 3;
    solids.push({ mesh: world.sack, model: mat4FromAxes([Math.cos(s), 0, Math.sin(s)], [0, 1, 0], [Math.sin(s), 0, -Math.cos(s)], sack.position), gloss: 0 });
  }
  drawLamps(sprites, world.scenery, camera.eye, lampLevel, time);
  drawEffects(flight.effects, sprites);
  // Wingtip vapour when the wing is working hard.
  if (!aircraft.crashed && !aircraft.onGround && aircraft.loadFactor > 2.2) {
    for (const s of [-1, 1]) {
      const tip = [0, 1, 2].map((k) => aircraft.position[k] + axes.right[k] * 5.4 * s + axes.up[k] * 1.1 - axes.forward[k] * 1.5);
      sprites.billboard(tip, 0.7, [1, 1, 1], 0.35, SHAPE.PUFF, false);
    }
  }
  return { camera, environment: flight.environment, time, solids, glows, sprites };
}
