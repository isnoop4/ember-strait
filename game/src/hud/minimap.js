// The chart in the corner: the whole archipelago painted once from the heightfield, with the airfields,
// villages, rings still to fly, the next target and the aircraft's position and track on top.

import { AIRFIELDS } from '../airfields.js';
import { WORLD } from '../config.js';
import { heightAt } from '../terrain.js';
import { VILLAGES } from '../villages.js';
import { INK, label, panel, roundRect } from './draw.js';

const CHART_PIXELS = 192;

// Paints the islands into an offscreen canvas; called once at load.
export function paintChart() {
  const chart = document.createElement('canvas');
  chart.width = chart.height = CHART_PIXELS;
  const ctx = chart.getContext('2d');
  const image = ctx.createImageData(CHART_PIXELS, CHART_PIXELS);
  for (let py = 0; py < CHART_PIXELS; py++) {
    for (let px = 0; px < CHART_PIXELS; px++) {
      const x = ((px + 0.5) / CHART_PIXELS - 0.5) * WORLD.size;
      const z = ((py + 0.5) / CHART_PIXELS - 0.5) * WORLD.size;
      const h = heightAt(x, z);
      let c;
      if (h < -14) c = [14, 44, 66];
      else if (h < 0.5) c = [28, 84, 104];
      else if (h < 6) c = [205, 190, 150];
      else if (h < 120) c = [92, 132, 84];
      else if (h < 330) c = [122, 118, 92];
      else c = [150, 120, 110];
      const o = (py * CHART_PIXELS + px) * 4;
      image.data[o] = c[0]; image.data[o + 1] = c[1]; image.data[o + 2] = c[2]; image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return chart;
}

// flight: { aircraft, run, target } ; draws a size x size chart with its top-left at x, y.
export function drawMinimap(ctx, chart, x, y, size, flight) {
  panel(ctx, x - 5, y - 5, size + 10, size + 10, 9, INK.glassDeep);
  ctx.save();
  roundRect(ctx, x, y, size, size, 6);
  ctx.clip();
  ctx.globalAlpha = 0.92;
  ctx.drawImage(chart, x, y, size, size);
  ctx.globalAlpha = 1;
  const at = (wx, wz) => [x + (wx / WORLD.size + 0.5) * size, y + (wz / WORLD.size + 0.5) * size];

  for (const field of AIRFIELDS) {
    const [fx, fy] = at(field.x, field.z);
    const half = Math.max(5, (field.length / 2 / WORLD.size) * size * 2.4);
    ctx.strokeStyle = INK.cream;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(fx - field.dir[0] * half, fy - field.dir[2] * half);
    ctx.lineTo(fx + field.dir[0] * half, fy + field.dir[2] * half);
    ctx.stroke();
    label(ctx, field.id, fx + 7, fy - 9, 11, INK.cream, 'left');
  }
  for (const village of VILLAGES) {
    const [vx, vy] = at(village.x, village.z);
    const drop = flight.run && flight.run.drops.find((d) => d.village === village);
    ctx.fillStyle = drop && !drop.result ? INK.vermilion : 'rgba(243,234,214,0.75)';
    ctx.fillRect(vx - 2.5, vy - 2.5, 5, 5);
  }
  if (flight.run) {
    flight.run.rings.forEach((ring, k) => {
      if (k < flight.run.nextRing) return;
      const [rx, ry] = at(ring.position[0], ring.position[2]);
      ctx.strokeStyle = INK.amber;
      ctx.lineWidth = k === flight.run.nextRing ? 2.4 : 1.2;
      ctx.beginPath();
      ctx.arc(rx, ry, k === flight.run.nextRing ? 4.5 : 2.6, 0, Math.PI * 2);
      ctx.stroke();
    });
  }
  const p = flight.aircraft.position;
  const [ax, ay] = at(p[0], p[2]);
  if (flight.target) {
    const [tx, ty] = at(flight.target.position[0], flight.target.position[2]);
    ctx.strokeStyle = INK.teal;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.translate(Math.max(x + 4, Math.min(x + size - 4, ax)), Math.max(y + 4, Math.min(y + size - 4, ay)));
  ctx.rotate(flight.aircraft.heading);
  ctx.fillStyle = INK.cream;
  ctx.strokeStyle = '#0a141c';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(6, 6);
  ctx.lineTo(0, 3);
  ctx.lineTo(-6, 6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
  label(ctx, 'N', x + size - 10, y + 11, 12, INK.vermilion, 'center');
}
