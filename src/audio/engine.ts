import type { SoundId } from '../state/catalog';
import type { AudioEvent } from './events';
import { SoundLibrary } from './library';
import type { Voice } from './voice';
import { VOICES } from './voices';

export interface LayerLevels {
  volume: number;
  intensity: number;
  muted: boolean;
}

interface Channel {
  voice: Voice;
  /** Presence: ramps in when a sound starts, out when it stops. */
  fade: GainNode;
  /** The user's fader, and mute. */
  fader: GainNode;
  levels: LayerLevels;
  closing?: ReturnType<typeof setTimeout>;
}

/** With nothing to play, let go of the speakers so the computer can sleep. */
const REST_AFTER_MS = 8000;
const FADE_IN = 1.6;
const FADE_OUT = 1.9;

/** Loudness is roughly logarithmic, so faders follow a curve, not a line. */
const taper = (v: number) => Math.pow(v, 1.8);

/** Ramps from wherever the parameter is right now. Never jumps, never clicks. */
function rampTo(param: AudioParam, value: number, seconds: number, ctx: BaseAudioContext) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(value, now + seconds);
}

/**
 * voice -> fade -> fader -> master -> hush -> limiter -> speakers
 *
 * The engine knows nothing about React or the store. It is told which layers
 * should exist and looks after fades, scheduling and cleanup itself.
 */
export class AudioEngine {
  private ctx?: AudioContext;
  private library?: SoundLibrary;
  private master?: GainNode;
  /** Used by pause and by the sleep timer, separately from the volume. */
  private hush?: GainNode;
  private meter?: AnalyserNode;
  private ticker?: Worker;
  private channels = new Map<SoundId, Channel>();
  private masterLevel = 0.8;
  private paused = false;
  private night = false;
  private quietSince = 0;
  private suspendTimer?: ReturnType<typeof setTimeout>;
  private listeners = new Set<(e: AudioEvent) => void>();
  /** Runs on the worker heartbeat, which keeps time even when hidden. */
  onTick: () => void = () => {};

  /** Must be called from a user gesture. Safe to call repeatedly. */
  async wake(): Promise<boolean> {
    if (!this.ctx) this.build();
    if (!this.paused && this.ctx!.state !== 'running') await this.ctx!.resume();
    return this.ctx!.state === 'running';
  }

  get awake() {
    return this.ctx?.state === 'running';
  }

  private build() {
    // 'playback' asks for large buffers: nothing here needs low latency, and
    // it lets the CPU sleep for longer between callbacks.
    const ctx = new AudioContext({ latencyHint: 'playback' });
    this.ctx = ctx;
    this.library = new SoundLibrary(ctx);
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -9;
    limiter.knee.value = 9;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.3;
    this.meter = ctx.createAnalyser();
    this.meter.fftSize = 2048;
    this.hush = ctx.createGain();
    this.master = ctx.createGain();
    this.master.gain.value = taper(this.masterLevel);
    this.master.connect(this.hush).connect(limiter).connect(ctx.destination);
    limiter.connect(this.meter);
    this.ticker = new Worker(new URL('./ticker.worker.ts', import.meta.url), { type: 'module' });
    this.ticker.onmessage = this.tick;
    document.addEventListener('visibilitychange', this.tick);
  }

  private tick = () => {
    this.onTick();
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.channels.size > 0) this.quietSince = 0;
    else if (!this.quietSince) this.quietSince = performance.now();
    else if (performance.now() - this.quietSince > REST_AFTER_MS) {
      this.quietSince = 0;
      this.library!.sweep();
      void ctx.suspend();
      return;
    }
    // Hidden windows may only get to run once in a while: plan further ahead.
    const horizon = ctx.currentTime + (document.hidden ? 6 : 1.3);
    for (const c of this.channels.values()) c.voice.schedule(horizon);
    this.library!.sweep();
  };

  /** Declares the layers that should be sounding. Everything else fades out. */
  reconcile(target: ReadonlyMap<SoundId, LayerLevels>) {
    if (!this.ctx) return;
    if (target.size > 0 && !this.paused && this.ctx.state === 'suspended') {
      this.quietSince = 0;
      void this.ctx.resume();
    }
    for (const [id, levels] of target) this.play(id, levels);
    for (const id of this.channels.keys()) if (!target.has(id)) this.stop(id);
  }

  private play(id: SoundId, levels: LayerLevels) {
    const ctx = this.ctx!;
    let ch = this.channels.get(id);
    if (!ch) {
      const fader = ctx.createGain();
      fader.gain.value = levels.muted ? 0 : taper(levels.volume);
      fader.connect(this.master!);
      const fade = ctx.createGain();
      fade.gain.value = 0;
      fade.connect(fader);
      const voice = VOICES[id]({ ctx, library: this.library!, id, emit: this.emit }, levels.intensity);
      voice.setNight(this.night);
      voice.output.connect(fade);
      const fresh: Channel = { voice, fade, fader, levels: { ...levels } };
      ch = fresh;
      this.channels.set(id, ch);
      voice.schedule(ctx.currentTime + 1.3);
      // Wait for the textures so the fade is heard from its very beginning.
      void voice.ready.then(() => {
        if (this.channels.get(id) === fresh && !fresh.closing) rampTo(fade.gain, 1, FADE_IN, ctx);
      });
      return;
    }
    if (ch.closing) {
      clearTimeout(ch.closing);
      ch.closing = undefined;
      rampTo(ch.fade.gain, 1, FADE_IN * 0.6, ctx);
    }
    if (ch.levels.volume !== levels.volume || ch.levels.muted !== levels.muted) {
      const quick = ch.levels.muted === levels.muted;
      rampTo(ch.fader.gain, levels.muted ? 0 : taper(levels.volume), quick ? 0.08 : 0.5, ctx);
    }
    if (ch.levels.intensity !== levels.intensity) ch.voice.setIntensity(levels.intensity);
    ch.levels = { ...levels };
  }

  private stop(id: SoundId) {
    const ch = this.channels.get(id);
    if (!ch || ch.closing) return;
    rampTo(ch.fade.gain, 0, FADE_OUT, this.ctx!);
    ch.closing = setTimeout(() => {
      ch.voice.dispose();
      ch.fade.disconnect();
      ch.fader.disconnect();
      this.channels.delete(id);
    }, FADE_OUT * 1000 + 120);
  }

  setMaster(v: number) {
    this.masterLevel = v;
    if (this.ctx) rampTo(this.master!.gain, taper(v), 0.1, this.ctx);
  }

  setNight(night: boolean) {
    this.night = night;
    for (const c of this.channels.values()) c.voice.setNight(night);
  }

  /** Fades to silence, then suspends the context so nothing runs at all. */
  setPaused(paused: boolean, seconds = 0.9) {
    if (this.paused === paused) return;
    this.paused = paused;
    const ctx = this.ctx;
    if (!ctx) return;
    clearTimeout(this.suspendTimer);
    if (paused) {
      rampTo(this.hush!.gain, 0, seconds, ctx);
      this.suspendTimer = setTimeout(() => void ctx.suspend(), seconds * 1000 + 100);
    } else {
      void ctx.resume().then(() => {
        rampTo(this.hush!.gain, 1, 1.2, ctx);
        this.tick();
      });
    }
  }

  /** The long goodbye at the end of a sleep timer. */
  drift(to: number, seconds: number) {
    if (this.ctx && !this.paused) rampTo(this.hush!.gain, to, seconds, this.ctx);
  }

  /** A single unlooped sound for physical things, like a lamp switch. */
  async click(strength = 0.5) {
    if (!this.ctx || this.paused) return;
    this.quietSince = 0;
    if (this.ctx.state !== 'running') await this.ctx.resume();
    const buffer = await this.library!.acquire('lamp.switch');
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    src.buffer = buffer;
    g.gain.value = strength;
    src.connect(g).connect(this.master!);
    src.onended = () => {
      g.disconnect();
      this.library!.release('lamp.switch');
    };
    src.start();
  }

  onEvent(fn: (e: AudioEvent) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit = (e: AudioEvent) => {
    for (const fn of this.listeners) fn(e);
  };

  /** Level and health readings, for tests and for the curious. */
  inspect() {
    let rms = 0;
    let peak = 0;
    if (this.meter) {
      const buf = new Float32Array(this.meter.fftSize);
      this.meter.getFloatTimeDomainData(buf);
      for (const v of buf) {
        rms += v * v;
        peak = Math.max(peak, Math.abs(v));
      }
      rms = Math.sqrt(rms / buf.length);
    }
    return {
      state: this.ctx?.state ?? 'none',
      time: this.ctx?.currentTime ?? 0,
      channels: [...this.channels.keys()],
      rms,
      peak,
      ...this.library?.stats,
    };
  }
}

export const audio = new AudioEngine();
