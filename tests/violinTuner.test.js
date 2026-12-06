import assert from 'node:assert/strict';
import test from 'node:test';
import { AUDIO_WINDOW, createObserver } from '../src/audio/observations.js';
import { EMPTY_TUNING, observeTuning, TUNER_TARGETS } from '../src/music/violinTuner.js';

const targets = Object.fromEntries(TUNER_TARGETS.map((target) => [target.name, target]));
const atCents = (reference, cents) => reference * 2 ** (cents / 1200);
const frame = (frequency, timeMs, quality = {}) => ({
  frequency, timeMs, clarity: 0.98, levelDb: -22, ...quality,
});
const apply = (frames, selected = 'auto') => frames.reduce((state, observation) =>
  observeTuning(state, observation, selected), EMPTY_TUNING);

test('the real pitch detector feeds all four standard open strings to the tuner', () => {
  assert.deepEqual(TUNER_TARGETS.map(({ label }) => label), ['G3', 'D4', 'A4', 'E5']);
  assert.equal(targets.A.frequency, 440);
  const sampleRate = 48000;
  const observe = createObserver(sampleRate);
  for (const target of TUNER_TARGETS) {
    const frequency = atCents(target.frequency, 3);
    const frames = [0, 1, 2].map((window) => {
      const samples = Float32Array.from({ length: AUDIO_WINDOW }, (_, index) => {
        const phase = 2 * Math.PI * frequency * (index + window * 1920) / sampleRate;
        return 0.09 * Math.sin(phase) + 0.05 * Math.sin(2 * phase);
      });
      return observe(samples, window * 40);
    });
    const state = apply(frames);
    assert.equal(state.target, target);
    assert.equal(state.reading.direction, 'in-tune');
    assert.ok(Math.abs(state.reading.cents - 3) < 0.5);
  }
});

test('signed deviation reports which way to tune and smooths brief outliers', () => {
  const centsFrames = (offsets) => offsets.map((cents, index) => frame(atCents(440, cents), index * 40));
  const flat = apply(centsFrames([-22, -19, -20, -20, -6]));
  assert.equal(flat.reading.cents, -20);
  assert.equal(flat.reading.direction, 'flat');
  const sharp = apply(centsFrames([28, 30, 29]));
  assert.equal(sharp.reading.cents, 29);
  assert.equal(sharp.reading.direction, 'sharp');
  assert.equal(apply(centsFrames([5, 5, 5])).reading.direction, 'in-tune');
  assert.equal(apply(centsFrames([-5.2, -5.2, -5.2])).reading.direction, 'flat');
});

test('manual string selection handles a larger deviation without tuning the wrong string or octave', () => {
  const detuned = [0, 40, 80].map((ms) => frame(atCents(targets.D.frequency, -150), ms));
  assert.equal(apply(detuned).phase, 'off-target');
  assert.equal(apply(detuned, 'D').reading.cents, -150);
  for (const frequency of [targets.G.frequency, targets.D.frequency * 2, 369.99]) {
    assert.equal(apply([0, 40, 80].map((ms) => frame(frequency, ms)), 'D').phase, 'off-target');
  }
});

test('silence, unclear pitch and missing frames clear a previously stable reading', () => {
  const stable = apply([0, 40, 80].map((time) => frame(440, time)));
  assert.ok(stable.reading);
  for (const input of [frame(0, 120), frame(440, 120, { clarity: 0.5 }), frame(440, 120, { levelDb: -65 })]) {
    assert.equal(observeTuning(stable, input, 'auto'), EMPTY_TUNING);
  }
  const delayed = observeTuning(stable, frame(440, 260), 'auto');
  assert.equal(delayed.phase, 'measuring');
  assert.equal(delayed.reading, null);
});

test('a different string or a sudden pitch jump needs a fresh run of observations', () => {
  const stable = apply([0, 40, 80].map((time) => frame(440, time)));
  const changedString = observeTuning(stable, frame(targets.E.frequency, 120), 'auto');
  assert.equal(changedString.target, targets.E);
  assert.equal(changedString.reading, null);
  const jumpedPitch = observeTuning(stable, frame(atCents(440, -65), 120), 'auto');
  assert.equal(jumpedPitch.samples.length, 1);
  assert.equal(jumpedPitch.reading, null);
});
