/** The vocabulary shared by the audio engine, the scenes and the interface. */

export type EnvId = 'room' | 'forest' | 'ocean' | 'cabin' | 'dream';
export type Mood = 'day' | 'sunset' | 'night';
export type NoiseId = 'noise.white' | 'noise.pink' | 'noise.brown';
export type LightId = 'room.lamp' | 'ocean.lighthouse';

export type SoundId =
  | NoiseId
  | 'room.rain' | 'room.glass' | 'room.thunder' | 'room.candle' | 'room.clock' | 'room.wind' | 'room.cat'
  | 'forest.leaves' | 'forest.birds' | 'forest.stream' | 'forest.grass' | 'forest.rain' | 'forest.insects'
  | 'ocean.waves' | 'ocean.breeze' | 'ocean.gulls' | 'ocean.shore' | 'ocean.rain'
  | 'cabin.fire' | 'cabin.storm' | 'cabin.pines' | 'cabin.snow' | 'cabin.floor'
  | 'dream.clouds' | 'dream.stars' | 'dream.moon' | 'dream.motes';

export interface SoundInfo {
  name: string;
  /** What the intensity control means for this sound, least to most. */
  scale: [low: string, high: string];
  volume: number;
  intensity: number;
}

const s = (name: string, low: string, high: string, volume = 0.7, intensity = 0.5): SoundInfo => ({
  name, scale: [low, high], volume, intensity,
});

export const SOUNDS: Record<SoundId, SoundInfo> = {
  'noise.white': s('White noise', 'soft', 'pure', 0.5, 1),
  'noise.pink': s('Pink noise', 'soft', 'pure', 0.55, 1),
  'noise.brown': s('Brown noise', 'soft', 'pure', 0.6, 1),

  'room.rain': s('Rain', 'drizzle', 'downpour'),
  'room.glass': s('Rain on glass', 'a few drops', 'streaming', 0.6),
  'room.thunder': s('Distant thunder', 'rare', 'restless', 0.7, 0.4),
  'room.candle': s('Candle', 'low', 'lively', 0.65),
  'room.clock': s('Clock', 'faint', 'clear', 0.5, 0.4),
  'room.wind': s('Wind outside', 'calm', 'gusting', 0.65),
  'room.cat': s('Sleeping cat', '', '', 0.6),

  'forest.leaves': s('Wind in the leaves', 'calm', 'gusting'),
  'forest.birds': s('Birdsong', 'one or two', 'dawn chorus', 0.6),
  'forest.stream': s('Stream', 'trickle', 'rushing'),
  'forest.grass': s('Grass', 'still', 'rippling'),
  'forest.rain': s('Forest rain', 'drizzle', 'downpour'),
  'forest.insects': s('Night insects', 'a few', 'a whole field', 0.55),

  'ocean.waves': s('Waves', 'calm', 'swell', 0.75),
  'ocean.breeze': s('Sea breeze', 'calm', 'gusting', 0.6),
  'ocean.gulls': s('Seagulls', 'one or two', 'a flock', 0.5, 0.4),
  'ocean.shore': s('Water on sand', 'lapping', 'surging'),
  'ocean.rain': s('Rain at sea', 'drizzle', 'downpour'),

  'cabin.fire': s('Fireplace', 'embers', 'blazing', 0.75),
  'cabin.storm': s('Snowstorm', 'distant', 'howling', 0.65),
  'cabin.pines': s('Wind in the pines', 'calm', 'gusting', 0.65),
  'cabin.snow': s('Falling snow', 'light', 'heavy'),
  'cabin.floor': s('Creaking floor', 'rare', 'restless', 0.55, 0.35),

  'dream.clouds': s('Cloud wind', 'still', 'drifting'),
  'dream.stars': s('Starlight', 'sparse', 'shimmering', 0.55),
  'dream.moon': s('Moonlit night', 'quiet', 'alive'),
  'dream.motes': s('Drifting motes', 'sparse', 'dense', 0.6),
};

export const NOISES: NoiseId[] = ['noise.white', 'noise.pink', 'noise.brown'];
export const isNoise = (id: SoundId): id is NoiseId => id.startsWith('noise.');
export const isSoundId = (id: string): id is SoundId => Object.hasOwn(SOUNDS, id);

export interface EnvInfo {
  id: EnvId;
  name: string;
  /** One quiet line, shown when choosing where to go. */
  line: string;
  mood: Mood;
  moods: Record<Mood, string>;
}

export const ENVIRONMENTS: EnvInfo[] = [
  { id: 'room', name: 'Rainy Room', line: 'A warm desk, a sleeping cat, a city in the rain', mood: 'night', moods: { day: 'Grey morning', sunset: 'Dusk', night: 'Late night' } },
  { id: 'forest', name: 'Forest', line: 'Old trees, a stream, light through the mist', mood: 'day', moods: { day: 'Morning mist', sunset: 'Golden hour', night: 'Moonlight' } },
  { id: 'ocean', name: 'Ocean', line: 'Long waves and a lighthouse keeping watch', mood: 'sunset', moods: { day: 'Clear day', sunset: 'Sundown', night: 'Night tide' } },
  { id: 'cabin', name: 'Winter Cabin', line: 'A fire indoors, a snowstorm out', mood: 'night', moods: { day: 'White day', sunset: 'Blue hour', night: 'Deep winter' } },
  { id: 'dream', name: 'Dreamscape', line: 'Above the clouds, where nothing is asked of you', mood: 'night', moods: { day: 'First light', sunset: 'Afterglow', night: 'Deep sky' } },
];
export const ENV: Record<EnvId, EnvInfo> = Object.fromEntries(ENVIRONMENTS.map((e) => [e.id, e])) as Record<EnvId, EnvInfo>;
export const MOODS: Mood[] = ['day', 'sunset', 'night'];

export const TIMER_MINUTES = [15, 30, 60, 90, 120] as const;
