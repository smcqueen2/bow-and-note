import { getNotesInRange, playbackPosition } from './timeline.js';

const SCHEDULE_AHEAD = 0.18;
const START_DELAY = 0.06;

function addTone(context, bus, voices, { frequency, when, duration, volume, type }) {
  const oscillator = context.createOscillator();
  const envelope = context.createGain();
  const attack = Math.min(0.012, duration / 3);
  const release = Math.min(0.035, duration / 3);
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  envelope.gain.setValueAtTime(0, when);
  envelope.gain.linearRampToValueAtTime(volume, when + attack);
  envelope.gain.setValueAtTime(volume, when + duration - release);
  envelope.gain.linearRampToValueAtTime(0, when + duration);
  oscillator.connect(envelope).connect(bus);
  voices.add(oscillator);
  oscillator.onended = () => {
    voices.delete(oscillator);
    oscillator.disconnect();
    envelope.disconnect();
  };
  oscillator.start(when);
  oscillator.stop(when + duration);
}

function audibleTime(context) {
  const timestamp = context.getOutputTimestamp?.();
  if (!timestamp?.performanceTime || context.state !== 'running') return context.currentTime;
  const elapsed = (performance.now() - timestamp.performanceTime) / 1000;
  return Math.min(context.currentTime, timestamp.contextTime + Math.max(0, elapsed));
}

/** Schedule pitch envelopes against Web Audio. The view reads the same playback anchor. */
export function startTransport(context, timeline, { from, speed, loop, countIn }) {
  const to = loop?.end ?? timeline.duration;
  const bus = context.createGain();
  bus.connect(context.destination);
  const voices = new Set();
  const firstClick = context.currentTime + START_DELAY;
  const begins = firstClick + countIn;
  let segment = { sourceStart: from, audioStart: begins, scheduled: from };
  let stopped = false;

  for (let beat = 0; beat < countIn; beat += 1) {
    addTone(context, bus, voices, {
      frequency: 880, when: firstClick + beat, duration: 0.05, volume: 0.13, type: 'sine',
    });
  }

  function schedule() {
    const now = context.currentTime;
    const horizon = now + SCHEDULE_AHEAD;
    // Every cycle is anchored to the previous scheduled boundary, independent of timer jitter.
    while (segment && segment.audioStart < horizon) {
      const { audioStart, sourceStart, scheduled } = segment;
      const audioEnd = audioStart + (to - sourceStart) / speed;
      if (audioEnd <= now && loop) {
        const length = (to - loop.start) / speed;
        segment = {
          sourceStart: loop.start,
          audioStart: audioEnd + Math.floor((now - audioEnd) / length) * length,
          scheduled: loop.start,
        };
        continue;
      }
      const windowEnd = Math.min(to, sourceStart + (horizon - audioStart) * speed);
      if (windowEnd <= scheduled) return;
      for (const note of getNotesInRange(timeline, scheduled, windowEnd)) {
        if (note.start >= windowEnd || (note.start < scheduled && scheduled !== sourceStart)) continue;
        const when = Math.max(now, audioStart + (Math.max(note.start, sourceStart) - sourceStart) / speed);
        const end = audioStart + (Math.min(note.end, to) - sourceStart) / speed;
        if (end > when) {
          addTone(context, bus, voices, {
            frequency: note.frequency, when, duration: end - when,
            volume: (note.velocity ?? 0.8) * 0.2, type: 'triangle',
          });
        }
      }
      if (windowEnd < to) {
        segment.scheduled = windowEnd;
        return;
      }
      segment = loop ? {
        sourceStart: loop.start,
        audioStart: audioEnd,
        scheduled: loop.start,
      } : null;
    }
  }

  schedule();
  const timer = setInterval(schedule, 25);

  return {
    read() {
      const elapsed = audibleTime(context) - begins;
      return {
        position: playbackPosition(countIn ? elapsed : Math.max(0, elapsed), from, to, loop, speed),
        remaining: countIn && elapsed < 0 ? Math.min(countIn, Math.ceil(-elapsed)) : 0,
        finished: !loop && elapsed >= (to - from) / speed,
      };
    },
    stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(timer);
      bus.disconnect();
      for (const voice of voices) voice.stop();
      voices.clear();
    },
  };
}
