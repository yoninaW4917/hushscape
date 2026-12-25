import { hash1 } from './random';
import { clamp, noise1 } from './math';

/**
 * The shared weather clock.
 *
 * Wind and waves are pure functions of time. The audio engine schedules
 * filter sweeps along the same curves the renderer uses to bend trees and
 * push foam up the beach, so what you hear and what you see always agree
 * without either side having to message the other.
 */
const epoch = (Date.now() / 1000) % 100000;

/** World time, in seconds. */
export const worldNow = () => epoch + performance.now() / 1000;

/** How much the weather is allowed to wander: 1 = living, 0 = steady. */
let wander = 1;
export const setWander = (v: number) => {
  wander = v;
};

/** Wind strength 0..1. Long lulls, slow swells, short flurries. */
export function gustAt(t: number): number {
  const slow = noise1(t / 19, 1);
  const mid = noise1(t / 7.3, 2);
  const fast = noise1(t / 2.1, 3);
  const swell = slow * 0.55 + mid * 0.33 + fast * 0.12;
  const living = clamp((swell - 0.22) * 1.65);
  const steady = 0.42 + (mid - 0.5) * 0.14;
  return steady + (living - steady) * wander;
}

export const WAVE_PERIOD = 8.6;

export interface Wave {
  index: number;
  /** World time at which the wave begins to rise. */
  start: number;
  /** 0..1 */
  strength: number;
}

export function waveAt(index: number): Wave {
  const jitter = (hash1(index) - 0.5) * WAVE_PERIOD * 0.5 * (0.25 + 0.75 * wander);
  // Waves arrive in sets: a slow envelope makes every few larger than the rest.
  const set = noise1(index / 3.4, 5);
  const strength = clamp(0.35 + 0.45 * set + 0.3 * (hash1(index + 991) - 0.3) * wander, 0.2, 1);
  return { index, start: index * WAVE_PERIOD + jitter, strength };
}

export const waveIndexAt = (t: number) => Math.floor(t / WAVE_PERIOD);
