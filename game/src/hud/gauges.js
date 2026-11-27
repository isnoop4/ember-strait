// The six round steam gauges of the Pipit's panel, each drawn from the aircraft's state: airspeed,
// attitude, altimeter, turn coordinator, heading and vertical speed. Plus small engine dials.

import { PIPIT, UNITS } from '../config.js';
import { INK, font, label } from './draw.js';

const FACE = '#0b1118';
const RIM = '#2a3138';

function face(ctx, cx, cy, r, title) {
  const rim = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
  rim.addColorStop(0, '#59636d');
  rim.addColorStop(1, '#1a1f25');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fill();
  const glass = ctx.createRadialGradient(cx - r * 0.25, cy - r * 0.35, r * 0.1, cx, cy, r * 0.92);
  glass.addColorStop(0, '#18232f');
  glass.addColorStop(1, FACE);
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.9, 0, Math.PI * 2);
  ctx.fill();
  if (title) label(ctx, title, cx, cy - r * 0.3, r * 0.16, INK.dim, 'center', 600);
}

function needle(ctx, cx, cy, angle, length, colour = INK.cream, width = 2.4) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(angle);
  ctx.fillStyle = colour;
  ctx.shadowColor = colour;
  ctx.shadowBlur = 5;
  ctx.beginPath();
  ctx.moveTo(-width, length * 0.18);
  ctx.lineTo(0, -length);
  ctx.lineTo(width, length * 0.18);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = RIM;
  ctx.beginPath();
  ctx.arc(cx, cy, width * 1.7, 0, Math.PI * 2);
  ctx.fill();
}

// Ticks round a dial from value lo at angle a0 to value hi at angle a1 (radians, 0 = up, clockwise).
function scale(ctx, cx, cy, r, lo, hi, a0, a1, step, labelEvery, format = String) {
  ctx.strokeStyle = INK.cream;
  let k = 0;
  for (let v = lo; v <= hi + 1e-6; v += step, k++) {
    const a = a0 + ((v - lo) / (hi - lo)) * (a1 - a0);
    const major = k % labelEvery === 0;
    const s = Math.sin(a), c = -Math.cos(a);
    ctx.lineWidth = major ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.86, cy + c * r * 0.86);
    ctx.lineTo(cx + s * r * (major ? 0.72 : 0.78), cy + c * r * (major ? 0.72 : 0.78));
    ctx.stroke();
    if (major) label(ctx, format(v), cx + s * r * 0.57, cy + c * r * 0.57, r * 0.19, INK.cream, 'center', 600);
  }
}

function arc(ctx, cx, cy, r, a0, a1, colour) {
  ctx.strokeStyle = colour;
  ctx.lineWidth = r * 0.07;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.84, a0 - Math.PI / 2, a1 - Math.PI / 2);
  ctx.stroke();
}

export function drawAirspeed(ctx, cx, cy, r, aircraft, stallMs) {
  face(ctx, cx, cy, r, 'KNOTS');
  const A0 = 0.5, A1 = 5.9, LO = 20, HI = 180;
  const at = (kt) => A0 + ((Math.max(LO, Math.min(HI, kt)) - LO) / (HI - LO)) * (A1 - A0);
  arc(ctx, cx, cy, r, at(stallMs * UNITS.KT), at(125), INK.green);
  arc(ctx, cx, cy, r, at(125), at(PIPIT.neverExceed * UNITS.KT), INK.amber);
  arc(ctx, cx, cy, r, at(PIPIT.neverExceed * UNITS.KT), at(HI), INK.red);
  scale(ctx, cx, cy, r, LO, HI, A0, A1, 10, 2);
  needle(ctx, cx, cy, at(aircraft.speed * UNITS.KT), r * 0.74);
}

export function drawAttitude(ctx, cx, cy, r, aircraft) {
  face(ctx, cx, cy, r, null);
  const inner = r * 0.9;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, inner, 0, Math.PI * 2);
  ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-aircraft.roll);
  const pxPerRad = inner * 2.1;
  const shift = Math.max(-inner * 0.8, Math.min(inner * 0.8, aircraft.attitude * pxPerRad));
  ctx.fillStyle = INK.sky;
  ctx.fillRect(-inner * 2, -inner * 3 + shift, inner * 4, inner * 3);
  ctx.fillStyle = INK.earth;
  ctx.fillRect(-inner * 2, shift, inner * 4, inner * 3);
  ctx.strokeStyle = INK.cream;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-inner * 2, shift);
  ctx.lineTo(inner * 2, shift);
  for (const deg of [-20, -10, 10, 20]) {
    const y = shift - ((deg * Math.PI) / 180) * pxPerRad;
    ctx.moveTo(-inner * 0.28, y);
    ctx.lineTo(inner * 0.28, y);
  }
  ctx.stroke();
  // Bank pointer rides with the horizon; the index on the case stays put.
  ctx.fillStyle = INK.cream;
  ctx.beginPath();
  ctx.moveTo(0, -inner * 0.98);
  ctx.lineTo(-inner * 0.08, -inner * 0.82);
  ctx.lineTo(inner * 0.08, -inner * 0.82);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = INK.amber;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.56, cy);
  ctx.lineTo(cx - r * 0.2, cy);
  ctx.lineTo(cx, cy + r * 0.14);
  ctx.lineTo(cx + r * 0.2, cy);
  ctx.lineTo(cx + r * 0.56, cy);
  ctx.stroke();
  ctx.lineCap = 'butt';
  for (const deg of [-60, -30, 0, 30, 60]) {
    const a = (deg * Math.PI) / 180;
    ctx.strokeStyle = INK.cream;
    ctx.lineWidth = deg === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + Math.sin(a) * inner, cy - Math.cos(a) * inner);
    ctx.lineTo(cx + Math.sin(a) * inner * 0.88, cy - Math.cos(a) * inner * 0.88);
    ctx.stroke();
  }
}

export function drawAltimeter(ctx, cx, cy, r, aircraft) {
  face(ctx, cx, cy, r, 'FEET');
  scale(ctx, cx, cy, r, 0, 9, 0, Math.PI * 1.8, 0.5, 2);
  const feet = Math.max(0, aircraft.position[1] * UNITS.FT);
  ctx.fillStyle = '#05080c';
  ctx.fillRect(cx - r * 0.3, cy + r * 0.2, r * 0.6, r * 0.24);
  ctx.font = font(r * 0.2);
  label(ctx, String(Math.round(feet / 10) * 10).padStart(4, '0'), cx, cy + r * 0.33, r * 0.2, INK.amber, 'center');
  needle(ctx, cx, cy, ((feet % 10000) / 10000) * Math.PI * 2, r * 0.46, INK.cream, 3.4);
  needle(ctx, cx, cy, ((feet % 1000) / 1000) * Math.PI * 2, r * 0.76);
}

export function drawTurnCoordinator(ctx, cx, cy, r, aircraft) {
  face(ctx, cx, cy, r, 'TURN');
  ctx.strokeStyle = INK.cream;
  ctx.lineWidth = 2;
  for (const s of [-1, 1]) {
    for (const deg of [90, 70]) {
      const a = (s * deg * Math.PI) / 180;
      ctx.beginPath();
      ctx.moveTo(cx + Math.sin(a) * r * 0.86, cy - Math.cos(a) * r * 0.86);
      ctx.lineTo(cx + Math.sin(a) * r * 0.7, cy - Math.cos(a) * r * 0.7);
      ctx.stroke();
    }
  }
  // A standard-rate turn (3 degrees a second) tilts the little aircraft 20 degrees.
  const tilt = Math.max(-0.7, Math.min(0.7, (aircraft.turnRate / 0.0524) * 0.35));
  ctx.save();
  ctx.translate(cx, cy - r * 0.05);
  ctx.rotate(tilt);
  ctx.fillStyle = INK.cream;
  ctx.fillRect(-r * 0.6, -1.6, r * 1.2, 3.2);
  ctx.fillRect(-1.6, -r * 0.2, 3.2, r * 0.2);
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.09, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  // Slip ball.
  const slip = aircraft.onGround ? 0 : Math.max(-1, Math.min(1, aircraft.yawInput || 0));
  ctx.fillStyle = '#05080c';
  ctx.fillRect(cx - r * 0.42, cy + r * 0.56, r * 0.84, r * 0.17);
  ctx.fillStyle = INK.cream;
  ctx.beginPath();
  ctx.arc(cx - slip * r * 0.3, cy + r * 0.645, r * 0.075, 0, Math.PI * 2);
  ctx.fill();
}

export function drawHeadingIndicator(ctx, cx, cy, r, headingDeg, bugDeg) {
  face(ctx, cx, cy, r, null);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate((-headingDeg * Math.PI) / 180);
  for (let d = 0; d < 360; d += 10) {
    const a = (d * Math.PI) / 180;
    const major = d % 30 === 0;
    ctx.strokeStyle = INK.cream;
    ctx.lineWidth = major ? 1.8 : 1;
    ctx.beginPath();
    ctx.moveTo(Math.sin(a) * r * 0.86, -Math.cos(a) * r * 0.86);
    ctx.lineTo(Math.sin(a) * r * (major ? 0.72 : 0.78), -Math.cos(a) * r * (major ? 0.72 : 0.78));
    ctx.stroke();
    if (major) {
      ctx.save();
      ctx.rotate(a);
      const text = d % 90 === 0 ? 'NESW'[d / 90] : String(d / 10);
      label(ctx, text, 0, -r * 0.57, r * 0.2, d % 90 === 0 ? INK.amber : INK.cream, 'center');
      ctx.restore();
    }
  }
  if (bugDeg !== null) {
    ctx.rotate((bugDeg * Math.PI) / 180);
    ctx.fillStyle = INK.teal;
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.lineTo(-r * 0.1, -r * 0.9);
    ctx.lineTo(r * 0.1, -r * 0.9);
    ctx.fill();
  }
  ctx.restore();
  // The fixed aircraft symbol.
  ctx.strokeStyle = INK.amber;
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.34);
  ctx.lineTo(cx, cy + r * 0.3);
  ctx.moveTo(cx - r * 0.26, cy - r * 0.02);
  ctx.lineTo(cx + r * 0.26, cy - r * 0.02);
  ctx.moveTo(cx - r * 0.11, cy + r * 0.24);
  ctx.lineTo(cx + r * 0.11, cy + r * 0.24);
  ctx.stroke();
}

export function drawVerticalSpeed(ctx, cx, cy, r, aircraft) {
  face(ctx, cx, cy, r, 'FPM x100');
  const fpm = Math.max(-2000, Math.min(2000, aircraft.verticalSpeed * UNITS.FPM));
  for (const v of [-20, -15, -10, -5, 0, 5, 10, 15, 20]) {
    const a = -Math.PI / 2 + (v / 20) * Math.PI * 0.86;
    const s = Math.sin(a), c = -Math.cos(a);
    ctx.strokeStyle = INK.cream;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + s * r * 0.86, cy + c * r * 0.86);
    ctx.lineTo(cx + s * r * 0.74, cy + c * r * 0.74);
    ctx.stroke();
    if (v % 10 === 0) label(ctx, String(Math.abs(v)), cx + s * r * 0.58, cy + c * r * 0.58, r * 0.19, INK.cream, 'center', 600);
  }
  needle(ctx, cx, cy, -Math.PI / 2 + (fpm / 2000) * Math.PI * 0.86, r * 0.74);
}

// A small half-dial for the engine cluster: fraction 0..1 with a caption and a readout.
export function drawEngineDial(ctx, cx, cy, r, fraction, caption, text, colour) {
  face(ctx, cx, cy, r, null);
  arc(ctx, cx, cy, r, -2.2, -2.2 + 4.4 * 0.2, INK.red);
  arc(ctx, cx, cy, r, -2.2 + 4.4 * 0.2, 2.2, 'rgba(243,234,214,0.35)');
  needle(ctx, cx, cy, -2.2 + 4.4 * Math.max(0, Math.min(1, fraction)), r * 0.72, colour, 2);
  label(ctx, caption, cx, cy + r * 0.42, r * 0.24, INK.dim, 'center', 600);
  label(ctx, text, cx, cy + r * 0.7, r * 0.26, colour, 'center');
}

// The standard six in two rows of three, as flown: top airspeed, attitude, altimeter;
// bottom turn coordinator, heading, vertical speed. Returns nothing; draws at radius r.
export function drawSixPack(ctx, x, y, r, gap, flight, columns = 6) {
  const draw = [
    (cx, cy) => drawAirspeed(ctx, cx, cy, r, flight.aircraft, flight.stallSpeed),
    (cx, cy) => drawAttitude(ctx, cx, cy, r, flight.aircraft),
    (cx, cy) => drawAltimeter(ctx, cx, cy, r, flight.aircraft),
    (cx, cy) => drawTurnCoordinator(ctx, cx, cy, r, flight.aircraft),
    (cx, cy) => drawHeadingIndicator(ctx, cx, cy, r, flight.headingDeg, flight.bugDeg),
    (cx, cy) => drawVerticalSpeed(ctx, cx, cy, r, flight.aircraft),
  ];
  draw.forEach((fn, k) => {
    const col = k % columns, row = Math.floor(k / columns);
    fn(x + r + col * (2 * r + gap), y + r + row * (2 * r + gap));
  });
}
