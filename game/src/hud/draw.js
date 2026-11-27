// Shared palette and small drawing helpers for everything painted on the HUD canvas.

export const INK = {
  glass: 'rgba(7, 16, 26, 0.62)',
  glassDeep: 'rgba(5, 11, 18, 0.86)',
  edge: 'rgba(243, 234, 214, 0.28)',
  cream: '#f3ead6',
  dim: 'rgba(243, 234, 214, 0.62)',
  amber: '#ffb62e',
  vermilion: '#ff5a2a',
  teal: '#46d6c8',
  green: '#7be36a',
  red: '#ff3b30',
  sky: '#3f8fd0',
  earth: '#8a5a33',
};

export const FONT = '"Barlow Condensed", "Noto Sans Condensed", "Roboto Condensed", "DIN Alternate", "Arial Narrow", "Liberation Sans Narrow", "Helvetica Neue", Arial, sans-serif';

export const font = (px, weight = 700) => `${weight} ${px}px ${FONT}`;

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function panel(ctx, x, y, w, h, r = 8, fill = INK.glass) {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.2;
  ctx.strokeStyle = INK.edge;
  ctx.stroke();
}

export function label(ctx, text, x, y, px, colour = INK.cream, align = 'left', weight = 700) {
  ctx.font = font(px, weight);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

// Text with a dark outline, for labels that sit directly on the world.
export function outlined(ctx, text, x, y, px, colour = INK.cream, align = 'center') {
  ctx.font = font(px);
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, px * 0.22);
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(4, 10, 16, 0.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = colour;
  ctx.fillText(text, x, y);
}

export function bar(ctx, x, y, w, h, fraction, colour) {
  ctx.fillStyle = 'rgba(243, 234, 214, 0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = colour;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
  ctx.strokeStyle = INK.edge;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}
