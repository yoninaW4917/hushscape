import type { Rng } from '../../core/random';
import { Biquad, mono, panGains, reverb, stereo, toPeak, type Stereo } from './dsp';

/** A star, if you could hear one: glassy partials that bloom and melt away. */
export function starTone(rng: Rng, sr: number, index: number): Stereo {
  const scale = [1, 9 / 8, 5 / 4, 3 / 2, 5 / 3];
  const hz = 440 * scale[index % 5]! * (index % 3 === 2 ? 2 : index % 3 === 1 ? 1.5 : 1);
  const s = stereo(Math.floor(sr * 4));
  const partials: [number, number, number][] = [[1, 1, 2.6], [2.003, 0.34, 1.7], [3.01, 0.13, 1.0], [4.17, 0.07, 0.6]];
  for (const [ratio, amp, decay] of partials) {
    for (const detune of [-0.0016, 0.0014]) {
      const [l, r] = panGains(detune > 0 ? 0.45 : -0.45);
      const attack = rng.range(0.12, 0.35) / Math.sqrt(ratio);
      const f = hz * ratio * (1 + detune);
      const ph = rng.next() * 6.28;
      for (let i = 0; i < s[0].length; i++) {
        const t = i / sr;
        const a = t < attack ? Math.sin((t / attack) * (Math.PI / 2)) ** 2 : 1;
        const v = Math.sin(2 * Math.PI * f * t + ph) * a * Math.exp(-t / decay) * Math.min(1, (4 - t) / 0.4) * amp;
        s[0][i]! += v * l;
        s[1][i]! += v * r;
      }
    }
  }
  return toPeak(reverb(s, sr, { time: 4.5, damp: 2600, wet: 0.75, dry: 0.5, size: 2, predelay: 0.02 }), 0.4);
}

/** A drifting breath of tuned air. */
export function airGrain(rng: Rng, sr: number): Stereo {
  const seconds = rng.range(3, 6);
  const n = Math.floor(sr * seconds);
  const ch = new Float32Array(n);
  const root = 220 * rng.pick([1, 9 / 8, 3 / 2, 5 / 3, 2]);
  for (const [ratio, a] of [[1, 1], [2, 0.6], [3, 0.3], [5, 0.12]] as const) {
    const bp = new Biquad('bp', root * ratio, 55, sr);
    for (let i = 0; i < n; i++) ch[i]! += bp.run(rng.next() * 2 - 1) * a;
  }
  for (let i = 0; i < n; i++) ch[i]! *= Math.sin((Math.PI * i) / n) ** 2;
  return toPeak(reverb(mono(ch, rng.range(-0.8, 0.8)), sr, { time: 3.5, damp: 2200, wet: 0.7, dry: 0.4, size: 2 }), 0.35);
}
