// The two views: a chase camera that trails the aircraft on a soft leash and keeps the horizon level,
// and the pilot's eye in the cockpit, which banks with the wings. Drag to look around, wheel to zoom.

import { CAMERA } from './config.js';
import { PIPIT_POINTS } from './gl/aircraftModel.js';
import { addScaled, bodyAxes, clamp, cross, damp, DEG, mat4LookAt, mat4Multiply, mat4Perspective, normalize, sub, wrapPi } from './math3d.js';
import { surfaceHeight } from './terrain.js';

export function createCamera() {
  return { mode: 'chase', trailHeading: 0, trailClimb: 0, lookYaw: 0, lookPitch: 0, zoom: 1, shake: 0, sideShift: 0, primed: false };
}

export function toggleCameraMode(camera) {
  camera.mode = camera.mode === 'chase' ? 'cockpit' : 'chase';
  camera.lookYaw = 0;
  camera.lookPitch = 0;
}

export function lookAround(camera, dYaw, dPitch) {
  camera.lookYaw = wrapPi(camera.lookYaw + dYaw);
  camera.lookPitch = clamp(camera.lookPitch + dPitch, -0.5, 1.1);
}

function finish(eye, target, up, fovDeg, aspect) {
  const forward = normalize(sub(target, eye));
  const right = normalize(cross(forward, up));
  const trueUp = cross(right, forward);
  const fovY = fovDeg * DEG;
  const view = mat4LookAt(eye, target, up);
  const projection = mat4Perspective(fovY, aspect, CAMERA.near, CAMERA.far);
  return { eye, forward, right, up: trueUp, fovY, aspect, viewProj: mat4Multiply(projection, view) };
}

// Returns the frame's camera: { eye, forward, right, up, fovY, aspect, viewProj }.
export function updateCamera(camera, aircraft, aspect, dt, time) {
  if (!camera.primed) {
    camera.trailHeading = aircraft.heading;
    camera.trailClimb = aircraft.climbAngle;
    camera.primed = true;
  }
  camera.trailHeading += wrapPi(aircraft.heading - camera.trailHeading) * (1 - Math.exp(-4.5 * dt));
  // A wreck lies level, whatever angle it arrived at.
  const climb = aircraft.crashed ? 0 : aircraft.climbAngle;
  camera.trailClimb = aircraft.crashed ? 0 : damp(camera.trailClimb, climb, 2.2, dt);
  camera.shake = damp(camera.shake, 0, 3, dt);
  const jitter = camera.shake * Math.sin(time * 61) * 0.35;
  const p = aircraft.position;

  if (camera.mode === 'cockpit') {
    const axes = bodyAxes(aircraft.heading, aircraft.attitude, aircraft.roll);
    const e = PIPIT_POINTS.pilotEye;
    let eye = addScaled(p, axes.right, e[0]);
    eye = addScaled(eye, axes.up, e[1] + jitter);
    eye = addScaled(eye, axes.forward, -e[2]);
    const look = bodyAxes(aircraft.heading + camera.lookYaw, aircraft.attitude - 0.07 - camera.lookPitch * 0.6, aircraft.roll);
    return finish(eye, addScaled(eye, look.forward, 100), look.up, CAMERA.fovCockpit, aspect);
  }

  const yaw = camera.trailHeading + camera.lookYaw;
  const lift = clamp(camera.trailClimb, -0.5, 0.5);
  const distance = CAMERA.chaseDistance * camera.zoom;
  const back = [-Math.sin(yaw) * Math.cos(lift), -Math.sin(lift), Math.cos(yaw) * Math.cos(lift)];
  const height = CAMERA.chaseHeight * camera.zoom + Math.sin(camera.lookPitch) * distance;
  const eye = [p[0] + back[0] * distance, p[1] + back[1] * distance * 0.6 + height + jitter, p[2] + back[2] * distance];
  eye[1] = Math.max(eye[1], surfaceHeight(eye[0], eye[2]) + 1.5);
  const ahead = bodyAxes(camera.trailHeading, climb, 0).forward;
  // Look ahead of the aircraft when trailing it, and straight at it when orbiting round to the front.
  const lead = 14 * Math.max(0, Math.cos(camera.lookYaw));
  const target = [p[0] + ahead[0] * lead, p[1] + ahead[1] * lead + 0.6, p[2] + ahead[2] * lead];
  // The hangar's backdrop slides the aircraft to one side to leave room for the mission board.
  target[0] -= Math.cos(yaw) * camera.sideShift;
  target[2] -= Math.sin(yaw) * camera.sideShift;
  return finish(eye, target, [0, 1, 0], CAMERA.fovChase, aspect);
}
