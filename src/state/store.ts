import { create } from 'zustand';
import { subscribeWithSelector } from 'zustand/middleware';
import { clamp } from '../core/math';
import { activeSounds, defaultLayer, layerOf, type Layer, type Saved, type Settings, type Soundscape } from './model';
import type { EnvId, LightId, Mood, SoundId } from './catalog';
import { load, save } from './persistence';

export type Panel = 'none' | 'mixer' | 'worlds' | 'timer' | 'settings';

interface Session {
  panel: Panel;
  /** Audio has been unlocked by a gesture. */
  awake: boolean;
  paused: boolean;
  fullscreen: boolean;
  /** Epoch ms when the sleep timer ends, and what was chosen. */
  sleepAt: number | null;
  sleepMinutes: number | null;
  /** The timer has finished: sound is gone and the picture is dimmed. */
  asleep: boolean;
}

interface Actions {
  enter(env: EnvId): void;
  travel(env: EnvId): void;
  setMood(mood: Mood): void;
  toggleSound(id: SoundId): void;
  patchLayer(id: SoundId, patch: Partial<Layer>): void;
  toggleLight(id: LightId): void;
  stopAll(): void;
  setMaster(v: number): void;
  setPaused(v: boolean): void;
  setPanel(p: Panel): void;
  setSleep(minutes: number | null): void;
  patchSettings(p: Partial<Settings>): void;
  saveSoundscape(name: string): void;
  updateSoundscape(id: string): void;
  renameSoundscape(id: string, name: string): void;
  loadSoundscape(id: string): void;
  deleteSoundscape(id: string): void;
  patchSession(p: Partial<Session>): void;
}

export type Store = Saved & Session & Actions;

/** randomUUID only exists on secure origins; a local-network preview is not one. */
const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const useStore = create<Store>()(
  subscribeWithSelector((set, get) => {
    const snapshot = (): Pick<Soundscape, 'env' | 'mood' | 'layers' | 'lights'> => {
      const { env, moods, layers, lights } = get();
      const kept = Object.fromEntries(activeSounds(layers, env).map((id) => [id, { ...layers[id]! }]));
      return { env, mood: moods[env], layers: kept, lights: { ...lights } };
    };

    return {
      ...load(),
      panel: 'none',
      awake: false,
      paused: false,
      fullscreen: false,
      sleepAt: null,
      sleepMinutes: null,
      asleep: false,

      enter: (env) => set({ env, welcomed: true, panel: 'none' }),
      travel: (env) => set({ env, panel: 'none' }),
      setMood: (mood) => set((s) => ({ moods: { ...s.moods, [s.env]: mood } })),
      toggleSound: (id) =>
        set((s) => {
          const l = layerOf(s.layers, id);
          return { layers: { ...s.layers, [id]: { ...l, on: !l.on, muted: false } }, paused: l.on ? s.paused : false };
        }),
      patchLayer: (id, patch) =>
        set((s) => ({ layers: { ...s.layers, [id]: { ...layerOf(s.layers, id), ...patch } } })),
      toggleLight: (id) => set((s) => ({ lights: { ...s.lights, [id]: !s.lights[id] } })),
      stopAll: () =>
        set((s) => {
          const layers = { ...s.layers };
          for (const id of activeSounds(layers, s.env)) layers[id] = { ...layers[id]!, on: false };
          return { layers };
        }),
      setMaster: (v) => set({ master: clamp(v) }),
      setPaused: (paused) => set({ paused, asleep: false }),
      setPanel: (panel) => set((s) => ({ panel: s.panel === panel ? 'none' : panel })),
      setSleep: (minutes) =>
        set({ sleepMinutes: minutes, sleepAt: minutes === null ? null : Date.now() + minutes * 60_000 }),
      patchSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),

      saveSoundscape: (name) =>
        set((s) => ({
          soundscapes: [...s.soundscapes, { id: newId(), name: name.trim().slice(0, 60) || 'Untitled', ...snapshot() }],
        })),
      updateSoundscape: (id) =>
        set((s) => ({ soundscapes: s.soundscapes.map((x) => (x.id === id ? { ...x, ...snapshot() } : x)) })),
      renameSoundscape: (id, name) =>
        set((s) => ({
          soundscapes: s.soundscapes.map((x) => (x.id === id && name.trim() ? { ...x, name: name.trim().slice(0, 60) } : x)),
        })),
      deleteSoundscape: (id) => set((s) => ({ soundscapes: s.soundscapes.filter((x) => x.id !== id) })),
      loadSoundscape: (id) =>
        set((s) => {
          const scape = s.soundscapes.find((x) => x.id === id);
          if (!scape) return s;
          // Quieten this world and the destination, then lay the saved mix on top.
          const layers = { ...s.layers };
          for (const k of [...activeSounds(layers, s.env), ...activeSounds(layers, scape.env)]) {
            layers[k] = { ...(layers[k] ?? defaultLayer(k)), on: false };
          }
          for (const [k, l] of Object.entries(scape.layers) as [SoundId, Layer][]) layers[k] = { ...l };
          return { env: scape.env, moods: { ...s.moods, [scape.env]: scape.mood }, layers, lights: { ...scape.lights }, paused: false };
        }),
      patchSession: (p) => set(p),
    };
  }),
);

const persisted = (s: Store): Saved => ({
  welcomed: s.welcomed, env: s.env, moods: s.moods, layers: s.layers, lights: s.lights,
  master: s.master, settings: s.settings, soundscapes: s.soundscapes,
});

useStore.subscribe((s, prev) => {
  const a = persisted(s);
  const b = persisted(prev);
  if ((Object.keys(a) as (keyof Saved)[]).some((k) => a[k] !== b[k])) save(a);
});
