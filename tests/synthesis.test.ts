import { describe, expect, it } from 'vitest';
import { Rng } from '../src/core/random';
import { noiseLoop, type NoiseColour } from '../src/audio/synthesis/noise';
import { cook, RECIPE_NAMES } from '../src/audio/synthesis/recipes';

const SR = 24000;

/** Average power around a frequency, from many short Goertzel readings. */
function bandPower(x: Float32Array, freq: number): number {
  const n = 1024;
  let total = 0;
  let count = 0;
  for (const f of [0.92, 1, 1.08].map((k) => freq * k)) {
    const c = 2 * Math.cos((2 * Math.PI * f) / SR);
    for (let at = 0; at + n <= x.length; at += n) {
      let a = 0;
      let b = 0;
      for (let i = 0; i < n; i++) {
        const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n);
        [a, b] = [x[at + i]! * w + c * a - b, a];
      }
      total += a * a + b * b - c * a * b;
      count++;
    }
  }
  return total / count;
}

describe('noise colours', () => {
  const slopes: [NoiseColour, number][] = [['white', 0], ['pink', -3], ['brown', -6]];
  it.each(slopes)('%s falls by %i dB per octave', (colour, expected) => {
    const [left] = noiseLoop(colour, new Rng(7), SR, 10);
    // 300 Hz to 4800 Hz is four octaves.
    const slope = (10 * Math.log10(bandPower(left, 4800) / bandPower(left, 300))) / 4;
    expect(Math.abs(slope - expected)).toBeLessThan(0.7);
  });
});

describe('recipes', () => {
  it.each(RECIPE_NAMES)('%s is audible, finite and within range', (name) => {
    const channels = cook(name, 3, SR);
    let peak = 0;
    let bad = 0;
    for (const ch of channels) {
      expect(ch.length).toBeGreaterThan(SR * 0.01);
      for (const v of ch) {
        if (!Number.isFinite(v)) bad++;
        peak = Math.max(peak, Math.abs(v));
      }
    }
    expect(bad).toBe(0);
    expect(peak).toBeGreaterThan(0.01);
    expect(peak).toBeLessThanOrEqual(1);
  });

  it('gives the same sound for the same seed, and a different one otherwise', () => {
    const name = RECIPE_NAMES[0]!;
    const head = (seed: number) => Array.from(cook(name, seed, SR)[0].slice(0, 200));
    expect(head(5)).toEqual(head(5));
    expect(head(5)).not.toEqual(head(6));
  });
});
