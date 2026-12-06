import { useMemo, useState } from 'react';
import { writtenSymbolAt } from '../playAlong/musicXmlTrack.js';
import { STRING_COLORS } from '../playAlong/highway.js';
import ScoreView from './ScoreView.jsx';

export default function PlayAlongScore({ notation, notes, position }) {
  const [status, setStatus] = useState({ phase: 'loading', error: '' });
  const index = writtenSymbolAt(notation.symbols, position);
  const fingerings = useMemo(() => notes
    .filter(({ fingeringCue }) => fingeringCue)
    .map(({ visualIndex, fingeringCue }) => ({
      visualIndex,
      cue: fingeringCue,
      color: STRING_COLORS[fingeringCue.string],
    })), [notes]);

  return (
    <section className="playalong-score card" aria-labelledby="playalong-score-title">
      <h3 id="playalong-score-title">Sheet music</h3>
      {status.phase === 'loading' && <p className="inline-message" role="status">Drawing the sheet music…</p>}
      <ScoreView document={notation.document} events={notation.symbols} index={index}
        onStatus={setStatus} fingerings={fingerings} />
      {status.error && <p className="inline-message" role="alert">{status.error}</p>}
    </section>
  );
}
