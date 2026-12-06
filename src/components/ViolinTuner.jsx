import { useCallback, useState } from 'react';
import useMicrophone from '../hooks/useMicrophone.js';
import { EMPTY_TUNING, observeTuning, TUNER_TARGETS } from '../music/violinTuner.js';
import Icon from './Icon.jsx';

const METER_LIMIT = 50;
const choices = [{ name: 'auto', label: 'Auto' }, ...TUNER_TARGETS];
const tuningLabels = { 'in-tune': 'In tune', flat: 'Flat · raise the pitch', sharp: 'Sharp · lower the pitch' };

function TuningMeter({ reading }) {
  const offset = reading ? Math.max(-METER_LIMIT, Math.min(METER_LIMIT, reading.cents)) : 0;
  const meterProps = reading ? {
    role: 'meter',
    'aria-label': 'Pitch offset in cents',
    'aria-valuemin': -METER_LIMIT,
    'aria-valuemax': METER_LIMIT,
    'aria-valuenow': offset,
    'aria-valuetext': reading.cents === 0 ? 'Zero cents' : `${Math.abs(reading.cents)} cents ${reading.cents < 0 ? 'flat' : 'sharp'}`,
  } : { 'aria-hidden': true };
  return (
    <div>
      <div className="tuner-meter" {...meterProps}>
        <div className="tuner-meter-track" aria-hidden="true">
          <span className="tuner-meter-center" />
          {reading && <span className="tuner-meter-needle" style={{ left: `${50 + 50 * offset / METER_LIMIT}%` }} />}
        </div>
      </div>
      <div className="tuner-meter-labels" aria-hidden="true"><span>Flat</span><span>In tune</span><span>Sharp</span></div>
    </div>
  );
}

export default function ViolinTuner() {
  const [selectedString, setSelectedString] = useState('auto');
  const [tuning, setTuning] = useState(EMPTY_TUNING);
  const reset = useCallback(() => setTuning(EMPTY_TUNING), []);
  const onObservation = useCallback((observation) => {
    setTuning((previous) => observeTuning(previous, observation, selectedString));
  }, [selectedString]);
  const microphone = useMicrophone(onObservation, reset);
  const isListening = microphone.phase === 'live';
  const { target, reading } = isListening ? tuning : EMPTY_TUNING;
  const shownTarget = target ?? TUNER_TARGETS.find(({ name }) => name === selectedString);
  const offsetText = reading ? `${reading.cents > 0 ? '+' : ''}${reading.cents.toFixed(1)}¢` : null;

  let guidance = 'Start the microphone to tune.';
  if (microphone.phase === 'starting') guidance = 'Waiting for microphone access…';
  if (isListening) {
    guidance = 'Play one open string.';
    if (tuning.phase === 'off-target') guidance = selectedString === 'auto' ? 'Choose a string for a wider tuning range.' : `Play the open ${selectedString} string.`;
    if (tuning.phase === 'measuring') guidance = 'Hold the note steady.';
    if (reading) guidance = tuningLabels[reading.direction];
  }

  return (
    <section className="tuner" aria-labelledby="tuner-title">
      <div className="tuner-heading">
        <h1 id="tuner-title">Violin tuner</h1>
        <p>Bow or pluck one open string at a time.</p>
      </div>
      <div className="tuner-card card">
        <fieldset className="tuner-strings">
          <legend>String</legend>
          <span className="tuner-reference">A4 = 440 Hz</span>
          <div className="tuner-choices">
            {choices.map(({ name, label }) => (
              <label className="tuner-choice" key={name}>
                <input name="tuner-string" type="radio" value={name} checked={selectedString === name} onChange={() => {
                  setSelectedString(name);
                  reset();
                }} />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <div className="tuner-display" data-direction={reading?.direction}>
          <div className="tuner-reading">
            <div className="tuner-pitch">
              <strong>{shownTarget?.label ?? '—'}</strong>
              <span>{shownTarget ? `Target ${shownTarget.frequency.toFixed(1)} Hz` : 'Automatic string detection'}</span>
            </div>
            {reading && <div className="tuner-offset"><strong>{offsetText}</strong><span>Heard {reading.frequency.toFixed(1)} Hz</span></div>}
          </div>
          <TuningMeter reading={reading} />
          <p className="tuner-guidance" role="status">{guidance}</p>
        </div>
        <div className="tuner-controls">
          {microphone.phase === 'off'
            ? <button className="button button-primary" type="button" onClick={microphone.start}><Icon name="mic" /> Start microphone</button>
            : <button className="button button-soft" type="button" onClick={microphone.stop}><Icon name="stop" />
              {isListening ? 'Stop microphone' : 'Cancel request'}
            </button>}
          <span className="tuner-privacy">Audio stays on this device.</span>
        </div>
        {microphone.error && <p className="inline-message" role="alert">{microphone.error}</p>}
      </div>
    </section>
  );
}
