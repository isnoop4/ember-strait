// Ember Strait: boots the renderer and the world, then runs the game's loop and its few states:
// hangar (mission board), flying, paused, help and debrief.

import { createAudio } from './audio.js';
import { createAutopilot, flyByTheBook } from './autopilot.js';
import { lookAround, toggleCameraMode } from './chaseCamera.js';
import { PIPIT } from './config.js';
import { readDevOptions } from './devOptions.js';
import { createFlight, describeFlight, dropMail, stepFlight } from './flightSession.js';
import { buildFrame, buildWorld } from './frameBuilder.js';
import { Renderer } from './gl/renderer.js';
import { clearHud, createHud, drawHud, pushNotice } from './hud/hud.js';
import { paintChart } from './hud/minimap.js';
import { createInput, wireLookAround } from './input.js';
import { loadLogbook, recordFlight } from './logbook.js';
import { clamp, damp } from './math3d.js';
import { HANGAR_FLIGHT, MISSIONS, missionById } from './missions.js';
import { createScreens } from './screens.js';

const options = readDevOptions(window.location.search);
const viewCanvas = document.getElementById('view');
const hudCanvas = document.getElementById('hud');
const touchRoot = document.getElementById('touch');

const renderer = new Renderer(viewCanvas);
const world = buildWorld(renderer);
const hud = createHud(hudCanvas, paintChart());
const audio = createAudio();
const input = createInput(window, touchRoot);
wireLookAround(hudCanvas, input.drag);

const game = {
  state: 'hangar', // hangar | flying | paused | help | debrief
  flight: null,
  pilot: createAutopilot(),
  helpFrom: 'hangar',
  time: 0,
};

const hooks = { audio, notice: (text, tone) => pushNotice(hud, text, tone) };
const screens = createScreens(document.getElementById('screen'), onScreenAction);

function openHangar() {
  game.flight = createFlight(HANGAR_FLIGHT);
  game.flight.papis = world.scenery.papis;
  game.flight.camera.lookYaw = 2.5;
  game.flight.camera.sideShift = 7.5;
  game.pilot = createAutopilot();
  game.pilot.orbitAltitude = 300;
  game.state = 'hangar';
  document.body.dataset.state = 'hangar';
  screens.hangar(loadLogbook());
}

function startMission(id) {
  const mission = missionById(id);
  game.flight = createFlight(mission);
  game.flight.papis = world.scenery.papis;
  if (options.view === 'cockpit') game.flight.camera.mode = 'cockpit';
  game.pilot = createAutopilot();
  game.state = 'flying';
  document.body.dataset.state = 'flying';
  hud.notices.length = 0;
  input.reset();
  screens.hide();
  audio.start();
  pushNotice(hud, mission.goals.join('  ·  '), 'info');
  if (mission.spawn.onGround) pushNotice(hud, 'Hold R for full throttle, pull up (S) at 55 kt', 'info');
}

function endFlight() {
  const { run, crashReport } = game.flight;
  game.state = 'debrief';
  document.body.dataset.state = 'debrief';
  const camera = game.flight.camera;
  camera.mode = 'chase';
  // Stand off the nose on the sunlit side, further back and higher for a wreck.
  const sun = game.flight.environment.sunDir;
  const heading = game.flight.aircraft.heading;
  const sunOnRight = sun[0] * Math.cos(heading) + sun[2] * Math.sin(heading) > 0;
  const crashed = run.outcome === 'crashed';
  camera.zoom = crashed ? 1.45 : 1.15;
  camera.lookYaw = sunOnRight ? -2.3 : 2.3;
  camera.lookPitch = crashed ? 0.16 : 0.1;
  camera.sideShift = crashed ? 8 : 6.5;
  if (run.outcome === 'crashed') return screens.crash(run, crashReport);
  const improved = recordFlight(run.mission.id, run.score, run.medal);
  audio.fanfare();
  screens.debrief(run, improved, MISSIONS[MISSIONS.indexOf(run.mission) + 1] || null);
}

function onScreenAction(action, missionId) {
  audio.start();
  audio.click();
  if (action === 'fly') startMission(missionId);
  else if (action === 'restart') startMission(game.flight.mission.id);
  else if (action === 'hangar') openHangar();
  else if (action === 'resume') resume();
  else if (action === 'closeHelp') closeHelp();
}

function resume() {
  game.state = 'flying';
  screens.hide();
}

function closeHelp() {
  if (game.helpFrom === 'hangar') return openHangar();
  game.state = 'paused';
  screens.pause(game.flight.mission);
}

function handleAction(action) {
  const flight = game.flight;
  if (action === 'mute') return pushNotice(hud, audio.toggleMute() ? 'Sound off' : 'Sound on');
  if (game.state === 'flying') {
    if (action === 'flaps') {
      flight.aircraft.flaps = (flight.aircraft.flaps + 1) % 3;
      pushNotice(hud, `Flaps ${['up', 'take-off', 'landing'][flight.aircraft.flaps]}`);
      audio.click();
    } else if (action === 'camera') toggleCameraMode(flight.camera);
    else if (action === 'drop') dropMail(flight, hooks);
    else if (action === 'restart') startMission(flight.mission.id);
    else if (action === 'pause' || action === 'help') {
      game.state = 'paused';
      screens.pause(flight.mission);
    }
  } else if (game.state === 'paused') {
    if (action === 'pause' || action === 'confirm') resume();
    else if (action === 'restart') startMission(flight.mission.id);
  } else if (game.state === 'hangar') {
    if (action === 'help') {
      game.helpFrom = 'hangar';
      game.state = 'help';
      screens.help();
    } else if (action === 'confirm') onScreenAction('fly', MISSIONS[0].id);
  } else if (game.state === 'help') {
    if (action === 'pause' || action === 'help' || action === 'confirm') closeHelp();
  } else if (game.state === 'debrief') {
    if (action === 'confirm' || action === 'restart') startMission(flight.mission.id);
    else if (action === 'pause') openHangar();
  }
}

function pilotControls(dt) {
  const flight = game.flight;
  if (game.state === 'flying' && !options.autoPilot) return input.read(dt);
  const controls = flyByTheBook(game.pilot, flight);
  if (game.pilot.wantsFlaps !== null) flight.aircraft.flaps = game.pilot.wantsFlaps;
  if (game.pilot.wantsDrop && flight.sacks.every((sack) => sack.landed)) dropMail(flight, hooks);
  return controls;
}

function moveCamera(dt) {
  const camera = game.flight.camera;
  const drag = input.drag;
  if (game.state === 'flying') {
    lookAround(camera, drag.dx * 0.005, drag.dy * 0.004);
    camera.zoom = clamp(camera.zoom + drag.wheel * 0.12, 0.65, 2.6);
    if (!drag.active) {
      camera.lookYaw = damp(camera.lookYaw, 0, 2.5, dt);
      camera.lookPitch = damp(camera.lookPitch, 0, 2.5, dt);
    }
  } else if (game.state === 'debrief') {
    lookAround(camera, dt * 0.04, 0);
  }
  drag.dx = drag.dy = drag.wheel = 0;
}

let last = performance.now();

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.1);
  last = now;
  game.time += dt;
  for (const action of input.takeActions()) handleAction(action);

  const flight = game.flight;
  if (game.state === 'flying' || game.state === 'hangar' || game.state === 'debrief') {
    for (let k = 0; k < options.warp; k++) stepFlight(flight, pilotControls(dt), options.warp > 1 ? 0.1 : dt, hooks);
    if (game.state === 'hangar') flight.aircraft.airframe.fuel = PIPIT.tankLitres;
    if (game.state === 'flying' && flight.run.outcome && flight.endClock > (flight.run.outcome === 'crashed' ? 2.4 : 1.1)) endFlight();
  }
  moveCamera(dt);

  renderer.resize();
  const ratio = viewCanvas.width / Math.max(viewCanvas.clientWidth, 1);
  if (hudCanvas.width !== viewCanvas.width || hudCanvas.height !== viewCanvas.height) {
    hudCanvas.width = viewCanvas.width;
    hudCanvas.height = viewCanvas.height;
  }
  const view = describeFlight(flight, viewCanvas.width / Math.max(viewCanvas.height, 1), game.state === 'paused' || game.state === 'help' ? 0 : dt);
  renderer.render(buildFrame(world, flight, view, game.time));
  if (game.state === 'flying' || game.state === 'paused') drawHud(hud, view, game.time, dt, ratio);
  else clearHud(hud);
  audio.update(flight.aircraft, game.state === 'flying' && !flight.aircraft.crashed);
  window.requestAnimationFrame(frame);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.state === 'flying') handleAction('pause');
});

// For checking missions quickly: flies the current flight ahead by some seconds without drawing.
function fastForward(seconds) {
  for (let t = 0; t < seconds && game.state === 'flying' && !game.flight.run.outcome; t += 1 / 60) {
    stepFlight(game.flight, pilotControls(1 / 60), 1 / 60, hooks);
  }
}

if (options.debug) window.emberStrait = { game, world, hud, options, startMission, openHangar, fastForward, handleAction };
openHangar();
if (options.mission) startMission(options.mission);
document.getElementById('loading').remove();
window.requestAnimationFrame(frame);
