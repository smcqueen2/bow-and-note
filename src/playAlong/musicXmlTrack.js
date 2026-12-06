import { documentForPart, extractPart } from '../music/musicXml.js';

/** Keep individual written symbols for inspection and combine ties for playback. */
export function readMusicXmlTrack(score, partId) {
  const document = documentForPart(score, partId);
  const { events, tempoChanges, warnings, writtenEvents } = extractPart(document, { timed: true });
  const changes = [{ quarter: 0, bpm: 120 }, ...tempoChanges.sort((a, b) => a.quarter - b.quarter)];
  let seconds = 0;
  let quarter = 0;
  let changeIndex = 0;

  const advanceTo = (target) => {
    let next = changes[changeIndex + 1];
    while (next && next.quarter <= target + 1e-9) {
      seconds += (next.quarter - quarter) * 60 / changes[changeIndex].bpm;
      quarter = next.quarter;
      changeIndex += 1;
      next = changes[changeIndex + 1];
    }
    seconds += (target - quarter) * 60 / changes[changeIndex].bpm;
    quarter = target;
    return seconds;
  };

  let writtenQuarter = 0;
  const symbols = writtenEvents.map((event) => {
    const start = seconds;
    writtenQuarter += event.durationQuarters;
    return { ...event, start, end: advanceTo(writtenQuarter) };
  });
  const timedEvents = events.map((event) => ({
    ...event,
    start: symbols[event.visualIndex].start,
    end: symbols[event.visualIndex + event.visualCount - 1].end,
  }));
  if (!tempoChanges.length) warnings.push('This score has no numeric tempo marking. Playback uses 120 BPM.');
  return { events: timedEvents, duration: seconds, warnings, notation: { document, symbols } };
}

/** Resolve each written symbol across the half-open interval where the score shows it. */
export function writtenSymbolAt(symbols, position) {
  if (position < 0 || position >= symbols.at(-1)?.end) return -1;
  let low = 0;
  let high = symbols.length;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (symbols[mid].end <= position) low = mid + 1;
    else high = mid;
  }
  return low < symbols.length ? low : -1;
}
