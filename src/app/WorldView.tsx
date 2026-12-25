import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { audio } from '../audio/engine';
import { World, type WorldState } from '../engine/world';
import { loadScene } from '../scenes';
import type { EnvId } from '../state/catalog';
import { useStore, type Store } from '../state/store';

const slice = (s: Store): WorldState => ({
  env: s.env, mood: s.moods[s.env], layers: s.layers, lights: s.lights, settings: s.settings, asleep: s.asleep, covered: !s.welcomed,
});

interface WorldHandle {
  world: World;
  /** The world currently on screen; lags `store.env` during a journey. */
  arrived: EnvId | null;
}

const WorldContext = createContext<WorldHandle | null>(null);
export const useWorld = () => useContext(WorldContext);

/** Hosts the canvas. Renders once; the World takes it from there. */
export function WorldView({ children }: { children: ReactNode }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [handle, setHandle] = useState<WorldHandle | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let world: World;
    try {
      world = new World(canvas.current!, loadScene, slice(useStore.getState()));
    } catch (e) {
      console.error(e);
      setFailed(true);
      return;
    }
    world.onReady = (env) => setHandle({ world, arrived: env });
    const stopStore = useStore.subscribe((s) => world.setState(slice(s)));
    const stopAudio = audio.onEvent(world.pushEvent);
    if (import.meta.env.DEV) Object.assign(window, { hush: { world, audio, store: useStore } });
    return () => {
      stopStore();
      stopAudio();
      world.dispose();
      setHandle(null);
    };
  }, []);

  return (
    <WorldContext.Provider value={handle}>
      <canvas ref={canvas} className="world" data-world aria-hidden="true" />
      {failed && (
        <p className="no-gl">
          This device could not start WebGL 2, so the pictures are missing. The sounds still work from the mixer.
        </p>
      )}
      {children}
    </WorldContext.Provider>
  );
}
