import { audio } from '../audio/engine';
import { useStore } from '../state/store';

/** Length of the last long fade. Slow enough not to be noticed. */
export const DRIFT_SECONDS = 45;

/**
 * The sleep timer. It compares against the wall clock on every heartbeat, so
 * throttled timers or a laptop dozing off can delay it but never lose it.
 */
export function connectSleep(): () => void {
  let quietAt: number | null = null;

  const check = () => {
    const s = useStore.getState();
    if (quietAt !== null && Date.now() >= quietAt) {
      quietAt = null;
      s.patchSession({ paused: true, asleep: true });
    } else if (s.sleepAt !== null && Date.now() >= s.sleepAt) {
      audio.drift(0, DRIFT_SECONDS);
      quietAt = Date.now() + DRIFT_SECONDS * 1000;
      s.patchSession({ sleepAt: null, sleepMinutes: null, asleep: true, panel: 'none' });
    }
  };

  /** Any sign of life brings the picture back, and the sound if still fading. */
  const stir = () => {
    if (!useStore.getState().asleep) return;
    if (quietAt !== null) {
      quietAt = null;
      audio.drift(1, 2.5);
    }
    useStore.getState().patchSession({ asleep: false });
  };

  const timer = setInterval(check, 1000);
  audio.onTick = check;
  window.addEventListener('pointermove', stir);
  window.addEventListener('pointerdown', stir);
  window.addEventListener('keydown', stir);
  return () => {
    clearInterval(timer);
    audio.onTick = () => {};
    window.removeEventListener('pointermove', stir);
    window.removeEventListener('pointerdown', stir);
    window.removeEventListener('keydown', stir);
  };
}
