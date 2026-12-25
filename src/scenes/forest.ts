import { blend, rgb } from '../core/color';
import { Rng } from '../core/random';
import { DUST, FIREFLIES, GULLS, LEAVES } from '../engine/shaders/small';
import { MIST, SHAFTS } from '../engine/shaders/sky';
import { STREAM, streamAt } from '../engine/shaders/stream';
import { RAIN, RIPPLES } from '../engine/shaders/weather';
import { FULL, type Frame, type SceneDef } from '../engine/types';
import { glow, horizontalWash, texture, type Ctx } from '../paint/brush';
import { conifer, fern, fillLand, foliage, grass, ridge, rock, trunk } from '../paint/nature';
import { cloud, palette, pass, skyPass, sprite } from './helpers';

const wet = (f: Frame) => f.power('forest.rain');
const breeze = (f: Frame) => Math.max(f.on('forest.leaves'), f.on('forest.grass'));

function farRidge(ctx: Ctx, seed: number, base: number, height: number, trees: number, size: [number, number], dark: string, light: string) {
  const rng = new Rng(seed);
  const line = ridge(seed, base, height, 260);
  fillLand(ctx, -80, 1680, base + 260, line, dark);
  const xs = Array.from({ length: trees }, () => rng.range(-60, 1660)).sort((a, b) => line(a) - line(b));
  for (const x of xs) {
    const h = rng.range(...size);
    conifer(ctx, rng, x, line(x) + 12, h, h * rng.range(0.34, 0.48), { dark, light, trunk: dark, detail: 0.62 });
  }
}

/** A stand of tall straight trunks, far enough away to be mostly mist. */
function deepWood(ctx: Ctx) {
  const rng = new Rng(14);
  for (let i = 0; i < 34; i++) {
    const x = rng.range(-60, 1660);
    if (Math.abs(x - 800) < 250) continue;
    const near = rng.next();
    trunk(ctx, rng, x, 640 + near * 22, -80, 15 + near * 24, { dark: '#22302e', mid: '#3e4a42', light: '#8a8f76', bend: rng.range(-0.05, 0.05) });
  }
  for (let i = 0; i < 26; i++) {
    const side = rng.chance(0.5) ? rng.range(-60, 500) : rng.range(1100, 1660);
    foliage(ctx, rng, side, rng.range(-10, 330), rng.range(60, 120), rng.range(36, 70), { dark: '#22382f', mid: '#3f6246', light: '#93ad68', size: 8, density: 0.45 });
  }
}

const land = (x: number) => 612 + 14 * Math.sin(x / 210) + 10 * Math.sin(x / 83 + 2);

function meadow(ctx: Ctx) {
  const rng = new Rng(77);
  const g = ctx.createLinearGradient(0, 590, 0, 1050);
  g.addColorStop(0, '#7f9a5c');
  g.addColorStop(0.35, '#55753f');
  g.addColorStop(1, '#263d29');
  fillLand(ctx, -70, 1670, 1060, land, g);
  // Thousands of strokes of turf, small far away, long up close.
  for (let i = 0; i < 9000; i++) {
    const p = Math.pow(rng.next(), 0.72);
    const y = 604 + p * 440;
    const x = rng.range(-60, 1660);
    const s = streamAt(y);
    const near = Math.abs(x - s.x) - s.half;
    const lush = Math.min(1, Math.max(0, near / 130));
    ctx.strokeStyle = blend('#1f3324', rng.chance(0.5) ? '#9fb765' : '#bccb78', rng.range(0.05, 0.8) * (0.35 + 0.65 * lush) * (1.05 - p * 0.55), 0.6);
    ctx.lineWidth = 0.8 + p * 2;
    const len = 3 + p * 22;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + rng.range(-2, 2), y - len * 0.6, x + rng.range(-0.4, 0.4) * len, y - len);
    ctx.stroke();
  }
  // Broad light and shade rolling across the ground, darkest under the trees.
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 60; i++) glow(ctx, rng.range(-60, 1660), rng.range(610, 1000), rng.range(70, 230), rng.chance(0.5) ? '#c9d67e' : '#10231c', 0.2, 0.22);
  glow(ctx, 210, 890, 430, '#0c1a16', 0.6, 0.24);
  glow(ctx, 1450, 850, 400, '#0c1a16', 0.6, 0.22);
  ctx.restore();
  // Damp, dark earth along both banks.
  for (let y = 594; y < 1050; y += 2.4) {
    const s = streamAt(y);
    for (const side of [-1, 1]) {
      ctx.fillStyle = `rgba(28,30,24,${rng.range(0.18, 0.5)})`;
      ctx.beginPath();
      ctx.ellipse(s.x + side * s.half * rng.range(0.96, 1.1), y, 4 + s.half * 0.12, 2 + s.t * 7, 0, 0, 7);
      ctx.fill();
    }
  }
  // Flowers, scattered in drifts.
  for (let d = 0; d < 13; d++) {
    const cx = rng.range(0, 1600);
    const cy = rng.range(650, 900);
    const c = rng.pick(['#f6f1dc', '#e9c65c', '#c9a6e0', '#f3b9b0']);
    for (let k = 0; k < 26; k++) {
      const y = cy + rng.gauss() * 26;
      const x = cx + rng.gauss() * 95;
      const s = streamAt(y);
      if (Math.abs(x - s.x) < s.half * 1.25 || y < 628) continue;
      const r = 1.1 + (y - 600) * 0.0085;
      ctx.fillStyle = c;
      for (let q = 0; q < 5; q++) {
        ctx.beginPath();
        ctx.arc(x + Math.cos(q * 1.257) * r, y + Math.sin(q * 1.257) * r * 0.7, r * 0.72, 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = '#c98a2e';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.5, 0, 7);
      ctx.fill();
    }
  }
  texture(ctx, rng, -60, 600, 1720, 460, 0.06, 3);
}

const STONE = { dark: '#2b3436', mid: '#66706c', light: '#b9bda6', moss: '#7d9a4c' };

function bankRocks(ctx: Ctx) {
  const rng = new Rng(19);
  const spots: [number, number, number][] = [
    [622, -1.1, 7], [634, 1.15, 8], [660, -1.15, 13], [676, 1.1, 14], [700, 0.35, 11], [716, 1.2, 20], [738, -1.12, 23],
    [768, -0.34, 17], [790, 1.12, 28], [826, -1.08, 38], [836, 0.46, 24], [884, 1.1, 46], [930, -1.06, 58], [966, 0.12, 34], [1010, 1.02, 70],
  ];
  for (const [y, u, r] of spots) {
    const s = streamAt(y);
    const x = s.x + u * s.half;
    ctx.fillStyle = 'rgba(12,22,26,0.35)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.1, y + r * 0.42, r * 1.25, r * 0.34, 0, 0, 7);
    ctx.fill();
    rock(ctx, rng, x, y, r * 1.12, r * 0.68, STONE);
  }
}

/** The old oak at the left edge, and its twin to the right. */
function greatTrees(ctx: Ctx) {
  const rng = new Rng(41);
  const bark = { dark: '#231d1f', mid: '#55463b', light: '#b39a76', moss: '#7f9b49' };
  trunk(ctx, rng, 196, 912, -90, 168, { ...bark, lit: 1, bend: -0.035 });
  trunk(ctx, rng, 1446, 846, -90, 128, { ...bark, lit: -1, bend: 0.04 });
  const limb = (pts: [number, number][], w: number, tip: number) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const k = i / (pts.length - 1);
      ctx.strokeStyle = blend(bark.mid, bark.dark, 0.25 + 0.3 * k);
      ctx.lineWidth = w + (tip - w) * k;
      ctx.beginPath();
      ctx.moveTo(...pts[i]!);
      ctx.lineTo(...pts[i + 1]!);
      ctx.stroke();
      ctx.strokeStyle = blend(bark.light, bark.moss, 0.4, 0.35);
      ctx.lineWidth = Math.max(1, ctx.lineWidth * 0.22);
      ctx.beginPath();
      ctx.moveTo(pts[i]![0], pts[i]![1] - (w * (1 - k)) * 0.3);
      ctx.lineTo(pts[i + 1]![0], pts[i + 1]![1] - (w * (1 - k)) * 0.26);
      ctx.stroke();
    }
  };
  const curve = (a: [number, number], b: [number, number], c: [number, number]) =>
    Array.from({ length: 22 }, (_, i): [number, number] => {
      const t = i / 21;
      return [(1 - t) ** 2 * a[0] + 2 * t * (1 - t) * b[0] + t * t * c[0], (1 - t) ** 2 * a[1] + 2 * t * (1 - t) * b[1] + t * t * c[1]];
    });
  limb(curve([214, 330], [330, 210], [520, 196]), 46, 7);
  limb(curve([200, 210], [300, 90], [430, 40]), 40, 9);
  // The birds' branch.
  limb(curve([1436, 456], [1300, 392], [1098, 402]), 32, 5);
  limb(curve([1260, 404], [1190, 372], [1138, 330]), 11, 3);
  limb(curve([1452, 260], [1350, 140], [1190, 90]), 34, 6);
  texture(ctx, rng, -60, -50, 1720, 980, 0.07, 3);
}

function canopy(ctx: Ctx) {
  const rng = new Rng(63);
  const leaf = { dark: '#17291f', mid: '#3d6236', light: '#b7cb62', size: 11.5, density: 0.8, light_from: [0.25, 0.75] as [number, number] };
  const left: [number, number, number, number][] = [[-10, 60, 170, 120], [150, 20, 190, 110], [330, 0, 180, 92], [500, -14, 150, 66], [60, 190, 140, 84], [430, 130, 120, 66], [540, 192, 84, 44], [300, 150, 90, 50], [640, -34, 130, 52]];
  const right: [number, number, number, number][] = [[1610, 60, 170, 130], [1460, 10, 190, 112], [1290, -4, 180, 88], [1120, -22, 160, 66], [1580, 210, 130, 90], [1230, 104, 110, 58], [1370, 160, 110, 60], [980, -40, 120, 46]];
  for (const [x, y, rx, ry] of [...left, ...right]) foliage(ctx, rng, x, y, rx, ry, leaf);
}

function branchLeaves(ctx: Ctx) {
  const rng = new Rng(65);
  const leaf = { dark: '#1d3324', mid: '#4a733c', light: '#c3d56c', size: 9.5, density: 0.5 };
  for (const [x, y, rx, ry] of [[1086, 398, 52, 30], [1128, 322, 48, 28], [1356, 424, 62, 34], [1290, 366, 40, 22]] as const) foliage(ctx, rng, x, y, rx, ry, leaf);
}

/** Perched songbird, facing left. Drawn around its feet at (0,0). */
function songbird(x: number, y: number, k: number, c: { back: string; breast: string; wing: string; crown: string }) {
  return (ctx: Ctx) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(k, k);
    ctx.strokeStyle = '#3b2a26';
    ctx.lineWidth = 1.6;
    for (const dx of [-3, 4]) {
      ctx.beginPath();
      ctx.moveTo(dx, 0);
      ctx.lineTo(dx + 1, -8);
      ctx.stroke();
    }
    ctx.fillStyle = c.wing; // tail
    ctx.beginPath();
    ctx.moveTo(14, -16);
    ctx.lineTo(40, 2);
    ctx.lineTo(33, 7);
    ctx.lineTo(8, -8);
    ctx.fill();
    ctx.fillStyle = c.back;
    ctx.beginPath();
    ctx.moveTo(-15, -33);
    ctx.bezierCurveTo(-4, -44, 6, -34, 14, -26);
    ctx.bezierCurveTo(24, -16, 16, -5, 2, -5);
    ctx.bezierCurveTo(-13, -5, -21, -16, -18, -27);
    ctx.fill();
    ctx.fillStyle = c.breast;
    ctx.beginPath();
    ctx.moveTo(-19, -29);
    ctx.bezierCurveTo(-23, -15, -14, -4, 1, -5);
    ctx.bezierCurveTo(4, -12, -4, -24, -13, -28);
    ctx.fill();
    ctx.fillStyle = c.crown;
    ctx.beginPath();
    ctx.ellipse(-12, -35, 10.5, 9, -0.2, 0, 7);
    ctx.fill();
    ctx.fillStyle = c.breast;
    ctx.beginPath();
    ctx.ellipse(-15.5, -31.5, 6, 5, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#4a3a2a';
    ctx.beginPath();
    ctx.moveTo(-20.5, -36);
    ctx.lineTo(-29, -33.4);
    ctx.lineTo(-20.5, -31.5);
    ctx.fill();
    ctx.fillStyle = '#120d12';
    ctx.beginPath();
    ctx.arc(-14.5, -36.5, 1.9, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-15.1, -37.2, 0.7, 0, 7);
    ctx.fill();
    ctx.fillStyle = c.wing;
    ctx.beginPath();
    ctx.moveTo(-5, -27);
    ctx.bezierCurveTo(8, -29, 20, -17, 25, -5);
    ctx.bezierCurveTo(12, -7, -3, -10, -5, -27);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,245,225,0.4)';
    ctx.lineWidth = 1;
    for (const o of [0, 4]) {
      ctx.beginPath();
      ctx.moveTo(1 + o, -21 + o);
      ctx.quadraticCurveTo(9 + o, -15 + o, 18, -8 + o * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  };
}

function owl(ctx: Ctx) {
  const rng = new Rng(4);
  ctx.save();
  ctx.translate(1218, 392);
  ctx.fillStyle = '#6b5444';
  ctx.beginPath();
  ctx.moveTo(-24, -76);
  ctx.quadraticCurveTo(0, -70, 24, -76);
  ctx.bezierCurveTo(34, -48, 30, -10, 0, 2);
  ctx.bezierCurveTo(-30, -10, -34, -48, -24, -76);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 240; i++) {
    ctx.strokeStyle = blend('#3b2c2a', '#d9bd94', rng.next(), 0.7);
    ctx.lineWidth = 1.4;
    const x = rng.range(-28, 28);
    const y = rng.range(-46, 0);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-1, 1), y + 5);
    ctx.stroke();
  }
  ctx.restore();
  for (const s of [-1, 1]) {
    ctx.fillStyle = '#d8c19c';
    ctx.beginPath();
    ctx.ellipse(s * 10, -56, 11.5, 13, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#f5b94a';
    ctx.beginPath();
    ctx.arc(s * 9.5, -57, 6.4, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#140f16';
    ctx.beginPath();
    ctx.arc(s * 9.2, -57, 3.7, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(s * 9.2 - 1.5, -58.6, 1.1, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#3d2f2c';
  ctx.beginPath();
  ctx.moveTo(-3, -52);
  ctx.lineTo(3, -52);
  ctx.lineTo(0, -44);
  ctx.fill();
  ctx.restore();
}

function mossyLog(ctx: Ctx) {
  const rng = new Rng(29);
  glow(ctx, 1240, 860, 240, '#0e1812', 0.6, 0.16);
  ctx.save();
  ctx.translate(1236, 818);
  ctx.rotate(-0.07);
  ctx.beginPath();
  ctx.roundRect(-172, -38, 330, 76, 36);
  ctx.fillStyle = '#5a4637';
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 700; i++) {
    const v = rng.range(-1, 1);
    const x = rng.range(-180, 160);
    ctx.strokeStyle = blend('#2a2022', '#a58763', Math.max(0, 0.45 - v * 0.5 + rng.range(-0.2, 0.2)), 0.6);
    ctx.lineWidth = rng.range(1, 3.4);
    ctx.beginPath();
    ctx.moveTo(x, v * 38);
    ctx.lineTo(x + rng.range(14, 60), v * 38 + rng.range(-2, 2));
    ctx.stroke();
  }
  for (let i = 0; i < 1500; i++) {
    const x = rng.range(-172, 158);
    const v = rng.range(-1, -0.1 + 0.5 * Math.sin(x / 31));
    ctx.fillStyle = blend('#2c4a29', '#a6bf58', rng.next() * (0.7 - v * 0.4), 0.85);
    ctx.beginPath();
    ctx.ellipse(x, v * 38, rng.range(1.5, 5), rng.range(1.5, 3.6), 0, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  // Cut face with its rings.
  ctx.fillStyle = '#c9a877';
  ctx.beginPath();
  ctx.ellipse(-150, 0, 24, 37, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(94,60,40,0.6)';
  for (let r = 0.18; r < 1; r += 0.16) {
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-150, 1, 24 * r, 37 * r, 0, 0, 7);
    ctx.stroke();
  }
  ctx.restore();
  const mushroom = (x: number, y: number, s: number, tilt: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    horizontalWash(ctx, -4 * s, -20 * s, 8 * s, 22 * s, [[0, '#f5ead2'], [1, '#b39d86']]);
    ctx.fillStyle = '#b8472f';
    ctx.beginPath();
    ctx.moveTo(-17 * s, -17 * s);
    ctx.bezierCurveTo(-15 * s, -40 * s, 15 * s, -40 * s, 17 * s, -17 * s);
    ctx.quadraticCurveTo(0, -11 * s, -17 * s, -17 * s);
    ctx.fill();
    glow(ctx, -6 * s, -29 * s, 10 * s, '#ffb490', 0.55);
    ctx.fillStyle = '#f8ecd6';
    for (const [dx, dy, r] of [[-8, -24, 2.3], [2, -30, 2.6], [9, -22, 2], [0, -20, 1.6]] as const) {
      ctx.beginPath();
      ctx.arc(dx * s, dy * s, r * s, 0, 7);
      ctx.fill();
    }
    ctx.restore();
  };
  mushroom(1330, 778, 1, 0.12);
  mushroom(1358, 780, 0.68, 0.2);
  mushroom(1100, 866, 1.15, -0.08);
  mushroom(1074, 872, 0.75, -0.2);
}

function undergrowth(ctx: Ctx) {
  const rng = new Rng(88);
  const spots: [number, number, number][] = [[60, 862, 96], [330, 900, 84], [1420, 868, 108], [1546, 880, 120], [420, 806, 58], [1044, 800, 54]];
  for (const [x, y, s] of spots) fern(ctx, rng, x, y, s, '#1f3b26', '#93b558');
}

function nearGrass(ctx: Ctx) {
  const rng = new Rng(100);
  const y = (x: number) => 1010 - 46 * Math.exp(-(((x - 120) / 260) ** 2)) - 60 * Math.exp(-(((x - 1500) / 240) ** 2));
  grass(ctx, rng, -70, 520, y, [70, 185], 460, { dark: '#15271a', light: '#a4bc5a', seedheads: '#d9c58a' });
  grass(ctx, rng, 1010, 1670, y, [70, 190], 560, { dark: '#15271a', light: '#a4bc5a', seedheads: '#d9c58a' });
  grass(ctx, rng, 470, 1060, (x) => 1046 - 6 * Math.cos(x / 90), [30, 74], 220, { dark: '#15271a', light: '#8ca650' });
}

/** Shrubs along the edge of the clearing, so the meadow meets the wood softly. */
function hedgerow(ctx: Ctx) {
  const rng = new Rng(131);
  for (let i = 0; i < 40; i++) {
    const x = rng.range(-60, 1660);
    const gap = Math.abs(x - 850);
    if (gap < 90) continue;
    const s = rng.range(0.6, 1.2) * (0.55 + Math.min(1, gap / 700));
    foliage(ctx, rng, x, land(x) + 4 - 20 * s, 62 * s, 32 * s, { dark: '#1d3627', mid: '#426b3d', light: '#a3bb62', size: 5.6, density: 0.5 });
  }
}

function sunPatches(ctx: Ctx) {
  const rng = new Rng(54);
  for (let i = 0; i < 26; i++) glow(ctx, rng.range(200, 1400), rng.range(640, 880), rng.range(40, 130), '#fff2b8', 0.3, 0.2);
}

export const forest: SceneDef = {
  id: 'forest',
  focusY: 0.55,
  palettes: {
    day: palette({
      ambient: '#c6d2c0', fog: '#b2cfc4', rim: '#fff3c4', night: 0, warmth: 0.75,
      skyTop: '#5f97b0', skyMid: '#93bfc2', skyLow: '#cfdfc6', sun: '#fff0c4', sunPos: [716, 178], sunSize: 30, disc: 0.85, moon: 0, stars: 0,
      cloudLight: '#f2f1e4', cloudShade: '#7fa3ae', water: '#bfe0dc', deep: '#23484a', glint: '#fffbe4', rain: '#eef8f4', shaft: '#fff0b4', shafts: 0.24,
    }),
    sunset: palette({
      ambient: '#a07a68', fog: '#eeae7c', rim: '#ffcf86', night: 0, warmth: 1,
      skyTop: '#5a5f96', skyMid: '#dd8f84', skyLow: '#ffd08a', sun: '#ffdf9a', sunPos: [772, 402], sunSize: 38, disc: 1, moon: 0, stars: 0.08,
      cloudLight: '#ffd7a4', cloudShade: '#8a6390', water: '#ffc48c', deep: '#4a3448', glint: '#fff0c0', rain: '#ffe6cf', shaft: '#ffbf66', shafts: 0.4,
    }),
    night: palette({
      ambient: '#33507a', fog: '#234a68', rim: '#a9d4f5', night: 1, warmth: 0.22,
      skyTop: '#071430', skyMid: '#123455', skyLow: '#2f6a7c', sun: '#e6f1ff', sunPos: [700, 158], sunSize: 31, disc: 1, moon: 1, stars: 1,
      cloudLight: '#7d9fc4', cloudShade: '#16305a', water: '#6fa8c4', deep: '#0a1d33', glint: '#dff2ff', rain: '#a8c8e6', shaft: '#9fc8f0', shafts: 0.15,
    }),
  },
  overcast: (f) => wet(f) * 0.85,
  lights: (f) => [
    // Fireflies light the hollow by the log.
    { x: 1230, y: 780, radius: 330, color: [0.85, 1, 0.42], power: f.on('forest.insects') * f.num('night') * (0.5 + 0.12 * Math.sin(f.t * 1.3)) },
  ],
  drawables: [
    skyPass(600, {}, wet),
    cloud({ rect: [330, 120, 330, 130], seed: 8, depth: 0.04, soft: 0.7, alpha: () => 0.55 }),
    cloud({ rect: [780, 60, 500, 250], seed: 3, depth: 0.06, object: 'rain', heavy: (f) => f.on('forest.rain') }),
    sprite([-70, 330, 1740, 320], 0.08, (c) => farRidge(c, 3, 520, 150, 90, [44, 92], '#3f6a63', '#6d9a80'), { fog: 0.74, blur: 0.6 }),
    sprite([-70, 380, 1740, 320], 0.12, (c) => farRidge(c, 7, 566, 110, 84, [84, 150], '#2f5a4c', '#6a9668'), { fog: 0.52, rim: 0.12 }),
    pass([-70, 430, 1740, 230], 0.14, MIST, { uniforms: (f) => ({ uColor: f.color('fog'), uDensity: 0.95, uSpeed: 0.009, uSeed: 2 }) }),
    {
      kind: 'particles', depth: 0.12, shader: GULLS, count: 9, amount: (f) => f.on('forest.birds') * (1 - f.num('night')),
      uniforms: (f) => ({ uBox: [200, 200, 1200, 240], uColor: f.color('deep'), uSize: 13, uSpeed: 0.021, uNear: 0 }),
    },
    sprite([-70, -60, 1740, 760], 0.2, deepWood, { fog: 0.44, rim: 0.3 }),
    pass([-70, 470, 1740, 240], 0.24, MIST, { uniforms: (f) => ({ uColor: f.color('fog'), uDensity: 0.85, uSpeed: -0.012, uSeed: 9 }) }),
    sprite([-70, 500, 1740, 160], 0.34, hedgerow, { fog: 0.2, rim: 0.3, sway: { amount: 3, grip: 0.8, speed: 1, flutter: 3 } }),
    sprite([-70, 580, 1740, 480], 0.36, meadow, { fog: 0.05 }),
    sprite([-70, 600, 1740, 330], 0.36, sunPatches, { emissive: true, additive: true, detail: 0.35, alpha: (f) => 0.7 * f.num('warmth') * (1 - wet(f)) * (0.85 + 0.15 * Math.sin(f.t * 0.4)) }),
    pass([320, 586, 760, 476], 0.36, STREAM, {
      uniforms: (f) => ({ uSky: f.color('water'), uDeep: f.color('deep'), uGlint: f.color('glint'), uFlow: 0.25 + 0.75 * f.power('forest.stream'), uSunPos: f.vec('sunPos'), uHover: f.hover('stream') }),
    }),
    {
      kind: 'particles', depth: 0.36, shader: RIPPLES, count: 90, amount: wet,
      uniforms: (f) => ({ uBox: [560, 650, 330, 390], uColor: f.color('glint'), uFlat: 0.34 }),
    },
    sprite([300, 590, 800, 480], 0.37, bankRocks, { rim: 0.16 }),
    pass([-70, 560, 1740, 200], 0.4, MIST, { alpha: (f) => 0.4 + 0.4 * wet(f), uniforms: (f) => ({ uColor: f.color('fog'), uDensity: 0.55, uSpeed: 0.016, uSeed: 5 }) }),
    sprite([1040, 740, 380, 150], 0.5, mossyLog, { object: 'insects', rim: 0.2 }),
    sprite([-70, -60, 1740, 1000], 0.55, greatTrees, { object: 'trees', rim: 0.42 }),
    sprite([1000, 280, 440, 200], 0.55, branchLeaves, { rim: 0.4, sway: { amount: 7, grip: 0.6, speed: 1.1, flutter: 6, from: 'top' } }),
    sprite([1170, 320, 90, 86], 0.55, songbird(1206, 393, 1.05, { back: '#7a6652', breast: '#e2793f', wing: '#5b4a40', crown: '#8a725a' }), {
      object: 'birds', rim: 0.3, alpha: (f) => 1 - f.num('night'),
      move: (f) => hop(f, 0),
    }),
    sprite([1230, 320, 90, 90], 0.55, songbird(1274, 395, 0.92, { back: '#6f8a5a', breast: '#f0d565', wing: '#4d6c8a', crown: '#3f6ea0' }), {
      object: 'birds', rim: 0.3, alpha: (f) => 1 - f.num('night'),
      move: (f) => hop(f, 1),
    }),
    sprite([1170, 300, 100, 100], 0.55, owl, { object: 'birds', rim: 0.35, alpha: (f) => f.num('night'), move: (f) => hop(f, 2) }),
    pass(FULL, 0.5, SHAFTS, { additive: true, alpha: (f) => 1 - 0.85 * wet(f), uniforms: (f) => ({ uColor: f.color('shaft'), uFrom: [f.vec('sunPos')[0]!, f.vec('sunPos')[1]! - 160], uPower: f.num('shafts') }) }),
    sprite([-70, 640, 1740, 270], 0.6, undergrowth, { rim: 0.25, sway: { amount: 7, grip: 1.6, speed: 1, flutter: 3 } }),
    sprite([-160, -110, 1920, 520], 0.72, canopy, { object: 'trees', rim: 0.35, sway: { amount: 16, grip: 0.55, speed: 0.8, flutter: 9, from: 'top' } }),
    {
      kind: 'particles', depth: 0.6, shader: LEAVES, count: 22, amount: (f) => 0.22 + 0.78 * f.power('forest.leaves'),
      uniforms: (f) => ({ uBox: [-100, 60, 1800, 900], uColorA: mul(rgb('#a4b356'), f.color('ambient')), uColorB: mul(rgb('#e0b35a'), f.color('ambient')) }),
    },
    {
      kind: 'particles', depth: 0.6, shader: DUST, count: 90, additive: true, amount: () => 1, alpha: (f) => 0.55 * (1 - wet(f)),
      uniforms: (f) => ({ uBox: [200, 200, 1200, 700], uColor: f.color('shaft'), uSize: 2.6, uRise: 6 }),
    },
    {
      kind: 'particles', depth: 0.62, shader: FIREFLIES, count: 70, additive: true,
      amount: (f) => Math.max(0.05, f.power('forest.insects')) * (0.35 + 0.65 * f.num('night')),
      uniforms: () => ({ uBox: [240, 560, 1240, 370], uColor: [0.8, 1, 0.36], uSize: 22 }),
    },
    {
      kind: 'particles', depth: 0.7, shader: RAIN, count: 900, amount: wet,
      uniforms: (f) => ({ uBox: [-60, -60, 1720, 1100], uColor: f.color('rain'), uSlant: 0.05 + 0.22 * f.gust * breeze(f), uLength: 72, uSpeed: 1350, uWidth: 1.9 }),
    },
    sprite([-160, 780, 1920, 300], 0.95, nearGrass, { object: 'grass', rim: 0.3, sway: { amount: 26, grip: 1.7, speed: 1.05, flutter: 5 } }),
  ],
  objects: [
    { id: 'birds', action: { sound: 'forest.birds' }, anchor: [1238, 318], depth: 0.55, areas: [{ ellipse: [1238, 362, 88, 54] }] },
    { id: 'grass', action: { sound: 'forest.grass' }, anchor: [150, 862], depth: 0.95, areas: [{ poly: [[-80, 880], [220, 850], [500, 950], [500, 1060], [-80, 1060]] }, { poly: [[1060, 960], [1330, 890], [1680, 850], [1680, 1060], [1060, 1060]] }] },
    { id: 'insects', action: { sound: 'forest.insects' }, anchor: [1236, 752], depth: 0.5, areas: [{ ellipse: [1232, 814, 190, 66] }] },
    { id: 'rain', action: { sound: 'forest.rain' }, anchor: [1020, 150], depth: 0.06, areas: [{ ellipse: [1025, 190, 200, 92] }] },
    { id: 'trees', action: { sound: 'forest.leaves' }, anchor: [330, 170], depth: 0.6, areas: [{ poly: [[-80, -60], [640, -60], [600, 60], [610, 220], [420, 240], [300, 300], [290, 900], [60, 900], [100, 300], [-80, 260]] }, { poly: [[1060, -60], [1680, -60], [1680, 300], [1520, 330], [1530, 830], [1370, 830], [1390, 440], [1360, 220], [1130, 160]] }] },
    { id: 'stream', action: { sound: 'forest.stream' }, anchor: [752, 786], depth: 0.36, areas: [{ poly: streamOutline() }] },
  ],
};

/** A small hop and a puffed chest each time a phrase begins. */
function hop(f: Frame, who: number) {
  const e = f.last('chirp');
  if (e.index !== who || e.ago > 1.6) return { stretch: 1 + 0.012 * Math.sin(f.t * 2.1 + who * 2) };
  const up = e.ago < 0.28 && who < 2 ? Math.sin((e.ago / 0.28) * Math.PI) * 9 : 0;
  return { y: -up, stretch: 1 + 0.05 * Math.sin(e.ago * 24) * Math.exp(-e.ago * 1.6) };
}

function streamOutline(): [number, number][] {
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let y = 620; y <= 1060; y += 40) {
    const s = streamAt(y);
    left.push([s.x - s.half, y]);
    right.unshift([s.x + s.half, y]);
  }
  return [...left, ...right];
}

const mul = (a: [number, number, number], b: [number, number, number]): [number, number, number] => [a[0] * b[0], a[1] * b[1], a[2] * b[2]];
