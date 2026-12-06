import { useEffect, useRef } from 'react';
import { drawHighway } from '../playAlong/highway.js';

export default function NoteHighway({ timeline, position, speed, stopAt, remaining }) {
  const canvas = useRef(null);
  const view = useRef(null);
  useEffect(() => {
    view.current = { timeline, position, speed, stopAt };
    const element = canvas.current;
    const context = element.getContext('2d');
    const scale = window.devicePixelRatio || 1;
    context.setTransform(scale, 0, 0, scale, 0, 0);
    drawHighway(context, timeline, position, speed, element.width / scale, element.height / scale, stopAt);
  }, [timeline, position, speed, stopAt]);

  useEffect(() => {
    const element = canvas.current;
    const observer = new ResizeObserver(([{ contentRect }]) => {
      const scale = window.devicePixelRatio || 1;
      const width = Math.round(contentRect.width * scale);
      const height = Math.round(contentRect.height * scale);
      if (!width || !height || !view.current) return;
      element.width = width;
      element.height = height;
      const context = element.getContext('2d');
      context.setTransform(scale, 0, 0, scale, 0, 0);
      const live = view.current;
      drawHighway(context, live.timeline, live.position, live.speed, width / scale, height / scale, live.stopAt);
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <div className="highway-stage">
      <canvas ref={canvas} role="img" aria-label="Four perspective lanes, left to right G, D, A and E" />
      {remaining > 0 && <span className="highway-count">{remaining}</span>}
    </div>
  );
}
