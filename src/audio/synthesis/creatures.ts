import type { Rng } from '../../core/random';
import { addWrapped, Biquad, filter, filterStereo, mono, panGains, reverb, stereo, toPeak, toRms, type Stereo } from './dsp';

type Contour = [time: number, hz: number][];

/** A whistled syllable: a near-pure tone gliding along a pitch contour. */
function whistle(
  dst: Float32Array, sr: number, at: number, contour: Contour, amp: number,
  opts: { attack?: number; release?: number; vibrato?: [hz: number, depth: number]; second?: number } = {},
): number {
  const { attack = 0.012, release = 0.03, vibrato, second = 0.05 } = opts;
  const dur = contour[contour.length - 1]![0];
  const start = Math.floor(at * sr);
  const n = Math.floor(dur * sr);
  let ph = 0;
  let seg = 0;
  for (let i = 0; i < n && start + i < dst.length; i++) {
    const t = i / sr;
    while (seg < contour.length - 2 && t > contour[seg + 1]![0]) seg++;
    const [t0, f0] = contour[seg]!;
    const [t1, f1] = contour[seg + 1]!;
    const p = Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
    const e = p * p * (3 - 2 * p);
    let f = f0 * Math.pow(f1 / f0, e);
    if (vibrato) f *= 1 + vibrato[1] * Math.sin(2 * Math.PI * vibrato[0] * t);
    ph += (2 * Math.PI * f) / sr;
    const env = Math.min(1, t / attack) * Math.min(1, (dur - t) / release);
    dst[start + i]! += (Math.sin(ph) + second * Math.sin(2 * ph)) * env * env * amp;
  }
  return at + dur;
}

export type BirdKind = 'thrush' | 'feebee' | 'warbler' | 'dove' | 'chip' | 'owl';

/** One freshly composed phrase. No two seeds sing the same thing. */
export function birdPhrase(rng: Rng, sr: number, kind: BirdKind): Stereo {
  const ch = new Float32Array(Math.floor(sr * 4.2));
  let t = 0.02;
  let distance = rng.range(0.25, 0.9);
  if (kind === 'thrush') {
    const root = rng.range(2100, 2700);
    const steps = [1, 1.125, 1.25, 1.333, 1.5, 1.667];
    for (let k = 0, m = rng.int(3, 5); k < m; k++) {
      const f = root * rng.pick(steps);
      const g = root * rng.pick(steps);
      const d = rng.range(0.13, 0.3);
      t = whistle(ch, sr, t, [[0, f], [d * 0.45, f * rng.range(0.97, 1.04)], [d, g]], rng.range(0.6, 1), { vibrato: [rng.range(18, 32), 0.008] });
      t += rng.range(0.03, 0.11);
    }
    const top = root * rng.range(1.5, 2);
    for (let k = 0, m = rng.int(4, 9); k < m; k++) {
      t = whistle(ch, sr, t, [[0, top], [0.035, top * 0.86]], 0.4 * (1 - k / m) + 0.1, { attack: 0.006, release: 0.012 }) + 0.012;
    }
  } else if (kind === 'feebee') {
    const f = rng.range(3300, 3900);
    t = whistle(ch, sr, t, [[0, f * 1.01], [0.36, f]], 0.8, { attack: 0.03, release: 0.06 }) + 0.05;
    t = whistle(ch, sr, t, [[0, f * 0.85], [0.18, f * 0.845]], 0.75, { attack: 0.02, release: 0.03 }) + 0.02;
    whistle(ch, sr, t, [[0, f * 0.845], [0.26, f * 0.84]], 0.6, { attack: 0.02, release: 0.1 });
  } else if (kind === 'warbler') {
    const top = rng.range(4600, 5700);
    const m = rng.int(7, 13);
    const rate = rng.range(0.085, 0.13);
    for (let k = 0; k < m; k++) {
      const p = k / m;
      const f = top * (1 - 0.14 * p);
      whistle(ch, sr, t, [[0, f * 0.8], [rate * 0.3, f], [rate * 0.75, f * 0.68]], 0.25 + 0.55 * Math.sin(Math.PI * (p * 0.85 + 0.1)), { attack: 0.008, release: 0.02 });
      t += rate * (1 + 0.15 * p);
    }
    distance = Math.max(distance, 0.5);
  } else if (kind === 'dove') {
    const f = rng.range(430, 500);
    const hoo = (d: number, a: number, bend: number) => {
      t = whistle(ch, sr, t, [[0, f * 0.94], [d * 0.35, f * bend], [d, f * 0.93]], a, { attack: 0.07, release: 0.12, second: 0.09 }) + 0.07;
    };
    hoo(0.28, 0.5, 1.02);
    hoo(0.55, 1, 1.18);
    t += 0.12;
    hoo(0.42, 0.75, 1);
    hoo(0.46, 0.65, 0.99);
  } else if (kind === 'owl') {
    const f = rng.range(290, 350);
    const hoo = (d: number, a: number) => {
      t = whistle(ch, sr, t, [[0, f * 0.96], [d * 0.3, f * 1.03], [d, f * 0.95]], a, { attack: 0.06, release: 0.14, second: 0.12, vibrato: [5.5, 0.006] });
    };
    hoo(0.4, 0.8);
    t += 0.5;
    hoo(0.16, 0.5);
    t += 0.09;
    hoo(0.18, 0.55);
    t += 0.1;
    hoo(0.6, 1);
    distance = 0.85;
  } else {
    for (let k = 0, m = rng.int(1, 4); k < m; k++) {
      const f = rng.range(3600, 4800);
      t = whistle(ch, sr, t, [[0, f * 1.12], [0.02, f * 1.2], [0.055, f * 0.82]], rng.range(0.4, 0.8), { attack: 0.004, release: 0.02 });
      t += rng.range(0.07, 0.22);
    }
  }
  filter(ch, 'lp', 9000 - distance * 3800, 0.6, sr);
  const wet = reverb(mono(ch, rng.range(-0.75, 0.75)), sr, {
    time: 1.8, damp: 2800, wet: 0.16 + distance * 0.5, dry: 1 - distance * 0.55, size: 1.5, predelay: 0.03,
  });
  return toPeak(wet, 0.5 * (1.15 - distance * 0.6));
}

/** A gull's call: a rough, reedy cry that breaks upward, then falls. */
export function gullCall(rng: Rng, sr: number): Stereo {
  const ch = new Float32Array(Math.floor(sr * 4.5));
  const calls = rng.chance(0.4) ? 1 : rng.int(3, 6);
  const base = rng.range(760, 940);
  let t = 0.02;
  for (let c = 0; c < calls; c++) {
    const d = calls === 1 ? rng.range(0.55, 0.85) : rng.range(0.24, 0.38) * (1 - c * 0.05);
    const amp = 1 - c * 0.11;
    const start = Math.floor(t * sr);
    let ph = 0;
    const rough = rng.range(55, 80);
    const f1 = new Biquad('bp', 1750, 1.6, sr);
    const f2 = new Biquad('bp', 3100, 2.2, sr);
    for (let i = 0; i < d * sr && start + i < ch.length; i++) {
      const p = i / (d * sr);
      const contour = p < 0.22 ? 0.82 + (p / 0.22) * 0.55 : 1.37 - Math.pow((p - 0.22) / 0.78, 0.8) * 0.52;
      ph += (2 * Math.PI * base * contour) / sr;
      let v = 0;
      for (let h = 1; h <= 7; h++) v += Math.sin(h * ph) / Math.pow(h, 0.9);
      v *= 1 - 0.28 * (0.5 + 0.5 * Math.sin((2 * Math.PI * rough * i) / sr)) * (p > 0.3 ? 1 : 0.3);
      const env = Math.min(1, p / 0.08) * Math.pow(1 - p, 0.7);
      ch[start + i]! += (f1.run(v) * 1.1 + f2.run(v) * 0.5 + v * 0.1) * env * amp;
    }
    t += d + rng.range(0.05, 0.12);
  }
  filter(ch, 'lp', 4200, 0.6, sr);
  return toPeak(reverb(mono(ch, rng.range(-0.8, 0.8)), sr, { time: 1.6, damp: 2200, wet: 0.45, dry: 0.55, size: 1.8, predelay: 0.04 }), 0.45);
}

/** A field of crickets, each with its own pitch, pulse and place. */
export function cricketLoop(rng: Rng, sr: number, seconds: number, individuals: number): Stereo {
  const n = Math.floor(sr * seconds);
  const out = stereo(n);
  for (let c = 0; c < individuals; c++) {
    const near = c < 3 ? rng.range(0.55, 1) : rng.range(0.08, 0.35);
    const f = rng.range(3700, 4900);
    const pulses = rng.int(2, 5);
    const pulseGap = rng.range(0.017, 0.026);
    // Whole number of chirps per loop keeps the rhythm unbroken at the seam.
    const chirps = Math.round(seconds / rng.range(0.42, 0.95));
    const gap = seconds / chirps;
    const [l, r] = panGains(rng.range(-0.95, 0.95));
    const offset = rng.next() * gap;
    const restSeed = rng.int(5, 11);
    for (let k = 0; k < chirps; k++) {
      if (k % restSeed === 0 && c < 6) continue; // a breath now and then
      const at = offset + k * gap + rng.range(-0.012, 0.012);
      for (let p = 0; p < pulses; p++) {
        const s0 = Math.floor((at + p * pulseGap + seconds) * sr);
        const len = Math.floor(sr * pulseGap * 0.72);
        const a = near * (0.55 + (0.45 * (p + 1)) / pulses);
        for (let i = 0; i < len; i++) {
          const e = Math.sin((Math.PI * i) / len);
          addWrapped(out, s0 + i, Math.sin((2 * Math.PI * f * i) / sr) * e * e * a, l, r);
        }
      }
    }
  }
  filterStereo(out, 'lp', 5200, 0.6, sr);
  return toRms(out, 0.035);
}
