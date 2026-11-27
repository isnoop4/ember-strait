// A demonstration pilot. It flies the hangar's backdrop flight, and with ?pilot=auto in the address it
// flies a whole mission by the book: take off, steer to each ring or village, fly the approach on a
// three-degree slope, flare and brake. Handy for checking that every mission can be finished.

import { fieldById, runwayCoords, runwayPoint } from './airfields.js';
import { PIPIT } from './config.js';
import { clamp, headingOf, wrapPi } from './math3d.js';
import { releaseSack, stepSack } from './mailDrop.js';
import { currentTarget, objectivesDone } from './missions.js';

const SLOPE = Math.tan((3.2 * Math.PI) / 180);
const FINAL = 2300; // metres from the threshold out to the fix where the pilot turns final
const FUMES_LITRES = 12; // below this there is no fuel to fly round to the far end

export function createAutopilot() {
  return { phase: 'enroute', direction: 0, extending: false, wantsDrop: false, wantsFlaps: null };
}

// Bank towards a point, judged by the track over the ground so that the wind does not carry her wide.
function steer(aircraft, x, z, wind, gain = 1.7) {
  const track = headingOf(Math.sin(aircraft.heading) * aircraft.speed + wind[0], -Math.cos(aircraft.heading) * aircraft.speed + wind[2]);
  const error = wrapPi(headingOf(x - aircraft.position[0], z - aircraft.position[2]) - track);
  return clamp(error * gain, -0.85, 0.85);
}

function holdAltitude(aircraft, altitude, lookAhead = 420) {
  const wantedClimb = clamp((altitude - aircraft.position[1]) / lookAhead, -0.16, 0.2);
  return clamp((wantedClimb - aircraft.climbAngle) * 7, -1, 1);
}

const holdSpeed = (aircraft, speed) => clamp((speed - aircraft.speed) * 0.6 + (0.55 - aircraft.throttle) * 0.2, -1, 1);

function trialDropError(flight, village) {
  const trial = releaseSack(flight.aircraft, flight.environment.wind);
  for (let k = 0; k < 240 && !trial.landed; k++) stepSack(trial, 0.08);
  return Math.hypot(trial.position[0] - village[0], trial.position[2] - village[2]);
}

function flyApproach(pilot, flight, field, controls) {
  const a = flight.aircraft;
  if (!pilot.direction) {
    const w = flight.environment.wind;
    // Land into the wind; but on the last of the fuel take the nearer end straight in, whatever the
    // wind is doing, because the far end is a circuit the tank cannot pay for.
    if (a.airframe.fuel < FUMES_LITRES) pilot.direction = runwayCoords(field, a.position[0], a.position[2]).along > 0 ? -1 : 1;
    else pilot.direction = w[0] * field.dir[0] + w[2] * field.dir[2] <= 0 ? 1 : -1;
    pilot.phase = 'toFix';
  }
  const d = pilot.direction;
  const { along, across } = runwayCoords(field, a.position[0], a.position[2]);
  const toAim = -(along * d) - (field.length / 2 - 130); // metres still to run to the aiming point
  const fix = runwayPoint(field, -d * (field.length / 2 + FINAL));
  if (pilot.phase === 'toFix') {
    controls.roll = steer(a, fix[0], fix[2], flight.environment.wind);
    controls.pitch = holdAltitude(a, field.elevation + 150);
    controls.throttle = holdSpeed(a, 42);
    if (Math.hypot(fix[0] - a.position[0], fix[2] - a.position[2]) < 420) pilot.phase = 'final';
    return;
  }
  // Final: close on the centreline, ride the slope, slow to approach speed with full flap.
  const runwayHeading = Math.atan2(field.dir[0] * d, -field.dir[2] * d);
  const intercept = clamp(-across * d * 0.02, -0.6, 0.6);
  const w = flight.environment.wind;
  const track = headingOf(Math.sin(a.heading) * a.speed + w[0], -Math.cos(a.heading) * a.speed + w[2]);
  controls.roll = clamp(wrapPi(runwayHeading + intercept - track) * 2.4, -0.7, 0.7);
  pilot.wantsFlaps = toAim < 1900 ? 2 : 1;
  const height = a.position[1] - PIPIT.gearHeight - field.elevation;
  if (height > 4.5 && toAim > 0) {
    const slopeAltitude = field.elevation + PIPIT.gearHeight + toAim * SLOPE;
    controls.pitch = holdAltitude(a, slopeAltitude, 160);
    controls.throttle = holdSpeed(a, 33);
  } else {
    // Flare: close the throttle and let her settle at a gentle sink; if she is still high over the
    // aiming point, come down faster first so that she does not float until the wing lets go.
    controls.throttle = -1;
    const sink = clamp(0.6 + (height - 3) * 0.3, 0.6, 2.4);
    controls.pitch = clamp((-sink - a.verticalSpeed) * 0.9, -0.3, 1);
  }
}

// Returns the controls for this instant, and sets pilot.wantsDrop / pilot.wantsFlaps for one-shot actions.
export function flyByTheBook(pilot, flight) {
  const a = flight.aircraft;
  const run = flight.run;
  const controls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, brakes: false };
  pilot.wantsDrop = false;
  pilot.wantsFlaps = null;
  if (a.crashed) return controls;

  if (a.onGround) {
    if (run.touchdown || (objectivesDone(run) && a.airborneTime > 20)) {
      controls.throttle = -1;
      controls.brakes = true;
      const field = run.touchdown ? run.touchdown.field : null;
      if (field) controls.yaw = clamp(-runwayCoords(field, a.position[0], a.position[2]).across * pilot.direction * 0.05, -0.4, 0.4);
      return controls;
    }
    controls.throttle = 1;
    controls.pitch = a.speed > PIPIT.rotate ? 0.55 : 0;
    pilot.wantsFlaps = 1;
    return controls;
  }

  const target = currentTarget(run, a);
  if (!target) {
    // Nothing to do: hold a gentle orbit.
    controls.roll = 0.3;
    controls.pitch = holdAltitude(a, pilot.orbitAltitude || 260);
    controls.throttle = holdSpeed(a, 44);
    return controls;
  }
  if (target.kind === 'runway') {
    flyApproach(pilot, flight, target.field || fieldById(run.mission.landAt[0]), controls);
    return controls;
  }
  pilot.wantsFlaps = 0;
  // No turning until the climb-out has put some air under the wheels.
  controls.roll = a.airborneTime < 7 ? 0 : steer(a, target.position[0], target.position[2], flight.environment.wind);
  if (target.kind === 'drop') {
    controls.pitch = holdAltitude(a, target.position[1] + 75);
    controls.throttle = holdSpeed(a, 38);
    pilot.wantsDrop = trialDropError(flight, target.position) < 8;
    // Overshot the square: fly straight out and come round for another run rather than circle it.
    const range = Math.hypot(target.position[0] - a.position[0], target.position[2] - a.position[2]);
    if (range < 450 && Math.abs(controls.roll) > 0.8) pilot.extending = true;
    if (range > 1000) pilot.extending = false;
    if (pilot.extending) controls.roll = 0;
  } else {
    controls.pitch = holdAltitude(a, target.position[1], 300);
    controls.throttle = holdSpeed(a, a.airborneTime < 12 ? 60 : 47);
  }
  return controls;
}
