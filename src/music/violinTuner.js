import { centsBetween, frequencyToNote, midiToFrequency } from '../utils/pitch.js';
import { VIOLIN_STRINGS } from './violinFingering.js';

const MIN_CLARITY = 0.86;
const MIN_LEVEL_DB = -55;
const AUTO_RANGE_CENTS = 100;
const SELECTED_RANGE_CENTS = 200;
const IN_TUNE_CENTS = 5;
const MAX_FRAME_GAP_MS = 150;
const MAX_JUMP_CENTS = 35;
const MIN_SAMPLES = 3;
const MAX_SAMPLES = 5;

export const TUNER_TARGETS = VIOLIN_STRINGS.map(({ name, midi }) => {
  const frequency = midiToFrequency(midi);
  return { name, label: frequencyToNote(frequency).label, frequency };
});

export const EMPTY_TUNING = { phase: 'waiting', target: null, samples: [], reading: null };
const OFF_TARGET = { ...EMPTY_TUNING, phase: 'off-target' };

function closestString(frequency) {
  return TUNER_TARGETS.reduce((closest, candidate) =>
    Math.abs(centsBetween(frequency, candidate.frequency)) < Math.abs(centsBetween(frequency, closest.frequency))
      ? candidate : closest);
}

/** Resolve a confident open-string reading from a short run of consistent microphone frames. */
export function observeTuning(previous, { frequency, clarity, levelDb, timeMs }, selectedString) {
  if (!Number.isFinite(frequency) || frequency <= 0 || !(clarity >= MIN_CLARITY) || !(levelDb >= MIN_LEVEL_DB)) {
    return EMPTY_TUNING;
  }

  const selected = TUNER_TARGETS.find(({ name }) => name === selectedString);
  const target = selected ?? closestString(frequency);
  const cents = centsBetween(frequency, target.frequency);
  if (Math.abs(cents) > (selected ? SELECTED_RANGE_CENTS : AUTO_RANGE_CENTS)) return OFF_TARGET;

  const last = previous.samples.at(-1);
  const canContinue = last && previous.target === target && timeMs > last.timeMs
    && timeMs - last.timeMs <= MAX_FRAME_GAP_MS && Math.abs(cents - last.cents) <= MAX_JUMP_CENTS;
  const samples = [...(canContinue ? previous.samples.slice(1 - MAX_SAMPLES) : []), { cents, timeMs }];
  if (samples.length < MIN_SAMPLES) return { phase: 'measuring', target, samples, reading: null };

  const ordered = samples.map((sample) => sample.cents).sort((a, b) => a - b);
  const middle = Math.floor(ordered.length / 2);
  const median = (ordered[middle] + ordered[Math.ceil(ordered.length / 2) - 1]) / 2;
  const smoothed = Math.round(median * 10) / 10;
  const direction = Math.abs(smoothed) <= IN_TUNE_CENTS ? 'in-tune' : smoothed < 0 ? 'flat' : 'sharp';
  return {
    phase: 'ready',
    target,
    samples,
    reading: { cents: smoothed, frequency: target.frequency * 2 ** (median / 1200), direction },
  };
}
