import type { SoundId } from '../../state/catalog';
import type { Voice, VoiceContext } from '../voice';
import {
  BirdsVoice, ClockVoice, FireVoice, FloorVoice, GullsVoice, InsectsVoice, MoonVoice, MotesVoice, PurrVoice,
  SnowVoice, StarsVoice, ThunderVoice,
} from './events';
import { NoiseVoice } from './noise';
import { RainVoice } from './rain';
import { StreamVoice, WavesVoice } from './water';
import { WIND, WindVoice } from './wind';

/** Which voice sings which sound. Adding a sound starts here. */
export const VOICES: Record<SoundId, (vc: VoiceContext, intensity: number) => Voice> = {
  'noise.white': (c, i) => new NoiseVoice(c, i, 'white'),
  'noise.pink': (c, i) => new NoiseVoice(c, i, 'pink'),
  'noise.brown': (c, i) => new NoiseVoice(c, i, 'brown'),

  'room.rain': (c, i) => new RainVoice(c, i, 'open', true),
  'room.glass': (c, i) => new RainVoice(c, i, 'glass'),
  'room.thunder': (c, i) => new ThunderVoice(c, i),
  'room.candle': (c, i) => new FireVoice(c, i, 'candle'),
  'room.clock': (c, i) => new ClockVoice(c, i),
  'room.wind': (c, i) => new WindVoice(c, i, WIND.city!),
  'room.cat': (c, i) => new PurrVoice(c, i),

  'forest.leaves': (c, i) => new WindVoice(c, i, WIND.leaves!),
  'forest.birds': (c, i) => new BirdsVoice(c, i),
  'forest.stream': (c, i) => new StreamVoice(c, i),
  'forest.grass': (c, i) => new WindVoice(c, i, WIND.grass!),
  'forest.rain': (c, i) => new RainVoice(c, i, 'leaf'),
  'forest.insects': (c, i) => new InsectsVoice(c, i),

  'ocean.waves': (c, i) => new WavesVoice(c, i, 'sea'),
  'ocean.breeze': (c, i) => new WindVoice(c, i, WIND.sea!),
  'ocean.gulls': (c, i) => new GullsVoice(c, i),
  'ocean.shore': (c, i) => new WavesVoice(c, i, 'shore'),
  'ocean.rain': (c, i) => new RainVoice(c, i, 'open'),

  'cabin.fire': (c, i) => new FireVoice(c, i, 'hearth'),
  'cabin.storm': (c, i) => new WindVoice(c, i, WIND.storm!),
  'cabin.pines': (c, i) => new WindVoice(c, i, WIND.pines!),
  'cabin.snow': (c, i) => new SnowVoice(c, i),
  'cabin.floor': (c, i) => new FloorVoice(c, i),

  'dream.clouds': (c, i) => new WindVoice(c, i, WIND.dream!),
  'dream.stars': (c, i) => new StarsVoice(c, i),
  'dream.moon': (c, i) => new MoonVoice(c, i),
  'dream.motes': (c, i) => new MotesVoice(c, i),
};
