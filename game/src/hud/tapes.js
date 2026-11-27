// The three moving tapes of the head-up display: heading across the top, airspeed on the left with its
// stall and never-exceed bands, altitude on the right with vertical speed and height above ground.

import { PIPIT, UNITS } from '../config.js';
import { INK, font, label, panel, roundRect } from './draw.js';

const CARDINALS = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' };

// headingDeg is where the nose points; bugDeg (or null) is the bearing to the current target.
export function drawHeadingTape(ctx, cx, y, w, h, headingDeg, bugDeg) {
  panel(ctx, cx - w / 2, y, w, h, 8);
  ctx.save();
  roundRect(ctx, cx - w / 2 + 2, y, w - 4, h, 8);
  ctx.clip();
  const pxPerDeg = w / 110;
  const first = Math.floor((headingDeg - 60) / 5) * 5;
  for (let d = first; d <= headingDeg + 60; d += 5) {
    const x = cx + (d - headingDeg) * pxPerDeg;
    const deg = ((d % 360) + 360) % 360;
    const major = deg % 10 === 0;
    ctx.fillStyle = major ? INK.cream : INK.dim;
    ctx.fillRect(x - 0.75, y + h - (major ? 12 : 7), 1.5, major ? 12 : 7);
    if (deg % 90 === 0) label(ctx, CARDINALS[deg], x, y + h * 0.4, h * 0.5, deg === 0 ? INK.vermilion : INK.amber, 'center');
    else if (deg % 30 === 0) label(ctx, String(deg / 10).padStart(2, '0'), x, y + h * 0.4, h * 0.4, INK.cream, 'center', 600);
  }
  if (bugDeg !== null) {
    let delta = ((bugDeg - headingDeg + 540) % 360) - 180;
    const pinned = Math.abs(delta) > 52;
    delta = Math.max(-52, Math.min(52, delta));
    const x = cx + delta * pxPerDeg;
    ctx.fillStyle = INK.teal;
    ctx.beginPath();
    if (pinned) {
      const s = Math.sign(delta);
      ctx.moveTo(x + s * 9, y + h / 2);
      ctx.lineTo(x - s * 3, y + h / 2 - 9);
      ctx.lineTo(x - s * 3, y + h / 2 + 9);
    } else {
      ctx.moveTo(x, y + h - 13);
      ctx.lineTo(x - 8, y + h);
      ctx.lineTo(x + 8, y + h);
    }
    ctx.fill();
  }
  ctx.restore();
  // Lubber line and the readout box under it.
  ctx.fillStyle = INK.amber;
  ctx.beginPath();
  ctx.moveTo(cx, y + h + 9);
  ctx.lineTo(cx - 7, y + h);
  ctx.lineTo(cx + 7, y + h);
  ctx.fill();
  const shown = Math.round(headingDeg) % 360 || 360;
  panel(ctx, cx - 34, y + h + 9, 68, 26, 5, INK.glassDeep);
  label(ctx, `${String(shown).padStart(3, '0')}°`, cx + 2, y + h + 23, 21, INK.cream, 'center');
}

function tape(ctx, x, y, w, h, value, span, step, labelEvery, side, bands) {
  panel(ctx, x, y, w, h, 8);
  ctx.save();
  roundRect(ctx, x, y + 2, w, h - 4, 8);
  ctx.clip();
  const cy = y + h / 2;
  const pxPer = h / span;
  const edge = side === 'left' ? x + w : x;
  const dir = side === 'left' ? -1 : 1;
  for (const band of bands) {
    const y0 = cy - (band.to - value) * pxPer;
    const y1 = cy - (band.from - value) * pxPer;
    ctx.fillStyle = band.colour;
    ctx.fillRect(edge + (dir === -1 ? -5 : 0), y0, 5, y1 - y0);
  }
  const first = Math.floor((value - span / 2) / step) * step;
  for (let v = first; v <= value + span / 2 + step; v += step) {
    const ty = cy - (v - value) * pxPer;
    const major = Math.round(v / step) % labelEvery === 0;
    ctx.fillStyle = major ? INK.cream : INK.dim;
    ctx.fillRect(dir === -1 ? edge - (major ? 14 : 8) : edge, ty - 0.75, major ? 14 : 8, 1.5);
    if (major && v >= 0) label(ctx, String(v), dir === -1 ? edge - 19 : edge + 19, ty, 15, INK.dim, dir === -1 ? 'right' : 'left', 600);
  }
  ctx.restore();
}

function readout(ctx, x, y, w, text, unit, side, colour) {
  const h = 34;
  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x, y - h / 2); ctx.lineTo(x + w - 10, y - h / 2); ctx.lineTo(x + w, y); ctx.lineTo(x + w - 10, y + h / 2); ctx.lineTo(x, y + h / 2);
  } else {
    ctx.moveTo(x + w, y - h / 2); ctx.lineTo(x + 10, y - h / 2); ctx.lineTo(x, y); ctx.lineTo(x + 10, y + h / 2); ctx.lineTo(x + w, y + h / 2);
  }
  ctx.closePath();
  ctx.fillStyle = INK.glassDeep;
  ctx.fill();
  ctx.strokeStyle = colour;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  label(ctx, text, side === 'left' ? x + w - 16 : x + w - 8, y + 1, 26, colour, 'right');
  ctx.font = font(11, 600);
  label(ctx, unit, side === 'left' ? x + 6 : x + 14, y - 7, 11, INK.dim, 'left', 600);
}

export function drawSpeedTape(ctx, x, y, w, h, aircraft, stallMs) {
  const kt = aircraft.speed * UNITS.KT;
  const stallKt = stallMs * UNITS.KT;
  tape(ctx, x, y, w, h, kt, 90, 5, 2, 'left', [
    { from: 0, to: stallKt, colour: INK.red },
    { from: stallKt, to: stallKt * 1.25, colour: INK.amber },
    { from: stallKt * 1.25, to: PIPIT.neverExceed * UNITS.KT - 12, colour: INK.green },
    { from: PIPIT.neverExceed * UNITS.KT - 12, to: 400, colour: INK.red },
  ]);
  const colour = kt < stallKt * 1.08 && !aircraft.onGround ? INK.red : kt < stallKt * 1.25 && !aircraft.onGround ? INK.amber : INK.cream;
  readout(ctx, x - 4, y + h / 2, w + 4, String(Math.round(kt)), 'KT', 'left', colour);
  label(ctx, 'AIRSPEED', x + w / 2, y - 11, 13, INK.dim, 'center', 600);
}

export function drawAltitudeTape(ctx, x, y, w, h, aircraft, agl) {
  const feet = aircraft.position[1] * UNITS.FT;
  tape(ctx, x, y, w, h, feet, 900, 50, 4, 'right', []);
  readout(ctx, x, y + h / 2, w + 4, String(Math.round(feet / 10) * 10), 'FT', 'right', INK.cream);
  label(ctx, 'ALTITUDE', x + w / 2, y - 11, 13, INK.dim, 'center', 600);
  // Vertical speed and height above the surface, under the tape.
  const fpm = Math.round((aircraft.verticalSpeed * UNITS.FPM) / 10) * 10;
  panel(ctx, x, y + h + 8, w, 46, 6);
  label(ctx, 'V/S', x + 8, y + h + 20, 12, INK.dim, 'left', 600);
  label(ctx, `${fpm > 0 ? '+' : ''}${fpm}`, x + w - 8, y + h + 20, 17, fpm < -700 ? INK.amber : INK.cream, 'right');
  label(ctx, 'AGL', x + 8, y + h + 41, 12, INK.dim, 'left', 600);
  const aglFt = Math.max(0, Math.round((agl * UNITS.FT) / 5) * 5);
  label(ctx, String(aglFt), x + w - 8, y + h + 41, 17, aglFt < 150 && !aircraft.onGround && fpm < -300 ? INK.red : INK.teal, 'right');
}
