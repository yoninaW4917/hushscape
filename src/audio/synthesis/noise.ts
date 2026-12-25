import type { Rng } from '../../core/random';
import { seamless, toRms, type Stereo } from './dsp';

/** Flat spectrum: every sample is independent. */
export function whiteChannel(rng: Rng, n: number): Float32Array {
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = rng.next() * 2 - 1;
  return out;
}

/** -3 dB per octave. Paul Kellet's refined pole filter, accurate to about
 *  0.05 dB above 9 Hz at 44.1 kHz. */
export function pinkChannel(rng: Rng, n: number): Float32Array {
  const out = new Float32Array(n);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  // Let the slowest pole settle before we keep anything.
  for (let i = -8000; i < n; i++) {
    const w = rng.next() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    if (i >= 0) out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return out;
}

/** -6 dB per octave: integrated white noise, with a slight leak so it never
 *  wanders away from zero. */
export function brownChannel(rng: Rng, n: number): Float32Array {
  const out = new Float32Array(n);
  let y = 0;
  for (let i = -20000; i < n; i++) {
    y = 0.9975 * y + (rng.next() * 2 - 1) * 0.06;
    if (i >= 0) out[i] = y;
  }
  return out;
}

const CHANNEL = { white: whiteChannel, pink: pinkChannel, brown: brownChannel };
export type NoiseColour = keyof typeof CHANNEL;

/** A seamless stereo loop with fully independent channels, so it feels wide. */
export function noiseLoop(colour: NoiseColour, rng: Rng, sr: number, seconds: number): Stereo {
  const fade = Math.floor(sr * 0.5);
  const n = Math.floor(sr * seconds) + fade;
  const make = CHANNEL[colour];
  return toRms(seamless([make(rng, n), make(rng, n)], fade), 0.12);
}
