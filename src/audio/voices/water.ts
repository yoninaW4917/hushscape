import { noise1 } from '../../core/math';
import { waveAt, waveIndexAt, worldNow, type Wave } from '../../core/weather';
import { Voice, type VoiceContext } from '../voice';

export class StreamVoice extends Voice {
  private near: GainNode;
  private tone: BiquadFilterNode;
  constructor(vc: VoiceContext, intensity: number) {
    super(vc, intensity);
    this.tone = this.filter('lowpass', 5000, 0.4, this.output);
    const drift = this.gain(1, this.tone);
    this.modulate(drift.gain, (t) => 0.82 + 0.36 * noise1(t / 6, 31), 1);
    this.near = this.gain(0, this.tone);
    // The same stream at two speeds reads as deep water and shallow water.
    this.loop('stream', drift);
    this.loop('stream', this.near, 0.72, 1);
    this.applyIntensity(intensity, 0);
  }
  protected override applyIntensity(v: number, glide: number) {
    this.glide(this.near.gain, 1.2 * v, glide);
    this.glide(this.tone.frequency, 2600 + 5000 * v, glide);
  }
}

/**
 * Open-water waves. Each is composed on the spot from its own swell, break
 * and retreat, timed by the shared wave clock that also draws the surf.
 */
export class WavesVoice extends Voice {
  private lastWave: number;
  constructor(vc: VoiceContext, intensity: number, part: 'sea' | 'shore') {
    super(vc, intensity);
    this.lastWave = waveIndexAt(worldNow()) - 1;
    const sea = part === 'sea';
    for (const recipe of ['noise.pink', 'noise.brown', 'foam'] as const) this.bank(recipe, 1);
    // The sea between waves is never silent.
    const bed = this.gain(sea ? 0.5 : 0.3);
    const lp = this.filter('lowpass', sea ? 420 : 2600, 0.4, bed);
    this.modulate(bed.gain, (t) => (sea ? 0.42 : 0.38) * (0.7 + 0.6 * noise1(t / 7, 41)) * (0.5 + this.intensity), 1);
    this.loop(sea ? 'noise.brown' : 'foam', lp);
    this.every(0.05, (t) => {
      const world = t + worldNow() - this.ctx.currentTime;
      const wave = waveAt(this.lastWave + 1);
      if (wave.start <= world + 1) {
        this.lastWave++;
        const at = t + wave.start - world;
        if (sea) this.breaker(wave, at);
        else this.wash(wave, at + 2.9);
      }
      return 0.5;
    });
  }

  /** A burst of a noise bank shaped by automation, then thrown away. */
  private burst(
    recipe: 'noise.pink' | 'noise.brown' | 'foam', at: number, dur: number, pan: number,
    shape: (g: AudioParam, f: AudioParam, t0: number) => void, type: BiquadFilterType, q: number,
  ) {
    const now = this.ctx.currentTime;
    const t0 = Math.max(at, now + 0.01);
    if (at + dur < now) return;
    const buffer = this.bankBuffer(recipe);
    if (!buffer) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const g = this.ctx.createGain();
    g.gain.value = 0;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    const p = this.ctx.createStereoPanner();
    p.pan.value = pan;
    src.connect(f).connect(g).connect(p).connect(this.output);
    shape(g.gain, f.frequency, t0);
    this.track(src, () => {
      f.disconnect();
      g.disconnect();
      p.disconnect();
    });
    src.start(t0, Math.random() * buffer.duration);
    src.stop(t0 + dur);
  }

  private breaker(w: Wave, at: number) {
    const s = w.strength * (0.55 + 0.75 * this.intensity);
    const pan = this.rng.range(-0.35, 0.35);
    const rise = this.rng.range(2.3, 3.1);
    const fall = this.rng.range(3.6, 5.4);
    // Swell: weight gathering out in the dark water.
    this.burst('noise.brown', at, rise + fall, pan * 0.5, (g, f, t) => {
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(1.5 * s, t + rise);
      g.setTargetAtTime(0, t + rise, fall / 4);
      f.setValueAtTime(110, t);
      f.linearRampToValueAtTime(300 + 260 * s, t + rise);
      f.linearRampToValueAtTime(130, t + rise + fall);
    }, 'lowpass', 0.4);
    // Break: the crest folds and the whole spectrum opens at once.
    this.burst('noise.pink', at + rise * 0.55, rise + fall, pan, (g, f, t) => {
      const peak = t + rise * 0.5;
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(0.95 * s, peak);
      g.setTargetAtTime(0, peak + 0.15, fall / 4.5);
      f.setValueAtTime(380, t);
      f.exponentialRampToValueAtTime(1500 + 2600 * s, peak + 0.2);
      f.exponentialRampToValueAtTime(480, peak + fall);
    }, 'lowpass', 0.3);
  }

  private wash(w: Wave, at: number) {
    const s = w.strength * (0.55 + 0.75 * this.intensity);
    const pan = this.rng.range(-0.5, 0.5);
    const up = this.rng.range(1.5, 2.1);
    const back = this.rng.range(3.2, 4.6);
    // Water sheeting up the sand...
    this.burst('noise.pink', at, up + back, pan, (g, f, t) => {
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(1.4 * s, t + up * 0.7);
      g.setTargetAtTime(0, t + up, back / 5);
      f.setValueAtTime(700, t);
      f.linearRampToValueAtTime(1900, t + up);
      f.linearRampToValueAtTime(900, t + up + back);
    }, 'bandpass', 0.5);
    // ...and the foam it leaves behind, fizzing as it sinks.
    this.burst('foam', at + up * 0.45, up + back, -pan, (g, f, t) => {
      g.setValueAtTime(0.0001, t);
      g.exponentialRampToValueAtTime(2.7 * s, t + up * 0.7);
      g.setTargetAtTime(0, t + up * 0.9, back / 3.4);
      f.setValueAtTime(5200, t);
      f.linearRampToValueAtTime(2600, t + up + back);
    }, 'lowpass', 0.4);
  }
}
