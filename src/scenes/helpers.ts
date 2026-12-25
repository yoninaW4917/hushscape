import { rgb, type RGB } from '../core/color';
import { hash1 } from '../core/random';
import { noise1 } from '../core/math';
import type { Drawable, Frame, Paint, Palette, Pass, Rect, Sprite } from '../engine/types';
import { CLOUD, SKY } from '../engine/shaders/sky';
import { FULL } from '../engine/types';

/** Palettes are written with hex colours and plain numbers. */
export function palette(p: Record<string, string | number | number[]>): Palette {
  return Object.fromEntries(
    Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? [...rgb(v)] : typeof v === 'number' ? [v] : [...v]]),
  );
}

export const sprite = (rect: Rect, depth: number, paint: Paint, o: Partial<Sprite> = {}): Sprite => ({
  kind: 'sprite', rect, depth, paint, ...o,
});

export const scaleColor = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];

/** Fire light is never still. Returns roughly 0.75..1.15. */
export const flicker = (t: number, seed = 0) =>
  0.78 + 0.22 * noise1(t * 7.5, 90 + seed) + 0.16 * noise1(t * 2.1, 95 + seed);

/** Every sky shares these palette keys: skyTop, skyMid, skyLow, sun, sunPos,
 *  sunSize, stars, moon (0 sun, 1 moon), and disc (0 hides it). */
export const skyPass = (horizon: number, o: Partial<Pass> = {}, overcast: (f: Frame) => number = () => 0): Pass => ({
  kind: 'pass', rect: FULL, depth: 0.02, shader: SKY,
  uniforms: (f) => {
    const clear = 1 - overcast(f);
    return {
      uTop: f.color('skyTop'), uMid: f.color('skyMid'), uLow: f.color('skyLow'), uSunColor: f.color('sun'),
      uSunPos: f.vec('sunPos'), uSunSize: f.num('sunSize'), uMoon: f.num('moon'), uHorizon: horizon,
      uStars: f.num('stars') * clear, uDisc: f.num('disc') * (0.25 + 0.75 * clear), uFlash: f.flash,
    };
  },
  ...o,
});

interface CloudOptions {
  rect: Rect;
  seed: number;
  depth?: number;
  /** Stage units per second... of a very lazy back-and-forth. */
  scale?: number;
  soft?: number;
  target?: 'back' | 'main';
  heavy?: (f: Frame) => number;
  flash?: (f: Frame) => number;
  object?: string;
  alpha?: (f: Frame) => number;
}

export const cloud = (o: CloudOptions): Pass => ({
  kind: 'pass', rect: o.rect, depth: o.depth ?? 0.06, shader: CLOUD, target: o.target, alpha: o.alpha,
  uniforms: (f) => {
    const sun = f.vec('sunPos');
    const dx = sun[0]! - (o.rect[0] + o.rect[2] / 2);
    const dy = sun[1]! - (o.rect[1] + o.rect[3] / 2);
    const len = Math.hypot(dx, dy) || 1;
    return {
      uLight: f.color('cloudLight'), uShade: f.color('cloudShade'), uDir: [dx / len, dy / len - 0.35],
      uSeed: o.seed + hash1(o.seed) * 3, uScale: o.scale ?? 74, uSoft: o.soft ?? 0.34,
      uHeavy: o.heavy?.(f) ?? 0, uFlash: o.flash?.(f) ?? f.flash * 0.35, uHover: o.object ? f.hover(o.object) : 0,
    };
  },
});

export const pass = (rect: Rect, depth: number, shader: string, o: Partial<Pass> = {}): Pass => ({
  kind: 'pass', rect, depth, shader, ...o,
});

export type { Drawable };
