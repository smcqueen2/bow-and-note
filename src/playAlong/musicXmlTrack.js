import { documentForPart, extractPart } from '../music/musicXml.js';

/** Convert the existing written event sequence using a tempo map in quarter-note units. */
export function readMusicXmlTrack(score, partId) {
  const { events, tempoChanges, warnings } = extractPart(documentForPart(score, partId), { timed: true });
  const changes = [{ quarter: 0, bpm: 120 }, ...tempoChanges.sort((a, b) => a.quarter - b.quarter)];
  let seconds = 0;
  let quarter = 0;
  let changeIndex = 0;

  // Event boundaries are visited in order, including both ends of ties spanning a tempo change.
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
  const timedEvents = events.map((event) => {
    const start = advanceTo(writtenQuarter);
    writtenQuarter += event.durationQuarters;
    return { ...event, start, end: advanceTo(writtenQuarter) };
  });
  if (!tempoChanges.length) warnings.push('This score has no numeric tempo marking. Playback uses 120 BPM.');
  return { events: timedEvents, duration: seconds, warnings };
}
