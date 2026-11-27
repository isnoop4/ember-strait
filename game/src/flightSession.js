// One flight from start to debrief: owns the aircraft, the mission referee, the camera, the falling mail
// and the particles, steps them together, and turns what happens into sound, effects and HUD notices.

import { enduranceMinutes } from './airframe.js';
import { createCamera, updateCamera } from './chaseCamera.js';
import { PIPIT, UNITS } from './config.js';
import { createEffects, emitCrash, emitDust, emitEngineSmoke, emitPlume, emitSplash, emitTouchdown, emitWreckFire, stepEffects } from './effects.js';
import { environmentFor } from './environment.js';
import { createAircraft, stallSpeed, stepAircraft } from './flightModel.js';
import { papiReading } from './lamps.js';
import { releaseSack, stepSack } from './mailDrop.js';
import { bodyAxes, headingOf, wrap360 } from './math3d.js';
import { createMissionRun, currentTarget, refereeDrop, stepMission } from './missions.js';
import { CRATER } from './scenery.js';
import { surfaceHeight } from './terrain.js';

const STEP = 1 / 120;

export function createFlight(mission) {
  const environment = environmentFor(mission.environment);
  return {
    mission,
    environment,
    aircraft: createAircraft(mission.spawn),
    run: createMissionRun(mission),
    camera: createCamera(),
    effects: createEffects(),
    sacks: [],
    time: 0,
    pending: 0,
    endClock: 0, // seconds since the flight ended, so the crash can play out before the debrief
    crashReport: null,
  };
}

function handleEvents(flight, events, hooks) {
  const { aircraft, effects } = flight;
  for (const event of events) {
    if (event.type === 'touchdown') {
      const fpm = event.sink * UNITS.FPM;
      emitTouchdown(effects, aircraft.position, fpm);
      hooks.audio.touchdown(fpm);
      flight.camera.shake = Math.min(1.5, fpm / 400);
    } else if (event.type === 'crash') {
      const wet = event.cause === 'water';
      emitCrash(effects, aircraft.position, wet);
      hooks.audio.crash();
      flight.camera.shake = 2.5;
      flight.crashReport = event;
    } else if (event.type === 'stall') {
      hooks.notice('Stall: nose down, add power', 'bad');
    } else if (event.type === 'liftoff') {
      hooks.notice(`Airborne at ${Math.round(event.speed * UNITS.KT)} kt`, 'info');
    }
  }
}

export function dropMail(flight, hooks) {
  const { run, aircraft } = flight;
  if (!run.mission.sacks) return;
  if (aircraft.onGround) return hooks.notice('Mail goes out in the air, not on the apron', 'warn');
  if (run.sacksLeft <= 0) return hooks.notice('No sacks left', 'bad');
  run.sacksLeft--;
  flight.sacks.push(releaseSack(aircraft, flight.environment.wind));
  hooks.audio.drop();
}

function stepOnce(flight, controls, hooks) {
  const { aircraft, run, effects } = flight;
  const previous = aircraft.position.slice();
  const ringsBefore = run.nextRing;
  const events = stepAircraft(aircraft, controls, flight.environment.wind, STEP);
  aircraft.yawInput = controls.yaw;
  handleEvents(flight, events, hooks);
  stepMission(run, aircraft, previous, events, STEP);
  if (run.nextRing !== ringsBefore) hooks.audio.ring(run.rings[ringsBefore].state === 'passed');
  for (const sack of flight.sacks) {
    if (sack.landed) continue;
    stepSack(sack, STEP);
    if (sack.landed) {
      const before = run.drops.filter((d) => d.result).length;
      refereeDrop(run, sack.landed);
      if (sack.landed.inSea) emitSplash(effects, sack.position);
      else emitDust(effects, sack.position);
      if (run.drops.filter((d) => d.result).length > before) hooks.audio.delivered();
    }
  }
  for (const notice of run.notices.splice(0)) hooks.notice(notice.text, notice.tone);
}

// Advances the flight by dt seconds of real time in fixed steps.
export function stepFlight(flight, controls, dt, hooks) {
  flight.pending = Math.min(flight.pending + dt, 0.1);
  while (flight.pending >= STEP) {
    flight.pending -= STEP;
    flight.time += STEP;
    if (!flight.run.outcome) stepOnce(flight, controls, hooks);
    else flight.endClock += STEP;
  }
  const { aircraft, effects } = flight;
  emitPlume(effects, CRATER, flight.environment.wind, dt);
  if (!aircraft.crashed) {
    const axes = bodyAxes(aircraft.heading, aircraft.attitude, aircraft.roll);
    const nose = [0, 1, 2].map((k) => aircraft.position[k] + axes.forward[k] * 2.9 - axes.up[k] * 0.4);
    emitEngineSmoke(effects, nose, aircraft.airframe.damage, dt);
  } else if (flight.crashReport.cause !== 'water') {
    emitWreckFire(effects, aircraft.position, dt);
  }
  stepEffects(effects, dt);
}

// Where a sack let go now would come down, found by flying a trial sack ahead of time.
function predictDrop(flight) {
  const trial = releaseSack(flight.aircraft, flight.environment.wind);
  for (let k = 0; k < 240 && !trial.landed; k++) stepSack(trial, 0.08);
  return trial.landed ? trial.position : null;
}

// Everything the HUD and the frame builder need to show this instant of the flight.
export function describeFlight(flight, aspect, dt) {
  const { aircraft, run, environment } = flight;
  const camera = updateCamera(flight.camera, aircraft, aspect, dt, flight.time);
  const target = run.outcome ? null : currentTarget(run, aircraft);
  const agl = aircraft.position[1] - PIPIT.gearHeight - surfaceHeight(aircraft.position[0], aircraft.position[2]);
  const sinkTime = aircraft.verticalSpeed < -1 ? agl / -aircraft.verticalSpeed : 99;
  const fuelFraction = aircraft.airframe.fuel / PIPIT.tankLitres;
  let papi = null;
  if (target && target.kind === 'runway' && !aircraft.onGround) {
    // The slope lamps of the runway end the aircraft is pointing at.
    for (const candidate of flight.papis || []) {
      if (candidate.field !== target.field) continue;
      const reading = papiReading(candidate, aircraft.position);
      const facing = Math.sin(aircraft.heading) * candidate.field.dir[0] * candidate.dirSign - Math.cos(aircraft.heading) * candidate.field.dir[2] * candidate.dirSign;
      if (reading && reading.distance < 4500 && facing > 0.5) papi = reading;
    }
  }
  return {
    aircraft,
    run,
    environment,
    camera,
    target,
    view: flight.camera.mode,
    agl,
    stallSpeed: stallSpeed(aircraft),
    headingDeg: wrap360((aircraft.heading * 180) / Math.PI),
    bugDeg: target ? wrap360((headingOf(target.position[0] - aircraft.position[0], target.position[2] - aircraft.position[2]) * 180) / Math.PI) : null,
    enduranceMin: enduranceMinutes(aircraft.airframe, aircraft.throttle),
    dropPoint: run.mission.sacks && run.sacksLeft > 0 && !aircraft.onGround && !run.outcome ? predictDrop(flight) : null,
    papi,
    warnings: {
      stall: aircraft.stalled && !aircraft.onGround,
      pullUp: !aircraft.onGround && sinkTime < 4 && agl > 3 && !(target && target.kind === 'runway' && agl < 60 && aircraft.verticalSpeed > -5),
      overspeed: aircraft.speed > PIPIT.neverExceed - 4,
      lowFuel: fuelFraction < 0.12,
      engineOut: aircraft.airframe.engineOut,
    },
  };
}
