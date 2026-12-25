import { lerp } from './math';

export type RGB = [r: number, g: number, b: number];

const cache = new Map<string, RGB>();

/** '#rrggbb' to 0..1 components. */
export function rgb(hex: string): RGB {
  let c = cache.get(hex);
  if (!c) {
    const n = parseInt(hex.slice(1), 16);
    c = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    cache.set(hex, c);
  }
  return c;
}

const byte = (v: number) => Math.round(Math.min(1, Math.max(0, v)) * 255);

export const css = (c: RGB, a = 1) => `rgba(${byte(c[0])},${byte(c[1])},${byte(c[2])},${a})`;

/** Mixes two hex colours into a CSS colour, for the painters. */
export function blend(a: string, b: string, t: number, alpha = 1): string {
  const x = rgb(a);
  const y = rgb(b);
  return css([lerp(x[0], y[0], t), lerp(x[1], y[1], t), lerp(x[2], y[2], t)], alpha);
}

export const fade = (hex: string, alpha: number) => css(rgb(hex), alpha);
