import type { Rng } from '../../core/random';
import { noise1 } from '../../core/math';
import {
  addWrapped, Biquad, filter, mono, noiseTable, panGains, reverb, settle, softClip, stereo, toPeak, toRms, seamless, type Stereo,
} from './dsp';
import { brownChannel, pinkChannel, whiteChannel } from './noise';

/** The body of a fire: low lapping flames, a breath of hiss, fine crackle. */
export function fireLoop(rng: Rng, sr: number, seconds: number, size: 'hearth' | 'candle'): Stereo {
  const fade = Math.floor(sr * 0.5);
  const n = Math.floor(sr * seconds);
  const big = size === 'hearth';
  const body = stereo(n + fade);
  for (let c = 0; c < 2; c++) {
    const low = filter(brownChannel(rng, n + fade), 'lp', big ? 240 : 420, 0.6, sr);
    const hiss = filter(filter(pinkChannel(rng, n + fade), 'hp', 1600, 0.6, sr), 'lp', 7500, 0.6, sr);
    const seed = rng.int(0, 9999);
    for (let i = 0; i < n + fade; i++) {
      const t = i / sr;
      const lap = 0.35 + 0.9 * Math.pow(noise1(t * 6.5, seed), 2) + 0.4 * noise1(t * 1.3, seed + 7);
      const breath = Math.pow(noise1(t * 2.2, seed + 3), 2);
      body[c]![i] = low[i]! * lap * (big ? 1 : 0.35) + hiss[i]! * breath * (big ? 0.16 : 0.1);
    }
  }
  const out = toRms(seamless(body, fade), big ? 0.05 : 0.02);

  const crackle = stereo(n);
  const table = noiseTable(rng);
  const rate = big ? 17 : 9;
  for (let k = 0; k < rate * seconds; k++) {
    // Crackles arrive in flurries as a pocket of sap boils.
    let at = Math.floor(rng.next() * n);
    const burst = rng.chance(0.2) ? rng.int(3, 9) : 1;
    const pan = rng.range(-0.5, 0.5);
    for (let b = 0; b < burst; b++) {
      snap(crackle, rng, table, sr, at, 0.05 / (rng.next() + 0.05), pan);
      at += Math.floor(sr * rng.range(0.006, 0.06));
    }
  }
  softClip(crackle, 0.7);
  toRms(crackle, big ? 0.03 : 0.026);
  for (let c = 0; c < 2; c++) for (let i = 0; i < n; i++) out[c]![i]! += crackle[c]![i]!;
  return settle(out, big ? 0.065 : 0.036, big ? 0.5 : 0.35);
}

function snap(s: Stereo, rng: Rng, table: Float32Array, sr: number, at: number, amp: number, pan: number) {
  const f = rng.logRange(900, 5200);
  const bp = new Biquad('bp', f, rng.range(0.8, 2.5), sr);
  const decay = sr * rng.range(0.0006, 0.004);
  const [l, r] = panGains(pan);
  const o = rng.int(0, 60000);
  for (let i = 0; i < decay * 6; i++) {
    addWrapped(s, at + i, bp.run(table[(o + i) & 65535]! * Math.exp(-i / decay)) * amp, l, r);
  }
}

/** One proper pop from a burning log. */
export function firePop(rng: Rng, sr: number): Stereo {
  const s = stereo(Math.floor(sr * 0.35));
  const table = noiseTable(rng);
  const pan = rng.range(-0.4, 0.4);
  const pieces = rng.int(1, 6);
  let at = 0;
  for (let i = 0; i < pieces; i++) {
    snap(s, rng, table, sr, at, rng.range(0.3, 1), pan);
    at += Math.floor(sr * rng.logRange(0.003, 0.05));
  }
  // The woody knock beneath the snap.
  const f = rng.range(170, 420);
  const [l, r] = panGains(pan);
  for (let i = 0; i < sr * 0.05; i++) {
    const v = Math.sin((2 * Math.PI * f * i) / sr) * Math.exp(-i / (sr * 0.008)) * 0.35 * Math.min(1, i / 20);
    s[0][i]! += v * l;
    s[1][i]! += v * r;
  }
  return toPeak(reverb(s, sr, { time: 0.5, damp: 2600, wet: 0.22, size: 0.5 }), 0.6);
}

/** Clock escapement: a bright metal tick inside a wooden case. */
export function clockTick(rng: Rng, sr: number, tock: boolean): Stereo {
  const n = Math.floor(sr * 0.12);
  const ch = new Float32Array(n);
  const k = tock ? 0.84 : 1;
  const strike = (at: number, amp: number) => {
    const modes: [number, number, number][] = [
      [340 * k, 0.018, 0.5],
      [1150 * k, 0.009, 0.4],
      [2350 * k, 0.006, 0.34],
      [3900 * k, 0.0035, 0.2],
    ];
    const o = Math.floor(at * sr);
    for (let i = 0; i + o < n; i++) {
      let v = (rng.next() * 2 - 1) * Math.exp(-i / (sr * 0.0005)) * 0.3;
      for (const [f, d, a] of modes) v += Math.sin((2 * Math.PI * f * i) / sr) * a * Math.exp(-i / (sr * d));
      ch[i + o]! += v * amp * Math.min(1, i / 6);
    }
  };
  strike(0.001, 0.55); // the pallet lifts...
  strike(tock ? 0.021 : 0.017, 1); // ...and drops
  return toPeak(reverb(mono(ch, 0), sr, { time: 0.55, damp: 2200, wet: 0.3, size: 0.5 }), 0.5);
}

/** Old floorboards: stick-slip friction ringing through the timber. */
export function woodCreak(rng: Rng, sr: number): Stereo {
  const seconds = rng.range(0.35, 1.3);
  const n = Math.floor(sr * (seconds + 0.15));
  const drive = new Float32Array(n);
  const from = rng.range(38, 75);
  const to = from * rng.pick([0.55, 0.7, 1.6, 2.1]);
  let t = 0.01;
  while (t < seconds) {
    const p = t / seconds;
    const rate = from * Math.pow(to / from, p) * rng.range(0.88, 1.12);
    const i = Math.floor(t * sr);
    const amp = Math.pow(Math.sin(Math.PI * Math.min(1, p * 1.05)), 0.8) * rng.range(0.5, 1);
    for (let k = 0; k < 30 && i + k < n; k++) drive[i + k]! += amp * (1 - k / 30) * (rng.next() * 0.6 + 0.4);
    t += 1 / rate;
  }
  const out = new Float32Array(n);
  const root = rng.range(170, 260);
  const ratios: [number, number, number][] = [[1, 9, 1], [2.13, 12, 0.7], [3.71, 14, 0.5], [5.9, 14, 0.28], [8.3, 12, 0.12]];
  for (const [ratio, q, a] of ratios) {
    const bp = new Biquad('bp', root * ratio, q, sr);
    for (let i = 0; i < n; i++) out[i]! += bp.run(drive[i]!) * a;
  }
  filter(out, 'lp', 2400, 0.6, sr);
  return toPeak(reverb(mono(out, rng.range(-0.6, 0.6)), sr, { time: 0.6, damp: 1800, wet: 0.3, size: 0.6 }), 0.5);
}

/** A sleeping cat. Laryngeal pulses near 25 Hz, in on one breath, out on the next. */
export function purrLoop(rng: Rng, sr: number): Stereo {
  const breaths = 5;
  const breath = 2.9;
  const n = Math.floor(sr * breath * breaths);
  const s = stereo(n);
  let t = 0;
  while (t < breath * breaths) {
    const phase = (t % breath) / breath;
    const inhale = phase < 0.46;
    const local = inhale ? phase / 0.46 : (phase - 0.5) / 0.5;
    const env = local <= 0 ? 0 : Math.pow(Math.sin(Math.PI * Math.min(1, local)), 0.55) * (inhale ? 0.72 : 1);
    const rate = (inhale ? 27.5 : 24.5) + rng.range(-0.8, 0.8);
    if (env > 0.02) {
      const at = Math.floor(t * sr);
      const f = inhale ? 92 : 74;
      const amp = env * rng.range(0.8, 1.05);
      let lp = 0;
      for (let i = 0; i < sr * 0.034; i++) {
        lp += ((rng.next() * 2 - 1) - lp) * (inhale ? 0.12 : 0.075);
        const d = Math.exp(-i / (sr * 0.0085));
        const v = (Math.sin((2 * Math.PI * f * i) / sr) * 0.8 + Math.sin((2 * Math.PI * f * 2.6 * i) / sr) * 0.35 + lp * 0.9) * d;
        addWrapped(s, at + i, v * amp * Math.min(1, i / 40), 0.72, 0.7);
      }
    }
    t += 1 / rate;
  }
  return toRms(s, 0.06);
}

/** The little click of a lamp switch. */
export function lampSwitch(rng: Rng, sr: number): Stereo {
  const n = Math.floor(sr * 0.09);
  const ch = whiteChannel(rng, n);
  for (let i = 0; i < n; i++) {
    const a = Math.exp(-i / (sr * 0.0011));
    const j = i - Math.floor(sr * 0.028);
    const b = j > 0 ? Math.exp(-j / (sr * 0.0016)) : 0;
    ch[i] = ch[i]! * (a * 0.5 + b * 0.7) + Math.sin((2 * Math.PI * 1450 * i) / sr) * (a * 0.4 + b * 0.5);
  }
  filter(ch, 'lp', 4200, 0.7, sr);
  return toPeak(reverb(mono(ch), sr, { time: 0.3, damp: 2500, wet: 0.25, size: 0.4 }), 0.35);
}
