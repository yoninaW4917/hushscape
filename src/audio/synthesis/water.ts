import type { Rng } from '../../core/random';
import {
  addWrapped, filterStereo, mixInto, noiseTable, panGains, reverb, seamless, settle, softClip, stereo, toRms, type Stereo,
} from './dsp';
import { pinkChannel } from './noise';

export type Surface = 'open' | 'leaf' | 'glass' | 'sea';

/**
 * Rain, built the way it happens: thousands of individual impacts over a
 * soft wash of the ones too far away to tell apart.
 */
export function rainLoop(rng: Rng, sr: number, seconds: number, surface: Surface, density: number): Stereo {
  const n = Math.floor(sr * seconds);
  const drops = stereo(n);
  const table = noiseTable(rng);
  const count = Math.floor(density * seconds);

  for (let d = 0; d < count; d++) {
    const at = Math.floor(rng.next() * n);
    // Heavy-tailed loudness: most drops are distant, a few land close by.
    const amp = 0.02 / (rng.next() + 0.02);
    const [l, r] = panGains(rng.range(-0.95, 0.95));
    const roll = rng.next();
    if (surface === 'glass') glassTap(drops, rng, table, sr, at, amp, l, r);
    else if (roll < (surface === 'leaf' ? 0.62 : 0.86)) {
      splashTick(drops, rng, table, sr, at, amp, l, r, surface === 'leaf' ? 0.6 : 1);
    } else if (surface === 'leaf') leafPat(drops, rng, sr, at, amp, l, r);
    else plink(drops, rng, sr, at, amp * 0.5, l, r);
  }
  softClip(drops, 0.55);
  toRms(drops, 0.05);

  if (surface === 'glass') {
    // A little of the room comes back with every tap.
    return settle(foldTail(reverb(drops, sr, { time: 0.35, damp: 3200, wet: 0.35, size: 0.4 }), n), density > 40 ? 0.045 : 0.032);
  }

  const fade = Math.floor(sr * 0.5);
  const wash = seamless([pinkChannel(rng, n + fade), pinkChannel(rng, n + fade)], fade);
  filterStereo(wash, 'hp', surface === 'leaf' ? 350 : 500, 0.6, sr);
  filterStereo(wash, 'lp', density > 1200 ? 5200 : 6800, 0.6, sr);
  toRms(wash, density > 1200 ? 0.05 : 0.026);
  mixInto(drops, wash);
  return settle(drops, 0.07);
}

/** Folds anything past `n` back to the start so reverb tails also loop. */
export function foldTail(s: Stereo, n: number): Stereo {
  const out: Stereo = [s[0].slice(0, n), s[1].slice(0, n)];
  for (let c = 0; c < 2; c++) for (let i = n; i < s[c]!.length; i++) out[c]![i % n]! += s[c]![i]!;
  return out;
}

function splashTick(s: Stereo, rng: Rng, table: Float32Array, sr: number, at: number, amp: number, l: number, r: number, bright: number) {
  const decay = sr * rng.range(0.0006, 0.0028);
  const len = Math.floor(decay * 5);
  const o = rng.int(0, 60000);
  const k = rng.range(0.25, 0.8) * bright; // one-pole smoothing: closer drops are brighter
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < len; i++) {
    lp += (table[(o + i) & 65535]! - lp) * k;
    hp += (lp - hp) * 0.08;
    addWrapped(s, at + i, (lp - hp) * amp * Math.exp(-i / decay), l, r);
  }
}

/** The bubble a drop traps as it lands: a tiny sine that rises as it closes. */
function plink(s: Stereo, rng: Rng, sr: number, at: number, amp: number, l: number, r: number) {
  const f = rng.logRange(700, 4200);
  const decay = sr * rng.range(0.003, 0.012);
  const rise = rng.range(0.1, 0.5) / (decay * 4);
  const len = Math.floor(decay * 6);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    ph += (2 * Math.PI * f * (1 + rise * i)) / sr;
    addWrapped(s, at + i, Math.sin(ph) * amp * Math.exp(-i / decay) * Math.min(1, i / 12), l, r);
  }
}

/** A fat drop on a broad leaf: short, dull, slightly pitched. */
function leafPat(s: Stereo, rng: Rng, sr: number, at: number, amp: number, l: number, r: number) {
  const f = rng.logRange(260, 1300);
  const decay = sr * rng.range(0.003, 0.009);
  const len = Math.floor(decay * 5);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    ph += (2 * Math.PI * f * (1 + 0.35 * Math.exp(-i / (decay * 0.4)))) / sr;
    addWrapped(s, at + i, Math.sin(ph) * amp * 0.7 * Math.exp(-i / decay) * Math.min(1, i / 16), l, r);
  }
}

function glassTap(s: Stereo, rng: Rng, table: Float32Array, sr: number, at: number, amp: number, l: number, r: number) {
  // Three pane modes plus the soft body of the drop itself.
  const base = rng.logRange(1300, 2700);
  const modes = [base, base * rng.range(1.7, 1.95), base * rng.range(2.6, 3.1)];
  const decays = [rng.range(0.004, 0.009), rng.range(0.002, 0.005), rng.range(0.001, 0.003)].map((d) => d * sr);
  const thudF = rng.range(180, 420);
  const thudD = sr * 0.011;
  const len = Math.floor(sr * 0.05);
  const o = rng.int(0, 60000);
  const tone = rng.range(0.15, 0.45);
  for (let i = 0; i < len; i++) {
    let v = table[(o + i) & 65535]! * 0.35 * Math.exp(-i / (sr * 0.0009));
    for (let m = 0; m < 3; m++) {
      v += (Math.sin((2 * Math.PI * modes[m]! * i) / sr) * tone * Math.exp(-i / decays[m]!)) / (m + 1);
    }
    v += Math.sin((2 * Math.PI * thudF * i) / sr) * 0.45 * Math.exp(-i / thudD);
    addWrapped(s, at + i, v * amp * Math.min(1, i / 8), l, r);
  }
}

/**
 * A stream is mostly bubbles. Each is a decaying sine whose pitch climbs as
 * it nears the surface, with damping tied to frequency (van den Doel, 2005).
 */
export function streamLoop(rng: Rng, sr: number, seconds: number, rate: number): Stereo {
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  const count = Math.floor(rate * seconds);
  for (let b = 0; b < count; b++) {
    // Bubbles come in little runs, which is where the babble comes from.
    const run = rng.chance(0.25) ? rng.int(2, 6) : 1;
    let at = Math.floor(rng.next() * n);
    const centre = rng.logRange(320, 2300);
    const pan = rng.range(-0.8, 0.8);
    for (let k = 0; k < run; k++) {
      const f = centre * rng.range(0.8, 1.25);
      const damping = 0.13 * f + 0.0072 * Math.pow(f, 1.5);
      const rise = damping * (rng.chance(0.4) ? rng.range(0.02, 0.12) : 0.004);
      const amp = Math.pow(rng.next(), 2.2) * Math.pow(500 / f, 0.55);
      const [l, r] = panGains(pan);
      const len = Math.min(Math.floor((5 * sr) / damping), Math.floor(sr * 0.25));
      let ph = 0;
      for (let i = 0; i < len; i++) {
        const t = i / sr;
        ph += (2 * Math.PI * f * (1 + rise * t)) / sr;
        addWrapped(out, at + i, Math.sin(ph) * amp * Math.exp(-damping * t) * Math.min(1, i / 24), l, r);
      }
      at += Math.floor(sr * rng.range(0.018, 0.07));
    }
  }
  softClip(out, 1.2);
  toRms(out, 0.05);
  const fade = Math.floor(sr * 0.5);
  const wash = seamless([pinkChannel(rng, n + fade), pinkChannel(rng, n + fade)], fade);
  filterStereo(wash, 'hp', 420, 0.6, sr);
  filterStereo(wash, 'lp', 3600, 0.6, sr);
  mixInto(out, toRms(wash, 0.02));
  return toRms(out, 0.07);
}

/** Sea foam: a very fine fizz of bubbles bursting on sand. */
export function foamLoop(rng: Rng, sr: number, seconds: number): Stereo {
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  const table = noiseTable(rng);
  for (let d = 0; d < 5200 * seconds; d++) {
    const at = Math.floor(rng.next() * n);
    const amp = 0.03 / (rng.next() + 0.03);
    const decay = sr * rng.range(0.0003, 0.0014);
    const [l, r] = panGains(rng.range(-1, 1));
    const o = rng.int(0, 60000);
    let hp = 0;
    for (let i = 0; i < decay * 4; i++) {
      const w = table[(o + i) & 65535]!;
      hp += (w - hp) * 0.35;
      addWrapped(out, at + i, (w - hp) * amp * Math.exp(-i / decay), l, r);
    }
  }
  softClip(out, 0.8);
  filterStereo(out, 'lp', 8500, 0.6, sr);
  return toRms(out, 0.06);
}
