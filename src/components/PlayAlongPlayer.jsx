import { useState } from 'react';
import usePlayAlong from '../hooks/usePlayAlong.js';
import usePlayerFullscreen from '../hooks/usePlayerFullscreen.js';
import { formatFingerMarker } from '../music/violinFingering.js';
import { STRING_COLORS } from '../playAlong/highway.js';
import { getNotesInRange } from '../playAlong/timeline.js';
import { Fingerboard } from './FingerGuide.jsx';
import Icon from './Icon.jsx';
import PlayAlongScore from './PlayAlongScore.jsx';
import NoteHighway from './NoteHighway.jsx';

function clockLabel(seconds, precise = false) {
  const value = Math.max(0, seconds);
  const minutes = Math.floor(value / 60);
  const withinMinute = precise ? Math.floor((value % 60) * 10) / 10 : Math.floor(value % 60);
  return `${minutes}:${precise ? withinMinute.toFixed(1).padStart(4, '0') : String(withinMinute).padStart(2, '0')}`;
}

export default function PlayAlongPlayer({ timeline, notation }) {
  const { playerRef, buttonRef, expanded, inPage, toggleFullscreen } = usePlayerFullscreen();
  const { position, remaining, status, error, currentPosition, play, stop, seek } = usePlayAlong(timeline);
  const [speed, setSpeed] = useState(1);
  const [countIn, setCountIn] = useState(false);
  const [loop, setLoop] = useState({ start: 0, end: timeline.duration, enabled: false });
  const settings = { speed, countIn: countIn ? 3 : 0, loop: loop.enabled ? loop : null };
  const waiting = status === 'starting';
  const time = Math.max(0, position);
  const playhead = Math.min(time, timeline.duration);
  const current = remaining ? [] : getNotesInRange(timeline, position, position);
  const active = current.length === 1 ? current[0] : null;
  const cue = active?.fingeringCue;
  let cueLabel = 'Rest';
  if (cue) cueLabel = `${cue.string} string · ${cue.label}`;
  else if (active) cueLabel = 'Fingering unavailable';
  else if (remaining) cueLabel = 'Get ready';
  else if (current.length > 1) cueLabel = 'Overlapping notes';
  else if (playhead >= timeline.duration) cueLabel = 'Finished';

  function updateLoop(next) {
    setLoop(next);
    if (status === 'playing') seek(currentPosition(), { ...settings, loop: next.enabled ? next : null });
  }

  function markBoundary(boundary) {
    const separation = Math.min(0.1, timeline.duration);
    const now = Math.min(timeline.duration, Math.max(0, currentPosition()));
    const point = boundary === 'start'
      ? Math.min(now, loop.end - separation)
      : Math.max(now, loop.start + separation);
    updateLoop({ ...loop, [boundary]: point });
  }

  function restart() {
    const at = loop.enabled ? loop.start : 0;
    if (status === 'playing') void play(settings, at);
    else stop(at);
  }

  function changeSpeed(event) {
    const next = Number(event.target.value);
    setSpeed(next);
    if (status === 'playing') seek(currentPosition(), { ...settings, speed: next });
  }

  return (
    <div className="playalong-player" ref={playerRef} data-expanded={expanded || undefined}
      data-has-score={Boolean(notation) || undefined} role={inPage ? 'dialog' : undefined}
      aria-modal={inPage || undefined} aria-label={inPage ? 'Play-along player' : undefined}>
      <div className="playalong-board">
        <div className="highway-toolbar">
          <div className="highway-cue" style={cue ? { '--cue-color': STRING_COLORS[cue.string] } : undefined}>
            {active && <strong>{active.label}</strong>}
            <span>{cueLabel}</span>
          </div>
          <div className="highway-toolbar-controls">
            <span className="highway-legend">0 open · L low · H high</span>
            <button className="button highway-secondary highway-fullscreen" type="button" ref={buttonRef}
              onClick={toggleFullscreen}>
              <Icon name={expanded ? 'collapse' : 'expand'} size={17} />
              {expanded ? 'Exit fullscreen' : 'Fullscreen'}
            </button>
          </div>
        </div>
        <div className="playalong-visuals">
          <NoteHighway timeline={timeline} position={position} speed={speed} remaining={remaining}
            stopAt={settings.loop?.end} />
          <section className="playalong-fingerboard" aria-labelledby="playalong-fingerboard-title">
            <h3 id="playalong-fingerboard-title">Fingerboard</h3>
            <Fingerboard cue={cue} label={cueLabel} colors={STRING_COLORS} marker={cue && formatFingerMarker(cue)} />
          </section>
        </div>
        <div className="highway-controls">
          <label className="highway-seek">
            <span className="sr-only">Playback position</span>
            <span aria-hidden="true">{clockLabel(playhead)}</span>
            <input type="range" min="0" max={timeline.duration} step="any" value={playhead}
              aria-valuetext={clockLabel(playhead, true)} disabled={waiting}
              onChange={(event) => seek(Number(event.target.value), settings)} />
            <span aria-hidden="true">{clockLabel(timeline.duration)}</span>
          </label>
          <div className="highway-buttons">
            <button type="button" className="button highway-play" disabled={waiting}
              onClick={() => status === 'playing' ? stop() : void play(settings)}>
              {waiting ? 'Opening audio…' : status === 'playing' ? 'Pause' : 'Play'}
            </button>
            <button type="button" className="button highway-secondary" onClick={restart} disabled={waiting}>Restart</button>
            <label className="highway-speed">
              <span>Speed</span>
              <select value={speed} onChange={changeSpeed} disabled={waiting}>
                <option value="0.1">10%</option>
                <option value="0.25">25%</option>
                <option value="0.5">50%</option>
                <option value="0.75">75%</option>
                <option value="1">100%</option>
              </select>
            </label>
            <label className="highway-check"><input type="checkbox" checked={countIn} disabled={waiting}
              onChange={(event) => setCountIn(event.target.checked)} /> 3-second count-in</label>
          </div>
        </div>
      </div>
      {notation ? <PlayAlongScore notation={notation} notes={timeline.notes} position={remaining ? -1 : position} />
        : <p className="playalong-score-hint">Import MusicXML to play along with sheet music.</p>}
      <div className="highway-loop">
        <label><input type="checkbox" checked={loop.enabled} disabled={waiting || timeline.duration < 0.1}
          onChange={(event) => updateLoop({ ...loop, enabled: event.target.checked })} /> Loop section</label>
        <button className="button button-outline" type="button" onClick={() => markBoundary('start')} disabled={waiting}>
          Set start <span>{clockLabel(loop.start, true)}</span>
        </button>
        <button className="button button-outline" type="button" onClick={() => markBoundary('end')} disabled={waiting}>
          Set end <span>{clockLabel(loop.end, true)}</span>
        </button>
      </div>
      {error && <p className="inline-message load-error" role="alert">{error}</p>}
      {timeline.warnings.map((warning) => <p className="inline-message" key={warning}>{warning}</p>)}
    </div>
  );
}
