import { useEffect, useRef, useState } from 'react';

/** Expand the mounted player so changing the view never resets playback. */
export default function usePlayerFullscreen() {
  const playerRef = useRef(null);
  const buttonRef = useRef(null);
  const changing = useRef(false);
  const [native, setNative] = useState(false);
  const [inPage, setInPage] = useState(false);

  useEffect(() => {
    const player = playerRef.current;
    function syncFullscreen() {
      setNative(document.fullscreenElement === player);
    }
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  useEffect(() => {
    if (!inPage) return undefined;
    const player = playerRef.current;
    const button = buttonRef.current;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    button.focus({ preventScroll: true });

    function onKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        setInPage(false);
      }
      if (event.key === 'Tab') {
        const controls = player.querySelectorAll('button:enabled, input:enabled, select:enabled, [tabindex="0"]');
        const first = controls[0];
        const last = controls[controls.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    }

    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
      if (button.isConnected) button.focus({ preventScroll: true });
    };
  }, [inPage]);

  async function toggleFullscreen() {
    if (changing.current) return;
    const player = playerRef.current;
    if (inPage) {
      setInPage(false);
      return;
    }
    changing.current = true;
    try {
      if (document.fullscreenElement === player) {
        // Escape may already have closed the fullscreen session.
        await document.exitFullscreen().catch(() => {});
        return;
      }
      if (document.fullscreenEnabled && player.requestFullscreen) {
        try {
          await player.requestFullscreen();
          return;
        } catch {
          // Some mobile browsers only allow fullscreen video.
        }
      }
      if (player.isConnected) setInPage(true);
    } finally {
      changing.current = false;
    }
  }

  return { playerRef, buttonRef, expanded: native || inPage, inPage, toggleFullscreen };
}
