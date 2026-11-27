// Lamps as glowing sprites: runway edge and threshold lights, the approach-slope indicator that turns
// from white to red as the aircraft sinks below the glide path, village windows, the lighthouse beam,
// and the aircraft's own navigation lights, beacon and landing light.

import { PIPIT_POINTS } from './gl/aircraftModel.js';
import { SHAPE } from './gl/spriteBatch.js';
import { addScaled } from './math3d.js';

const WHITE = [1, 0.97, 0.9];
const RED = [1, 0.12, 0.08];

// Degrees of the approach angle at which each of the four lamps changes from red to white.
const PAPI_ANGLES = [2.3, 2.8, 3.3, 3.8];

export function papiReading(papi, eye) {
  const dx = eye[0] - papi.aim[0];
  const dz = eye[2] - papi.aim[2];
  const along = -(dx * papi.field.dir[0] + dz * papi.field.dir[2]) * papi.dirSign;
  if (along < 30) return null; // behind the lamps
  const angle = (Math.atan2(eye[1] - papi.aim[1], along) * 180) / Math.PI;
  return { angle, whites: PAPI_ANGLES.filter((a) => angle > a).length, distance: along };
}

export function drawLamps(batch, scenery, eye, lampLevel, time) {
  for (const lamp of scenery.lamps) {
    const d = Math.hypot(lamp.position[0] - eye[0], lamp.position[1] - eye[1], lamp.position[2] - eye[2]);
    if (d > 9000) continue;
    let level = lampLevel;
    if (lamp.blink) level *= (time % lamp.blink) < 0.25 ? 1.6 : 0.15;
    if (lamp.sweep) {
      const beam = Math.cos(time * ((Math.PI * 2) / lamp.sweep) - Math.atan2(eye[2] - lamp.position[2], eye[0] - lamp.position[0]));
      level *= 0.35 + 2.4 * Math.pow(Math.max(beam, 0), 24);
    }
    // Lamps keep a minimum apparent size so a distant runway still twinkles.
    const radius = Math.max(lamp.radius, d * 0.0026) * (0.7 + level * 0.5);
    batch.billboard(lamp.position, radius, lamp.colour, Math.min(level, 1.6), SHAPE.LIGHT, true);
  }
  for (const papi of scenery.papis) {
    const reading = papiReading(papi, eye);
    if (!reading || reading.distance > 6000) continue;
    const radius = Math.max(1.5, reading.distance * 0.0042);
    papi.lamps.forEach((position, k) => {
      // Lamp 0 is nearest the runway and is the last to turn white.
      const white = reading.angle > PAPI_ANGLES[3 - k];
      batch.billboard(position, radius, white ? WHITE : RED, 1.5, SHAPE.LIGHT, true);
    });
  }
}

function bodyPoint(aircraft, axes, local) {
  let p = addScaled(aircraft.position, axes.right, local[0]);
  p = addScaled(p, axes.up, local[1]);
  return addScaled(p, axes.forward, -local[2]);
}

export function drawAircraftLights(batch, aircraft, axes, lampLevel, time) {
  const level = 0.55 + lampLevel * 0.6;
  batch.billboard(bodyPoint(aircraft, axes, PIPIT_POINTS.navLeft), 0.55, RED, level, SHAPE.LIGHT, true);
  batch.billboard(bodyPoint(aircraft, axes, PIPIT_POINTS.navRight), 0.55, [0.15, 1, 0.35], level, SHAPE.LIGHT, true);
  batch.billboard(bodyPoint(aircraft, axes, PIPIT_POINTS.tailLight), 0.3, WHITE, level * 0.6, SHAPE.LIGHT, true);
  if (time % 1.1 < 0.12) batch.billboard(bodyPoint(aircraft, axes, PIPIT_POINTS.beacon), 0.75, RED, 1.2, SHAPE.LIGHT, true);
  if (aircraft.flaps > 0 || aircraft.onGround) {
    batch.billboard(bodyPoint(aircraft, axes, PIPIT_POINTS.landingLight), 0.6, WHITE, level, SHAPE.LIGHT, true);
  }
}

// The spinning propeller is a translucent disc once the blades blur.
export function drawPropDisc(batch, aircraft, axes) {
  if (aircraft.rpm < 0.12) return;
  const hub = bodyPoint(aircraft, axes, PIPIT_POINTS.propHub);
  const r = PIPIT_POINTS.propRadius;
  batch.quad(hub, axes.right.map((v) => v * r), axes.up.map((v) => v * r), [0.9, 0.86, 0.75], 0.2 + aircraft.rpm * 0.2, SHAPE.PROP, false);
}
