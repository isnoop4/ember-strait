// The flight model: a point-mass aircraft steered by load factor and bank. Thrust, drag and gravity set
// the airspeed; the wing can only pull as hard as the airspeed allows, so slow, tight turns stall; fuel
// and damage come from the airframe. Also the ground roll, the take-off and the moment of touchdown.

import { addDamage, burnFuel, createAirframe, damageDrag, enginePower, isWrecked } from './airframe.js';
import { airfieldSurface, landingDirection } from './airfields.js';
import { GRAVITY, PIPIT } from './config.js';
import { clamp, damp, headingVector, lerp, wrapPi } from './math3d.js';
import { heightAt } from './terrain.js';

export function createAircraft(spawn) {
  return {
    position: [spawn.x, spawn.y, spawn.z],
    heading: spawn.heading, // radians clockwise from north
    climbAngle: 0, // flight path angle
    attitude: 0, // nose attitude shown to the pilot: path plus angle of attack
    roll: 0,
    speed: spawn.speed || 0,
    throttle: spawn.throttle ?? 0,
    flaps: spawn.flaps || 0, // 0 up, 1 take-off, 2 landing
    onGround: !!spawn.onGround,
    brakes: false,
    stalled: false,
    stallClock: 99, // seconds since the wing last stalled
    loadFactor: 1,
    verticalSpeed: 0,
    turnRate: 0,
    rpm: 0.2,
    propAngle: 0,
    airborneTime: 0,
    airframe: createAirframe(spawn.fuel, spawn.damage),
    crashed: null,
  };
}

export const stallSpeed = (aircraft) => lerp(PIPIT.stallClean, PIPIT.stallFullFlap, aircraft.flaps / 2);

function crash(aircraft, cause, events) {
  aircraft.crashed = {
    cause: aircraft.stallClock < 4 && cause === 'terrain' ? 'stall' : cause,
    speed: aircraft.speed,
    sink: -aircraft.verticalSpeed,
    roll: aircraft.roll,
    position: aircraft.position.slice(),
  };
  events.push({ type: 'crash', ...aircraft.crashed });
}

function thrustAcceleration(aircraft) {
  const fade = 1 - PIPIT.thrustFade * clamp(aircraft.speed / PIPIT.topSpeed, 0, 1.4);
  return aircraft.throttle * enginePower(aircraft.airframe) * PIPIT.maxThrustAccel * fade;
}

function dragDeceleration(aircraft, loadFactor) {
  const v = aircraft.speed;
  const parasite = PIPIT.parasiteDrag * v * v * (1 + PIPIT.flapDrag * (aircraft.flaps / 2)) * damageDrag(aircraft.airframe);
  return parasite + (PIPIT.inducedDrag * loadFactor * loadFactor) / Math.max(v * v, 150);
}

function flyAirborne(aircraft, controls, wind, dt, events) {
  const v = Math.max(aircraft.speed, 8);
  const vs = stallSpeed(aircraft);
  const authority = clamp(v / 36, 0.3, 1.15);
  aircraft.roll = damp(aircraft.roll, controls.roll * PIPIT.maxBank, PIPIT.rollRate * authority, dt);

  // The pilot asks for a load factor; the wing delivers what the airspeed allows.
  const cosClimb = Math.cos(aircraft.climbAngle);
  const trim = cosClimb / Math.max(Math.cos(aircraft.roll), 0.5);
  const asked = trim + (controls.pitch > 0 ? controls.pitch * PIPIT.pullG : controls.pitch * PIPIT.pushG) * authority;
  const available = (v / vs) * (v / vs);
  const n = clamp(Math.min(asked, available), -0.6, 3.6);
  aircraft.stalled = v < vs * 1.02 || asked > available + 0.9;
  if (aircraft.stalled && aircraft.stallClock > 3) events.push({ type: 'stall' });
  aircraft.stallClock = aircraft.stalled ? 0 : aircraft.stallClock + dt;
  aircraft.loadFactor = n;

  let climbRate = (GRAVITY * (n * Math.cos(aircraft.roll) - cosClimb)) / v;
  aircraft.turnRate = (GRAVITY * n * Math.sin(aircraft.roll)) / (v * Math.max(cosClimb, 0.3)) + controls.yaw * 0.22 * authority;
  if (aircraft.stalled) {
    climbRate -= 0.22;
    aircraft.roll += Math.sin(aircraft.airborneTime * 9) * 0.5 * dt; // buffet
  }
  aircraft.climbAngle = clamp(aircraft.climbAngle + climbRate * dt, -1.25, 1.05);
  aircraft.heading = wrapPi(aircraft.heading + aircraft.turnRate * dt);
  aircraft.speed = Math.max(v + (thrustAcceleration(aircraft) - dragDeceleration(aircraft, n) - GRAVITY * Math.sin(aircraft.climbAngle)) * dt, 6);

  const angleOfAttack = clamp(0.2 * n * (vs / v) * (vs / v) - 0.02, -0.06, 0.3);
  aircraft.attitude = aircraft.climbAngle + angleOfAttack;

  const dir = headingVector(aircraft.heading);
  const horizontal = Math.cos(aircraft.climbAngle) * aircraft.speed;
  const vx = dir[0] * horizontal + wind[0];
  const vy = Math.sin(aircraft.climbAngle) * aircraft.speed;
  const vz = dir[2] * horizontal + wind[2];
  aircraft.position[0] += vx * dt;
  aircraft.position[1] += vy * dt;
  aircraft.position[2] += vz * dt;
  aircraft.verticalSpeed = vy;
  aircraft.airborneTime += dt;

  if (aircraft.speed > PIPIT.neverExceed) addDamage(aircraft.airframe, (aircraft.speed - PIPIT.neverExceed) * 0.02 * dt, 'overspeed');
  meetTheGround(aircraft, events);
}

// Called while airborne: decides between flying on, a touchdown and a crash.
function meetTheGround(aircraft, events) {
  const [x, y, z] = aircraft.position;
  const ground = heightAt(x, z);
  if (y - PIPIT.gearHeight > Math.max(ground, 0)) return;
  if (ground < 0.3) return crash(aircraft, 'water', events);
  const surface = airfieldSurface(x, z);
  const sink = -aircraft.verticalSpeed;
  if (!surface) return crash(aircraft, 'terrain', events);
  // Past three times the gear's limit it is no longer a landing at all.
  if (sink > PIPIT.gearCollapse * 3) return crash(aircraft, 'terrain', events);
  if (sink > PIPIT.gearCollapse) return crash(aircraft, 'hard', events);
  if (Math.abs(aircraft.roll) > 0.3) return crash(aircraft, 'wingstrike', events);
  if (aircraft.climbAngle < -0.2) return crash(aircraft, 'nose', events);

  if (sink > PIPIT.hardLanding) {
    addDamage(aircraft.airframe, ((sink - PIPIT.hardLanding) / (PIPIT.gearCollapse - PIPIT.hardLanding)) * 0.45, 'hard landing');
  }
  const direction = landingDirection(surface.field, aircraft.heading);
  const runwayHeading = Math.atan2(surface.field.dir[0] * direction, -surface.field.dir[2] * direction);
  events.push({
    type: 'touchdown',
    sink,
    speed: aircraft.speed,
    roll: aircraft.roll,
    surface: surface.kind,
    field: surface.field,
    across: surface.across,
    // Metres past the threshold the pilot was landing over.
    pastThreshold: surface.field.length / 2 + surface.along * direction,
    headingError: wrapPi(aircraft.heading - runwayHeading),
  });
  aircraft.onGround = true;
  aircraft.position[1] = ground + PIPIT.gearHeight;
  aircraft.climbAngle = 0;
  aircraft.verticalSpeed = 0;
  aircraft.stalled = false;
}

function rollOnGround(aircraft, controls, dt, events) {
  const [x, , z] = aircraft.position;
  const ground = heightAt(x, z);
  if (ground < 0.3) return crash(aircraft, 'water', events);
  const surface = airfieldSurface(x, z);
  if (!surface && aircraft.speed > 13) return crash(aircraft, 'offfield', events);

  aircraft.roll = damp(aircraft.roll, 0, 7, dt);
  aircraft.brakes = controls.brakes;
  const steer = clamp(controls.roll + controls.yaw, -1, 1);
  aircraft.turnRate = steer * 0.55 * clamp(aircraft.speed / 9, 0.12, 1) * (aircraft.speed > 0.3 ? 1 : 0);
  aircraft.heading = wrapPi(aircraft.heading + aircraft.turnRate * dt);

  let friction = !surface ? 6.5 : surface.kind === 'runway' ? PIPIT.rollingFriction : PIPIT.rollingFriction * 2.4;
  if (controls.brakes) friction += PIPIT.brakeDecel;
  const push = thrustAcceleration(aircraft) - dragDeceleration(aircraft, 0);
  aircraft.speed = Math.max(0, aircraft.speed + (push - (aircraft.speed > 0.05 || push > friction ? friction : push)) * dt);

  const rotating = controls.pitch > 0.15 && aircraft.speed > PIPIT.rotate * 0.85;
  aircraft.attitude = damp(aircraft.attitude, rotating ? 0.13 * controls.pitch : 0, 4, dt);
  const dir = headingVector(aircraft.heading);
  aircraft.position[0] += dir[0] * aircraft.speed * dt;
  aircraft.position[2] += dir[2] * aircraft.speed * dt;
  aircraft.position[1] = heightAt(aircraft.position[0], aircraft.position[2]) + PIPIT.gearHeight;
  aircraft.verticalSpeed = 0;
  aircraft.loadFactor = 1;

  if ((rotating && aircraft.speed >= PIPIT.rotate) || aircraft.speed > PIPIT.rotate * 1.35) {
    aircraft.onGround = false;
    aircraft.climbAngle = 0.07;
    aircraft.airborneTime = 0;
    events.push({ type: 'liftoff', speed: aircraft.speed });
  }
}

// Advances the aircraft by dt seconds. controls: { pitch, roll, yaw, throttle } in -1..1, brakes.
// Returns the events of this step: stall, liftoff, touchdown, crash.
export function stepAircraft(aircraft, controls, wind, dt) {
  const events = [];
  if (aircraft.crashed) return events;
  aircraft.throttle = clamp(aircraft.throttle + controls.throttle * 0.6 * dt, 0, 1);
  burnFuel(aircraft.airframe, aircraft.throttle, dt);
  const spin = aircraft.airframe.engineOut ? clamp(aircraft.speed / 160, 0, 0.3) : 0.22 + 0.78 * aircraft.throttle;
  aircraft.rpm = damp(aircraft.rpm, spin, 2.5, dt);
  aircraft.propAngle = (aircraft.propAngle + aircraft.rpm * 42 * dt) % (Math.PI * 2);
  if (aircraft.onGround) rollOnGround(aircraft, controls, dt, events);
  else flyAirborne(aircraft, controls, wind, dt, events);
  if (!aircraft.crashed && isWrecked(aircraft.airframe)) crash(aircraft, 'structural', events);
  return events;
}
