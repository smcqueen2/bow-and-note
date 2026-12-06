import { useEffect, useRef, useState } from 'react';
import { startTransport } from '../playAlong/transport.js';

export default function usePlayAlong(timeline) {
  const audio = useRef(null);
  const session = useRef(null);
  const frame = useRef(null);
  const request = useRef(0);
  const pausedAt = useRef(0);
  const [position, setPosition] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [status, setStatus] = useState('paused');
  const [error, setError] = useState('');

  useEffect(() => () => {
    request.current += 1;
    cancelAnimationFrame(frame.current);
    session.current?.stop();
    session.current = null;
    if (audio.current) void audio.current.close().catch(() => {});
    audio.current = null;
  }, []);

  function currentPosition() {
    const snapshot = session.current?.read();
    return snapshot && !snapshot.remaining ? Math.max(0, snapshot.position) : pausedAt.current;
  }

  function stop(at = currentPosition()) {
    request.current += 1;
    cancelAnimationFrame(frame.current);
    session.current?.stop();
    session.current = null;
    pausedAt.current = at;
    setRemaining(0);
    setPosition(at);
    setStatus('paused');
  }

  async function play({ speed, loop, countIn }, at = currentPosition()) {
    const end = loop?.end ?? timeline.duration;
    const start = loop?.start ?? 0;
    const from = at < start || at >= end - 1e-6 ? start : at;
    stop(from);
    setError('');
    const attempt = request.current;
    setStatus('starting');
    try {
      audio.current ??= new AudioContext();
      const context = audio.current;
      if (context.state !== 'running') await context.resume();
      if (attempt !== request.current) return;
      const playing = startTransport(context, timeline, { from, speed, loop, countIn });
      session.current = playing;
      setStatus('playing');
      function tick() {
        const snapshot = playing.read();
        if (snapshot.finished) {
          stop(end);
          return;
        }
        setPosition(snapshot.remaining ? snapshot.position : Math.max(0, snapshot.position));
        setRemaining(snapshot.remaining);
        frame.current = requestAnimationFrame(tick);
      }
      tick();
    } catch {
      if (attempt !== request.current) return;
      stop(from);
      setError('Audio could not start. Press Play to try again.');
    }
  }

  function seek(at, options) {
    if (session.current) void play({ ...options, countIn: 0 }, at);
    else stop(at);
  }

  return { position, remaining, status, error, currentPosition, play, stop, seek };
}
