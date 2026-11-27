// The four jobs a pilot can fly, and the referee for a flight in progress: which objective is next, what
// each ring, mail drop and landing scored, when the job is done or lost, and the medal it earned.

import { addDamage, airframeHealth } from './airframe.js';
import { fieldById, runwayPoint } from './airfields.js';
import { DEG } from './math3d.js';
import { gradeTouchdown } from './landingJudge.js';
import { scoreDrop } from './mailDrop.js';
import { checkRingPassage, layRingCourse } from './ringCourse.js';
import { villageById } from './villages.js';

const CINDER = fieldById('CDR');
const TERN = fieldById('TRN');

function runwayStart(field, fuel) {
  const p = runwayPoint(field, -field.length / 2 + 45);
  return { x: p[0], y: p[1] + 1.62, z: p[2], heading: field.heading * DEG, speed: 0, throttle: 0, onGround: true, flaps: 1, fuel };
}

export const MISSIONS = [
  {
    id: 'circuit',
    number: '01',
    title: 'First Light Circuit',
    kind: 'Ring circuit',
    environment: 'golden',
    brief: 'Take off from Cinder Field, thread six rings round the strait and bring her back to runway 09.',
    goals: ['Fly through 6 rings', 'Land at Cinder Field'],
    spawn: runwayStart(CINDER, 60),
    rings: [[1500, -750, 110], [2600, -1500, 170], [2600, -2900, 220], [1200, -3700, 240], [-600, -3000, 200], [-1400, -1600, 150]],
    ringRadius: 28,
    landAt: ['CDR'],
    par: 300,
    medals: [1450, 1150, 800],
  },
  {
    id: 'mail',
    number: '02',
    title: 'Three Village Mail',
    kind: 'Air drop',
    environment: 'noon',
    brief: 'Three villages are waiting on the post. Drop a sack on each square, low and slow, then land on the short strip at Tern Key.',
    goals: ['Drop mail on 3 villages', 'Land at Tern Key Strip'],
    spawn: runwayStart(CINDER, 70),
    drops: ['ashfall', 'kelp', 'saltmarsh'],
    sacks: 5,
    landAt: ['TRN'],
    par: 450,
    medals: [1650, 1250, 850],
  },
  {
    id: 'slalom',
    number: '03',
    title: 'Ember Slalom',
    kind: 'Time attack',
    environment: 'dusk',
    brief: 'Eleven tight rings round Mount Ember against the clock. Clip a ring and the airframe pays for it.',
    goals: ['11 rings round the volcano', 'Clean and under 3:50 for gold'],
    spawn: { x: -600, y: 190, z: -1700, heading: 285 * DEG, speed: 50, throttle: 0.8, fuel: 45 },
    rings: [[-1900, -1900, 150], [-2700, -1250, 120], [-3700, -1050, 190], [-4700, -1500, 130], [-5350, -2400, 210], [-5400, -3500, 120],
      [-4800, -4500, 200], [-3700, -4900, 130], [-2600, -4500, 220], [-1900, -3600, 140], [-1000, -2700, 100]],
    ringRadius: 21,
    landAt: null,
    par: 270,
    timeWeight: 9,
    medals: [1700, 1300, 900],
  },
  {
    id: 'fumes',
    number: '04',
    title: 'Home on Fumes',
    kind: 'Emergency',
    environment: 'dusk',
    brief: 'Seven litres left, a rough engine and a crosswind. Tern Key is close but short; Cinder Field is long but far. Choose, and get her down.',
    goals: ['Land anywhere in one piece', 'Cinder Field pays double'],
    spawn: { x: 2300, y: 430, z: 1500, heading: 300 * DEG, speed: 44, throttle: 0.55, fuel: 7, damage: 0.35 },
    landAt: ['CDR', 'TRN'],
    par: 200,
    medals: [1250, 900, 550],
  },
];

export const missionById = (id) => MISSIONS.find((m) => m.id === id) || MISSIONS[0];

// Not a mission: the flight that circles behind the hangar's mission board.
export const HANGAR_FLIGHT = {
  id: 'hangar', number: '00', title: 'Hangar', kind: 'Backdrop', environment: 'golden', goals: [], landAt: null, par: 0, medals: [0, 0, 0],
  spawn: { x: 1500, y: 300, z: -1500, heading: 200 * DEG, speed: 45, throttle: 0.6, fuel: 90 },
};
export const MEDAL_NAMES = ['Gold', 'Silver', 'Bronze'];

export function medalFor(mission, score) {
  const k = mission.medals.findIndex((threshold) => score >= threshold);
  return k < 0 ? null : MEDAL_NAMES[k];
}

export function createMissionRun(mission) {
  const s = mission.spawn;
  return {
    mission,
    clock: 0,
    rings: mission.rings ? layRingCourse(mission.rings, [s.x, s.z, s.y], mission.ringRadius) : [],
    nextRing: 0,
    drops: (mission.drops || []).map((id) => ({ village: villageById(id), result: null })),
    sacksLeft: mission.sacks || 0,
    touchdown: null,
    bounces: 0,
    lines: [], // score sheet: { label, detail, points }
    outcome: null, // 'complete' | 'crashed'
    notices: [], // { text, tone } for the HUD, drained each frame
  };
}

const say = (run, text, tone = 'info') => run.notices.push({ text, tone });

export const ringsDone = (run) => run.nextRing >= run.rings.length;
export const dropsDone = (run) => run.drops.every((d) => d.result);
export const objectivesDone = (run) => ringsDone(run) && dropsDone(run);

// What the pilot should fly towards now: { position, label, kind }.
export function currentTarget(run, aircraft) {
  if (!ringsDone(run)) {
    const ring = run.rings[run.nextRing];
    return { position: ring.position, label: `RING ${run.nextRing + 1}/${run.rings.length}`, kind: 'ring' };
  }
  const waiting = run.drops.filter((d) => !d.result);
  if (waiting.length) {
    let best = waiting[0];
    for (const d of waiting) {
      if (Math.hypot(d.village.x - aircraft.position[0], d.village.z - aircraft.position[2]) <
        Math.hypot(best.village.x - aircraft.position[0], best.village.z - aircraft.position[2])) best = d;
    }
    return { position: [best.village.x, best.village.elevation + 3, best.village.z], label: best.village.name.toUpperCase(), kind: 'drop' };
  }
  if (run.mission.landAt) {
    let best = null;
    for (const id of run.mission.landAt) {
      const field = fieldById(id);
      const d = Math.hypot(field.x - aircraft.position[0], field.z - aircraft.position[2]);
      if (!best || d < best.d) best = { field, d };
    }
    return { position: [best.field.x, best.field.elevation + 2, best.field.z], label: best.field.name.toUpperCase(), kind: 'runway', field: best.field };
  }
  return null;
}

function refereeRings(run, aircraft, previous) {
  if (ringsDone(run)) return;
  const ring = run.rings[run.nextRing];
  const result = checkRingPassage(ring, previous, aircraft.position);
  if (!result) return;
  ring.state = result;
  ring.stateClock = 0;
  run.nextRing++;
  const n = `Ring ${ring.index + 1}`;
  if (result === 'passed') {
    run.lines.push({ label: n, detail: 'clean', points: 100 });
    say(run, `${n} clean  +100`, 'good');
  } else if (result === 'clipped') {
    addDamage(aircraft.airframe, 0.14, 'ring strike');
    run.lines.push({ label: n, detail: 'clipped', points: 40 });
    say(run, `${n} clipped  +40  airframe damaged`, 'warn');
  } else {
    run.lines.push({ label: n, detail: 'missed', points: 0 });
    say(run, `${n} missed`, 'bad');
  }
  if (ringsDone(run) && !run.mission.landAt) finish(run, aircraft);
}

// Called when a mail sack reaches the surface.
export function refereeDrop(run, landed) {
  let nearest = null;
  for (const drop of run.drops) {
    const metres = Math.hypot(landed.x - drop.village.x, landed.z - drop.village.z);
    if (!nearest || metres < nearest.metres) nearest = { drop, metres };
  }
  const score = nearest && scoreDrop(nearest.metres);
  if (!score) return say(run, landed.inSea ? 'Sack lost at sea' : 'Sack fell wide of any village', 'bad');
  const name = nearest.drop.village.name;
  if (nearest.drop.result && nearest.drop.result.points >= score.points) return say(run, `${name} already has its mail`, 'info');
  nearest.drop.result = { ...score, metres: nearest.metres };
  say(run, `${name}: ${score.word}, ${Math.round(nearest.metres)} m  +${score.points}`, 'good');
  if (dropsDone(run)) say(run, 'All mail delivered. Land at Tern Key Strip.', 'info');
}

function finish(run, aircraft) {
  const m = run.mission;
  for (const drop of run.drops) {
    run.lines.push({ label: `Mail: ${drop.village.name}`, detail: `${drop.result.word}, ${Math.round(drop.result.metres)} m`, points: drop.result.points });
  }
  if (run.touchdown) {
    const t = run.touchdown;
    const double = m.id === 'fumes' && t.field.id === 'CDR';
    run.lines.push({
      label: `Landing: ${t.name}`,
      detail: `${t.sinkFpm} fpm, ${t.offset.toFixed(1)} m off centre, ${t.field.name}${double ? ' (double)' : ''}`,
      points: t.points * (double ? 2 : 1),
    });
    if (run.bounces) run.lines.push({ label: 'Bounced', detail: `${run.bounces} extra touchdown${run.bounces > 1 ? 's' : ''}`, points: -40 * run.bounces });
  }
  const seconds = Math.round(run.clock);
  const timePoints = Math.max(0, Math.round((m.par - run.clock) * (m.timeWeight || 3)));
  run.lines.push({ label: 'Time', detail: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')} against par ${Math.floor(m.par / 60)}:${String(m.par % 60).padStart(2, '0')}`, points: timePoints });
  run.lines.push({ label: 'Fuel in hand', detail: `${aircraft.airframe.fuel.toFixed(1)} L`, points: Math.round(aircraft.airframe.fuel * (m.id === 'fumes' ? 60 : 4)) });
  run.lines.push({ label: 'Airframe', detail: `${Math.round(airframeHealth(aircraft.airframe) * 100)}% sound`, points: Math.round(airframeHealth(aircraft.airframe) * 200) });
  run.score = run.lines.reduce((sum, line) => sum + line.points, 0);
  run.medal = medalFor(m, run.score);
  run.outcome = 'complete';
}

// Advances the referee by one step, given the flight model's events and the aircraft's previous position.
export function stepMission(run, aircraft, previous, events, dt) {
  if (run.outcome) return;
  run.clock += dt;
  for (const ring of run.rings) if (ring.stateClock !== undefined) ring.stateClock += dt;
  refereeRings(run, aircraft, previous);
  for (const event of events) {
    if (event.type === 'crash') {
      run.outcome = 'crashed';
      run.score = 0;
      return;
    }
    if (event.type === 'touchdown' && run.mission.landAt) {
      const allowed = run.mission.landAt.includes(event.field.id);
      if (!objectivesDone(run)) say(run, 'Touch and go: the job is not finished yet', 'warn');
      else if (!allowed) say(run, `Wrong field: land at ${fieldById(run.mission.landAt[0]).name}`, 'warn');
      else if (run.touchdown) run.bounces++;
      else {
        run.touchdown = gradeTouchdown(event);
        say(run, `${run.touchdown.name} landing, ${run.touchdown.sinkFpm} fpm. Brake to a stop.`, 'good');
      }
    }
    if (event.type === 'liftoff' && run.touchdown) say(run, 'Airborne again: land and stop to finish', 'warn');
  }
  if (run.touchdown && aircraft.onGround && aircraft.speed < 2.5) finish(run, aircraft);
}
