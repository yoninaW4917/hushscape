import type { AudioEvent, AudioEventType } from '../audio/events';
import type { RGB } from '../core/color';
import { approach, clamp, lerp, smoothstep } from '../core/math';
import { gustAt, worldNow } from '../core/weather';
import type { EnvId, LightId, Mood, SoundId } from '../state/catalog';
import { belongsTo, type Layers, type Lights, type Quality, type Settings } from '../state/model';
import { Stage, type Camera } from './stage';
import { STAGE_H, STAGE_W, type Area, type Frame, type Palette, type SceneDef, type WorldObject } from './types';

/** The slice of application state the picture depends on. */
export interface WorldState {
  env: EnvId;
  mood: Mood;
  layers: Layers;
  lights: Lights;
  settings: Settings;
  /** Dim the picture after the sleep timer. */
  asleep: boolean;
  /** The welcome screen is in front: there is nobody to draw for. */
  covered: boolean;
}

interface Tracked {
  el: HTMLElement;
  x: number;
  y: number;
  depth: number;
}

const QUALITY: Record<Quality, { width: number; detail: number }> = {
  light: { width: 1120, detail: 0.85 },
  auto: { width: 1680, detail: 1.15 },
  full: { width: 2560, detail: 1.6 },
};

const inside = (a: Area, x: number, y: number): boolean => {
  if ('ellipse' in a) {
    const [cx, cy, rx, ry] = a.ellipse;
    return ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;
  }
  if ('rect' in a) return x >= a.rect[0] && y >= a.rect[1] && x <= a.rect[0] + a.rect[2] && y <= a.rect[1] + a.rect[3];
  let hit = false;
  for (let i = 0, j = a.poly.length - 1; i < a.poly.length; j = i++) {
    const [xi, yi] = a.poly[i]!;
    const [xj, yj] = a.poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
  }
  return hit;
};

/** Lightning: a hard first strike, a stutter, and a slow afterglow. */
export function lightning(ago: number, strength: number, variation: number): number {
  if (ago < 0 || ago > 1.6) return 0;
  const second = 0.13 + (variation % 7) * 0.02;
  const strike = Math.exp(-ago * 16);
  const again = ago > second ? 0.75 * Math.exp(-(ago - second) * 7) : 0;
  return clamp((strike + again + 0.22 * Math.exp(-ago * 3)) * (0.35 + 0.65 * strength));
}

/**
 * A living picture. Owns the canvas, the frame loop, the camera and the
 * pointer; reads application state; tells the interface what is under the
 * cursor. No React in here, and nothing here re-renders React per frame.
 */
export class World {
  private stage: Stage;
  private scene?: SceneDef;
  private raf = 0;
  private lastFrame = 0;
  private started = performance.now();
  private lastInput = performance.now();
  private pointer = { x: 0.5, y: 0.5, inside: false };
  private cam: Camera = { x: 0, y: 0, zoom: 1.05 };
  private pan = 0.5;
  private fit = { scale: 1, x: 0, y: 0, w: 1, h: 1 };
  private css = { w: 1, h: 1 };
  private veil = 0;
  private veilTarget = 0;
  private dim = 1;
  private palette: Palette = {};
  private shown: Palette = {};
  private presence = new Map<SoundId, number>();
  private strength = new Map<SoundId, number>();
  private lamps = new Map<LightId, number>();
  private hovers = new Map<string, number>();
  private events = new Map<AudioEventType, AudioEvent>();
  private queue: AudioEvent[] = [];
  private tracked = new Set<Tracked>();
  private resScale = 1;
  private slow = 0;
  private job = 0;
  private hovered: string | null = null;
  private focused: string | null = null;
  private disposed = false;
  private frame: Frame;
  private frames = 0;
  private calm = window.matchMedia('(prefers-reduced-motion: reduce)');

  onHover: (object: WorldObject | null) => void = () => {};
  onReady: (env: EnvId) => void = () => {};

  constructor(
    private canvas: HTMLCanvasElement,
    private loadScene: (id: EnvId) => Promise<SceneDef>,
    private state: WorldState,
  ) {
    this.stage = new Stage(canvas);
    for (const id of Object.keys(state.lights) as LightId[]) this.lamps.set(id, state.lights[id] ? 1 : 0);
    this.frame = this.makeFrame();
    canvas.addEventListener('webglcontextlost', this.onLost);
    canvas.addEventListener('webglcontextrestored', this.onRestored);
    window.addEventListener('pointermove', this.onPointer, { passive: true });
    document.addEventListener('pointerleave', this.onLeave);
    this.resizer = new ResizeObserver(() => this.layout());
    this.resizer.observe(canvas);
    this.layout();
    void this.open(state.env);
    this.raf = requestAnimationFrame(this.loop);
  }
  private resizer: ResizeObserver;

  // --- state ---------------------------------------------------------------

  setState(next: WorldState) {
    const prev = this.state;
    this.state = next;
    if (next.settings.quality !== prev.settings.quality) {
      this.resScale = 1;
      this.layout();
      void this.open(next.env);
    } else if (next.env !== prev.env) void this.open(next.env);
    if (next.mood !== prev.mood || next.env !== prev.env) this.wakeUp();
  }

  /** Keyboard focus lights an object exactly as the pointer would. */
  setFocus(id: string | null) {
    this.focused = id;
    this.wakeUp();
  }

  pushEvent = (e: AudioEvent) => {
    if (this.queue.length < 64) this.queue.push(e);
  };

  private wakeUp() {
    this.lastInput = performance.now();
  }

  private async open(env: EnvId) {
    const job = ++this.job;
    this.veilTarget = 0;
    this.setHover(null);
    const minimum = new Promise((r) => setTimeout(r, this.veil > 0.05 ? 850 : 0));
    const scene = await this.loadScene(env);
    const detail = QUALITY[this.state.settings.quality].detail;
    // Let the old picture finish fading before the painting starts competing for time.
    await minimum;
    const ready = await this.stage.prepare(scene, detail, () => job !== this.job || this.disposed);
    if (!ready || job !== this.job) return;
    this.stage.install(ready);
    this.scene = scene;
    this.hovers.clear();
    this.palette = structuredClone(scene.palettes[this.state.mood]);
    // A world you left raining is already raining when you return.
    for (const id of Object.keys(this.state.layers) as SoundId[]) {
      const l = this.state.layers[id]!;
      this.presence.set(id, l.on && belongsTo(id, env) ? 1 : 0);
      this.strength.set(id, l.intensity);
    }
    this.layout();
    this.cam.zoom = 1.07;
    this.veilTarget = 1;
    this.wakeUp();
    this.onReady(env);
  }

  // --- pointer and layout ----------------------------------------------------

  private layout() {
    const w = Math.max(1, this.canvas.clientWidth);
    const h = Math.max(1, this.canvas.clientHeight);
    this.css = { w, h };
    const q = QUALITY[this.state.settings.quality];
    const px = Math.min(window.devicePixelRatio || 1, q.width / w) * this.resScale;
    this.stage.resize(Math.round(w * px), Math.round(h * px));
  }

  /** Cover the window; when it is narrower than the stage, look around. */
  private updateFit() {
    const { w, h } = this.css;
    const scale = Math.max(w / STAGE_W, h / STAGE_H);
    const spareX = STAGE_W * scale - w;
    const spareY = STAGE_H * scale - h;
    this.fit = { scale, x: -spareX * this.pan, y: -spareY * (this.scene?.focusY ?? 0.5), w, h };
  }

  private onPointer = (e: PointerEvent) => {
    const r = this.canvas.getBoundingClientRect();
    this.pointer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, inside: true };
    this.wakeUp();
    // Only the picture itself reacts; controls floating above it do not count.
    const onPicture = e.target instanceof Element && e.target.closest('[data-world]') !== null;
    this.setHover(onPicture && this.veil > 0.4 ? this.hit(e.clientX - r.left, e.clientY - r.top) : null);
  };

  private onLeave = () => {
    this.pointer = { x: 0.5, y: 0.5, inside: false };
    this.setHover(null);
  };

  private setHover(o: WorldObject | null) {
    if ((o?.id ?? null) === this.hovered) return;
    this.hovered = o?.id ?? null;
    this.onHover(o);
  }

  /** The topmost object under a point given in CSS pixels. */
  hit(px: number, py: number): WorldObject | null {
    for (const o of this.scene?.objects ?? []) {
      const [x, y] = this.unproject(px, py, o.depth);
      if (o.areas.some((a) => inside(a, x, y))) return o;
    }
    return null;
  }

  private unproject(px: number, py: number, depth: number): [number, number] {
    const s = this.fit.scale * this.cam.zoom;
    const cx = this.fit.x + (STAGE_W / 2) * this.fit.scale;
    const cy = this.fit.y + (STAGE_H / 2) * this.fit.scale;
    return [(px - cx) / s + STAGE_W / 2 - this.cam.x * depth, (py - cy) / s + STAGE_H / 2 - this.cam.y * depth];
  }

  project(x: number, y: number, depth: number): [number, number] {
    const s = this.fit.scale * this.cam.zoom;
    const cx = this.fit.x + (STAGE_W / 2) * this.fit.scale;
    const cy = this.fit.y + (STAGE_H / 2) * this.fit.scale;
    return [cx + (x + this.cam.x * depth - STAGE_W / 2) * s, cy + (y + this.cam.y * depth - STAGE_H / 2) * s];
  }

  /** Pins an HTML element to a place in the picture. */
  track(el: HTMLElement, x: number, y: number, depth: number): () => void {
    const t: Tracked = { el, x, y, depth };
    this.tracked.add(t);
    this.pin(t);
    return () => this.tracked.delete(t);
  }

  private pin(t: Tracked) {
    const [x, y] = this.project(t.x, t.y, t.depth);
    t.el.style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`;
  }

  // --- the frame -------------------------------------------------------------

  private loop = (now: number) => {
    this.raf = requestAnimationFrame(this.loop);
    const elapsed = now - this.lastFrame;
    // Full rate while someone is here; half rate once they settle in.
    const lively = now - this.lastInput < 4000 || Math.abs(this.veil - this.veilTarget) > 0.01;
    if (this.state.covered && elapsed < 400) return;
    const interval = this.state.settings.quality === 'light' || !lively ? 33.3 : 16.6;
    if (elapsed < interval - 3) return;
    const dt = Math.min(0.1, elapsed / 1000);
    this.lastFrame = now;
    this.adapt(elapsed, interval);
    this.step(dt);
    this.frames++;
  };

  /** If this machine cannot keep up, trade resolution for smoothness. */
  private adapt(elapsed: number, interval: number) {
    if (this.state.settings.quality === 'full' || elapsed > 250 || this.state.covered || this.veil < 0.99 || document.hidden) return;
    this.slow = clamp(this.slow + (elapsed > interval * 1.45 ? 1 : -0.6), 0, 80);
    if (this.slow >= 80 && this.resScale > 0.55) {
      this.resScale *= 0.85;
      this.slow = 0;
      this.layout();
    }
  }

  private step(dt: number) {
    const s = this.state;
    const world = worldNow();
    const f = this.frame;
    f.dt = dt;
    f.world = world;
    f.t = ((performance.now() - this.started) / 1000) % 28800;
    f.gust = gustAt(world);

    this.queue = this.queue.filter((e) => {
      if (e.at > world) return true;
      this.events.set(e.type, e);
      return false;
    });

    for (const id of Object.keys(s.layers) as SoundId[]) {
      const l = s.layers[id]!;
      const target = l.on && belongsTo(id, s.env) ? 1 : 0;
      this.presence.set(id, approach(this.presence.get(id) ?? 0, target, target ? 1.5 : 1.1, dt));
      this.strength.set(id, approach(this.strength.get(id) ?? l.intensity, l.intensity, 3, dt));
    }
    for (const id of Object.keys(s.lights) as LightId[]) {
      this.lamps.set(id, approach(this.lamps.get(id) ?? 0, s.lights[id] ? 1 : 0, s.lights[id] ? 3.2 : 5, dt));
    }
    for (const o of this.scene?.objects ?? []) {
      const target = o.id === this.hovered || o.id === this.focused ? 1 : 0;
      this.hovers.set(o.id, approach(this.hovers.get(o.id) ?? 0, target, target ? 9 : 5, dt));
    }

    const strike = f.last('thunder');
    f.flash = lightning(strike.ago, strike.strength, strike.index);
    if (this.scene) this.easePalette(this.scene, dt);

    this.veil = approach(this.veil, this.veilTarget, this.veilTarget ? 1.5 : 5.5, dt);
    this.dim = approach(this.dim, s.asleep ? 0.12 : 1, s.asleep ? 0.25 : 2, dt);

    // Camera: follow the pointer lazily, and never sit perfectly still.
    const p = this.pointer;
    const moving = s.settings.parallax && !this.calm.matches ? 1 : 0;
    const reach = p.inside ? moving : 0;
    const drift = moving;
    const tx = -(p.x - 0.5) * 52 * reach + Math.sin(f.t * 0.11) * 5 * drift;
    const ty = -(p.y - 0.5) * 26 * reach + Math.sin(f.t * 0.083 + 1) * 3 * drift;
    this.cam.x = lerp(this.cam.x, tx, 1 - Math.exp(-2.4 * dt));
    this.cam.y = lerp(this.cam.y, ty, 1 - Math.exp(-2.4 * dt));
    this.cam.zoom = approach(this.cam.zoom, 1.012, 0.8, dt);
    this.pan = lerp(this.pan, p.inside ? smoothstep(0.08, 0.92, p.x) : this.pan, 1 - Math.exp(-1.6 * dt));
    this.updateFit();

    this.stage.render(f, this.cam, this.fit, this.veil * this.dim, f.vec('sunPos'));
    for (const t of this.tracked) this.pin(t);
  }

  private easePalette(scene: SceneDef, dt: number) {
    const target = scene.palettes[this.state.mood];
    const k = 1 - Math.exp(-0.85 * dt);
    const cloudy = clamp(scene.overcast?.(this.frame) ?? 0);
    for (const key in target) {
      const to = target[key]!;
      const cur = (this.palette[key] ??= [...to]);
      const out = (this.shown[key] ??= [...to]);
      for (let i = 0; i < to.length; i++) cur[i] = cur[i]! + (to[i]! - cur[i]!) * k;
      if (to.length === 3 && cloudy > 0) {
        const l = (cur[0]! * 0.3 + cur[1]! * 0.55 + cur[2]! * 0.15) * 0.82;
        const m = cloudy * 0.62;
        out[0] = lerp(cur[0]!, l * 0.88, m);
        out[1] = lerp(cur[1]!, l * 0.97, m);
        out[2] = lerp(cur[2]!, l * 1.1, m);
      } else for (let i = 0; i < to.length; i++) out[i] = cur[i]!;
    }
  }

  private makeFrame(): Frame {
    const missing = { ago: 1e6, strength: 0, index: 0 };
    const vec = (key: string) => this.shown[key] ?? this.palette[key] ?? [0, 0, 0];
    return {
      t: 0, world: 0, dt: 0, gust: 0, flash: 0,
      on: (id) => this.presence.get(id) ?? 0,
      power: (id) => (this.presence.get(id) ?? 0) * (0.25 + 0.75 * (this.strength.get(id) ?? 0.5)),
      light: (id) => this.lamps.get(id) ?? 0,
      hover: (id) => this.hovers.get(id) ?? 0,
      last: (type) => {
        const e = this.events.get(type);
        return e ? { ago: this.frame.world - e.at, strength: e.strength, index: e.index } : missing;
      },
      color: (key) => vec(key) as RGB,
      num: (key) => vec(key)[0] ?? 0,
      vec,
    };
  }

  // --- the GPU going away and coming back --------------------------------------

  private onLost = (e: Event) => {
    e.preventDefault();
    this.job++;
  };

  private onRestored = () => {
    this.veil = 0;
    this.stage.init();
    this.layout();
    void this.open(this.state.env);
  };

  inspect() {
    return {
      env: this.scene?.id, frames: this.frames, veil: this.veil, size: [this.canvas.width, this.canvas.height],
      resScale: this.resScale, objects: this.scene?.objects.map((o) => o.id) ?? [],
    };
  }

  /** Renders one frame immediately and returns it as an image. */
  snapshot() {
    this.step(0.016);
    return this.stage.snapshot();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizer.disconnect();
    window.removeEventListener('pointermove', this.onPointer);
    document.removeEventListener('pointerleave', this.onLeave);
    this.canvas.removeEventListener('webglcontextlost', this.onLost);
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored);
    this.stage.dispose();
  }
}
