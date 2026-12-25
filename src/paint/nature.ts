import { blend, fade } from '../core/color';
import { fbm2, noise1 } from '../core/math';
import type { Rng } from '../core/random';
import { blobPath, smoothPath, type Ctx } from './brush';

interface LeafMass {
  dark: string;
  mid: string;
  light: string;
  /** Leaf length in stage units. */
  size: number;
  /** Direction the light comes from, as a vector. */
  light_from?: [number, number];
  density?: number;
}

/**
 * A mass of foliage: leaves laid from shadow to light, each a single stroke.
 * The outline is broken by noise, so it reads as a plant and not a ball.
 */
export function foliage(ctx: Ctx, rng: Rng, cx: number, cy: number, rx: number, ry: number, o: LeafMass) {
  const [lx, ly] = o.light_from ?? [-0.4, -0.9];
  const seed = rng.int(0, 9999);
  const n = Math.min(5200, Math.floor(((rx * ry) / (o.size * o.size)) * 9 * (o.density ?? 1)));
  for (let i = 0; i < n; i++) {
    const layer = i / n;
    const a = rng.range(0, Math.PI * 2);
    const edge = 0.74 + 0.5 * noise1(a * 2.4 + 20, seed);
    const r = Math.sqrt(rng.next()) * edge;
    const ux = Math.cos(a) * r;
    const uy = Math.sin(a) * r;
    // Clumps catch light on the side that faces it.
    const clump = fbm2(ux * 3.2 + 50, uy * 3.2 + 50, 2, seed);
    let lit = 0.42 + (ux * lx + uy * ly) * 0.42 + (clump - 0.5) * 1.5 + (layer - 0.6) * 0.55;
    lit = Math.min(1, Math.max(0, lit + rng.range(-0.1, 0.1)));
    ctx.fillStyle = lit < 0.5 ? blend(o.dark, o.mid, lit * 2) : blend(o.mid, o.light, lit * 2 - 1);
    const s = o.size * rng.range(0.55, 1.15);
    ctx.beginPath();
    ctx.ellipse(cx + ux * rx, cy + uy * ry, s, s * 0.42, Math.atan2(uy, ux) + rng.range(-0.9, 0.9), 0, 7);
    ctx.fill();
  }
}

/** A pine or fir, built bough by bough from the top down. */
export function conifer(
  ctx: Ctx, rng: Rng, x: number, base: number, h: number, w: number,
  o: { dark: string; light: string; trunk: string; snow?: string; lit?: number; detail?: number },
) {
  const lit = o.lit ?? -1;
  ctx.fillStyle = o.trunk;
  ctx.beginPath();
  ctx.moveTo(x - w * 0.045, base);
  ctx.lineTo(x - 0.6, base - h * 0.97);
  ctx.lineTo(x + 0.6, base - h * 0.97);
  ctx.lineTo(x + w * 0.045, base);
  ctx.fill();
  const detail = o.detail ?? 1;
  const tiers = Math.max(9, Math.floor((h / 13) * detail));
  const lean = rng.range(-0.02, 0.02);
  for (let i = tiers; i >= 0; i--) {
    const p = i / tiers;
    const y = base - h * (1 - p * 0.93);
    const reach = w * 0.5 * Math.pow(p, 0.82) * rng.range(0.72, 1.12) + 1.5;
    const cx = x + lean * h * (1 - p);
    for (const side of [-1, 1]) {
      const r = reach * rng.range(0.8, 1.1);
      const droop = r * rng.range(0.28, 0.48);
      const shade = Math.max(0, Math.min(1, 0.3 + side * lit * 0.28 + rng.range(-0.16, 0.2) + (1 - p) * 0.16));
      ctx.fillStyle = blend(o.dark, o.light, shade);
      const teeth = Math.max(4, Math.floor((r / 6.5) * detail));
      ctx.beginPath();
      ctx.moveTo(cx - side * r * 0.12, y - h * 0.03);
      ctx.quadraticCurveTo(cx + side * r * 0.5, y + droop * 0.1, cx + side * r, y + droop);
      for (let k = teeth; k >= 0; k--) {
        const q = k / teeth;
        const bx = cx + side * r * q;
        const by = y + droop * q * q + h * 0.018;
        ctx.lineTo(bx + side * rng.range(-1, 2), by + rng.range(2.5, 8) * (0.45 + q * 0.5) * Math.min(1.6, h / 260));
        ctx.lineTo(bx - side * (r / teeth) * 0.5, by);
      }
      ctx.fill();
      if (o.snow) {
        ctx.fillStyle = blend(o.snow, '#7f97c4', side === lit ? 0 : 0.42, 0.93);
        const from = rng.range(0.05, 0.3);
        const thick = Math.min(7, h * 0.014) * rng.range(0.6, 1.3);
        ctx.beginPath();
        ctx.moveTo(cx + side * r * from, y + droop * from * 0.12 - thick);
        ctx.quadraticCurveTo(cx + side * r * 0.6, y + droop * 0.12 - thick * 1.6, cx + side * r * 0.99, y + droop * 0.98);
        ctx.quadraticCurveTo(cx + side * r * 0.62, y + droop * 0.46 + thick, cx + side * r * from, y + droop * from * 0.4 + thick * 0.7);
        ctx.fill();
      }
    }
  }
}

/** A mature trunk with bark ridges, moss and roots gripping the ground. */
export function trunk(
  ctx: Ctx, rng: Rng, x: number, base: number, top: number, w: number,
  o: { dark: string; mid: string; light: string; moss?: string; lit?: number; bend?: number },
) {
  const bend = o.bend ?? rng.range(-0.06, 0.06);
  const h = base - top;
  const axis = (p: number) => x + bend * h * p * p;
  const half = (p: number) => w * 0.5 * (1 - p * 0.38) + w * 0.62 * Math.exp(-p * 15);
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  const seed = rng.int(0, 999);
  for (let i = 0; i <= 26; i++) {
    const p = i / 26;
    const wob = (noise1(p * 9, seed) - 0.5) * w * 0.12;
    left.push([axis(p) - half(p) + wob, base - h * p]);
    right.push([axis(p) + half(p) + wob, base - h * p]);
  }
  ctx.save();
  smoothPath(ctx, [...left, ...right.reverse()]);
  ctx.closePath();
  ctx.fillStyle = o.mid;
  ctx.fill();
  ctx.clip();
  const lit = o.lit ?? -1;
  const n = Math.floor((w * h) / 46);
  for (let i = 0; i < n; i++) {
    const p = rng.next();
    const u = rng.range(-1, 1);
    const px = axis(p) + u * half(p);
    const py = base - h * p;
    const s = 0.5 + u * lit * 0.5 + (noise1(u * 7 + p * 4, seed + 1) - 0.5) * 0.9;
    ctx.strokeStyle = s > 0.5 ? blend(o.mid, o.light, (s - 0.5) * 1.7, 0.55) : blend(o.mid, o.dark, (0.5 - s) * 1.9, 0.65);
    ctx.lineWidth = rng.range(0.8, Math.max(1.4, w * 0.045));
    ctx.beginPath();
    const l = rng.range(6, 34);
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + rng.range(-3, 3), py - l / 2, px + rng.range(-2, 2), py - l);
    ctx.stroke();
  }
  if (o.moss) {
    for (let i = 0; i < n * 0.5; i++) {
      const p = Math.pow(rng.next(), 2.6) * 0.7;
      const u = rng.range(-1, 1);
      if (noise1(u * 3 + p * 12, seed + 5) < 0.48) continue;
      ctx.fillStyle = blend(o.moss, '#0d1a12', rng.range(0, 0.6), 0.75);
      ctx.beginPath();
      ctx.ellipse(axis(p) + u * half(p), base - h * p, rng.range(1.5, 5), rng.range(1.5, 3.5), 0, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Blades of grass fanning from a line of ground. */
export function grass(
  ctx: Ctx, rng: Rng, x0: number, x1: number, y: (x: number) => number, h: [number, number], count: number,
  o: { dark: string; light: string; seedheads?: string },
) {
  for (let i = 0; i < count; i++) {
    const depth = i / count;
    const x = rng.range(x0, x1);
    const base = y(x) + depth * 14;
    const len = rng.range(h[0], h[1]) * (0.7 + 0.5 * noise1(x / 38, 9));
    const lean = rng.range(-0.42, 0.42) * len;
    const w = rng.range(1.2, 3.6) * Math.min(1.7, len / 70);
    const g = ctx.createLinearGradient(0, base, 0, base - len);
    g.addColorStop(0, blend(o.dark, o.light, depth * 0.18));
    g.addColorStop(1, blend(o.dark, o.light, 0.35 + rng.range(0, 0.65)));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x - w, base + 6);
    ctx.quadraticCurveTo(x + lean * 0.15, base - len * 0.62, x + lean, base - len);
    ctx.quadraticCurveTo(x + lean * 0.3 + w, base - len * 0.52, x + w, base + 6);
    ctx.fill();
    if (o.seedheads && rng.chance(0.12)) {
      ctx.fillStyle = fade(o.seedheads, 0.9);
      for (let k = 0; k < 9; k++) {
        const q = k / 9;
        ctx.beginPath();
        ctx.ellipse(x + lean * (0.8 + q * 0.24) + rng.range(-2, 2), base - len * (0.82 + q * 0.22), 1.6, 4, lean * 0.01, 0, 7);
        ctx.fill();
      }
    }
  }
}

/** A fern: arching fronds with paired leaflets. */
export function fern(ctx: Ctx, rng: Rng, x: number, y: number, size: number, dark: string, light: string) {
  const fronds = rng.int(9, 13);
  for (let i = 0; i < fronds; i++) {
    const a = -Math.PI / 2 + (i / (fronds - 1) - 0.5) * 2.5 + rng.range(-0.1, 0.1);
    const len = size * rng.range(0.75, 1.1);
    const c = blend(dark, light, rng.range(0.15, 1));
    let px = x;
    let py = y;
    let dir = a;
    const curl = Math.cos(a) * 0.07 + rng.range(-0.012, 0.012);
    const steps = 17;
    for (let k = 0; k < steps; k++) {
      const q = k / steps;
      const s = len / steps;
      const nx = px + Math.cos(dir) * s;
      const ny = py + Math.sin(dir) * s;
      ctx.strokeStyle = c;
      ctx.lineWidth = 2 * (1 - q) + 0.5;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(nx, ny);
      ctx.stroke();
      const leaf = size * 0.17 * Math.sin(Math.PI * Math.min(1, q * 0.92 + 0.12));
      ctx.fillStyle = c;
      for (const side of [-1, 1]) {
        const la = dir + side * 1.05;
        ctx.beginPath();
        ctx.ellipse(nx + Math.cos(la) * leaf * 0.5, ny + Math.sin(la) * leaf * 0.5, leaf * 0.52, leaf * 0.13 + 0.25, la, 0, 7);
        ctx.fill();
      }
      dir += curl;
      px = nx;
      py = ny;
    }
  }
}

/** A weathered stone, faceted by brushwork, with an optional cap of moss. */
export function rock(
  ctx: Ctx, rng: Rng, x: number, y: number, rx: number, ry: number,
  o: { dark: string; mid: string; light: string; moss?: string; snow?: string },
) {
  ctx.save();
  blobPath(ctx, rng, x, y, rx * 1.05, ry * 1.08, 0.2, 7);
  ctx.fillStyle = o.mid;
  ctx.fill();
  ctx.clip();
  const n = Math.floor((rx * ry) / 13);
  const seed = rng.int(0, 999);
  for (let i = 0; i < n; i++) {
    const u = rng.range(-1.1, 1.1);
    const v = rng.range(-1.1, 1.1);
    const s = 0.5 - v * 0.42 - u * 0.24 + (fbm2(u * 2.4 + 9, v * 2.4 + 9, 3, seed) - 0.5) * 1.3;
    ctx.fillStyle = s > 0.5 ? blend(o.mid, o.light, Math.min(1, (s - 0.5) * 1.8), 0.4) : blend(o.mid, o.dark, Math.min(1, (0.5 - s) * 1.9), 0.45);
    ctx.beginPath();
    ctx.ellipse(x + u * rx, y + v * ry, rng.range(2, rx * 0.16 + 2), rng.range(1.5, ry * 0.12 + 1.5), rng.range(-0.6, 0.6), 0, 7);
    ctx.fill();
  }
  const cap = o.snow ?? o.moss;
  if (cap) {
    for (let i = 0; i < n * 1.3; i++) {
      const u = rng.range(-1, 1);
      const lip = -0.18 + (noise1(u * 4 + 5, seed + 3) - 0.5) * 0.7;
      const v = rng.range(-1.1, lip);
      ctx.fillStyle = blend(cap, o.snow ? '#8ea4cf' : '#101c10', Math.max(0, (v + 0.7) * 0.75) * rng.next(), 0.85);
      ctx.beginPath();
      ctx.ellipse(x + u * rx, y + v * ry, rng.range(1.5, 5.5), rng.range(1.2, 3.4), 0, 0, 7);
      ctx.fill();
    }
  }
  ctx.restore();
}

/** Rolling land whose skyline comes from layered noise. */
export function ridge(rngSeed: number, base: number, height: number, scale: number) {
  return (x: number) => base - height * (fbm2(x / scale + 100, rngSeed * 13.7, 4, rngSeed) - 0.3) * 1.5;
}

export function fillLand(ctx: Ctx, x0: number, x1: number, bottom: number, line: (x: number) => number, style: string | CanvasGradient) {
  ctx.fillStyle = style;
  ctx.beginPath();
  ctx.moveTo(x0, bottom);
  for (let x = x0; x <= x1; x += 4) ctx.lineTo(x, line(x));
  ctx.lineTo(x1, bottom);
  ctx.closePath();
  ctx.fill();
}
