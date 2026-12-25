import type { Rng } from '../../core/random';
import { noise1 } from '../../core/math';
import {
  addWrapped, Biquad, filterStereo, noiseTable, panGains, seamless, settle, softClip, stereo, toPeak, toRms, type Stereo,
} from './dsp';
import { brownChannel, pinkChannel } from './noise';

/**
 * Distant thunder. A lightning channel is kilometres long, so its sound
 * arrives as many overlapping cracks spread over seconds, each duller than
 * the last as the high end is lost to the air.
 */
export function thunder(rng: Rng, sr: number, nearness: number): Stereo {
  const seconds = rng.range(8, 12.5);
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  const claps = rng.int(16, 30);
  const wander = rng.range(-0.4, 0.4);

  for (let k = 0; k < claps; k++) {
    // Clustered early, thinning out late.
    const when = Math.pow(rng.next(), 1.9) * seconds * 0.66;
    const age = when / seconds;
    const len = Math.floor(sr * rng.range(0.35, 1.5));
    const start = Math.floor(when * sr);
    const amp = Math.pow(1 - age, 1.6) * rng.range(0.3, 1);
    const cutoff = (90 + 520 * nearness * Math.exp(-age * 5)) * rng.range(0.7, 1.3);
    const lp1 = new Biquad('lp', cutoff, 0.7, sr);
    const lp2 = new Biquad('lp', cutoff * 1.4, 0.6, sr);
    const [l, r] = panGains(wander + rng.range(-0.5, 0.5));
    const attack = sr * (0.03 + 0.12 * (1 - nearness) + age * 0.25);
    for (let i = 0; i < len && start + i < n; i++) {
      const env = Math.min(1, i / attack) * Math.exp((-4.2 * i) / len);
      const v = lp2.run(lp1.run(rng.next() * 2 - 1)) * env * amp * (600 / cutoff) ** 0.5;
      out[0][start + i]! += v * l;
      out[1][start + i]! += v * r;
    }
  }

  // The long roll underneath, rising and falling unpredictably.
  const seed = rng.int(0, 9999);
  for (let c = 0; c < 2; c++) {
    const b = brownChannel(rng, n);
    const lp = new Biquad('lp', 130, 0.7, sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr;
      const roll = Math.pow(noise1(t * 1.7, seed + c), 1.6) * 1.5;
      const env = Math.min(1, t / 0.5) * Math.exp((-3.1 * t) / seconds);
      out[c]![i]! += lp.run(b[i]!) * env * roll * 0.55;
    }
  }
  filterStereo(out, 'hp', 28, 0.7, sr);
  const tail = Math.floor(sr * 1.5);
  for (let i = 0; i < tail; i++) {
    out[0][n - 1 - i]! *= i / tail;
    out[1][n - 1 - i]! *= i / tail;
  }
  return toPeak(out, 0.8);
}

/** Leaves or grass brushing together: tens of thousands of tiny rubs. */
export function rustleLoop(rng: Rng, sr: number, seconds: number, kind: 'leaf' | 'grass' | 'pine'): Stereo {
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  const table = noiseTable(rng);
  const spec = {
    leaf: { rate: 260, lo: 1800, hi: 6200, short: 0.004, long: 0.03, q: 1.1 },
    grass: { rate: 190, lo: 1400, hi: 4600, short: 0.012, long: 0.07, q: 0.8 },
    pine: { rate: 230, lo: 1100, hi: 4200, short: 0.02, long: 0.1, q: 0.8 },
  }[kind];
  for (let g = 0; g < spec.rate * seconds; g++) {
    const at = Math.floor(rng.next() * n);
    const len = Math.floor(sr * rng.logRange(spec.short, spec.long));
    const amp = Math.pow(rng.next(), 2.4);
    const bp = new Biquad('bp', rng.logRange(spec.lo, spec.hi), spec.q, sr);
    const [l, r] = panGains(rng.range(-0.95, 0.95));
    const o = rng.int(0, 60000);
    for (let i = 0; i < len; i++) {
      const p = i / len;
      addWrapped(out, at + i, bp.run(table[(o + i) & 65535]!) * amp * Math.sin(Math.PI * Math.sqrt(p)), l, r);
    }
  }
  softClip(out, 0.8);
  const fade = Math.floor(sr * 0.5);
  const air = seamless([pinkChannel(rng, n + fade), pinkChannel(rng, n + fade)], fade);
  filterStereo(air, 'hp', 700, 0.5, sr);
  filterStereo(air, 'lp', 5200, 0.5, sr);
  toRms(air, 0.025);
  toRms(out, 0.05);
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) out[c]![i]! += air[c]![i]!;
  return toRms(out, 0.07);
}

/** Ice grains and flakes ticking softly against wood and glass. */
export function snowLoop(rng: Rng, sr: number, seconds: number): Stereo {
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  const table = noiseTable(rng);
  for (let d = 0; d < 420 * seconds; d++) {
    const at = Math.floor(rng.next() * n);
    const amp = 0.03 / (rng.next() + 0.03);
    const decay = sr * rng.range(0.0008, 0.004);
    const k = rng.range(0.1, 0.4);
    const [l, r] = panGains(rng.range(-1, 1));
    const o = rng.int(0, 60000);
    let lp = 0;
    for (let i = 0; i < decay * 4; i++) {
      lp += (table[(o + i) & 65535]! - lp) * k;
      addWrapped(out, at + i, lp * amp * Math.exp(-i / decay) * Math.min(1, i / 10), l, r);
    }
  }
  softClip(out, 0.6);
  return settle(filterStereo(out, 'hp', 900, 0.6, sr), 0.045, 0.3);
}
