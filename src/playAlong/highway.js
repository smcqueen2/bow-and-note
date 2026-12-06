import { VIOLIN_STRINGS } from '../music/violinFingering.js';
import { getNotesInRange } from './timeline.js';

export const STRING_COLORS = { G: '#ffc976', D: '#99e5a1', A: '#87caff', E: '#ff9a94' };

export function projectNote(lane, secondsToHit, lookAhead, width, height) {
  const approach = 1 - Math.max(0, Math.min(1, secondsToHit / lookAhead));
  const depth = (0.46 * approach) / (1 - 0.54 * approach);
  const halfWidth = width * (0.13 + 0.32 * depth);
  return {
    x: width / 2 + (lane - 1.5) * (halfWidth / 2),
    y: height * (0.1 + 0.73 * depth),
    scale: 0.29 + 0.71 * depth,
  };
}

function line(ctx, from, to, color, width = 1) {
  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(to.x, to.y);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function ellipse(ctx, point, radius, fill, stroke) {
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, radius, radius * 0.73, 0, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}

function text(ctx, label, x, y, size, color) {
  ctx.font = `650 ${size}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.fillText(label, x, y);
}

function markerLabel({ finger, label }) {
  if (label.startsWith('Low')) return `${finger}L`;
  if (label.startsWith('High')) return `${finger}H`;
  return String(finger);
}

/** Draw one frame at a given source time. Also usable with an offline Canvas 2D context. */
export function drawHighway(ctx, timeline, position, speed, width, height, stopAt = Infinity) {
  const lookAhead = 3 * speed;
  const radius = Math.min(33, width * 0.069, height * 0.094);
  const point = (lane, offset) => projectNote(lane, offset, lookAhead, width, height);
  const road = ctx.createLinearGradient(0, height * 0.1, 0, height * 0.86);
  road.addColorStop(0, '#202237');
  road.addColorStop(1, '#292943');
  ctx.clearRect(0, 0, width, height);
  ctx.beginPath();
  for (const [lane, offset] of [[-0.5, lookAhead], [3.5, lookAhead], [3.5, 0], [-0.5, 0]]) {
    const { x, y } = point(lane, offset);
    ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fillStyle = road;
  ctx.fill();

  for (let band = 1; band <= 7; band += 1) {
    const offset = lookAhead * (band / 8);
    line(ctx, point(-0.5, offset), point(3.5, offset), '#ffffff15');
  }
  for (const [index, { name }] of VIOLIN_STRINGS.entries()) {
    const hit = point(index, 0);
    const color = STRING_COLORS[name];
    line(ctx, point(index, lookAhead), hit, color + '70', 1.5);
    text(ctx, name, hit.x, height * 0.955, Math.max(14, radius * 0.61), color);
  }
  line(ctx, point(-0.5, 0), point(3.5, 0), '#eae5ff9a', 2);

  const nearby = getNotesInRange(timeline, position, Math.min(position + lookAhead, stopAt))
    .filter((note) => note.fingeringCue && note.start < stopAt);
  for (const note of nearby) {
    const lane = VIOLIN_STRINGS.findIndex(({ name }) => name === note.fingeringCue.string);
    const color = STRING_COLORS[note.fingeringCue.string];
    const front = point(lane, note.start - position);
    const tail = point(lane, Math.min(note.end, stopAt) - position);
    line(ctx, front, tail, color + '99', Math.max(2, radius * front.scale * 0.28));
  }
  for (const [index, { name }] of VIOLIN_STRINGS.entries()) {
    ellipse(ctx, point(index, 0), radius, '#15162a', STRING_COLORS[name]);
  }
  for (const note of nearby.reverse()) {
    const lane = VIOLIN_STRINGS.findIndex(({ name }) => name === note.fingeringCue.string);
    const marker = point(lane, note.start - position);
    const color = STRING_COLORS[note.fingeringCue.string];
    ellipse(ctx, marker, radius * marker.scale * 0.82, color, '#121427');
    text(ctx, markerLabel(note.fingeringCue), marker.x, marker.y, radius * marker.scale * 0.78, '#1a1a2b');
  }
}
