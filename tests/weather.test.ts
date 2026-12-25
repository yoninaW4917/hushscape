import { afterEach, describe, expect, it } from 'vitest';
import { gustAt, setWander, WAVE_PERIOD, waveAt } from '../src/core/weather';

const range = (f: (t: number) => number) => {
  const v = Array.from({ length: 4000 }, (_, i) => f(i * 0.25));
  return [Math.min(...v), Math.max(...v)] as const;
};
afterEach(() => setWander(1));

describe('weather', () => {
  it('keeps wind within 0..1 and calms it when wandering is off', () => {
    const [lo, hi] = range(gustAt);
    expect(lo).toBeGreaterThanOrEqual(0);
    expect(hi).toBeLessThanOrEqual(1);
    setWander(0);
    const [a, b] = range(gustAt);
    expect(b - a).toBeLessThan(0.2);
    expect(hi - lo).toBeGreaterThan(0.5);
  });

  it('never lets waves arrive out of order', () => {
    for (let i = 0; i < 2000; i++) {
      const gap = waveAt(i + 1).start - waveAt(i).start;
      expect(gap).toBeGreaterThan(WAVE_PERIOD * 0.4);
    }
  });
});
