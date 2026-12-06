import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import midiPackage from '@tonejs/midi';
import { DOMParser } from '@xmldom/xmldom';
import { readMidiFile } from '../src/music/midiFile.js';
import { readScore } from '../src/music/musicXml.js';
import { projectNote } from '../src/playAlong/highway.js';
import { readMusicXmlTrack, writtenSymbolAt } from '../src/playAlong/musicXmlTrack.js';
import { getNotesInRange, makeTimeline, playbackPosition } from '../src/playAlong/timeline.js';
import { startTransport } from '../src/playAlong/transport.js';

const { Midi } = midiPackage;
const parseXml = (source) => new DOMParser().parseFromString(source, 'application/xml');
const fixture = readFileSync(new URL('../public/samples/four-string-warm-up.mid', import.meta.url));
const readFixture = () => readMidiFile(Uint8Array.from(fixture).buffer, 'Fixture');
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} ≈ ${expected}`);

test('MIDI tracks retain their names, exact triplets, tempo changes, gaps and attacks', () => {
  const { tracks } = readFixture();
  const [melody, openStrings] = tracks.map(makeTimeline);
  assert.deepEqual(tracks.map(({ name }) => name), ['Violin melody', 'Open strings']);
  assert.deepEqual(openStrings.notes.map(({ fingeringCue: cue }) => [cue.string, cue.finger]),
    [['G', 0], ['D', 0], ['A', 0], ['E', 0]]);
  const [low, high, third] = melody.notes.slice(5, 8);
  assert.equal(low.fingeringCue.label, 'Low 2');
  assert.equal(high.fingeringCue.label, 'High 2');
  near(low.start, 2.9);
  near(high.start - low.start, 1 / 6);
  near(third.start - high.start, 1 / 6);
  assert.equal(getNotesInRange(melody, 4.45, 4.45).length, 0);
  const repeated = melody.notes.filter(({ midi }) => midi === 73);
  assert.equal(repeated.length, 2);
  assert.ok(repeated[0].end < repeated[1].start);
});

test('a late first MIDI tempo uses 120 BPM before the change', () => {
  const midi = new Midi();
  midi.header.tempos.push({ ticks: 480, bpm: 60 });
  midi.header.update();
  midi.addTrack().addNote({ midi: 62, ticks: 240, durationTicks: 480, velocity: 0.5 });
  const encoded = midi.toArray();
  const [track] = readMidiFile(encoded.buffer, 'Late tempo').tracks;
  near(track.events[0].start, 0.25);
  near(track.events[0].end, 1);
});

test('MusicXML uses an offset tempo change inside a tie and preserves written rests and alternate fingering', () => {
  const xml = `<score-partwise version="4.0">
    <part-list><score-part id="V"><part-name>Violin</part-name></score-part></part-list>
    <part id="V"><measure number="1"><attributes><divisions>12</divisions></attributes>
      <direction><sound tempo="120"/></direction>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>12</duration><tie type="start"/>
        <notations><technical><fingering>4</fingering><string>3</string></technical></notations></note>
    </measure><measure number="2">
      <direction><sound tempo="60"><offset>-6</offset></sound></direction>
      <note><pitch><step>A</step><octave>4</octave></pitch><duration>12</duration><tie type="stop"/></note>
      <note><rest/><duration>4</duration></note>
      <note><pitch><step>A</step><alter>-1</alter><octave>4</octave></pitch><duration>4</duration></note>
    </measure></part>
  </score-partwise>`;
  const score = readScore(xml, 'Fixture', parseXml);
  const track = readMusicXmlTrack(score, 'V');
  const { notes } = makeTimeline(track);
  assert.equal(notes.length, 2);
  assert.equal(notes[0].visualCount, 2);
  assert.equal(notes[0].fingeringCue.string, 'D');
  assert.equal(notes[0].fingeringCue.finger, 4);
  assert.equal(notes[1].fingeringCue.label, 'Low 4');
  near(notes[0].end, 1.75);
  near(notes[1].start, 1.75 + 1 / 3);

  const { symbols } = track.notation;
  assert.deepEqual(symbols.map(({ kind, visualIndex }) => [kind, visualIndex]), [
    ['note', 0], ['note', 1], ['rest', 2], ['note', 3],
  ]);
  near(symbols[1].start, 0.75);
  assert.equal(writtenSymbolAt(symbols, 0.74), 0);
  assert.equal(writtenSymbolAt(symbols, 0.75), 1);
  assert.equal(writtenSymbolAt(symbols, 1.75), 2);
  assert.equal(writtenSymbolAt(symbols, notes[1].start), 3);
  assert.equal(writtenSymbolAt(symbols, -0.05), -1);
  assert.equal(writtenSymbolAt(symbols, track.duration), -1);
  assert.equal(writtenSymbolAt(symbols, 0), 0);
});

test('the score-backed warm-up resolves both selectable parts and their fingerings', () => {
  const file = new URL('../public/demos/four-string-warm-up.musicxml', import.meta.url);
  const score = readScore(readFileSync(file, 'utf8'), 'Warm-up', parseXml);
  const [melody, openStrings] = score.parts.map(({ id }) => readMusicXmlTrack(score, id));
  near(melody.duration, 12.4);
  near(openStrings.duration, 12.4);
  assert.equal(melody.notation.symbols.length, 27);
  assert.deepEqual(melody.notation.symbols.slice(4, 8).map(({ label }) => label), ['E4', 'F4', 'F♯4', 'G4']);
  near(melody.notation.symbols[6].start, 2.9 + 1 / 6);
  assert.deepEqual(makeTimeline(openStrings).notes.slice(0, 4).map(({ fingeringCue }) => fingeringCue.string),
    ['G', 'D', 'A', 'E']);
  const scoredFourthFinger = makeTimeline(melody).notes.find(({ fingeringCue }) => fingeringCue?.marked);
  assert.equal(scoredFourthFinger.fingeringCue.finger, 4);
  assert.equal(scoredFourthFinger.fingeringCue.string, 'D');
});

test('overlaps and pitches beyond first position keep their sound but have visible limitations', () => {
  const events = [
    { kind: 'note', midi: 55, label: 'G3', start: 0, end: 1 },
    { kind: 'note', midi: 62, label: 'D4', start: 0.5, end: 0.7 },
    { kind: 'note', midi: 84, label: 'C6', start: 1, end: 2 },
  ];
  const timeline = makeTimeline({ events, duration: 2 });
  assert.equal(timeline.warnings.length, 2);
  assert.equal(timeline.notes.length, 3);
  assert.ok(timeline.notes.every(({ fingeringCue }) => fingeringCue === null));
});

test('projection hits the same target at every speed and loop position wraps at the audio boundary', () => {
  const hit = projectNote(1, 0, 3, 800, 400);
  assert.equal(hit.y, 332);
  assert.deepEqual(projectNote(1, 0, 1.5, 800, 400), hit);
  assert.ok(projectNote(1, 2, 3, 800, 400).y < hit.y);
  near(playbackPosition(2, 2, 3, { start: 1 }, 0.5), 1);
  near(playbackPosition(3, 2, 3, { start: 1 }, 0.5), 1.5);
});

test('transport schedules sample clock onsets, clips a carried note at the loop edge and stops queued voices', () => {
  const notes = [];
  const gain = { setValueAtTime() {}, linearRampToValueAtTime() {} };
  const context = {
    currentTime: 1,
    createGain: () => ({ connect: () => ({ connect() {} }), disconnect() {}, gain }),
    createOscillator: () => {
      const recorded = { stopped: false };
      notes.push(recorded);
      return {
        frequency: {},
        connect: (destination) => destination,
        start: (when) => { recorded.start = when; },
        stop: (when) => { recorded.end = when; recorded.stopped = when === undefined; },
      };
    },
  };
  const timeline = makeTimeline({
    events: [{ kind: 'note', midi: 55, frequency: 196, label: 'G3', start: 0, end: 1 }],
    duration: 1,
  });
  const loop = { start: 0.2, end: 0.5 };
  const transport = startTransport(context, timeline, { from: 0.45, speed: 1, loop, countIn: 0 });
  try {
    assert.equal(notes.length, 2);
    near(notes[0].start, 1.06);
    near(notes[0].end, 1.11);
    near(notes[1].start, 1.11);
    context.currentTime = 1.12;
    near(transport.read().position, 0.21);
  } finally {
    transport.stop();
  }
  assert.ok(notes.every(({ stopped }) => stopped));
});
