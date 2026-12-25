import { lerp, noise1 } from '../../core/math';
import { gustAt } from '../../core/weather';
import type { Recipe } from '../synthesis/recipes';
import { Voice, type VoiceContext } from '../voice';

interface WindCharacter {
  /** Centre of the broad body of the wind, calm to gusting. */
  body: [number, number];
  /** Narrow, singing resonance. 0 for open air, more around buildings. */
  howl: number;
  howlAt?: [number, number];
  /** Something for the wind to move. */
  rustle?: Recipe;
  rustleGain?: number;
  bodyGain?: number;
  muffle?: number;
}

export const WIND: Record<string, WindCharacter> = {
  city: { body: [170, 420], howl: 0.55, howlAt: [380, 620], muffle: 1700 },
  leaves: { body: [260, 620], howl: 0, rustle: 'rustle.leaf', rustleGain: 1.25, bodyGain: 0.6 },
  grass: { body: [320, 700], howl: 0, rustle: 'rustle.grass', rustleGain: 1.7, bodyGain: 0.5 },
  sea: { body: [240, 760], howl: 0.05, howlAt: [520, 760], bodyGain: 1.05 },
  storm: { body: [140, 480], howl: 1, howlAt: [310, 690], bodyGain: 1.25, rustle: 'snow', rustleGain: 0.7, muffle: 2600 },
  pines: { body: [420, 900], howl: 0.1, howlAt: [600, 860], rustle: 'rustle.pine', rustleGain: 0.85, bodyGain: 0.75, muffle: 3600 },
  dream: { body: [180, 520], howl: 0.4, howlAt: [440, 660], bodyGain: 1 },
};

/** All moving air. Follows the same gust curve that bends the trees. */
export class WindVoice extends Voice {
  private level: GainNode;

  constructor(vc: VoiceContext, intensity: number, c: WindCharacter) {
    super(vc, intensity);
    this.level = this.gain(1);
    const bus = c.muffle ? this.filter('lowpass', c.muffle, 0.5, this.level) : this.level;
    const force = (t: number) => gustAt(t) * (0.45 + 0.75 * this.intensity);

    const bodyGain = this.gain(0, bus);
    const body = this.filter('bandpass', c.body[0], 0.55, bodyGain);
    this.modulate(bodyGain.gain, (t) => (c.bodyGain ?? 1) * (0.35 + 1.9 * force(t) ** 1.4));
    this.modulate(body.frequency, (t) => lerp(c.body[0], c.body[1], force(t)));
    this.loop('noise.pink', body);

    if (c.howl) {
      const [lo, hi] = c.howlAt!;
      // Two resonances wandering apart: one alone would sound like a whistle.
      for (const [k, seed] of [[1, 21], [1.51, 22]] as const) {
        const g = this.gain(0, bus);
        const f = this.filter('bandpass', lo, 14, g);
        this.modulate(g.gain, (t) => c.howl * (2.6 / k) * Math.max(0, force(t) - 0.25) ** 1.8 * (0.4 + noise1(t / 2.7, seed)), 0.4);
        this.modulate(f.frequency, (t) => k * lerp(lo, hi, 0.65 * force(t) + 0.35 * noise1(t / 3.3, seed + 5)), 0.4);
        this.loop('noise.brown', f);
      }
    }
    if (c.rustle) {
      const g = this.gain(0, bus);
      const f = this.filter('lowpass', 3000, 0.4, g);
      this.modulate(g.gain, (t) => c.rustleGain! * (0.16 + 1.5 * force(t) ** 1.7));
      this.modulate(f.frequency, (t) => 1800 + 6500 * force(t));
      this.loop(c.rustle, f);
    }
    this.applyIntensity(intensity, 0);
  }

  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.level.gain, 0.6 + 0.6 * v, glide);
  }
}
