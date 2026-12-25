import { clamp, noise1 } from '../../core/math';
import type { BirdKind } from '../synthesis/creatures';
import { Voice, type VoiceContext } from '../voice';

/** Far-off storms. Rare by nature: at least a few seconds always pass. */
export class ThunderVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('thunder', 4);
    this.every(2.2, (t) => {
      const strength = clamp(this.rng.range(0.35, 0.75) + this.intensity * 0.35);
      // Light first, then sound: closer strikes answer sooner.
      const delay = 0.25 + (1 - strength) * 1.5;
      if (!this.shot('thunder', t + delay, { gain: 0.3 + 0.75 * strength ** 1.5, rate: this.rng.range(0.82, 1.1), pan: this.rng.range(-0.4, 0.4) })) return 0.7;
      this.emit('thunder', t, strength, this.rng.int(0, 999));
      return this.gap(34 - 24 * this.intensity, 7);
    });
  }
}

/** Birds that answer one another, fall quiet, and hand over to owls at night. */
export class BirdsVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    const day: [BirdKind, number][] = [['thrush', 6], ['warbler', 4], ['feebee', 3], ['chip', 4], ['dove', 2]];
    for (const [kind, count] of day) this.bank(`bird.${kind}`, count);
    this.bank('bird.owl', 3);
    let caller: BirdKind = 'thrush';
    this.every(0.4, (t) => {
      if (this.night) {
        if (!this.shot('bird.owl', t, { gain: 0.55, rate: this.rng.range(0.94, 1.05) })) return 0.6;
        this.emit('chirp', t, 0.5, 2);
        return this.gap(17 - 9 * this.intensity, 6);
      }
      // Often the same bird repeats itself; sometimes another takes over.
      if (this.rng.chance(0.55)) caller = this.rng.pick(['thrush', 'thrush', 'warbler', 'feebee', 'chip', 'chip', 'dove'] as const);
      const played = this.shot(`bird.${caller}`, t, { gain: this.rng.range(0.3, 0.72), rate: this.rng.range(0.94, 1.06), pan: this.rng.range(-0.5, 0.5) });
      if (!played) return 0.5;
      this.emit('chirp', t, 1, this.rng.int(0, 1));
      const chorus = noise1(t / 14, 51); // busy spells and lulls
      return this.gap((9 - 7 * this.intensity) * (0.5 + chorus), 0.7);
    });
  }
}

export class GullsVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('gull', 6);
    this.every(0.4, (t) => {
      if (!this.shot('gull', t, { gain: this.rng.range(0.22, 0.6), rate: this.rng.range(0.9, 1.12), pan: this.rng.range(-0.6, 0.6) })) return 0.5;
      this.emit('gull', t, 1, this.rng.int(0, 5));
      return this.rng.chance(0.3) ? this.rng.range(0.8, 2) : this.gap(17 - 12 * this.intensity, 3);
    });
  }
}

export class InsectsVoice extends Voice {
  private near: GainNode;
  private field: GainNode;
  constructor(vc: VoiceContext, intensity: number, distance = 0) {
    super(vc, intensity);
    const tone = this.filter('lowpass', distance ? 4200 : 9000, 0.4, this.gain(distance ? 0.4 : 0.8));
    this.near = this.gain(0, tone);
    const swell = this.gain(1, tone);
    this.modulate(swell.gain, (t) => 0.6 + 0.8 * noise1(t / 11, 61), 1);
    this.field = this.gain(0, swell);
    this.loop('crickets.near', this.near);
    this.loop('crickets.field', this.field);
    this.applyIntensity(intensity, 0);
  }
  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.near.gain, 0.45 + 0.35 * v, glide);
    this.glide(this.field.gain, 0.15 + 0.95 * v, glide);
  }
}

export class FireVoice extends Voice {
  private level: GainNode;
  constructor(vc: VoiceContext, intensity: number, private size: 'hearth' | 'candle') {
    super(vc, intensity);
    this.level = this.gain(1);
    const big = size === 'hearth';
    this.loop(`fire.${size}`, this.gain(big ? 1.35 : 1.25, this.level));
    this.bank('fire.pop', 9);
    this.every(0.8, (t) => {
      const strength = this.rng.next();
      const gain = (big ? 0.12 + 0.4 * strength ** 2 : 0.05 + 0.12 * strength ** 2) * (0.6 + 0.6 * this.intensity);
      if (!this.shot('fire.pop', t, { gain, rate: this.rng.range(0.75, 1.35), to: this.level })) return 0.4;
      if (strength > 0.35) this.emit('pop', t, strength, this.rng.int(0, 999));
      return this.gap((big ? 2.4 : 4.6) - 1.4 * this.intensity, 0.12);
    });
    this.applyIntensity(intensity, 0);
  }
  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.level.gain, (this.size === 'hearth' ? 0.5 : 0.65) + 0.75 * v, glide);
  }
}

/** Ticks land on the real second, in step with the hand on the wall. */
export class ClockVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('clock.tick', 3);
    this.bank('clock.tock', 3);
    const tone = this.filter('lowpass', 6000, 0.4, this.output);
    this.every(0.05, (t) => {
      const wall = Date.now() / 1000 + (t - this.ctx.currentTime);
      const next = Math.ceil(wall - 0.0005);
      const at = t + (next - wall);
      this.shot(next % 2 ? 'clock.tock' : 'clock.tick', at, { gain: 0.32 * (0.5 + this.intensity * 0.8) * this.rng.range(0.92, 1.05), to: tone });
      return at - t + 0.5;
    });
  }
}

export class PurrVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.loop('purr', this.filter('lowpass', 900, 0.5, this.gain(1.5)));
  }
}

export class SnowVoice extends Voice {
  private flakes: GainNode;
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    // Snow is mostly the sound of everything else being absorbed.
    const hush = this.gain(0.55);
    this.modulate(hush.gain, (t) => 0.4 + 0.3 * noise1(t / 8, 71), 1);
    this.loop('noise.pink', this.filter('lowpass', 520, 0.3, hush));
    this.flakes = this.gain(0);
    this.loop('snow', this.filter('lowpass', 5200, 0.4, this.flakes));
    this.applyIntensity(intensity, 0);
  }
  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.flakes.gain, 0.15 + 0.6 * v, glide);
  }
}

export class FloorVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('creak', 9);
    this.every(0.25, (t) => {
      const strength = this.rng.range(0.3, 1);
      if (!this.shot('creak', t, { gain: 0.14 + 0.3 * strength, rate: this.rng.range(0.78, 1.18) })) return 0.4;
      this.emit('creak', t, strength, this.rng.int(0, 5));
      return this.rng.chance(0.25) ? this.rng.range(1.2, 2.4) : this.gap(15 - 10 * this.intensity, 3);
    });
  }
}

export class StarsVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('star', 11);
    this.every(0.3, (t) => {
      const index = this.rng.int(0, 10);
      const gain = this.rng.range(0.16, 0.42);
      if (!this.shot('star', t, { gain, pan: this.rng.range(-0.7, 0.7), rate: this.rng.pick([0.5, 1, 1]), index })) return 0.5;
      this.emit('star', t, gain * 2.2, index);
      return this.gap(6.5 - 4.6 * this.intensity, 0.6);
    });
  }
}

/** Tuned breaths of air, overlapping so slowly they never form a melody. */
export class MotesVoice extends Voice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.bank('air', 9);
    this.every(0.2, (t) => {
      if (!this.shot('air', t, { gain: this.rng.range(0.25, 0.6), rate: this.rng.pick([0.5, 0.75, 1, 1]), pan: this.rng.range(-0.7, 0.7) })) return 0.5;
      return this.gap(4.6 - 2.8 * this.intensity, 0.9);
    });
  }
}

/** The sound of night itself: a low hush, distant crickets, a far-away owl. */
export class MoonVoice extends InsectsVoice {
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity, 1);
    const g = this.gain(0.8);
    this.modulate(g.gain, (t) => 0.55 + 0.5 * noise1(t / 13, 81), 1);
    this.loop('noise.brown', this.filter('lowpass', 210, 0.6, g));
    this.bank('bird.owl', 3);
    this.every(5, (t) => {
      if (!this.shot('bird.owl', t, { gain: 0.16, rate: this.rng.range(0.88, 1), pan: this.rng.range(-0.7, 0.7) })) return 1;
      return this.gap(38 - 14 * this.intensity, 15);
    });
  }
}
