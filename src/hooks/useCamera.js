import { useRef, useCallback, useEffect } from 'react';
import { FRAMES } from '../config/frames';

export function useCamera() {
  const streamRef = useRef(null);
  const animRef = useRef(null);
  const facingModeRef = useRef('user');

  const start = useCallback(async (facingMode = 'user') => {
    facingModeRef.current = facingMode;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
    }
    if (!navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
      throw new Error('Browser ini tidak mendukung akses kamera langsung. Buka link di Google Chrome atau Safari.');
    }
    const attempts = [
      { video: { facingMode, width: { ideal: 1280 }, height: { ideal: 960 } }, audio: false },
      { video: { facingMode }, audio: false },
      { video: true, audio: false },
    ];
    let lastErr = null;
    for (const constraints of attempts) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);
        streamRef.current = stream;
        return stream;
      } catch (err) {
        lastErr = err;
        // Stop immediately on explicit permission denial so we don't re-prompt repeatedly
        if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
          throw err;
        }
      }
    }
    throw lastErr || new Error('Kamera gagal dihubungkan');
  }, []);

  const stopOverlay = useCallback(() => {
    if (animRef.current) {
      cancelAnimationFrame(animRef.current);
      animRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    stopOverlay();
  }, [stopOverlay]);

  const toggle = useCallback(async () => {
    const next = facingModeRef.current === 'user' ? 'environment' : 'user';
    return await start(next);
  }, [start]);

  const startOverlay = useCallback((canvasEl, containerEl, currentFrame) => {
    stopOverlay();
    if (!canvasEl || !containerEl || !currentFrame) return;
    canvasEl.width = containerEl.clientWidth;
    canvasEl.height = containerEl.clientHeight;
    const ctx = canvasEl.getContext('2d');
    const loop = () => {
      ctx.clearRect(0, 0, canvasEl.width, canvasEl.height);
      if (typeof currentFrame.draw === 'function') {
        currentFrame.draw(ctx, canvasEl.width, canvasEl.height);
      }
      animRef.current = requestAnimationFrame(loop);
    };
    loop();
  }, [stopOverlay]);

  useEffect(() => () => stop(), [stop]);

  return { start, stop, toggle, startOverlay, stopOverlay, streamRef };
}
