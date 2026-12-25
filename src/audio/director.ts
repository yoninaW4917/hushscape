import { setWander } from '../core/weather';
import { activeSounds } from '../state/model';
import { useStore, type Store } from '../state/store';
import { audio, type LayerLevels } from './engine';
import type { SoundId } from '../state/catalog';

const targetLayers = (s: Store): Map<SoundId, LayerLevels> =>
  new Map(activeSounds(s.layers, s.env).map((id) => [id, s.layers[id]!]));

/** Keeps the audio engine in step with the store. The only place they meet. */
export function connectAudio(): () => void {
  const apply = (s: Store) => audio.reconcile(targetLayers(s));
  const start = useStore.getState();
  audio.setMaster(start.master);
  setWander(start.settings.wander ? 1 : 0);
  audio.setNight(start.moods[start.env] === 'night');

  return useStore.subscribe((s, prev) => {
    if (s.master !== prev.master) audio.setMaster(s.master);
    if (s.settings.wander !== prev.settings.wander) setWander(s.settings.wander ? 1 : 0);
    if (s.moods !== prev.moods || s.env !== prev.env) audio.setNight(s.moods[s.env] === 'night');
    if (s.paused !== prev.paused) audio.setPaused(s.paused);
    if (s.layers !== prev.layers || s.env !== prev.env || s.awake !== prev.awake) apply(s);
  });
}

/** Browsers and webviews only allow sound after a real gesture. */
export async function wakeAudio() {
  const ok = await audio.wake();
  if (ok && !useStore.getState().awake) useStore.getState().patchSession({ awake: true });
}
