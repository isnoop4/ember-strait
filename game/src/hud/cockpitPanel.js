// The cockpit view's furniture, drawn over the world: windscreen frame and coaming, then the instrument
// panel with the six gauges, the engine cluster, throttle quadrant, flap lever and warning lamps.

import { PIPIT } from '../config.js';
import { INK, label, roundRect } from './draw.js';
import { drawEngineDial, drawSixPack } from './gauges.js';

export const PANEL_TOP = 448;

function lamp(ctx, x, y, w, text, lit, colour) {
  roundRect(ctx, x, y, w, 22, 4);
  ctx.fillStyle = lit ? colour : '#151b21';
  ctx.shadowColor = colour;
  ctx.shadowBlur = lit ? 12 : 0;
  ctx.fill();
  ctx.shadowBlur = 0;
  label(ctx, text, x + w / 2, y + 12, 12, lit ? '#0a0f14' : 'rgba(243,234,214,0.3)', 'center');
}

// flight: { aircraft, stallSpeed, headingDeg, bugDeg, warnings }, on a canvas W wide and 720 high.
export function drawCockpit(ctx, W, flight, time) {
  const a = flight.aircraft;
  const H = 720;
  // Windscreen frame: roof strip, two pillars and the centre brace.
  ctx.fillStyle = '#14191e';
  ctx.beginPath();
  ctx.moveTo(0, 0); ctx.lineTo(W, 0); ctx.lineTo(W, 34); ctx.quadraticCurveTo(W / 2, 12, 0, 34);
  ctx.fill();
  for (const s of [0, 1]) {
    const x = s ? W : 0, d = s ? -1 : 1;
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + d * 64, 0); ctx.lineTo(x + d * 30, PANEL_TOP); ctx.lineTo(x, PANEL_TOP);
    ctx.fill();
  }
  // Coaming: the padded hood over the panel, lit along its edge by the sky.
  const hood = ctx.createLinearGradient(0, PANEL_TOP - 46, 0, PANEL_TOP + 14);
  hood.addColorStop(0, '#2b3239');
  hood.addColorStop(1, '#0d1115');
  ctx.fillStyle = hood;
  ctx.beginPath();
  ctx.moveTo(0, PANEL_TOP - 8);
  ctx.bezierCurveTo(W * 0.2, PANEL_TOP - 56, W * 0.8, PANEL_TOP - 56, W, PANEL_TOP - 8);
  ctx.lineTo(W, PANEL_TOP + 16); ctx.lineTo(0, PANEL_TOP + 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 200, 150, 0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, PANEL_TOP - 8);
  ctx.bezierCurveTo(W * 0.2, PANEL_TOP - 56, W * 0.8, PANEL_TOP - 56, W, PANEL_TOP - 8);
  ctx.stroke();

  // Panel face.
  const plate = ctx.createLinearGradient(0, PANEL_TOP, 0, H);
  plate.addColorStop(0, '#27323b');
  plate.addColorStop(1, '#161d24');
  ctx.fillStyle = plate;
  ctx.fillRect(0, PANEL_TOP + 14, W, H - PANEL_TOP);
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  for (let x = 30; x < W; x += 118) {
    ctx.beginPath();
    ctx.arc(x, PANEL_TOP + 26, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // The six, two rows of three, in front of the pilot.
  const r = 57, gap = 8;
  const sixWidth = 3 * 2 * r + 2 * gap;
  const sixX = W / 2 - sixWidth / 2 - 70;
  drawSixPack(ctx, sixX, PANEL_TOP + 34, r, gap, flight, 3);

  // Warning lamps above the engine cluster.
  const ex = sixX + sixWidth + 34;
  const blink = Math.floor(time * 4) % 2 === 0;
  lamp(ctx, ex, PANEL_TOP + 36, 62, 'STALL', flight.warnings.stall && blink, INK.red);
  lamp(ctx, ex + 68, PANEL_TOP + 36, 62, 'FUEL', flight.warnings.lowFuel, INK.amber);
  lamp(ctx, ex + 136, PANEL_TOP + 36, 62, 'ENGINE', a.airframe.engineOut || a.airframe.damage > 0.5, INK.red);
  lamp(ctx, ex + 204, PANEL_TOP + 36, 62, 'FLAPS', a.flaps > 0, INK.teal);

  // Engine cluster: revs, fuel, airframe.
  const er = 40;
  const fuelFraction = a.airframe.fuel / PIPIT.tankLitres;
  drawEngineDial(ctx, ex + er, PANEL_TOP + 112, er, a.rpm, 'RPM', String(Math.round(a.rpm * 27) * 100), INK.cream);
  drawEngineDial(ctx, ex + er * 3 + 10, PANEL_TOP + 112, er, fuelFraction, 'FUEL', `${a.airframe.fuel.toFixed(0)} L`, fuelFraction < 0.12 ? INK.red : INK.amber);
  drawEngineDial(ctx, ex + er * 5 + 20, PANEL_TOP + 112, er, 1 - a.airframe.damage, 'FRAME', `${Math.round((1 - a.airframe.damage) * 100)}%`, a.airframe.damage > 0.5 ? INK.red : INK.green);

  // Throttle quadrant and flap lever.
  const qx = ex + 8, qy = PANEL_TOP + 170;
  roundRect(ctx, qx, qy, 150, 86, 6);
  ctx.fillStyle = '#0d1217';
  ctx.fill();
  label(ctx, 'THROTTLE', qx + 75, qy + 12, 11, INK.dim, 'center', 600);
  ctx.fillStyle = '#05080b';
  ctx.fillRect(qx + 16, qy + 40, 118, 8);
  const tx = qx + 16 + a.throttle * 118;
  ctx.fillStyle = '#11161b';
  ctx.fillRect(tx - 4, qy + 30, 8, 30);
  ctx.fillStyle = INK.vermilion;
  ctx.beginPath();
  ctx.arc(tx, qy + 30, 11, 0, Math.PI * 2);
  ctx.fill();
  label(ctx, `${Math.round(a.throttle * 100)}%`, qx + 75, qy + 73, 15, INK.cream, 'center');

  roundRect(ctx, qx + 162, qy, 86, 86, 6);
  ctx.fillStyle = '#0d1217';
  ctx.fill();
  label(ctx, 'FLAPS', qx + 205, qy + 12, 11, INK.dim, 'center', 600);
  ['UP', 'T/O', 'LAND'].forEach((name, k) => {
    const lit = a.flaps === k;
    label(ctx, name, qx + 214, qy + 32 + k * 19, 13, lit ? INK.teal : 'rgba(243,234,214,0.35)', 'left');
    ctx.fillStyle = lit ? INK.teal : '#27313a';
    ctx.fillRect(qx + 176, qy + 28 + k * 19, 26, 8);
  });

  // Navigation set on the left: bearing and distance to the next target, and the clock.
  const nx = 44, ny = PANEL_TOP + 40;
  roundRect(ctx, nx, ny, Math.min(250, sixX - nx - 24), 118, 6);
  ctx.fillStyle = '#0a1210';
  ctx.fill();
  ctx.strokeStyle = '#3a444d';
  ctx.lineWidth = 2;
  ctx.stroke();
  const lcd = '#7dffb0';
  label(ctx, 'NAV', nx + 12, ny + 16, 11, INK.dim, 'left', 600);
  if (flight.target) {
    const metres = Math.hypot(flight.target.position[0] - a.position[0], flight.target.position[2] - a.position[2]);
    label(ctx, flight.target.label, nx + 12, ny + 40, 19, lcd, 'left');
    label(ctx, `BRG ${String(Math.round(flight.bugDeg) % 360).padStart(3, '0')}°`, nx + 12, ny + 66, 19, lcd, 'left');
    label(ctx, `${(metres / 1000).toFixed(1)} KM`, nx + 130, ny + 66, 19, lcd, 'left');
  } else label(ctx, 'NO TARGET', nx + 12, ny + 40, 19, lcd, 'left');
  const s = Math.floor(flight.run.clock);
  label(ctx, `CLOCK ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`, nx + 12, ny + 96, 19, INK.amber, 'left');

  // Mail plane's placard under it.
  label(ctx, 'PIPIT  EMBER STRAIT AIR MAIL', 44, H - 18, 12, 'rgba(243,234,214,0.4)', 'left', 600);
  label(ctx, `Vs ${Math.round(PIPIT.stallFullFlap * 1.944)}  Vr ${Math.round(PIPIT.rotate * 1.944)}  Vne ${Math.round(PIPIT.neverExceed * 1.944)} KT`, 44, H - 36, 12, 'rgba(243,234,214,0.4)', 'left', 600);
}
