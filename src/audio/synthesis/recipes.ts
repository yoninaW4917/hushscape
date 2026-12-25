import { Rng } from '../../core/random';
import type { Stereo } from './dsp';
import { noiseLoop } from './noise';
import { foamLoop, rainLoop, streamLoop } from './water';
import { rustleLoop, snowLoop, thunder } from './weather';
import { clockTick, fireLoop, firePop, lampSwitch, purrLoop, woodCreak } from './hearth';
import { birdPhrase, cricketLoop, gullCall } from './creatures';
import { airGrain, starTone } from './dream';

/**
 * Every sound HUSHSCAPE can make, by name. Each recipe is a pure function of
 * (seed, sample rate), so it can run in a worker, in a test, or anywhere else.
 *
 * Loop lengths are deliberately unrelated: when several play together their
 * seams never line up and the ear finds nothing to latch on to.
 */
const RECIPES = {
  'noise.white': (r: Rng, sr: number) => noiseLoop('white', r, sr, 12),
  'noise.pink': (r: Rng, sr: number) => noiseLoop('pink', r, sr, 13),
  'noise.brown': (r: Rng, sr: number) => noiseLoop('brown', r, sr, 17),
  'rain.light': (r: Rng, sr: number) => rainLoop(r, sr, 13, 'open', 260),
  'rain.heavy': (r: Rng, sr: number) => rainLoop(r, sr, 11, 'open', 2400),
  'rain.leaf.light': (r: Rng, sr: number) => rainLoop(r, sr, 13, 'leaf', 190),
  'rain.leaf.heavy': (r: Rng, sr: number) => rainLoop(r, sr, 11, 'leaf', 1500),
  'rain.glass.light': (r: Rng, sr: number) => rainLoop(r, sr, 14, 'glass', 11),
  'rain.glass.heavy': (r: Rng, sr: number) => rainLoop(r, sr, 11, 'glass', 85),
  stream: (r: Rng, sr: number) => streamLoop(r, sr, 16, 210),
  foam: (r: Rng, sr: number) => foamLoop(r, sr, 9),
  'rustle.leaf': (r: Rng, sr: number) => rustleLoop(r, sr, 13, 'leaf'),
  'rustle.grass': (r: Rng, sr: number) => rustleLoop(r, sr, 11, 'grass'),
  'rustle.pine': (r: Rng, sr: number) => rustleLoop(r, sr, 12, 'pine'),
  snow: (r: Rng, sr: number) => snowLoop(r, sr, 13),
  thunder: (r: Rng, sr: number) => thunder(r, sr, r.range(0.15, 0.85)),
  'fire.hearth': (r: Rng, sr: number) => fireLoop(r, sr, 16, 'hearth'),
  'fire.candle': (r: Rng, sr: number) => fireLoop(r, sr, 14, 'candle'),
  'fire.pop': firePop,
  'clock.tick': (r: Rng, sr: number) => clockTick(r, sr, false),
  'clock.tock': (r: Rng, sr: number) => clockTick(r, sr, true),
  creak: woodCreak,
  purr: purrLoop,
  'lamp.switch': lampSwitch,
  'bird.thrush': (r: Rng, sr: number) => birdPhrase(r, sr, 'thrush'),
  'bird.feebee': (r: Rng, sr: number) => birdPhrase(r, sr, 'feebee'),
  'bird.warbler': (r: Rng, sr: number) => birdPhrase(r, sr, 'warbler'),
  'bird.dove': (r: Rng, sr: number) => birdPhrase(r, sr, 'dove'),
  'bird.chip': (r: Rng, sr: number) => birdPhrase(r, sr, 'chip'),
  'bird.owl': (r: Rng, sr: number) => birdPhrase(r, sr, 'owl'),
  gull: gullCall,
  'crickets.near': (r: Rng, sr: number) => cricketLoop(r, sr, 15, 5),
  'crickets.field': (r: Rng, sr: number) => cricketLoop(r, sr, 13, 26),
  star: (r: Rng, sr: number, seed: number) => starTone(r, sr, seed),
  air: airGrain,
} satisfies Record<string, (rng: Rng, sampleRate: number, seed: number) => Stereo>;

export type Recipe = keyof typeof RECIPES;
export const RECIPE_NAMES = Object.keys(RECIPES) as Recipe[];

export function cook(recipe: Recipe, seed: number, sampleRate: number): Stereo {
  let salt = 0;
  for (const ch of recipe) salt = (Math.imul(salt, 31) + ch.charCodeAt(0)) | 0;
  return RECIPES[recipe](new Rng(salt ^ Math.imul(seed + 1, 2654435761)), sampleRate, seed);
}
