// Light and weather for each time of day: where the sun stands, the sky's colours, haze, cloud cover,
// the sea's colours, how bright the lamps burn, and the wind the pilot has to hold against.

import { DEG } from './math3d.js';

function sunDirection(azimuthDeg, elevationDeg) {
  const a = azimuthDeg * DEG, e = elevationDeg * DEG;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

// Wind is given the pilots' way: the direction it blows FROM, in degrees, and its speed in m/s.
function windVector(fromDeg, speed) {
  const a = fromDeg * DEG;
  return [-Math.sin(a) * speed, 0, Math.cos(a) * speed];
}

export const ENVIRONMENTS = {
  golden: {
    label: 'Golden hour',
    sunDir: sunDirection(196, 19),
    sunColour: [1.12, 0.84, 0.56],
    zenith: [0.2, 0.4, 0.72],
    horizon: [1.0, 0.76, 0.52],
    haze: [1.0, 0.83, 0.64],
    ambientSky: [0.4, 0.46, 0.58],
    ambientGround: [0.3, 0.25, 0.2],
    fogDensity: 0.00011,
    cloudCover: 0.5,
    cloudLit: [1.0, 0.9, 0.78],
    cloudShade: [0.66, 0.54, 0.58],
    shallow: [0.16, 0.7, 0.66],
    deep: [0.03, 0.24, 0.4],
    glowBoost: 0.9,
    lampLevel: 0.75,
    windFrom: 110,
    windSpeed: 3,
  },
  noon: {
    label: 'Clear noon',
    sunDir: sunDirection(150, 50),
    sunColour: [1.0, 0.96, 0.88],
    zenith: [0.14, 0.4, 0.86],
    horizon: [0.7, 0.86, 0.98],
    haze: [0.84, 0.92, 0.98],
    ambientSky: [0.42, 0.5, 0.62],
    ambientGround: [0.3, 0.3, 0.26],
    fogDensity: 0.00008,
    cloudCover: 0.56,
    cloudLit: [1.0, 1.0, 1.0],
    cloudShade: [0.72, 0.78, 0.88],
    shallow: [0.12, 0.72, 0.74],
    deep: [0.02, 0.22, 0.46],
    glowBoost: 0.5,
    lampLevel: 0.4,
    windFrom: 60,
    windSpeed: 4,
  },
  dusk: {
    label: 'Last light',
    sunDir: sunDirection(248, 5),
    sunColour: [1.05, 0.52, 0.3],
    zenith: [0.1, 0.14, 0.36],
    horizon: [0.98, 0.52, 0.34],
    haze: [0.8, 0.46, 0.44],
    ambientSky: [0.4, 0.4, 0.56],
    ambientGround: [0.3, 0.24, 0.26],
    fogDensity: 0.00013,
    cloudCover: 0.46,
    cloudLit: [1.0, 0.62, 0.45],
    cloudShade: [0.36, 0.28, 0.44],
    shallow: [0.14, 0.42, 0.52],
    deep: [0.03, 0.12, 0.28],
    glowBoost: 1.6,
    lampLevel: 1.0,
    windFrom: 170,
    windSpeed: 6,
  },
};

for (const env of Object.values(ENVIRONMENTS)) env.wind = windVector(env.windFrom, env.windSpeed);

export const environmentFor = (name) => ENVIRONMENTS[name] || ENVIRONMENTS.golden;
