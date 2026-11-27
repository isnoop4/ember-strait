// The head-up display: lays out the tapes, gauges, chart and panels for the current view, marks the next
// target on the world, and raises the warnings a pilot needs (stall, pull up, low fuel, overspeed).

import { PIPIT, UNITS } from '../config.js';
import { projectToScreen } from '../math3d.js';
import { dropsDone, ringsDone } from '../missions.js';
import { drawCockpit, PANEL_TOP } from './cockpitPanel.js';
import { INK, bar, label, outlined, panel } from './draw.js';
import { drawSixPack } from './gauges.js';
import { drawMinimap } from './minimap.js';
import { drawAltitudeTape, drawHeadingTape, drawSpeedTape } from './tapes.js';

const TONES = { info: INK.cream, good: INK.green, warn: INK.amber, bad: INK.red };

export function createHud(canvas, chart) {
  return { canvas, ctx: canvas.getContext('2d'), chart, notices: [] };
}

export function pushNotice(hud, text, tone = 'info') {
  hud.notices.unshift({ text, tone, age: 0 });
  hud.notices.length = Math.min(hud.notices.length, 3);
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

function drawMissionPanel(ctx, flight) {
  const run = flight.run;
  const m = run.mission;
  const rows = [];
  if (run.rings.length) rows.push({ text: `Rings  ${Math.min(run.nextRing, run.rings.length)}/${run.rings.length}`, done: ringsDone(run) });
  for (const drop of run.drops) rows.push({ text: `Mail: ${drop.village.name}`, done: !!drop.result });
  if (m.landAt) rows.push({ text: m.goals[m.goals.length - 1], done: !!run.touchdown });
  const h = 62 + rows.length * 21;
  panel(ctx, 16, 14, 240, h);
  ctx.fillStyle = INK.vermilion;
  ctx.fillRect(16, 22, 4, 30);
  label(ctx, `MISSION ${m.number}  ·  ${m.kind.toUpperCase()}`, 30, 28, 12, INK.amber, 'left', 600);
  label(ctx, m.title.toUpperCase(), 30, 46, 19, INK.cream);
  rows.forEach((row, k) => {
    const y = 72 + k * 21;
    ctx.strokeStyle = row.done ? INK.green : INK.dim;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(31, y - 6, 12, 12);
    if (row.done) {
      ctx.fillStyle = INK.green;
      ctx.fillRect(34, y - 3, 6, 6);
    }
    label(ctx, row.text, 52, y, 15, row.done ? INK.dim : INK.cream, 'left', 600);
  });
  // Clock and running score sit in their own strip under the list.
  const score = run.lines.reduce((sum, line) => sum + line.points, 0) + run.drops.reduce((sum, d) => sum + (d.result ? d.result.points : 0), 0);
  panel(ctx, 16, 14 + h + 6, 240, 34);
  label(ctx, 'TIME', 30, 14 + h + 24, 12, INK.dim, 'left', 600);
  label(ctx, clock(run.clock), 64, 14 + h + 24, 19, run.clock > m.par ? INK.amber : INK.cream);
  label(ctx, 'SCORE', 132, 14 + h + 24, 12, INK.dim, 'left', 600);
  label(ctx, String(score), 244, 14 + h + 24, 19, INK.amber, 'right');
  if (run.mission.sacks) label(ctx, `SACKS ${run.sacksLeft}`, 30, 14 + h + 58, 14, run.sacksLeft ? INK.cream : INK.red, 'left');
}

function drawStatusPanel(ctx, W, flight) {
  const env = flight.environment;
  panel(ctx, W - 16 - 190, 14, 190, 62);
  label(ctx, 'WIND', W - 194, 30, 12, INK.dim, 'left', 600);
  label(ctx, `${String(env.windFrom).padStart(3, '0')}° / ${Math.round(env.windSpeed * UNITS.KT)} KT`, W - 28, 30, 17, INK.cream, 'right');
  // An arrow showing where the wind blows, relative to the nose.
  const relative = ((env.windFrom + 180) * Math.PI) / 180 - flight.aircraft.heading;
  ctx.save();
  ctx.translate(W - 182, 56);
  ctx.rotate(relative);
  ctx.strokeStyle = INK.teal;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 9); ctx.lineTo(0, -9); ctx.moveTo(-5, -3); ctx.lineTo(0, -9); ctx.lineTo(5, -3);
  ctx.stroke();
  ctx.restore();
  label(ctx, env.label.toUpperCase(), W - 164, 57, 13, INK.dim, 'left', 600);
  label(ctx, flight.view === 'cockpit' ? 'COCKPIT' : 'CHASE', W - 28, 57, 13, INK.teal, 'right');
}

function drawSystems(ctx, y, flight) {
  const a = flight.aircraft;
  panel(ctx, 16, y, 236, 112);
  const rows = [
    { name: 'THR', fraction: a.throttle, text: `${Math.round(a.throttle * 100)}%`, colour: INK.teal },
    { name: 'FUEL', fraction: a.airframe.fuel / PIPIT.tankLitres, text: `${a.airframe.fuel.toFixed(1)} L`, colour: flight.warnings.lowFuel ? INK.red : INK.amber },
    { name: 'FRAME', fraction: 1 - a.airframe.damage, text: `${Math.round((1 - a.airframe.damage) * 100)}%`, colour: a.airframe.damage > 0.5 ? INK.red : INK.green },
  ];
  rows.forEach((row, k) => {
    const ry = y + 18 + k * 24;
    label(ctx, row.name, 28, ry, 13, INK.dim, 'left', 600);
    bar(ctx, 76, ry - 6, 106, 12, row.fraction, row.colour);
    label(ctx, row.text, 242, ry, 15, INK.cream, 'right');
  });
  const ry = y + 93;
  label(ctx, 'FLAPS', 28, ry, 13, INK.dim, 'left', 600);
  ['UP', 'T/O', 'LAND'].forEach((name, k) => label(ctx, name, 82 + k * 42, ry, 14, a.flaps === k ? INK.teal : 'rgba(243,234,214,0.3)', 'left'));
  label(ctx, a.onGround ? (a.brakes ? 'BRAKES' : 'GROUND') : `${flight.enduranceMin.toFixed(0)} MIN`, 242, ry, 13, a.brakes ? INK.vermilion : INK.dim, 'right', 600);
}

// Brackets the next target on the world, or points to it from the edge of the screen.
function drawTargetMarker(ctx, W, H, flight, floor) {
  const target = flight.target;
  if (!target) return;
  const p = projectToScreen(flight.camera.viewProj, target.position, W, H);
  const metres = Math.hypot(target.position[0] - flight.aircraft.position[0], target.position[2] - flight.aircraft.position[2]);
  const text = `${target.label}  ${metres >= 1000 ? `${(metres / 1000).toFixed(1)} KM` : `${Math.round(metres / 10) * 10} M`}`;
  const inView = !p.behind && p.x > 40 && p.x < W - 40 && p.y > 60 && p.y < floor - 20;
  const colour = target.kind === 'runway' ? INK.teal : INK.amber;
  if (inView) {
    const size = Math.max(16, Math.min(target.kind === 'ring' ? 2200 / Math.max(p.depth, 30) * 14 : 26, 150));
    if (target.kind !== 'ring' || size < 60) {
      ctx.strokeStyle = colour;
      ctx.lineWidth = 2;
      const s = Math.max(size, 18), c = s * 0.35;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(p.x + sx * s, p.y + sy * (s - c));
        ctx.lineTo(p.x + sx * s, p.y + sy * s);
        ctx.lineTo(p.x + sx * (s - c), p.y + sy * s);
        ctx.stroke();
      }
    }
    // The label sits above the target, or below it when the notices need the room above.
    const above = p.y - Math.max(size, 18) - 14;
    outlined(ctx, text, p.x, above < 160 ? p.y + Math.max(size, 18) + 16 : above, 17, colour);
    return;
  }
  // Off screen: an arrow on a ring round the centre, pointing the shortest way to turn.
  const cx = W / 2, cy = H * 0.42;
  let dx = p.x - cx, dy = p.y - cy;
  if (p.behind) { dx = -dx; dy = Math.abs(dy) + 200; }
  const angle = Math.atan2(dy, dx);
  const ax = cx + Math.cos(angle) * Math.min(W * 0.36, 430), ay = cy + Math.sin(angle) * 190;
  ctx.save();
  ctx.translate(ax, ay);
  ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(20, 0); ctx.lineTo(-8, -13); ctx.lineTo(-2, 0); ctx.lineTo(-8, 13);
  ctx.fill();
  ctx.restore();
  outlined(ctx, text, ax, ay + (Math.sin(angle) > 0 ? -26 : 26), 16, colour);
}

function drawWarnings(ctx, W, flight, time) {
  const list = [];
  const w = flight.warnings;
  if (w.stall) list.push(['STALL', INK.red]);
  if (w.pullUp) list.push(['PULL UP', INK.red]);
  if (w.overspeed) list.push(['OVERSPEED', INK.red]);
  if (w.engineOut) list.push(['ENGINE OUT', INK.amber]);
  else if (w.lowFuel) list.push(['LOW FUEL', INK.amber]);
  if (!list.length || Math.floor(time * 3.5) % 2) return;
  list.forEach(([text, colour], k) => {
    const y = 138 + k * 40;
    panel(ctx, W / 2 - 92, y - 17, 184, 34, 6, 'rgba(20, 4, 4, 0.78)');
    label(ctx, text, W / 2, y + 1, 24, colour, 'center');
  });
}

function drawNotices(ctx, W, hud, dt) {
  hud.notices = hud.notices.filter((n) => (n.age += dt) < 4.5);
  hud.notices.forEach((notice, k) => {
    ctx.globalAlpha = Math.min(1, (4.5 - notice.age) * 1.5) * (k === 0 ? 1 : 0.6);
    outlined(ctx, notice.text, W / 2, 96 + k * 24, k === 0 ? 20 : 16, TONES[notice.tone] || INK.cream);
  });
  ctx.globalAlpha = 1;
}

// Where a sack released now would land, and how the approach looks on the slope lamps.
function drawAids(ctx, W, H, flight) {
  if (flight.dropPoint) {
    const p = projectToScreen(flight.camera.viewProj, flight.dropPoint, W, H);
    if (!p.behind) {
      ctx.strokeStyle = INK.vermilion;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, 20, 8, 0, 0, Math.PI * 2);
      ctx.moveTo(p.x - 28, p.y); ctx.lineTo(p.x + 28, p.y);
      ctx.moveTo(p.x, p.y - 12); ctx.lineTo(p.x, p.y + 12);
      ctx.stroke();
      outlined(ctx, 'DROP', p.x, p.y + 24, 13, INK.vermilion);
    }
  }
  if (flight.papi) {
    const x = W / 2 - 62, y = 176;
    panel(ctx, x, y, 124, 30, 6, INK.glassDeep);
    for (let k = 0; k < 4; k++) {
      ctx.fillStyle = k < 4 - flight.papi.whites ? INK.red : '#fffbe8';
      ctx.beginPath();
      ctx.arc(x + 16 + k * 16, y + 15, 5.5, 0, Math.PI * 2);
      ctx.fill();
    }
    const word = flight.papi.whites > 2 ? 'HIGH' : flight.papi.whites < 2 ? 'LOW' : 'ON PATH';
    label(ctx, word, x + 116, y + 16, 13, flight.papi.whites === 2 ? INK.green : INK.amber, 'right');
  }
}

// Draws the whole display for one frame. The canvas is treated as 720 units high whatever its size.
export function drawHud(hud, flight, time, dt) {
  const { ctx, canvas } = hud;
  const scale = canvas.height / 720;
  const W = canvas.width / scale, H = 720;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, W, H);
  const cockpit = flight.view === 'cockpit';
  if (cockpit) drawCockpit(ctx, W, flight, time);
  const floor = cockpit ? PANEL_TOP - 30 : H;
  drawTargetMarker(ctx, W, H, flight, floor);
  drawAids(ctx, W, H, flight);

  drawHeadingTape(ctx, W / 2, 14, Math.min(430, W - 520), 34, flight.headingDeg, flight.bugDeg);
  const tapeH = cockpit ? 200 : 250, tapeY = cockpit ? 184 : 196;
  const reach = Math.min(300, W / 2 - 110);
  drawSpeedTape(ctx, W / 2 - reach - 76, tapeY, 76, tapeH, flight.aircraft, flight.stallSpeed);
  drawAltitudeTape(ctx, W / 2 + reach, tapeY, 80, tapeH, flight.aircraft, flight.agl);
  drawMissionPanel(ctx, flight);
  drawStatusPanel(ctx, W, flight);
  drawWarnings(ctx, W, flight, time);
  drawNotices(ctx, W, hud, dt);

  if (!cockpit) {
    drawSystems(ctx, H - 16 - 112, flight);
    const r = 37, gap = 8;
    const width = 6 * 2 * r + 5 * gap;
    if (W > width + 560) {
      panel(ctx, W / 2 - width / 2 - 10, H - 16 - 2 * r - 10, width + 20, 2 * r + 20, 12, 'rgba(7, 16, 26, 0.5)');
      drawSixPack(ctx, W / 2 - width / 2, H - 16 - 2 * r, r, gap, flight, 6);
    }
    drawMinimap(ctx, hud.chart, W - 16 - 5 - 158, H - 16 - 5 - 158, 158, flight);
  } else {
    drawMinimap(ctx, hud.chart, W - 46 - 118, 92, 118, flight);
  }
}

export function clearHud(hud) {
  hud.ctx.setTransform(1, 0, 0, 1, 0, 0);
  hud.ctx.clearRect(0, 0, hud.canvas.width, hud.canvas.height);
}
