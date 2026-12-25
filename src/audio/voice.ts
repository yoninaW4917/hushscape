import { Rng } from '../core/random';
import { worldNow } from '../core/weather';
import type { SoundId } from '../state/catalog';
import type { AudioEvent, AudioEventType } from './events';
import type { SoundLibrary } from './library';
import type { Recipe } from './synthesis/recipes';

export interface VoiceContext {
  ctx: BaseAudioContext;
  library: SoundLibrary;
  id: SoundId;
  emit: (e: AudioEvent) => void;
}

interface Stream {
  next: number;
  /** Fires at `t` (context time) and returns the gap until the next one. */
  fire: (t: number) => number;
}

interface Modulation {
  param: AudioParam;
  at: number;
  step: number;
  value: (world: number) => number;
}

/**
 * One sounding thing in the world.
 *
 * A voice is built from three ingredients, all cheap to run for hours:
 *   loops        long rendered textures played by native buffer sources;
 *   modulations  parameters that follow a function of world time, scheduled
 *                a little ahead as native automation ramps;
 *   streams      sparse one-shot events with irregular gaps between them.
 *
 * Nothing here runs per sample or per frame in JavaScript.
 */
export abstract class Voice {
  readonly output: GainNode;
  protected readonly ctx: BaseAudioContext;
  protected readonly rng: Rng;
  protected intensity: number;
  protected night = false;
  private streams: Stream[] = [];
  private modulations: Modulation[] = [];
  private sources = new Set<AudioScheduledSourceNode>();
  private held: [Recipe, number][] = [];
  private banks = new Map<Recipe, AudioBuffer[]>();
  private loading: Promise<unknown>[] = [];
  private dead = false;

  constructor(protected readonly vc: VoiceContext, intensity: number) {
    this.ctx = vc.ctx;
    this.rng = new Rng((Math.random() * 2 ** 32) >>> 0);
    this.intensity = intensity;
    this.output = this.ctx.createGain();
  }

  /** Resolves once the loops are rendered and running. */
  get ready(): Promise<unknown> {
    return Promise.all(this.loading);
  }

  setIntensity(v: number) {
    this.intensity = v;
    this.applyIntensity(v, 0.35);
  }

  setNight(night: boolean) {
    this.night = night;
  }

  /** Subclasses map 0..1 onto their gains and filters here. */
  protected applyIntensity(_v: number, _glide: number) {}

  /** Runs every stream and modulation up to `until` (context time). */
  schedule(until: number) {
    if (this.dead) return;
    const now = this.ctx.currentTime;
    const offset = worldNow() - now;
    for (const m of this.modulations) {
      if (m.at < now) {
        // First run, or we were suspended: pick the curve up where it is now.
        m.param.cancelScheduledValues(now);
        m.param.setValueAtTime(m.param.value, now);
        m.at = now;
      }
      while (m.at < until) {
        m.at += m.step;
        m.param.linearRampToValueAtTime(m.value(m.at + offset), m.at);
      }
    }
    for (const s of this.streams) {
      if (s.next < now) s.next = now + 0.02;
      while (s.next < until) s.next += Math.max(0.01, s.fire(s.next));
    }
  }

  dispose() {
    this.dead = true;
    for (const s of this.sources) {
      try {
        s.stop();
      } catch {
        /* already finished */
      }
      s.disconnect();
    }
    this.sources.clear();
    this.streams = [];
    this.modulations = [];
    for (const [recipe, seed] of this.held) this.vc.library.release(recipe, seed);
    this.held = [];
    this.banks.clear();
    this.output.disconnect();
  }

  // --- building blocks -----------------------------------------------------

  protected gain(value: number, to: AudioNode = this.output): GainNode {
    const g = this.ctx.createGain();
    g.gain.value = value;
    g.connect(to);
    return g;
  }

  protected filter(type: BiquadFilterType, freq: number, q: number, to: AudioNode, gain = 0): BiquadFilterNode {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    f.gain.value = gain;
    f.connect(to);
    return f;
  }

  /** Starts a rendered texture from a random point, so no two visits match. */
  protected loop(recipe: Recipe, to: AudioNode, rate = 1, seed = 0) {
    this.held.push([recipe, seed]);
    const task = this.vc.library.acquire(recipe, seed).then((buffer) => {
      if (this.dead) return;
      const src = this.ctx.createBufferSource();
      src.buffer = buffer;
      src.loop = true;
      src.playbackRate.value = rate;
      src.connect(to);
      src.start(0, Math.random() * buffer.duration);
      this.sources.add(src);
    });
    this.loading.push(task);
  }

  /** Asks for `count` variations of a one-shot. They are usable as they land. */
  protected bank(recipe: Recipe, count: number) {
    const list: AudioBuffer[] = [];
    this.banks.set(recipe, list);
    for (let seed = 0; seed < count; seed++) {
      this.held.push([recipe, seed]);
      void this.vc.library.acquire(recipe, seed).then((b) => {
        if (!this.dead) list.push(b);
      });
    }
  }

  /** Any loaded variation from a bank, for voices that shape it themselves. */
  protected bankBuffer(recipe: Recipe): AudioBuffer | undefined {
    return this.banks.get(recipe)?.[0];
  }

  protected shot(recipe: Recipe, at: number, o: { gain?: number; rate?: number; pan?: number; to?: AudioNode; index?: number } = {}): boolean {
    const list = this.banks.get(recipe);
    if (!list?.length) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = list[(o.index ?? this.rng.int(0, list.length - 1)) % list.length]!;
    src.playbackRate.value = o.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.value = o.gain ?? 1;
    let tail: AudioNode = g;
    if (o.pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = o.pan;
      g.connect(p);
      tail = p;
    }
    src.connect(g);
    tail.connect(o.to ?? this.output);
    this.track(src, () => {
      g.disconnect();
      tail.disconnect();
    });
    src.start(at);
    return true;
  }

  /** Registers a source for cleanup both when it ends and on dispose. */
  protected track(src: AudioScheduledSourceNode, cleanup: () => void) {
    this.sources.add(src);
    src.onended = () => {
      src.disconnect();
      cleanup();
      this.sources.delete(src);
    };
  }

  protected modulate(param: AudioParam, value: (world: number) => number, step = 0.5) {
    param.value = value(worldNow());
    this.modulations.push({ param, at: -1, step, value });
  }

  protected every(first: number, fire: (t: number) => number) {
    this.streams.push({ next: this.ctx.currentTime + first, fire });
  }

  protected emit(type: AudioEventType, at: number, strength = 1, index = 0) {
    this.vc.emit({ type, sound: this.vc.id, at: at + worldNow() - this.ctx.currentTime, strength, index });
  }

  protected glide(param: AudioParam, value: number, seconds: number) {
    param.setTargetAtTime(value, this.ctx.currentTime, Math.max(0.01, seconds));
  }

  /** Average gap `mean`, never shorter than `min`: how rare things happen. */
  protected gap(mean: number, min: number): number {
    return min - Math.log(1 - this.rng.next() * 0.985) * Math.max(0, mean - min);
  }
}
