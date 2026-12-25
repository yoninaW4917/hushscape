import { blend, rgb, type RGB } from '../core/color';
import { clamp, fbm2, smoothstep } from '../core/math';
import { Rng } from '../core/random';
import { CLOUDSEA, NEBULA, ORB, RIBBON } from '../engine/shaders/dream';
import { FULL, type SceneDef } from '../engine/types';
import type { NoiseId } from '../state/catalog';
import { glow, smoothPath, type Ctx } from '../paint/brush';
import { palette, pass, sprite } from './helpers';

const MOON: [number, number, number] = [1100, 318, 158];

/** A whale, swimming. The eleven stars each have their own note. */
const WHALE: [number, number][] = [
  [452, 236], [508, 196], [590, 176], [676, 188], [748, 222], [806, 210], [846, 168], [858, 226], [700, 262], [600, 276], [512, 272],
];
const WHALE_LINES: [number, number][] = [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [5, 7], [4, 8], [8, 9], [9, 10], [10, 0], [9, 2]];

const ORBS: { id: NoiseId; key: string; at: [number, number, number]; grain: number; ring: number; color: RGB; dark: RGB }[] = [
  { id: 'noise.white', key: 'white', at: [322, 214, 34], grain: 0, ring: 0, color: rgb('#f1f4ff'), dark: rgb('#7d86a8') },
  { id: 'noise.pink', key: 'pink', at: [212, 398, 50], grain: 1, ring: 1, color: rgb('#ffb3cf'), dark: rgb('#9a4f84') },
  { id: 'noise.brown', key: 'brown', at: [388, 520, 64], grain: 2, ring: 0, color: rgb('#d99a63'), dark: rgb('#5a2f35') },
];

function moon(ctx: Ctx) {
  const [cx, cy, r] = MOON;
  const rng = new Rng(5);
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, 7);
  ctx.clip();
  const g = ctx.createRadialGradient(cx - 46, cy - 52, 16, cx, cy, r * 1.12);
  g.addColorStop(0, '#fffdf2');
  g.addColorStop(0.6, '#efe6da');
  g.addColorStop(1, '#a99fb9');
  ctx.fillStyle = g;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  // Seas, dabbed on wherever low ground would be.
  for (let i = 0; i < 15000; i++) {
    const a = rng.range(0, 6.283);
    const d = Math.sqrt(rng.next()) * r;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const n = fbm2(x / 78 + 3, y / 78, 4, 12);
    const sea = smoothstep(0.5, 0.64, n);
    const bright = fbm2(x / 19, y / 19, 3, 4);
    ctx.fillStyle = sea > 0.05 ? blend('#e6dbd4', '#8f88a6', sea * 0.75, 0.14) : blend('#fffaf0', '#cfc3c6', bright, 0.13);
    const s = rng.range(2, 8);
    ctx.beginPath();
    ctx.ellipse(x, y, s, s * 0.7, a, 0, 7);
    ctx.fill();
  }
  for (let i = 0; i < 64; i++) {
    const a = rng.range(0, 6.283);
    const d = Math.sqrt(rng.next()) * r * 0.95;
    const s = 2.5 + 15 * rng.next() ** 3;
    const x = cx + Math.cos(a) * d;
    const y = cy + Math.sin(a) * d;
    const squash = Math.sqrt(1 - (d / r) ** 2) * 0.7 + 0.3;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(a);
    ctx.scale(squash, 1);
    ctx.fillStyle = 'rgba(96,86,120,0.13)';
    ctx.beginPath();
    ctx.arc(0, 0, s, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,252,240,0.6)';
    ctx.lineWidth = 1.2;
    ctx.rotate(-a);
    ctx.beginPath();
    ctx.arc(0, 0, s, 0.1, 2.4);
    ctx.stroke();
    ctx.restore();
  }
  const limb = ctx.createRadialGradient(cx - 26, cy - 30, r * 0.62, cx, cy, r * 1.02);
  limb.addColorStop(0, 'rgba(60,44,100,0)');
  limb.addColorStop(1, 'rgba(60,44,100,0.55)');
  ctx.fillStyle = limb;
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  ctx.restore();
}

function moonHalo(ctx: Ctx) {
  const [cx, cy, r] = MOON;
  glow(ctx, cx, cy, r * 3.1, '#ffffff', 0.42);
  glow(ctx, cx, cy, r * 1.6, '#ffffff', 0.34);
  ctx.strokeStyle = 'rgba(255,255,255,0.07)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 2.05, 0, 7);
  ctx.stroke();
}

function whale(ctx: Ctx) {
  ctx.strokeStyle = 'rgba(214,226,255,0.34)';
  ctx.lineWidth = 1.1;
  for (const [a, b] of WHALE_LINES) {
    const [x0, y0] = WHALE[a]!;
    const [x1, y1] = WHALE[b]!;
    const len = Math.hypot(x1 - x0, y1 - y0);
    const k = 11 / len;
    ctx.beginPath();
    ctx.moveTo(x0 + (x1 - x0) * k, y0 + (y1 - y0) * k);
    ctx.lineTo(x1 - (x1 - x0) * k, y1 - (y1 - y0) * k);
    ctx.stroke();
  }
  WHALE.forEach(([x, y], i) => {
    const s = 0.8 + ((i * 37) % 5) * 0.12;
    glow(ctx, x, y, 17 * s, '#bcd0ff', 0.6);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(x, y, 2.5 * s, 0, 7);
    ctx.fill();
  });
}

/** Four-pointed flare, centred on (0,0); moved onto whichever star rings. */
function flare(ctx: Ctx) {
  glow(ctx, 0, 0, 58, '#cfdcff', 0.75);
  glow(ctx, 0, 0, 16, '#ffffff', 1);
  for (const [w, h] of [[56, 1.5], [1.5, 56]] as const) {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 56);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, w, h, 0, 0, 7);
    ctx.fill();
  }
}

function boat(ctx: Ctx) {
  const x = 716;
  const y = 736;
  ctx.fillStyle = '#4d3346';
  ctx.beginPath();
  ctx.moveTo(x - 92, y - 30);
  ctx.quadraticCurveTo(x - 70, y + 24, x, y + 26);
  ctx.quadraticCurveTo(x + 74, y + 22, x + 104, y - 40);
  ctx.quadraticCurveTo(x + 60, y - 14, x, y - 12);
  ctx.quadraticCurveTo(x - 54, y - 12, x - 92, y - 30);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 6; i++) {
    ctx.strokeStyle = i % 2 ? 'rgba(236,186,160,0.32)' : 'rgba(24,10,34,0.45)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x - 100, y - 26 + i * 9);
    ctx.quadraticCurveTo(x, y + 2 + i * 9, x + 110, y - 36 + i * 9);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = '#d5a07e';
  ctx.lineWidth = 3;
  smoothPath(ctx, [[x - 92, y - 30], [x - 48, y - 13], [x, y - 12], [x + 56, y - 14], [x + 104, y - 40]]);
  ctx.stroke();
  // Someone small, knees drawn up, looking at the moon.
  ctx.fillStyle = '#7c5a86';
  ctx.beginPath();
  ctx.moveTo(x - 38, y - 10);
  ctx.bezierCurveTo(x - 46, y - 46, x - 34, y - 62, x - 20, y - 62);
  ctx.bezierCurveTo(x - 8, y - 60, x - 6, y - 46, x - 3, y - 38);
  ctx.quadraticCurveTo(x + 14, y - 44, x + 16, y - 10);
  ctx.fill();
  ctx.fillStyle = '#f0cdb4';
  ctx.beginPath();
  ctx.arc(x - 19, y - 73, 12.5, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#3a2840';
  ctx.beginPath();
  ctx.moveTo(x - 9, y - 84);
  ctx.bezierCurveTo(x - 24, y - 94, x - 40, y - 84, x - 35, y - 64);
  ctx.quadraticCurveTo(x - 29, y - 58, x - 25, y - 66);
  ctx.quadraticCurveTo(x - 24, y - 78, x - 9, y - 84);
  ctx.fill();
  // A scarf the wind keeps borrowing.
  ctx.strokeStyle = '#e0826e';
  ctx.lineWidth = 6;
  smoothPath(ctx, [[x - 13, y - 60], [x - 28, y - 60], [x - 48, y - 66], [x - 66, y - 58], [x - 82, y - 63]]);
  ctx.stroke();
  // The pole, and the lamp hung from it.
  ctx.strokeStyle = '#6a4a58';
  ctx.lineWidth = 4;
  smoothPath(ctx, [[x + 74, y - 18], [x + 80, y - 74], [x + 92, y - 112], [x + 114, y - 116]]);
  ctx.stroke();
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 114, y - 116);
  ctx.lineTo(x + 114, y - 100);
  ctx.stroke();
  ctx.fillStyle = '#ffdf9e';
  ctx.beginPath();
  ctx.ellipse(x + 114, y - 88, 9, 12, 0, 0, 7);
  ctx.fill();
}

function boatGlow(ctx: Ctx) {
  glow(ctx, 830, 648, 120, '#ffb35e', 0.75);
  glow(ctx, 830, 648, 26, '#fff2cc', 0.95);
  glow(ctx, 820, 756, 130, '#ff9c4e', 0.28, 0.3);
}

const bob = (t: number) => ({ x: Math.sin(t * 0.13) * 20, y: Math.sin(t * 0.47) * 7 + Math.sin(t * 0.29) * 4, turn: Math.sin(t * 0.39) * 0.03 });

export const dream: SceneDef = {
  id: 'dream',
  focusY: 0.5,
  palettes: {
    day: palette({
      ambient: '#b8a9c4', fog: '#e8c9d6', rim: '#fff0d8', sunPos: [MOON[0], MOON[1]], stars: 0.35, gas: 0.4, lamp: 0.14,
      skyTop: '#486199', skyMid: '#8683b8', skyLow: '#d9a9ae', gasA: '#e08aa6', gasB: '#6f9fd8', moonTint: '#fff3e6', halo: '#8f7468',
      cloudLight: '#efdcd6', cloudShade: '#7d78b0', horizon: '#dfb4b6', dustA: '#fff2cf', dustB: '#ffc4dc',
    }),
    sunset: palette({
      ambient: '#94708f', fog: '#d97f95', rim: '#ffd2a0', sunPos: [MOON[0], MOON[1]], stars: 0.6, gas: 0.7, lamp: 0.55,
      skyTop: '#2a2460', skyMid: '#8a4588', skyLow: '#e0806f', gasA: '#d95f78', gasB: '#6a54c4', moonTint: '#ffdcb8', halo: '#a85f58',
      cloudLight: '#f0ab92', cloudShade: '#553372', horizon: '#d97f7c', dustA: '#ffd98f', dustB: '#ff9bb4',
    }),
    night: palette({
      ambient: '#5a5c94', fog: '#2a2a66', rim: '#c4d4ff', sunPos: [MOON[0], MOON[1]], stars: 1, gas: 1, lamp: 0.9,
      skyTop: '#060720', skyMid: '#151448', skyLow: '#3b3a86', gasA: '#5a3fb0', gasB: '#1f78a8', moonTint: '#eef0ff', halo: '#8ea6f4',
      cloudLight: '#a3b0ea', cloudShade: '#211f58', horizon: '#4a4b9c', dustA: '#cfe0ff', dustB: '#f0b9ff',
    }),
  },
  lights: (f) => [
    { x: 830, y: 650, radius: 230, color: [1, 0.68, 0.36], power: 1.1 },
    { x: MOON[0], y: MOON[1], radius: 1100, color: f.color('halo'), power: 0.5 + 0.35 * f.on('dream.moon') },
  ],
  drawables: [
    pass(FULL, 0.02, NEBULA, {
      uniforms: (f) => ({
        uTop: f.color('skyTop'), uMid: f.color('skyMid'), uLow: f.color('skyLow'), uGasA: f.color('gasA'), uGasB: f.color('gasB'),
        uStars: f.num('stars'), uGas: f.num('gas'), uTwinkle: f.on('dream.stars'), uMoonPos: f.vec('sunPos'),
      }),
    }),
    sprite([400, 110, 520, 230], 0.05, whale, {
      emissive: true, additive: true, object: 'stars',
      alpha: (f) => 0.5 + 0.35 * f.on('dream.stars') + 0.25 * f.hover('stars') + 0.06 * Math.sin(f.t * 0.6),
      move: (f) => ({ y: Math.sin(f.t * 0.17) * 9, turn: Math.sin(f.t * 0.11) * 0.02 }),
    }),
    sprite([-60, -60, 120, 120], 0.05, flare, {
      emissive: true, additive: true,
      alpha: (f) => {
        const e = f.last('star');
        return e.ago > 6 ? 0 : clamp(e.ago * 5) * Math.exp(-e.ago * 0.75) * (0.5 + e.strength);
      },
      move: (f) => {
        const [x, y] = WHALE[f.last('star').index % WHALE.length]!;
        return { x, y: y + Math.sin(f.t * 0.17) * 9 };
      },
    }),
    sprite([MOON[0] - 500, MOON[1] - 500, 1000, 1000], 0.07, moonHalo, { emissive: true, additive: true, detail: 0.35, tint: (f) => f.color('halo'), alpha: (f) => 0.55 + 0.4 * f.on('dream.moon') + 0.2 * f.hover('moon') + 0.04 * Math.sin(f.t * 0.5) }),
    sprite([MOON[0] - 190, MOON[1] - 190, 380, 380], 0.07, moon, { emissive: true, object: 'moon', tint: (f) => f.color('moonTint'), alpha: () => 1 }),
    ...ORBS.map((o, i) =>
      pass([o.at[0] - o.at[2] * 3, o.at[1] - o.at[2] * 3, o.at[2] * 6, o.at[2] * 6], 0.16 + i * 0.04, ORB, {
        uniforms: (f) => ({
          uColor: o.color, uDark: o.dark, uCentre: [o.at[0], o.at[1] + Math.sin(f.t * 0.31 + i * 2) * 6], uMoonPos: f.vec('sunPos'),
          uRadius: o.at[2], uGrain: o.grain, uOn: f.on(o.id), uRing: o.ring, uHover: f.hover(o.key),
        }),
      })),
    pass([-70, 540, 1740, 520], 0.2, CLOUDSEA, {
      uniforms: (f) => ({ uLight: f.color('cloudLight'), uShade: f.color('cloudShade'), uHorizonCol: f.color('horizon'), uMoonPos: f.vec('sunPos'), uFlow: f.on('dream.clouds'), uBank: 0, uBoat: 0, uHover: f.hover('clouds') }),
    }),
    {
      kind: 'particles', depth: 0.3, shader: RIBBON, count: 420, additive: true, amount: (f) => 0.4 + 0.6 * f.power('dream.motes'),
      uniforms: (f) => ({ uA: [840, 640], uB: [560, 330], uC: [1010, 400], uColorA: f.color('dustA'), uColorB: f.color('dustB'), uSpread: 64, uOn: Math.max(f.on('dream.motes'), 0.4 * f.hover('motes')) }),
    },
    sprite([580, 590, 280, 190], 0.4, boat, { rim: 0.6, move: (f) => bob(f.t) }),
    sprite([690, 500, 280, 300], 0.4, boatGlow, { emissive: true, additive: true, detail: 0.6, move: (f) => bob(f.t), alpha: (f) => f.num('lamp') * (1 + 0.08 * Math.sin(f.t * 1.7)) }),
    pass([-70, 640, 1740, 420], 0.62, CLOUDSEA, {
      uniforms: (f) => ({ uLight: f.color('cloudLight'), uShade: f.color('cloudShade'), uHorizonCol: f.color('horizon'), uMoonPos: f.vec('sunPos'), uFlow: f.on('dream.clouds'), uBank: 1, uBoat: 716 + bob(f.t).x, uHover: f.hover('clouds') }),
    }),
  ],
  objects: [
    ...ORBS.map((o, i) => ({
      id: o.key, action: { sound: o.id }, anchor: [o.at[0], o.at[1] - o.at[2] - 14] as [number, number], depth: 0.16 + i * 0.04,
      areas: [{ ellipse: [o.at[0], o.at[1], o.at[2] * 1.5, o.at[2] * 1.5] as [number, number, number, number] }],
    })),
    { id: 'moon', action: { sound: 'dream.moon' }, anchor: [MOON[0], MOON[1] - 172], depth: 0.07, areas: [{ ellipse: [MOON[0], MOON[1], MOON[2] + 8, MOON[2] + 8] }] },
    { id: 'stars', action: { sound: 'dream.stars' }, anchor: [640, 156], depth: 0.05, areas: [{ ellipse: [650, 226, 226, 78] }] },
    { id: 'motes', action: { sound: 'dream.motes' }, anchor: [742, 416], depth: 0.3, areas: [{ ellipse: [752, 470, 180, 142] }] },
    { id: 'clouds', action: { sound: 'dream.clouds' }, anchor: [1010, 772], depth: 0.4, areas: [{ rect: [-80, 624, 1760, 440] }] },
  ],
};

