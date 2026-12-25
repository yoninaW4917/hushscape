import { blend, fade } from '../core/color';
import { noise1 } from '../core/math';
import type { Rng } from '../core/random';

export type Ctx = CanvasRenderingContext2D;

/** The painter's box: small gestures that the scenes combine. */

export function verticalWash(ctx: Ctx, x: number, y: number, w: number, h: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  for (const [at, c] of stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

export function horizontalWash(ctx: Ctx, x: number, y: number, w: number, h: number, stops: [number, string][]) {
  const g = ctx.createLinearGradient(x, 0, x + w, 0);
  for (const [at, c] of stops) g.addColorStop(at, c);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);
}

/** A soft round pool of colour. */
export function glow(ctx: Ctx, x: number, y: number, r: number, color: string, alpha = 1, squash = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, squash);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, r);
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    g.addColorStop(t, fade(color, alpha * (1 - t) ** 2 * (1 + 2 * t) * (1 - t * 0.3)));
  }
  ctx.fillStyle = g;
  ctx.fillRect(-r, -r, r * 2, r * 2);
  ctx.restore();
}

/** Closed organic outline through wobbling points. */
export function blobPath(ctx: Ctx, rng: Rng, x: number, y: number, rx: number, ry: number, rough = 0.12, n = 12) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = 1 + rng.range(-rough, rough);
    pts.push([x + Math.cos(a) * rx * k, y + Math.sin(a) * ry * k]);
  }
  smoothPath(ctx, pts, true);
}

export function smoothPath(ctx: Ctx, pts: [number, number][], closed = false) {
  const n = pts.length;
  ctx.beginPath();
  if (closed) {
    const mid = (i: number): [number, number] => {
      const a = pts[i % n]!;
      const b = pts[(i + 1) % n]!;
      return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    };
    ctx.moveTo(...mid(0));
    for (let i = 1; i <= n; i++) ctx.quadraticCurveTo(...pts[i % n]!, ...mid(i));
    ctx.closePath();
  } else {
    ctx.moveTo(...pts[0]!);
    for (let i = 1; i < n - 1; i++) {
      const a = pts[i]!;
      const b = pts[i + 1]!;
      ctx.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
    }
    ctx.lineTo(...pts[n - 1]!);
  }
}

/** Paper tooth and pigment: breaks up anything that looks too digital.
 *  Only touches what has already been painted. */
export function texture(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, amount = 0.08, size = 3) {
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  const n = Math.min(9000, Math.floor((w * h) / 260));
  for (let i = 0; i < n; i++) {
    ctx.fillStyle = rng.chance(0.5) ? `rgba(255,240,220,${amount * rng.next()})` : `rgba(10,8,30,${amount * rng.next()})`;
    const s = rng.range(0.4, 1) * size;
    ctx.beginPath();
    ctx.ellipse(x + rng.next() * w, y + rng.next() * h, s * rng.range(0.6, 3), s, rng.range(0, 3), 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

/** Darkens or lights within what is already there, e.g. ambient occlusion. */
export function shadeAtop(ctx: Ctx, fn: () => void, mode: GlobalCompositeOperation = 'source-atop') {
  ctx.save();
  ctx.globalCompositeOperation = mode;
  fn();
  ctx.restore();
}

/** A board of timber with grain, knots and worn edges. */
export function plank(ctx: Ctx, rng: Rng, x: number, y: number, w: number, h: number, dark: string, light: string) {
  const base = rng.range(0.3, 0.6);
  const horizontal = w >= h;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = blend(dark, light, base);
  ctx.fillRect(x, y, w, h);
  const long = horizontal ? w : h;
  const short = horizontal ? h : w;
  const seed = rng.int(0, 9999);
  const lines = Math.ceil(short / 3.2);
  for (let i = 0; i < lines; i++) {
    const o = (i + rng.next()) * (short / lines);
    ctx.strokeStyle = blend(dark, light, base + rng.range(-0.38, 0.32), rng.range(0.15, 0.5));
    ctx.lineWidth = rng.range(0.5, 2.2);
    ctx.beginPath();
    for (let t = 0; t <= long; t += 24) {
      const wob = (noise1(t / 170 + i * 0.05, seed) - 0.5) * short * 0.45;
      if (horizontal) ctx.lineTo(x + t, y + o + wob);
      else ctx.lineTo(x + o + wob, y + t);
    }
    ctx.stroke();
  }
  ctx.fillStyle = blend(light, '#ffffff', 0.15, 0.25);
  if (horizontal) ctx.fillRect(x, y, w, 1.5);
  else ctx.fillRect(x, y, 1.5, h);
  ctx.fillStyle = 'rgba(12,6,16,0.4)';
  if (horizontal) ctx.fillRect(x, y + h - 2, w, 2);
  else ctx.fillRect(x + w - 2, y, 2, h);
  ctx.restore();
}

export function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
