import midiPackage from '@tonejs/midi';
import { midiToFrequency } from '../utils/pitch.js';

const { Midi } = midiPackage;

/** Read pitched, metrical MIDI tracks into the same event shape used by timed MusicXML. */
export function readMidiFile(buffer, fallbackTitle) {
  const view = new DataView(buffer);
  if (view.byteLength < 14 || view.getUint32(0) !== 0x4d546864) {
    throw new Error('Choose a standard MIDI file with a valid header.');
  }
  const division = view.getUint16(12);
  if (view.getUint16(8) > 1 || !division || (division & 0x8000)) {
    throw new Error('Choose a type 0 or 1 MIDI file with ticks-per-quarter timing.');
  }

  let midi;
  try {
    midi = new Midi(buffer);
  } catch {
    throw new Error('This MIDI file could not be read. Try exporting it again.');
  }
  if (midi.header.tempos.some(({ bpm }) => !Number.isFinite(bpm) || bpm <= 0)) {
    throw new Error('This MIDI file contains an invalid tempo.');
  }
  // MIDI starts at 120 BPM until the first tempo event. Supply that event explicitly so the
  // parser also uses 120 when calculating the elapsed time to a late first change.
  if (midi.header.tempos[0]?.ticks !== 0) {
    midi.header.tempos.unshift({ ticks: 0, bpm: 120 });
    midi.header.update();
  }

  const tracks = midi.tracks.flatMap((track, index) => {
    if (track.channel === 9) return [];
    const events = track.notes.filter(({ durationTicks }) => durationTicks > 0).map((note) => ({
      kind: 'note',
      midi: note.midi,
      frequency: midiToFrequency(note.midi),
      label: note.name.replace('#', '♯'),
      velocity: note.velocity,
      start: note.time,
      end: midi.header.ticksToSeconds(note.ticks + note.durationTicks),
    }));
    if (!events.length) return [];
    const warnings = [];
    if (track.pitchBends.length || track.controlChanges[64]?.length) {
      warnings.push('Playback uses the written MIDI pitches and lengths. Pitch bends and sustain pedal are omitted.');
    }
    return [{
      id: String(index),
      name: track.name || `Track ${index + 1} · ${track.instrument.name}`,
      violin: track.instrument.number === 40 || /violin|^vln\.?$/i.test(track.name),
      events,
      duration: Math.max(track.duration, midi.header.ticksToSeconds(track.endOfTrackTicks ?? 0)),
      warnings,
    }];
  });
  if (!tracks.length) throw new Error('This MIDI file has no pitched tracks with playable notes.');
  return { title: midi.name || fallbackTitle, tracks };
}
