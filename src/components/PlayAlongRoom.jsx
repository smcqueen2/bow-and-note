import { useEffect, useMemo, useRef, useState } from 'react';
import { readScore } from '../music/musicXml.js';
import { readMusicXmlTrack } from '../playAlong/musicXmlTrack.js';
import { makeTimeline } from '../playAlong/timeline.js';
import PlayAlongPlayer from './PlayAlongPlayer.jsx';

const DEMO_URL = `${import.meta.env.BASE_URL}demos/four-string-warm-up.musicxml`;
const MAX_FILE_SIZE = 2 * 1024 * 1024;

async function fromMidi(buffer, title) {
  const { readMidiFile } = await import('../music/midiFile.js');
  return readMidiFile(buffer, title);
}

function fromScore(score) {
  return {
    title: score.title,
    tracks: score.parts.map(({ id, name }) => ({
      id, name, violin: /violin|^vln\.?$/i.test(name), score,
    })),
  };
}

export default function PlayAlongRoom({ active, currentScore }) {
  const fileInput = useRef(null);
  const request = useRef(0);
  const [selection, setSelection] = useState(null);
  const [status, setStatus] = useState({ busy: false, error: '' });

  function select(source, loadId, preferredTrack) {
    const trackId = preferredTrack ?? (source.tracks.find(({ violin }) => violin) ?? source.tracks[0]).id;
    setSelection({ ...source, loadId, trackId });
    setStatus({ busy: false, error: '' });
  }

  useEffect(() => {
    if (!active || selection) return undefined;
    const loadId = ++request.current;
    const controller = new AbortController();
    setStatus({ busy: true, error: '' });
    void fetch(DEMO_URL, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error('The demo could not be opened. Import a file to start.');
      const demo = fromScore(readScore(await response.text(), 'Four-string warm-up'));
      if (loadId === request.current && !controller.signal.aborted) select(demo, loadId);
    }).catch((error) => {
      if (loadId === request.current && !controller.signal.aborted) {
        setStatus({ busy: false, error: error.message });
      }
    });
    return () => controller.abort();
  }, [active, selection]);

  const result = useMemo(() => {
    if (!selection) return null;
    const track = selection.tracks.find(({ id }) => id === selection.trackId);
    try {
      const timedTrack = track.score ? readMusicXmlTrack(track.score, track.id) : track;
      return { timeline: makeTimeline(timedTrack), notation: timedTrack.notation };
    } catch (error) {
      return { error: error.message };
    }
  }, [selection]);

  async function onFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const loadId = ++request.current;
    setStatus({ busy: true, error: '' });
    try {
      if (file.size > MAX_FILE_SIZE) throw new Error('Choose a MIDI or MusicXML file smaller than 2 MB.');
      const title = file.name.replace(/\.[^.]+$/, '');
      let source;
      if (/\.midi?$/i.test(file.name)) source = await fromMidi(await file.arrayBuffer(), title);
      else if (/\.(musicxml|xml)$/i.test(file.name)) source = fromScore(readScore(await file.text(), title));
      else throw new Error('Choose a .mid, .midi, .musicxml or .xml file.');
      if (loadId === request.current) select(source, loadId);
    } catch (error) {
      if (loadId === request.current) setStatus({ busy: false, error: error.message });
    }
  }

  if (!active) return null;

  return (
    <section className="playalong" aria-labelledby="playalong-title">
      <div className="playalong-heading">
        <div>
          <h1 id="playalong-title">Play-along</h1>
          <p>Play each note as it reaches the line.</p>
        </div>
        <div className="playalong-source-buttons">
          <button className="button button-outline" type="button" onClick={() => fileInput.current?.click()}>
            Import MIDI or MusicXML
          </button>
          <input type="file" aria-label="Local practice file" ref={fileInput} accept=".mid,.midi,.musicxml,.xml" onChange={onFile} hidden />
          {currentScore && <button className="button button-outline" type="button" onClick={() =>
            select(fromScore(currentScore.exercise), ++request.current, currentScore.partId)}>
            Use current exercise
          </button>}
        </div>
      </div>
      {status.busy && <p className="inline-message" role="status">Opening practice file…</p>}
      {(status.error || result?.error) && <p className="inline-message load-error" role="alert">{status.error || result.error}</p>}
      {selection && (
        <div className="playalong-track">
          <h2>{selection.title}</h2>
          <label>
            <span id="playalong-track-label">{selection.tracks.some(({ score }) => score) ? 'Part' : 'Melody track'}</span>
            <select aria-labelledby="playalong-track-label" value={selection.trackId} onChange={(event) => {
              const trackId = event.target.value;
              setSelection({ ...selection, trackId });
            }}>
              {selection.tracks.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
        </div>
      )}
      {result?.timeline && (
        <PlayAlongPlayer key={`${selection.loadId}:${selection.trackId}`}
          timeline={result.timeline} notation={result.notation} />
      )}
    </section>
  );
}
