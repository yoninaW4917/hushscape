import type { Rng } from '../../core/random';

/** Stereo signal: always two channels of equal length. */
export type Stereo = [Float32Array, Float32Array];

export const stereo = (length: number): Stereo => [new Float32Array(length), new Float32Array(length)];

/** RBJ biquad, processed one sample at a time. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  constructor(type: 'lp' | 'hp' | 'bp', freq: number, q: number, sr: number) {
    this.set(type, freq, q, sr);
  }

  set(type: 'lp' | 'hp' | 'bp', freq: number, q: number, sr: number) {
    const w = (2 * Math.PI * Math.min(freq, sr * 0.45)) / sr;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * q);
    const a0 = 1 + alpha;
    if (type === 'lp') {
      this.b0 = this.b2 = (1 - cos) / 2 / a0;
      this.b1 = (1 - cos) / a0;
    } else if (type === 'hp') {
      this.b0 = this.b2 = (1 + cos) / 2 / a0;
      this.b1 = -(1 + cos) / a0;
    } else {
      this.b0 = alpha / a0;
      this.b1 = 0;
      this.b2 = -alpha / a0;
    }
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  run(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

export function filter(buf: Float32Array, type: 'lp' | 'hp' | 'bp', freq: number, q: number, sr: number) {
  const f = new Biquad(type, freq, q, sr);
  for (let i = 0; i < buf.length; i++) buf[i] = f.run(buf[i]!);
  return buf;
}

export function filterStereo(s: Stereo, type: 'lp' | 'hp' | 'bp', freq: number, q: number, sr: number): Stereo {
  filter(s[0], type, freq, q, sr);
  filter(s[1], type, freq, q, sr);
  return s;
}

export function mixInto(dst: Stereo, src: Stereo, gain = 1, offset = 0) {
  for (let c = 0; c < 2; c++) {
    const d = dst[c]!;
    const s = src[c]!;
    const n = Math.min(s.length, d.length - offset);
    for (let i = 0; i < n; i++) d[i + offset]! += s[i]! * gain;
  }
}

export function toRms(s: Stereo, target: number): Stereo {
  let sum = 0;
  for (const ch of s) for (let i = 0; i < ch.length; i++) sum += ch[i]! * ch[i]!;
  const rms = Math.sqrt(sum / (s[0].length * 2)) || 1;
  return scale(s, target / rms);
}

export function toPeak(s: Stereo, target: number): Stereo {
  let peak = 0;
  for (const ch of s) for (let i = 0; i < ch.length; i++) peak = Math.max(peak, Math.abs(ch[i]!));
  return scale(s, target / (peak || 1));
}

export function scale(s: Stereo, g: number): Stereo {
  for (const ch of s) for (let i = 0; i < ch.length; i++) ch[i]! *= g;
  return s;
}

/** Final level for a loop: set the average, then hold back the sharpest peaks. */
export const settle = (s: Stereo, rms: number, ceiling = 0.42): Stereo => softClip(toRms(s, rms), ceiling);

/** Rounds off rare outliers so one loud droplet cannot dominate a texture. */
export function softClip(s: Stereo, ceiling: number): Stereo {
  for (const ch of s) for (let i = 0; i < ch.length; i++) ch[i] = Math.tanh(ch[i]! / ceiling) * ceiling;
  return s;
}

/**
 * Turns a recording into a seamless loop. The tail is folded over the head
 * with an equal-power crossfade: the right choice for noise, whose two ends
 * are uncorrelated.
 */
export function seamless(s: Stereo, fade: number): Stereo {
  const length = s[0].length - fade;
  return s.map((ch) => {
    const out = ch.slice(0, length);
    for (let i = 0; i < fade; i++) {
      const p = ((i + 0.5) / fade) * (Math.PI / 2);
      out[i] = ch[i]! * Math.sin(p) + ch[length + i]! * Math.cos(p);
    }
    return out;
  }) as Stereo;
}

/** Adds a sample to a circular stereo buffer. Grains written this way wrap
 *  around the end, so grain textures loop perfectly by construction. */
export function addWrapped(s: Stereo, index: number, value: number, left: number, right: number) {
  const i = index % s[0].length;
  s[0][i]! += value * left;
  s[1][i]! += value * right;
}

/** Equal-power pan gains for -1..1. */
export function panGains(pan: number): [number, number] {
  const a = ((pan + 1) * Math.PI) / 4;
  return [Math.cos(a), Math.sin(a)];
}

/** Shared table of white noise so grains do not each pay for random numbers. */
export function noiseTable(rng: Rng, size = 65536): Float32Array {
  const t = new Float32Array(size);
  for (let i = 0; i < size; i++) t[i] = rng.next() * 2 - 1;
  return t;
}

/**
 * Feedback delay network reverb, rendered offline and baked into one-shots.
 * Baking means the running app never pays for a live convolver.
 */
export function reverb(
  dry: Stereo,
  sr: number,
  opts: { time: number; damp: number; wet: number; dry?: number; size?: number; predelay?: number },
): Stereo {
  const { time, damp, wet, dry: dryGain = 1, size = 1, predelay = 0.012 } = opts;
  const tail = Math.floor(sr * time);
  const n = dry[0].length + tail;
  const out = stereo(n);
  const lens = [0.0297, 0.0371, 0.0411, 0.0437, 0.0533, 0.0617, 0.0683, 0.0797].map((d) => Math.floor(d * size * sr) | 1);
  const lines = lens.map((l) => new Float32Array(l));
  const gains = lens.map((l) => Math.pow(10, (-3 * l) / sr / time));
  const lp = new Float32Array(8);
  const idx = new Int32Array(8);
  const taps = new Float32Array(8);
  const pd = Math.floor(predelay * sr);
  const g = Math.exp((-2 * Math.PI * damp) / sr);
  for (let i = 0; i < n; i++) {
    const src = i - pd;
    const inL = src >= 0 && src < dry[0].length ? dry[0][src]! : 0;
    const inR = src >= 0 && src < dry[1].length ? dry[1][src]! : 0;
    let sum = 0;
    for (let k = 0; k < 8; k++) {
      const v = lines[k]![idx[k]!]!;
      lp[k] = v * (1 - g) + lp[k]! * g;
      taps[k] = lp[k]! * gains[k]!;
      sum += taps[k]!;
    }
    sum *= 0.25; // Householder matrix: lossless, dense mixing.
    let l = 0;
    let r = 0;
    for (let k = 0; k < 8; k++) {
      const v = taps[k]! - sum + (k & 1 ? inR : inL) * 0.5;
      lines[k]![idx[k]!] = v;
      idx[k] = (idx[k]! + 1) % lens[k]!;
      if (k & 1) r += taps[k]!;
      else l += taps[k]!;
    }
    out[0][i] = (i < dry[0].length ? dry[0][i]! * dryGain : 0) + l * wet;
    out[1][i] = (i < dry[1].length ? dry[1][i]! * dryGain : 0) + r * wet;
  }
  // Ease the very end to silence.
  const f = Math.min(Math.floor(sr * 0.2), n);
  for (let i = 0; i < f; i++) {
    const k = i / f;
    out[0][n - 1 - i]! *= k;
    out[1][n - 1 - i]! *= k;
  }
  return out;
}

export const mono = (ch: Float32Array, pan = 0): Stereo => {
  const [l, r] = panGains(pan);
  return [ch.map((v) => v * l), ch.map((v) => v * r)];
};
