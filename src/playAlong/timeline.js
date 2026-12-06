import { getViolinFingering } from '../music/violinFingering.js';

export function firstEventAt(events, time) {
  let low = 0;
  let high = events.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (events[mid].start < time) low = mid + 1;
    else high = mid;
  }
  return low;
}

/** Resolve finger cues once. Overlaps remain audible but require a scored double-stop fingering. */
export function makeTimeline({ events, duration, warnings = [] }) {
  if (!Number.isFinite(duration) || duration <= 0) throw new Error('This part has no valid playback length.');
  const notes = events
    .filter(({ kind }) => kind === 'note')
    .sort((a, b) => a.start - b.start)
    .map((note) => ({ ...note, fingeringCue: getViolinFingering(note, { useSpelling: note.visualIndex !== undefined }) }));
  const unsupported = notes.filter(({ fingeringCue }) => !fingeringCue).length;
  const messages = [...warnings];
  if (unsupported) {
    messages.push(`${unsupported} ${unsupported === 1 ? 'note has' : 'notes have'} no supported first-position fingering. Listen for these notes without a lane cue.`);
  }

  let overlapping = false;
  let latest = null;
  let maxLength = 0;
  for (const note of notes) {
    if (latest && note.start < latest.end - 1e-9) {
      note.fingeringCue = null;
      latest.fingeringCue = null;
      overlapping = true;
    }
    if (!latest || note.end > latest.end) latest = note;
    maxLength = Math.max(maxLength, note.end - note.start);
  }
  if (overlapping) messages.push('Overlapping notes play together. Their violin fingerings need to be checked against the score.');
  return { notes, duration, maxLength, warnings: messages };
}

export function getNotesInRange(timeline, start, end) {
  const { notes, maxLength } = timeline;
  const result = [];
  for (let index = firstEventAt(notes, start - maxLength); index < notes.length; index += 1) {
    const note = notes[index];
    if (note.start > end) break;
    if (note.end > start) result.push(note);
  }
  return result;
}

/** The first pass can begin mid-loop. Every later pass starts at the loop in point. */
export function playbackPosition(elapsed, from, to, loop, speed) {
  const passed = elapsed * speed;
  if (passed < 0) return from + passed;
  if (!loop) return Math.min(to, from + passed);
  const firstLength = to - from;
  if (passed < firstLength) return from + passed;
  return loop.start + (passed - firstLength) % (to - loop.start);
}
