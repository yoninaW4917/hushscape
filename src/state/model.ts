import { clamp } from '../core/math';
import {
  ENV, ENVIRONMENTS, isNoise, isSoundId, MOODS, SOUNDS, type EnvId, type LightId, type Mood, type SoundId,
} from './catalog';

export interface Layer {
  on: boolean;
  volume: number;
  intensity: number;
  muted: boolean;
}

export type Layers = Partial<Record<SoundId, Layer>>;
export type Lights = Record<LightId, boolean>;

/** A saved moment: where you were, what the light was like, what you heard. */
export interface Soundscape {
  id: string;
  name: string;
  env: EnvId;
  mood: Mood;
  layers: Layers;
  lights: Lights;
  /** Came with the app rather than being made by the user. */
  builtIn?: boolean;
}

export type Quality = 'auto' | 'light' | 'full';

export interface Settings {
  /** Let storms, gusts and waves wander on their own. */
  wander: boolean;
  quality: Quality;
  parallax: boolean;
  keepAwake: boolean;
  hints: boolean;
}

/** Everything worth remembering between visits. */
export interface Saved {
  welcomed: boolean;
  env: EnvId;
  moods: Record<EnvId, Mood>;
  layers: Layers;
  lights: Lights;
  master: number;
  settings: Settings;
  soundscapes: Soundscape[];
}

export const defaultLayer = (id: SoundId): Layer => ({
  on: false, muted: false, volume: SOUNDS[id].volume, intensity: SOUNDS[id].intensity,
});

export const layerOf = (layers: Layers, id: SoundId): Layer => layers[id] ?? defaultLayer(id);

/** A sound is heard in its own world; noise follows you everywhere. */
export const belongsTo = (id: SoundId, env: EnvId) => isNoise(id) || id.startsWith(`${env}.`);

export const activeSounds = (layers: Layers, env: EnvId): SoundId[] =>
  (Object.keys(layers) as SoundId[]).filter((id) => layers[id]!.on && belongsTo(id, env));

const DEFAULT_LIGHTS: Lights = { 'room.lamp': true, 'ocean.lighthouse': true };

const mix = (entries: Partial<Record<SoundId, [volume: number, intensity: number]>>): Layers => {
  const out: Layers = {};
  for (const [id, [volume, intensity]] of Object.entries(entries) as [SoundId, [number, number]][]) {
    out[id] = { on: true, muted: false, volume, intensity };
  }
  return out;
};

export const BUILT_IN_SOUNDSCAPES: Soundscape[] = [
  { id: 'rainy-study', name: 'Rainy Study Session', env: 'room', mood: 'night', builtIn: true, lights: { ...DEFAULT_LIGHTS }, layers: mix({ 'room.rain': [0.7, 0.45], 'room.glass': [0.5, 0.35], 'room.thunder': [0.5, 0.15], 'room.clock': [0.35, 0.3] }) },
  { id: 'cozy-winter', name: 'Cozy Winter Night', env: 'cabin', mood: 'night', builtIn: true, lights: { ...DEFAULT_LIGHTS }, layers: mix({ 'cabin.fire': [0.8, 0.6], 'cabin.storm': [0.45, 0.45], 'cabin.floor': [0.4, 0.15] }) },
  { id: 'deep-sleep', name: 'Deep Sleep', env: 'dream', mood: 'night', builtIn: true, lights: { ...DEFAULT_LIGHTS }, layers: mix({ 'noise.brown': [0.62, 0.7], 'dream.clouds': [0.4, 0.3] }) },
  { id: 'forest-morning', name: 'Forest Morning', env: 'forest', mood: 'day', builtIn: true, lights: { ...DEFAULT_LIGHTS }, layers: mix({ 'forest.birds': [0.6, 0.6], 'forest.stream': [0.6, 0.4], 'forest.leaves': [0.45, 0.35] }) },
  { id: 'ocean-meditation', name: 'Ocean Meditation', env: 'ocean', mood: 'sunset', builtIn: true, lights: { ...DEFAULT_LIGHTS }, layers: mix({ 'ocean.waves': [0.75, 0.45], 'ocean.shore': [0.6, 0.45], 'ocean.breeze': [0.35, 0.3] }) },
];

export const defaults = (): Saved => ({
  welcomed: false,
  env: 'room',
  moods: Object.fromEntries(ENVIRONMENTS.map((e) => [e.id, e.mood])) as Record<EnvId, Mood>,
  layers: {},
  lights: { ...DEFAULT_LIGHTS },
  master: 0.8,
  settings: { wander: true, quality: 'auto', parallax: true, keepAwake: false, hints: true },
  soundscapes: structuredClone(BUILT_IN_SOUNDSCAPES),
});

// --- Reading untrusted data back in -----------------------------------------
// Local storage may be old, half-written or edited by hand. Anything that does
// not make sense quietly falls back to its default.

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);
const unit = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? clamp(v) : d);
const isEnv = (v: unknown): v is EnvId => typeof v === 'string' && Object.hasOwn(ENV, v);
const isMood = (v: unknown): v is Mood => MOODS.includes(v as Mood);

export function reviveLayers(raw: unknown): Layers {
  const out: Layers = {};
  if (!isObject(raw)) return out;
  for (const [id, v] of Object.entries(raw)) {
    if (!isSoundId(id) || !isObject(v)) continue;
    const d = defaultLayer(id);
    out[id] = { on: bool(v.on, false), muted: bool(v.muted, false), volume: unit(v.volume, d.volume), intensity: unit(v.intensity, d.intensity) };
  }
  return out;
}

const reviveLights = (raw: unknown): Lights => {
  const r = isObject(raw) ? raw : {};
  return { 'room.lamp': bool(r['room.lamp'], true), 'ocean.lighthouse': bool(r['ocean.lighthouse'], true) };
};

function reviveSoundscape(raw: unknown): Soundscape | null {
  if (!isObject(raw) || typeof raw.id !== 'string' || typeof raw.name !== 'string' || !isEnv(raw.env)) return null;
  return {
    id: raw.id, name: raw.name.slice(0, 60), env: raw.env,
    mood: isMood(raw.mood) ? raw.mood : ENV[raw.env].mood,
    layers: reviveLayers(raw.layers), lights: reviveLights(raw.lights),
    ...(raw.builtIn === true ? { builtIn: true } : {}),
  };
}

export function revive(raw: unknown): Saved {
  const d = defaults();
  if (!isObject(raw)) return d;
  const moods = isObject(raw.moods) ? raw.moods : {};
  const settings = isObject(raw.settings) ? raw.settings : {};
  return {
    welcomed: bool(raw.welcomed, false),
    env: isEnv(raw.env) ? raw.env : d.env,
    moods: Object.fromEntries(ENVIRONMENTS.map((e) => [e.id, isMood(moods[e.id]) ? moods[e.id] : e.mood])) as Record<EnvId, Mood>,
    layers: reviveLayers(raw.layers),
    lights: reviveLights(raw.lights),
    master: unit(raw.master, d.master),
    settings: {
      wander: bool(settings.wander, true),
      quality: ['auto', 'light', 'full'].includes(settings.quality as string) ? (settings.quality as Quality) : 'auto',
      parallax: bool(settings.parallax, true),
      keepAwake: bool(settings.keepAwake, false),
      hints: bool(settings.hints, true),
    },
    soundscapes: Array.isArray(raw.soundscapes)
      ? raw.soundscapes.map(reviveSoundscape).filter((x) => x !== null)
      : d.soundscapes,
  };
}
