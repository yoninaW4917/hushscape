import { blend, rgb } from '../core/color';
import { clamp, noise1 } from '../core/math';
import { Rng } from '../core/random';
import { waveAt, waveIndexAt } from '../core/weather';
import { BEAM, SEA, SEA_HORIZON } from '../engine/shaders/sea';
import { GULLS } from '../engine/shaders/small';
import { RAIN, RIPPLES } from '../engine/shaders/weather';
import type { Frame, SceneDef } from '../engine/types';
import { glow, horizontalWash, plank, roundRect, texture, verticalWash, type Ctx } from '../paint/brush';
import { foliage, grass, rock } from '../paint/nature';
import { cloud, palette, pass, skyPass, sprite } from './helpers';

const wet = (f: Frame) => f.power('ocean.rain');
const TOWER = { x: 1338, base: 334, top: 148 };
/** Seconds from a wave's start until it reaches the sand. Matches the audio. */
const BREAK = 2.9;

/** Rollers still at sea, as (progress, strength, seed). */
function rollers(f: Frame): [number[], number[]] {
  const out: number[][] = [];
  const now = waveIndexAt(f.world);
  for (let i = now - 1; i <= now + 2; i++) {
    const w = waveAt(i);
    const p = (f.world - w.start + 3.4) / (BREAK + 3.4);
    if (p > 0 && p < 1) out.push([p, 0.55 + 0.65 * w.strength, ((i * 7.31) % 53) + 1]);
  }
  return [out[0] ?? [0, 0, 0], out[1] ?? [0, 0, 0]];
}

/** How far the water has climbed the beach: now, lately, and the foam's age. */
function runUp(f: Frame): number[] {
  let run = 0;
  let mark = 0;
  let age = 9;
  const now = waveIndexAt(f.world);
  for (let i = now - 3; i <= now + 1; i++) {
    const w = waveAt(i);
    const a = f.world - w.start - BREAK + 0.3;
    if (a < 0) continue;
    const s = 0.35 + 0.8 * w.strength;
    const up = 1.9;
    const height = a < up ? 1 - (1 - a / up) ** 2 : Math.max(0, 1 - ((a - up) / 5.2) ** 1.4);
    run = Math.max(run, height * s);
    // The wet line stays where the highest water was, then slowly dries.
    const peak = a < up ? height : Math.max(0, 1 - (a - up) / 17);
    mark = Math.max(mark, peak * s);
    age = Math.min(age, a);
  }
  const swell = 0.62 + 0.5 * Math.max(f.power('ocean.shore'), f.power('ocean.waves') * 0.7);
  return [run * swell, mark * swell, age];
}

function headland(ctx: Ctx) {
  const rng = new Rng(12);
  const line = (x: number) => {
    const p = clamp((x - 1010) / 260);
    const rise = p * p * (3 - 2 * p);
    return SEA_HORIZON + 26 - rise * 142 - 26 * noise1(x / 90, 4) * rise + 12 * noise1(x / 23, 5);
  };
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(990, 490);
  for (let x = 990; x <= 1680; x += 4) ctx.lineTo(x, line(x));
  ctx.lineTo(1680, 560);
  ctx.lineTo(1080, 500);
  ctx.closePath();
  ctx.fillStyle = '#7d6a5c';
  ctx.fill();
  ctx.clip();
  // Strata, broken by falls of shadow.
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(990, 1680);
    const y = rng.range(300, 560);
    const s = noise1(x / 26 + y / 60, 8) * 0.8 + noise1(y / 9 + x / 200, 9) * 0.5;
    ctx.strokeStyle = blend('#3c3238', '#c9ad8a', clamp(s - 0.12 + rng.range(-0.12, 0.12)), 0.55);
    ctx.lineWidth = rng.range(1.5, 5);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-3, 5), y + rng.range(5, 19));
    ctx.stroke();
  }
  for (let i = 0; i < 2600; i++) {
    const x = rng.range(1000, 1680);
    const y = line(x) + Math.pow(rng.next(), 2) * 40 - 1;
    ctx.fillStyle = blend('#33482f', '#a9b864', clamp(1 - (y - line(x)) / 34 + rng.range(-0.4, 0.1)), 0.85);
    ctx.beginPath();
    ctx.ellipse(x, y, rng.range(2, 6), rng.range(1.2, 3), 0, 0, 7);
    ctx.fill();
  }
  verticalWash(ctx, 980, 300, 700, 260, [[0, 'rgba(255,226,190,0.14)'], [0.35, 'rgba(30,20,40,0)'], [1, 'rgba(26,18,40,0.62)']]);
  ctx.restore();
  // Broken stone at the waterline.
  for (let i = 0; i < 17; i++) {
    const x = 1000 + i * 41 + rng.range(-14, 14);
    rock(ctx, rng, x, 494 + (x - 1000) * 0.075 + rng.range(-5, 6), rng.range(11, 32), rng.range(7, 17), { dark: '#2c282f', mid: '#6a5c56', light: '#b79f86' });
  }
}

function lighthouse(ctx: Ctx) {
  const { x, base, top } = TOWER;
  // Keeper's cottage.
  verticalWash(ctx, x + 30, base - 34, 86, 44, [[0, '#f1e7d6'], [1, '#c4b39d']]);
  horizontalWash(ctx, x + 30, base - 34, 86, 44, [[0, 'rgba(30,20,40,0.28)'], [0.4, 'rgba(0,0,0,0)']]);
  ctx.fillStyle = '#8c4a3c';
  ctx.beginPath();
  ctx.moveTo(x + 22, base - 32);
  ctx.lineTo(x + 42, base - 62);
  ctx.lineTo(x + 106, base - 62);
  ctx.lineTo(x + 124, base - 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(40,14,20,0.3)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(x + 40 - i * 3, base - 58 + i * 5);
    ctx.lineTo(x + 108 + i * 3, base - 58 + i * 5);
    ctx.stroke();
  }
  ctx.fillStyle = '#a3644f';
  ctx.fillRect(x + 92, base - 76, 10, 18);
  ctx.fillStyle = '#4a5a68';
  for (const wx of [48, 86]) ctx.fillRect(x + wx, base - 22, 13, 14);
  ctx.fillRect(x + 68, base - 20, 11, 26);

  // Tower: tapering, banded, round.
  const w0 = 25;
  const w1 = 15.5;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - w0, base + 8);
  ctx.quadraticCurveTo(x - w1 - 2, base - 70, x - w1, top + 32);
  ctx.lineTo(x + w1, top + 32);
  ctx.quadraticCurveTo(x + w1 + 2, base - 70, x + w0, base + 8);
  ctx.closePath();
  ctx.fillStyle = '#f7efe1';
  ctx.fill();
  ctx.clip();
  ctx.fillStyle = '#bb4a3c';
  for (const [a, b] of [[top + 58, 36], [top + 126, 38]] as const) {
    ctx.beginPath();
    ctx.moveTo(x - 40, a);
    ctx.quadraticCurveTo(x, a + 8, x + 40, a);
    ctx.lineTo(x + 40, a + b);
    ctx.quadraticCurveTo(x, a + b + 8, x - 40, a + b);
    ctx.fill();
  }
  horizontalWash(ctx, x - w0, top, w0 * 2, 240, [[0, 'rgba(255,250,235,0.35)'], [0.35, 'rgba(255,255,255,0)'], [1, 'rgba(38,20,54,0.5)']]);
  ctx.fillStyle = '#4c3b44';
  for (const wy of [top + 108, top + 176]) {
    roundRect(ctx, x - 4, wy, 7, 12, 3.5);
    ctx.fill();
  }
  ctx.restore();
  // Gallery, lantern room, cap.
  ctx.fillStyle = '#3a3440';
  ctx.fillRect(x - 24, top + 28, 48, 5);
  ctx.strokeStyle = '#3a3440';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x - 22, top + 18, 44, 11);
  for (let i = -18; i <= 18; i += 6) {
    ctx.beginPath();
    ctx.moveTo(x + i, top + 18);
    ctx.lineTo(x + i, top + 29);
    ctx.stroke();
  }
  verticalWash(ctx, x - 12, top - 2, 24, 30, [[0, '#bfd3d6'], [1, '#7f97a0']]);
  ctx.strokeRect(x - 12, top - 2, 24, 30);
  for (const dx of [-4, 4]) {
    ctx.beginPath();
    ctx.moveTo(x + dx, top - 2);
    ctx.lineTo(x + dx, top + 28);
    ctx.stroke();
  }
  ctx.fillStyle = '#a5402f';
  ctx.beginPath();
  ctx.moveTo(x - 17, top);
  ctx.quadraticCurveTo(x - 10, top - 17, x, top - 20);
  ctx.quadraticCurveTo(x + 10, top - 17, x + 17, top);
  ctx.fill();
  ctx.fillRect(x - 1, top - 32, 2, 14);
  ctx.beginPath();
  ctx.arc(x, top - 21, 3, 0, 7);
  ctx.fill();
  const rng = new Rng(3);
  for (const [dx, s] of [[-44, 1], [132, 1.3], [160, 0.9]] as const) foliage(ctx, rng, x + dx, base - 4 * s, 26 * s, 15 * s, { dark: '#24372a', mid: '#55734a', light: '#b1bd6a', size: 4 });
}

function lantern(ctx: Ctx) {
  const { x, base, top } = TOWER;
  verticalWash(ctx, x - 11, top - 1, 22, 28, [[0, '#fff6d2'], [1, '#ffd98a']]);
  ctx.fillStyle = '#ffcf7a';
  for (const wx of [48, 86]) ctx.fillRect(x + wx, base - 22, 13, 14);
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, x, top + 13, 46, '#ffc86a', 0.6);
  for (const wx of [54, 92]) glow(ctx, x + wx, base - 15, 26, '#ff9e42', 0.4);
}

function stacks(ctx: Ctx) {
  const rng = new Rng(5);
  const isle = (x: number, w: number, h: number) => {
    ctx.beginPath();
    ctx.moveTo(x - w, SEA_HORIZON + 5);
    for (let i = 0; i <= 26; i++) {
      const p = i / 26;
      const shape = Math.pow(Math.sin(Math.PI * p), 0.42) * (0.72 + 0.5 * noise1(p * 6, x));
      ctx.lineTo(x - w + p * 2 * w, SEA_HORIZON + 5 - h * shape);
    }
    ctx.fillStyle = '#66627a';
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let i = 0; i < 200; i++) {
      ctx.strokeStyle = blend('#474561', '#a59aa3', rng.next(), 0.4);
      ctx.lineWidth = 2;
      const px = rng.range(x - w, x + w);
      const py = rng.range(SEA_HORIZON - h, SEA_HORIZON);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 2, py + 10);
      ctx.stroke();
    }
    ctx.restore();
  };
  isle(150, 210, 62);
  isle(318, 42, 74);
  isle(396, 22, 40);
}

function boat(ctx: Ctx) {
  ctx.fillStyle = '#4a3a44';
  ctx.beginPath();
  ctx.moveTo(536, 486);
  ctx.quadraticCurveTo(566, 502, 604, 484);
  ctx.lineTo(598, 496);
  ctx.quadraticCurveTo(568, 504, 542, 497);
  ctx.fill();
  ctx.fillRect(566, 424, 2, 66);
  ctx.fillStyle = '#fbf0dc';
  ctx.beginPath();
  ctx.moveTo(569, 426);
  ctx.quadraticCurveTo(598, 456, 600, 482);
  ctx.lineTo(569, 482);
  ctx.fill();
  ctx.fillStyle = '#e8b79a';
  ctx.beginPath();
  ctx.moveTo(565, 432);
  ctx.quadraticCurveTo(552, 462, 542, 482);
  ctx.lineTo(565, 482);
  ctx.fill();
}

function sand(ctx: Ctx) {
  const rng = new Rng(90);
  verticalWash(ctx, -70, 690, 1740, 380, [[0, '#cdb18a'], [0.4, '#dcc39a'], [1, '#a9886a']]);
  // Wind ripples, tightening with distance.
  for (let i = 0; i < 130; i++) {
    const p = (i / 130) ** 1.5;
    const y = 780 + p * 280;
    ctx.strokeStyle = i % 2 ? 'rgba(255,240,208,0.16)' : 'rgba(92,60,60,0.10)';
    ctx.lineWidth = 1 + p * 4;
    ctx.beginPath();
    for (let x = -70; x <= 1670; x += 22) ctx.lineTo(x, y + 11 * (noise1(x / 120 + i * 0.21, 3) - 0.5) * (0.5 + p) + 5 * Math.sin(x / 74 + i));
    ctx.stroke();
  }
  for (let i = 0; i < 9000; i++) {
    const y = 700 + Math.pow(rng.next(), 0.8) * 360;
    ctx.fillStyle = rng.chance(0.5) ? 'rgba(255,246,220,0.4)' : 'rgba(80,52,56,0.28)';
    const r = 0.5 + (y - 700) * 0.0034;
    ctx.fillRect(rng.range(-70, 1670), y, r * 1.6, r);
  }
  // Shells, pebbles, one starfish.
  for (let i = 0; i < 70; i++) {
    const y = rng.range(866, 1030);
    const x = rng.range(-40, 1640);
    const r = rng.range(1.6, 4.6) * (0.5 + (y - 840) / 190);
    ctx.fillStyle = 'rgba(66,40,48,0.3)';
    ctx.beginPath();
    ctx.ellipse(x + r * 0.5, y + r * 0.6, r * 1.3, r * 0.6, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = rng.pick(['#f6e6d2', '#8d8287', '#b98f80', '#d9d2ca', '#6e6970']);
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.2, r * 0.8, rng.range(-0.5, 0.5), 0, 7);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(1012, 948);
  ctx.scale(1, 0.62);
  ctx.fillStyle = 'rgba(66,40,48,0.35)';
  ctx.beginPath();
  ctx.arc(5, 12, 20, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#d9714e';
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    const r = i % 2 ? 9 : 27;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#d9714e';
  ctx.stroke();
  ctx.fill();
  ctx.fillStyle = '#f0a887';
  for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.arc(Math.cos(a) * k * 6, Math.sin(a) * k * 6, 1.5, 0, 7);
    ctx.fill();
  }
  ctx.restore();
}

const duneLine = (x: number) => 1010 - 172 * Math.exp(-(((x + 70) / 330) ** 2)) - 150 * Math.exp(-(((x - 1690) / 250) ** 2));

function dunes(ctx: Ctx) {
  const rng = new Rng(61);
  const g = ctx.createLinearGradient(0, 830, 0, 1060);
  g.addColorStop(0, '#e9d1a6');
  g.addColorStop(1, '#9c7a60');
  for (const [a, b] of [[-70, 560], [1290, 1670]] as const) {
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(a, 1070);
    for (let x = a; x <= b; x += 6) ctx.lineTo(x, duneLine(x) + 4 * noise1(x / 30, 6));
    ctx.lineTo(b, 1070);
    ctx.fill();
  }
  texture(ctx, rng, -70, 830, 1740, 240, 0.09, 2.2);
  // Weathered fence, half swallowed by sand.
  const posts: [number, number, number][] = [[52, 206, -0.05], [170, 196, 0.03], [286, 166, -0.07], [392, 128, 0.07]];
  posts.forEach(([x, h, lean], i) => {
    const y = duneLine(x) + 18;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(lean);
    plank(ctx, rng, -7, -h, 14, h, '#4e4048', '#b5a393');
    ctx.fillStyle = '#d8c8b4';
    ctx.beginPath();
    ctx.ellipse(0, -h, 7, 2.6, 0, 0, 7);
    ctx.fill();
    ctx.restore();
    const n = posts[i + 1];
    if (!n) return;
    const top = (p: [number, number, number], k: number): [number, number] => [p[0] - p[2] * -p[1] * k, duneLine(p[0]) + 18 - p[1] * k];
    for (const k of [0.82, 0.45]) {
      const a = top(posts[i]!, k);
      const b = top(n, k);
      ctx.strokeStyle = '#8c7460';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(...a);
      ctx.quadraticCurveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + 15, ...b);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,238,210,0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  });
}

function perchedGull(ctx: Ctx) {
  ctx.save();
  ctx.translate(170, duneLine(170) + 18 - 196);
  ctx.strokeStyle = '#d98a4a';
  ctx.lineWidth = 2;
  for (const dx of [-3, 4]) {
    ctx.beginPath();
    ctx.moveTo(dx, 0);
    ctx.lineTo(dx, -11);
    ctx.stroke();
  }
  ctx.fillStyle = '#f8f3ea';
  ctx.beginPath();
  ctx.moveTo(30, -47);
  ctx.bezierCurveTo(28, -62, 8, -62, 8, -46);
  ctx.bezierCurveTo(2, -40, -14, -36, -34, -22);
  ctx.bezierCurveTo(-20, -8, 10, -5, 20, -16);
  ctx.bezierCurveTo(28, -26, 28, -36, 30, -47);
  ctx.fill();
  ctx.fillStyle = '#98a3b1';
  ctx.beginPath();
  ctx.moveTo(8, -36);
  ctx.bezierCurveTo(-8, -38, -26, -30, -44, -18);
  ctx.bezierCurveTo(-24, -14, 4, -12, 10, -24);
  ctx.fill();
  ctx.fillStyle = '#33303a';
  ctx.beginPath();
  ctx.moveTo(-30, -24);
  ctx.lineTo(-50, -15);
  ctx.lineTo(-26, -17);
  ctx.fill();
  ctx.fillStyle = '#e8a33e';
  ctx.beginPath();
  ctx.moveTo(28, -52);
  ctx.lineTo(43, -46.5);
  ctx.lineTo(28, -45);
  ctx.fill();
  ctx.fillStyle = '#19141c';
  ctx.beginPath();
  ctx.arc(21, -52, 1.9, 0, 7);
  ctx.fill();
  ctx.restore();
}

function duneGrass(ctx: Ctx) {
  const rng = new Rng(71);
  const c = { dark: '#4b4a34', light: '#d7ca86', seedheads: '#e8cf98' };
  grass(ctx, rng, -90, 330, (x) => duneLine(x) + 22, [50, 128], 300, c);
  grass(ctx, rng, 1470, 1690, (x) => duneLine(x) + 22, [70, 180], 250, c);
  grass(ctx, rng, 330, 470, (x) => duneLine(x) + 16, [30, 80], 46, c);
}

export const ocean: SceneDef = {
  id: 'ocean',
  focusY: 0.52,
  palettes: {
    day: palette({
      ambient: '#dfe4e2', fog: '#c2dbe4', rim: '#fff8e2', night: 0, lamp: 0.25,
      skyTop: '#3f86b8', skyMid: '#86b9d4', skyLow: '#cfe2e0', sun: '#fff4d4', sunPos: [600, 150], sunSize: 28, disc: 0.9, moon: 0, stars: 0,
      cloudLight: '#fbf8f0', cloudShade: '#8fb0c8', shallow: '#66b9b4', deep: '#1f6a8c', foam: '#fbfdfa', glint: '#fff8e0', path: 0.5, sand: '#dcc39a', rain: '#eef6fb',
    }),
    sunset: palette({
      ambient: '#b98a7c', fog: '#f0a988', rim: '#ffcf94', night: 0, lamp: 0.85,
      skyTop: '#3e4583', skyMid: '#c56f8c', skyLow: '#ffb878', sun: '#ffd792', sunPos: [716, 398], sunSize: 44, disc: 1, moon: 0, stars: 0.22,
      cloudLight: '#ffb693', cloudShade: '#6d4d86', shallow: '#c98a92', deep: '#4a4880', foam: '#ffe9d8', glint: '#ffd89a', path: 1, sand: '#c79a80', rain: '#ffe4d2',
    }),
    night: palette({
      ambient: '#3a4d7c', fog: '#26406e', rim: '#b4d2fb', night: 1, lamp: 1,
      skyTop: '#060d2a', skyMid: '#12285a', skyLow: '#3a5c8c', sun: '#eaf2ff', sunPos: [664, 172], sunSize: 33, disc: 1, moon: 1, stars: 1,
      cloudLight: '#7690c0', cloudShade: '#17264f', shallow: '#2f7596', deep: '#0c2048', foam: '#a9e2f2', glint: '#d6e8ff', path: 0.85, sand: '#4d5a7c', rain: '#a5c0e8',
    }),
  },
  overcast: (f) => wet(f) * 0.9,
  lights: (f) => [{ x: TOWER.x, y: TOWER.top + 10, radius: 260, color: [1, 0.8, 0.5], power: f.light('ocean.lighthouse') * f.num('lamp') * 0.8 }],
  drawables: [
    skyPass(SEA_HORIZON, {}, wet),
    cloud({ rect: [760, 210, 470, 130], seed: 11, depth: 0.03, soft: 0.7, scale: 60, alpha: () => 0.75 }),
    cloud({ rect: [-40, 250, 460, 130], seed: 14, depth: 0.03, soft: 0.7, scale: 60, alpha: () => 0.7 }),
    cloud({ rect: [980, 20, 420, 170], seed: 9, depth: 0.05, soft: 0.5, alpha: () => 0.75 }),
    cloud({ rect: [90, 30, 590, 270], seed: 4, depth: 0.06, object: 'rain', heavy: (f) => f.on('ocean.rain') }),
    sprite([-70, 360, 560, 110], 0.07, stacks, { fog: 0.62, rim: 0.2 }),
    {
      kind: 'particles', depth: 0.1, shader: GULLS, count: 9, amount: (f) => 0.24 + 0.76 * f.power('ocean.gulls'),
      uniforms: (f) => ({ uBox: [60, 170, 1300, 240], uColor: mulNight(f), uSize: 25, uSpeed: 0.019, uNear: 3 }),
    },
    pass([-70, SEA_HORIZON, 1740, 500], 0.16, SEA, {
      uniforms: (f) => {
        const [a, b] = rollers(f);
        const sandy = f.color('sand');
        return {
          uSkyLow: f.color('skyLow'), uShallow: f.color('shallow'), uDeep: f.color('deep'), uGlint: f.color('glint'), uFoam: f.color('foam'),
          uSand: sandy, uSunPos: f.vec('sunPos'), uWave0: a, uWave1: b, uRun: runUp(f),
          uSwell: 0.6 + 0.7 * f.power('ocean.waves'), uPath: f.num('path') * (1 - 0.8 * wet(f)),
          uHover: f.hover('waves'), uShoreHover: f.hover('shore'), uFlash: f.flash,
        };
      },
    }),
    {
      kind: 'particles', depth: 0.16, shader: RIPPLES, count: 200, amount: wet,
      uniforms: (f) => ({ uBox: [-60, 470, 1720, 320], uColor: f.color('foam'), uFlat: 0.24 }),
    },
    sprite([500, 400, 140, 110], 0.13, boat, { fog: 0.18, rim: 0.4, move: (f) => ({ y: Math.sin(f.t * 0.8) * 2.4, x: Math.sin(f.t * 0.021) * 90, turn: Math.sin(f.t * 0.62) * 0.035 }) }),
    sprite([980, 290, 700, 280], 0.18, headland, { fog: 0.12, rim: 0.35 }),
    sprite([1240, 100, 300, 270], 0.18, lighthouse, { object: 'lighthouse', fog: 0.06, rim: 0.3 }),
    sprite([1240, 80, 260, 290], 0.18, lantern, { emissive: true, alpha: (f) => f.light('ocean.lighthouse') * (0.35 + 0.65 * f.num('lamp')) }),
    pass([-70, -50, 1740, 620], 0.18, BEAM, {
      additive: true, alpha: (f) => f.light('ocean.lighthouse') * f.num('lamp') * (1 + 0.5 * wet(f)),
      uniforms: (f) => ({ uFrom: [TOWER.x, TOWER.top + 12], uColor: [1, 0.86, 0.58], uAngle: f.t * 0.42 }),
    }),
    sprite([-70, 610, 1740, 460], 0.62, dunes, { rim: 0.18 }),
    sprite([110, 640, 130, 150], 0.62, perchedGull, { object: 'gulls', rim: 0.4, move: (f) => gullPose(f) }),
    {
      kind: 'particles', depth: 0.6, shader: RAIN, count: 1300, amount: wet,
      uniforms: (f) => ({ uBox: [-60, -60, 1720, 1100], uColor: f.color('rain'), uSlant: 0.1 + 0.35 * f.gust * f.on('ocean.breeze'), uLength: 74, uSpeed: 1400, uWidth: 1.9 }),
    },
    sprite([-160, 640, 1930, 440], 0.9, duneGrass, { object: 'breeze', rim: 0.35, sway: { amount: 44, grip: 1.4, speed: 1.3, flutter: 5 } }),
  ],
  objects: [
    { id: 'gulls', action: { sound: 'ocean.gulls' }, anchor: [172, 652], depth: 0.62, areas: [{ ellipse: [168, 706, 62, 56] }] },
    { id: 'breeze', action: { sound: 'ocean.breeze' }, anchor: [330, 880], depth: 0.9, areas: [{ poly: [[-80, 760], [120, 790], [330, 880], [440, 960], [440, 1060], [-80, 1060]] }, { poly: [[1680, 760], [1500, 820], [1440, 930], [1440, 1060], [1680, 1060]] }] },
    { id: 'lighthouse', action: { light: 'ocean.lighthouse' }, anchor: [TOWER.x, 108], depth: 0.18, areas: [{ rect: [TOWER.x - 42, 112, 84, 240] }, { rect: [TOWER.x + 30, 262, 100, 84] }] },
    { id: 'rain', action: { sound: 'ocean.rain' }, anchor: [380, 118], depth: 0.06, areas: [{ ellipse: [385, 172, 240, 100] }] },
    { id: 'shore', action: { sound: 'ocean.shore' }, anchor: [820, 838], depth: 0.16, areas: [{ rect: [-80, 752, 1760, 148] }] },
    { id: 'waves', action: { sound: 'ocean.waves' }, anchor: [720, 596], depth: 0.16, areas: [{ rect: [-80, 462, 1760, 290] }] },
  ],
};

// The sand sits under the sea, so it goes in just before it.
ocean.drawables.splice(ocean.drawables.findIndex((d) => d.kind === 'pass' && d.shader === SEA), 0, sprite([-70, 690, 1740, 380], 0.16, sand));

function gullPose(f: Frame) {
  const e = f.last('gull');
  const calling = e.ago < 1.2 ? Math.sin(e.ago * 16) * Math.exp(-e.ago * 1.5) * 0.06 : 0;
  return { stretch: 1 + 0.01 * Math.sin(f.t * 1.7) + calling, turn: 0.02 * Math.sin(f.t * 0.5) - Math.abs(calling) * 1.4 };
}

function mulNight(f: Frame): [number, number, number] {
  const a = f.color('ambient');
  const w = rgb('#f7f3ec');
  return [Math.min(1, w[0] * a[0] * 1.1), Math.min(1, w[1] * a[1] * 1.1), Math.min(1, w[2] * a[2] * 1.1)];
}
