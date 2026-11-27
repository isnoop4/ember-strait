// Reads a touchdown or a crash and says what happened: a graded landing (sink rate, centreline, touchdown
// zone, speed) or the cause of the accident in a pilot's words.

import { PIPIT, UNITS } from './config.js';
import { ISLANDS } from './terrain.js';

const SINK_BANDS = [
  { fpm: 130, name: 'Greaser', points: 220 },
  { fpm: 260, name: 'Smooth', points: 170 },
  { fpm: 420, name: 'Firm', points: 110 },
  { fpm: 620, name: 'Hard', points: 50 },
  { fpm: Infinity, name: 'Bone-shaker', points: 10 },
];

// Grades the 'touchdown' event the flight model reports. Up to 500 points.
export function gradeTouchdown(touchdown) {
  const sinkFpm = touchdown.sink * UNITS.FPM;
  const band = SINK_BANDS.find((b) => sinkFpm <= b.fpm);
  const offset = Math.abs(touchdown.across);
  const onRunway = touchdown.surface === 'runway';
  const centreline = !onRunway ? 0 : offset < 2 ? 120 : offset < 5 ? 90 : offset < 9 ? 50 : 15;
  const zone = !onRunway ? 0 : touchdown.pastThreshold < 60 ? 40 : touchdown.pastThreshold < 380 ? 100 : touchdown.pastThreshold < 560 ? 50 : 10;
  const speedKt = touchdown.speed * UNITS.KT;
  const speed = speedKt < PIPIT.stallFullFlap * UNITS.KT * 1.5 ? 60 : speedKt < 75 ? 30 : 0;
  return {
    name: band.name,
    sinkFpm: Math.round(sinkFpm),
    offset,
    onRunway,
    speedKt: Math.round(speedKt),
    pastThreshold: Math.round(touchdown.pastThreshold),
    crabDegrees: Math.round(Math.abs(touchdown.headingError) * 57.3),
    points: band.points + centreline + zone + speed,
    field: touchdown.field,
  };
}

function nearestIsland(position) {
  let best = ISLANDS[0];
  let bestDistance = Infinity;
  for (const island of ISLANDS) {
    const d = Math.hypot(position[0] - island.x, position[2] - island.z) / Math.max(island.ax, island.az);
    if (d < bestDistance) {
      bestDistance = d;
      best = island;
    }
  }
  return best.name;
}

// Turns the flight model's crash record into a headline and one line of what went wrong.
export function describeCrash(crash) {
  const kt = Math.round(crash.speed * UNITS.KT);
  const fpm = Math.round(crash.sink * UNITS.FPM);
  const feet = Math.round(crash.position[1] * UNITS.FT);
  switch (crash.cause) {
    case 'water':
      return { title: 'Ditched in the strait', detail: `Met the sea at ${kt} kt, descending ${fpm} fpm.` };
    case 'stall':
      return { title: 'Stalled and fell', detail: `The wing let go at ${kt} kt over ${nearestIsland(crash.position)}. Keep the speed up in the turn.` };
    case 'hard':
      return { title: 'Gear collapsed', detail: `Touched down at ${fpm} fpm; the gear takes ${Math.round(PIPIT.gearCollapse * UNITS.FPM)} at most. Flare earlier.` };
    case 'wingstrike':
      return { title: 'Wingtip strike', detail: `Arrived banked ${Math.round(Math.abs(crash.roll) * 57.3)} degrees. Level the wings before the wheels touch.` };
    case 'nose':
      return { title: 'Nose-first arrival', detail: `Flew onto the runway at ${kt} kt without a flare.` };
    case 'offfield':
      return { title: 'Ran off the field', detail: `Left the mown strip at ${kt} kt. Brake earlier, or go around.` };
    case 'structural':
      return { title: 'Airframe failed', detail: 'The damage added up until the wing gave way.' };
    default:
      return { title: 'Flew into terrain', detail: `Struck ${nearestIsland(crash.position)} at ${kt} kt, ${feet} ft above the sea.` };
  }
}
