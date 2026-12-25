import { blend, fade, type RGB } from '../core/color';
import { clamp, fbm2, noise1 } from '../core/math';
import { Rng } from '../core/random';
import { DUST, EMBERS, FLAME, STEAM } from '../engine/shaders/small';
import { SNOW } from '../engine/shaders/weather';
import { AURORA, FROST, GABLE } from '../engine/shaders/winter';
import { FULL, type Frame, type SceneDef } from '../engine/types';
import { glow, horizontalWash, plank, roundRect, smoothPath, texture, verticalWash, type Ctx } from '../paint/brush';
import { conifer, fillLand, ridge, rock } from '../paint/nature';
import { flicker, palette, pass, skyPass, sprite } from './helpers';

const HEARTH = { x: 262, floor: 806 };
const LANTERN: [number, number] = [800, 398];
const storm = (f: Frame) => f.power('cabin.storm');
const fireLevel = (f: Frame) => f.on('cabin.fire') * (0.45 + 0.7 * f.power('cabin.fire'));

// --- outside --------------------------------------------------------------------

function mountains(ctx: Ctx) {
  const rng = new Rng(6);
  const crest = (x: number) => {
    const peak = (c: number, w: number, h: number) => h * Math.max(0, 1 - Math.abs(x - c) / w);
    return 520 - Math.max(peak(640, 330, 250), peak(1010, 360, 214), peak(860, 200, 176)) - 40 * (fbm2(x / 60, 3, 4, 2) - 0.5) - 26;
  };
  fillLand(ctx, 160, 1440, 640, crest, '#6e83ad');
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(160, 640);
  for (let x = 160; x <= 1440; x += 3) ctx.lineTo(x, crest(x));
  ctx.lineTo(1440, 640);
  ctx.clip();
  // Each short stroke picks sun or shade from the slope it lies on.
  for (let i = 0; i < 9000; i++) {
    const x = rng.range(170, 1430);
    const top = crest(x);
    const y = top + Math.pow(rng.next(), 1.3) * 230;
    const n = fbm2(x / 42 + y / 120, y / 46, 3, 7);
    const sunny = clamp(0.5 + (n - 0.5) * 3.4 + (crest(x + 9) - crest(x - 9)) * -0.028);
    ctx.strokeStyle = blend('#4d608f', '#f4f8ff', sunny, 0.5);
    ctx.lineWidth = rng.range(1.5, 4.6);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + rng.range(-9, 9), y + rng.range(5, 17));
    ctx.stroke();
  }
  ctx.restore();
}

function pines(ctx: Ctx, seed: number, base: number, count: number, size: [number, number], gap: number, dark: string, light: string) {
  const rng = new Rng(seed);
  const line = ridge(seed, base, 26, 210);
  fillLand(ctx, 150, 1450, 760, line, '#c5d5f0');
  const xs = Array.from({ length: count }, () => rng.range(170, 1430)).filter((x) => Math.abs(x - 790) > gap).sort(() => rng.next() - 0.5);
  for (const x of xs) {
    const h = rng.range(...size);
    conifer(ctx, rng, x, line(x) + 9, h, h * rng.range(0.4, 0.52), { dark, light, trunk: '#3a3040', snow: '#f1f6ff', lit: x < 800 ? 1 : -1, detail: 0.85 });
  }
}

function snowfield(ctx: Ctx) {
  const rng = new Rng(20);
  const line = (x: number) => 628 + 12 * Math.sin(x / 150) + 8 * Math.sin(x / 61 + 1);
  const g = ctx.createLinearGradient(0, 615, 0, 730);
  g.addColorStop(0, '#f3f8ff');
  g.addColorStop(1, '#b3c5e6');
  fillLand(ctx, 150, 1450, 760, line, g);
  for (let i = 0; i < 70; i++) {
    const x = rng.range(180, 1420);
    glow(ctx, x, line(x) + rng.range(12, 80), rng.range(30, 90), rng.chance(0.5) ? '#ffffff' : '#7f98cc', 0.35, 0.18);
  }
  // Somebody walked out to the trees and has not hurried back.
  for (let i = 0; i < 17; i++) {
    const p = i / 16;
    const x = 742 + 60 * p + 34 * Math.sin(p * 4) + (i % 2 ? 5 : -5) * (1 - p * 0.6);
    const y = 704 - 70 * p;
    ctx.fillStyle = 'rgba(82,104,156,0.6)';
    ctx.beginPath();
    ctx.ellipse(x, y, 6 * (1 - p * 0.62), 3 * (1 - p * 0.62), 0.2, 0, 7);
    ctx.fill();
  }
  // Snow heaped against the glass.
  const drift = (x: number) => 684 + 16 * noise1(x / 90, 4) - 20 * Math.exp(-(((x - 300) / 120) ** 2)) - 22 * Math.exp(-(((x - 1290) / 130) ** 2));
  const d = ctx.createLinearGradient(0, 660, 0, 730);
  d.addColorStop(0, '#ffffff');
  d.addColorStop(1, '#9db2dc');
  fillLand(ctx, 150, 1450, 760, drift, d);
}

// --- inside ---------------------------------------------------------------------

const [AX, AY] = GABLE.apex;
const [LX, LY] = GABLE.left;
const SLOPE = Math.atan2(LY - AY, LX - AX);
const RAFTER = Math.hypot(LX - AX, LY - AY);

function shell(ctx: Ctx) {
  const rng = new Rng(33);
  ctx.fillStyle = '#4b2f26';
  ctx.fillRect(-60, -50, 1720, 1100);
  for (const flip of [1, -1]) {
    ctx.save();
    ctx.translate(AX, AY);
    ctx.scale(flip, 1);
    ctx.rotate(SLOPE);
    // Boards follow the roofline, each one a little further into the dark.
    for (let i = 0; i < 15; i++) {
      const w = 54;
      let at = -260 + rng.range(-90, 0);
      while (at < RAFTER + 520) {
        const len = rng.range(280, 620);
        plank(ctx, rng, at, 22 + i * w, len, w, '#5b3627', '#c08a57');
        at += len;
      }
    }
    // Rafters, with the shadow each one casts on the boards behind.
    for (const [offset, width] of [[0, 44], [330, 50], [690, 58]] as const) {
      verticalWash(ctx, -300, offset + width, RAFTER + 900, 40, [[0, 'rgba(20,8,16,0.6)'], [1, 'rgba(20,8,16,0)']]);
      plank(ctx, rng, -300, offset, RAFTER + 900, width, '#6b4230', '#d6a069');
      ctx.fillStyle = 'rgba(255,225,180,0.28)';
      ctx.fillRect(-300, offset, RAFTER + 900, 2.4);
    }
    ctx.restore();
  }
  // Under the window: a low wall of stacked logs.
  for (let i = 0; i < 3; i++) {
    const y = 700 + i * 24;
    plank(ctx, rng, -60, y, 1720, 25, '#5b3627', '#b98350');
    verticalWash(ctx, -60, y, 1720, 25, [[0, 'rgba(255,220,170,0.18)'], [0.4, 'rgba(0,0,0,0)'], [1, 'rgba(18,6,16,0.6)']]);
  }
  // Cut the glass out.
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.fillStyle = '#000000';
  ctx.beginPath();
  ctx.moveTo(AX, AY);
  ctx.lineTo(LX, LY);
  ctx.lineTo(GABLE.right[0], GABLE.right[1]);
  ctx.fill();
  ctx.restore();
  // Tie beam and posts.
  const y = 286;
  const half = ((y - AY) / (LY - AY)) * (AX - LX);
  for (const x of [614, 986]) plank(ctx, rng, x - 9, y, 18, LY - y, '#6b4230', '#d6a069');
  plank(ctx, rng, AX - half - 12, y - 15, half * 2 + 24, 30, '#6b4230', '#d6a069');
  plank(ctx, rng, AX - 8, AY, 16, y - AY, '#6b4230', '#d6a069');
  plank(ctx, rng, LX - 40, LY - 6, 1386 - LX + 80, 22, '#7a4d36', '#e3b27a');
  texture(ctx, rng, -60, -50, 1720, 830, 0.06, 2.6);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  glow(ctx, -80, -60, 620, '#12081a', 0.6, 0.8);
  glow(ctx, 1680, -60, 620, '#12081a', 0.6, 0.8);
  ctx.restore();
}

function floor(ctx: Ctx) {
  const rng = new Rng(45);
  const top = 768;
  const spread = (x: number, y: number) => 800 + (x - 800) * (0.62 + 1.05 * ((y - top) / 290));
  for (let i = 0; i < 27; i++) {
    const x0 = -760 + i * 116;
    const x1 = x0 + 116;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(spread(x0, top), top);
    ctx.lineTo(spread(x1, top), top);
    ctx.lineTo(spread(x1, 1060), 1060);
    ctx.lineTo(spread(x0, 1060), 1060);
    ctx.fillStyle = blend('#50301f', '#b27a49', rng.range(0.25, 0.62));
    ctx.fill();
    ctx.clip();
    for (let k = 0; k < 34; k++) {
      const gx = rng.range(x0, x1);
      ctx.strokeStyle = blend('#341d18', '#dba56c', rng.next(), rng.range(0.1, 0.36));
      ctx.lineWidth = rng.range(0.7, 2.6);
      ctx.beginPath();
      ctx.moveTo(spread(gx, top), top);
      ctx.quadraticCurveTo(spread(gx, 900) + rng.range(-8, 8), 900, spread(gx, 1060), 1060);
      ctx.stroke();
    }
    // Board ends and nail heads.
    const cut = rng.range(800, 1000);
    ctx.fillStyle = 'rgba(24,8,14,0.55)';
    ctx.fillRect(spread(x0, cut), cut, spread(x1, cut) - spread(x0, cut), 2.2);
    for (const nx of [0.18, 0.82]) {
      ctx.beginPath();
      ctx.arc(spread(x0 + 116 * nx, cut + 8), cut + 9, 1.8, 0, 7);
      ctx.fill();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(24,8,14,0.65)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(spread(x1, top), top);
    ctx.lineTo(spread(x1, 1060), 1060);
    ctx.stroke();
  }
  verticalWash(ctx, -60, top, 1720, 60, [[0, 'rgba(16,6,20,0.7)'], [1, 'rgba(16,6,20,0)']]);
}

function rug(ctx: Ctx) {
  const rng = new Rng(8);
  const cx = 770;
  const cy = 926;
  glow(ctx, cx, cy + 12, 400, '#160a16', 0.55, 0.26);
  const bands = ['#8f3b34', '#e2c79a', '#46586b', '#c9834e', '#7a2f33', '#e2c79a', '#50687a', '#8f3b34', '#d8b27c'];
  for (let i = 0; i < bands.length; i++) {
    const k = 1 - i / bands.length;
    ctx.fillStyle = bands[i]!;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 332 * k, 84 * k, 0, 0, 7);
    ctx.fill();
    // Braided stitches.
    const n = Math.floor(230 * k);
    for (let s = 0; s < n; s++) {
      const a = (s / n) * Math.PI * 2;
      const r = k - 0.055;
      ctx.strokeStyle = s % 2 ? 'rgba(255,240,215,0.2)' : 'rgba(30,8,20,0.26)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * 332 * (r + 0.045), cy + Math.sin(a) * 84 * (r + 0.045));
      ctx.lineTo(cx + Math.cos(a + 0.03) * 332 * (r - 0.045), cy + Math.sin(a + 0.03) * 84 * (r - 0.045));
      ctx.stroke();
    }
  }
  for (let i = 0; i < 420; i++) {
    const a = rng.range(0, 6.28);
    ctx.strokeStyle = 'rgba(226,199,154,0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * 330, cy + Math.sin(a) * 83);
    ctx.lineTo(cx + Math.cos(a) * 343, cy + Math.sin(a) * 87 + 2);
    ctx.stroke();
  }
}

function hearthStone(ctx: Ctx) {
  const rng = new Rng(60);
  const { x, floor: fy } = HEARTH;
  const stone = { dark: '#352f3a', mid: '#7b716f', light: '#cdbfae' };
  const inside = (px: number, py: number) => {
    // Chimney breast, widening into the hearth below the mantel.
    const half = py < 548 ? 92 : 176;
    return Math.abs(px - x) < half;
  };
  ctx.fillStyle = '#4d4448';
  ctx.fillRect(x - 96, -60, 192, 620);
  ctx.fillRect(x - 180, 548, 360, fy - 548 + 16);
  const lay = (y0: number, y1: number, half: number) => {
    for (let y = y0; y < y1; y += 41) {
      let px = x - half + rng.range(-26, 4);
      while (px < x + half) {
        const w = rng.range(42, 80);
        const mid = px + w / 2;
        if (inside(mid, y)) {
          rock(ctx, rng, clamp(mid, x - half + w * 0.42, x + half - w * 0.42), y + 20, w * 0.58, 24.5, {
            ...stone, mid: blend('#6a6266', '#93836f', rng.next()).replace(/rgba\((\d+),(\d+),(\d+).*/, (_, r, g, b) => `#${[r, g, b].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`),
          });
        }
        px += w - 1;
      }
    }
  };
  lay(-58, 520, 94);
  lay(566, fy - 8, 178);
  // The firebox: an arch of soot.
  ctx.beginPath();
  ctx.moveTo(x - 104, fy);
  ctx.lineTo(x - 104, 672);
  ctx.quadraticCurveTo(x - 98, 612, x, 608);
  ctx.quadraticCurveTo(x + 98, 612, x + 104, 672);
  ctx.lineTo(x + 104, fy);
  ctx.closePath();
  ctx.fillStyle = '#171219';
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 7; i++) for (let k = 0; k < 8; k++) {
    ctx.fillStyle = blend('#241a20', '#4a3532', rng.next(), 0.8);
    roundRect(ctx, x - 106 + k * 29 + (i % 2) * 14, 618 + i * 26, 26, 22, 3);
    ctx.fill();
  }
  verticalWash(ctx, x - 104, 604, 208, 120, [[0, 'rgba(8,4,10,0.95)'], [1, 'rgba(8,4,10,0.2)']]);
  ctx.restore();
  // Arch stones.
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI + (i / 10) * Math.PI;
    ctx.save();
    ctx.translate(x + Math.cos(a) * 112, 676 + Math.sin(a) * 74);
    ctx.rotate(a + Math.PI / 2);
    rock(ctx, rng, 0, 0, 24, 18, stone);
    ctx.restore();
  }
  // Mantel beam and hearth slab.
  verticalWash(ctx, x - 196, 566, 392, 34, [[0, 'rgba(12,4,14,0.65)'], [1, 'rgba(12,4,14,0)']]);
  plank(ctx, rng, x - 206, 528, 412, 38, '#5a3524', '#c98f58');
  ctx.fillStyle = '#4b444c';
  roundRect(ctx, x - 216, fy, 432, 26, 7);
  ctx.fill();
  verticalWash(ctx, x - 216, fy, 432, 10, [[0, '#a2968f'], [1, 'rgba(120,108,108,0)']]);
  glow(ctx, x, fy + 34, 260, '#120816', 0.7, 0.1);
}

function mantelThings(ctx: Ctx) {
  const rng = new Rng(77);
  const { x } = HEARTH;
  const y = 528;
  // Fir garland with red berries, laid along the beam.
  for (let i = 0; i < 520; i++) {
    const px = rng.range(x - 200, x + 200);
    const droop = 16 + 15 * Math.abs(Math.sin((px - x) / 63));
    const py = y + rng.range(-5, droop);
    ctx.strokeStyle = blend('#1f3a2c', '#6d9660', rng.next(), 0.9);
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + rng.range(-13, 13), py + rng.range(-3, 11));
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const px = rng.range(x - 192, x + 192);
    const py = y + rng.range(2, 22);
    ctx.fillStyle = '#b5382f';
    ctx.beginPath();
    ctx.arc(px, py, 3.6, 0, 7);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,200,0.8)';
    ctx.fillRect(px - 1.6, py - 1.8, 1.3, 1.3);
  }
  // Copper kettle, two jars, a carved bird.
  const copper = ctx.createLinearGradient(x + 92, 0, x + 168, 0);
  copper.addColorStop(0, '#8d4a30');
  copper.addColorStop(0.35, '#eaa071');
  copper.addColorStop(1, '#6b3324');
  ctx.fillStyle = copper;
  ctx.beginPath();
  ctx.moveTo(x + 100, y);
  ctx.bezierCurveTo(x + 84, y - 46, x + 108, y - 58, x + 130, y - 58);
  ctx.bezierCurveTo(x + 154, y - 58, x + 176, y - 44, x + 160, y);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + 162, y - 24);
  ctx.quadraticCurveTo(x + 184, y - 30, x + 188, y - 50);
  ctx.quadraticCurveTo(x + 178, y - 46, x + 160, y - 40);
  ctx.fill();
  ctx.strokeStyle = '#3f2a28';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(x + 130, y - 58, 27, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  for (const [dx, w, h, c] of [[-176, 34, 52, '#5f7f88'], [-134, 26, 36, '#c7a46a']] as const) {
    horizontalWash(ctx, x + dx, y - h, w, h, [[0, blend(c, '#ffffff', 0.25)], [0.4, c], [1, blend(c, '#170a1c', 0.5)]]);
    ctx.fillStyle = '#6b4a34';
    ctx.fillRect(x + dx + 2, y - h - 7, w - 4, 8);
  }
  ctx.fillStyle = '#e4d3b7';
  ctx.beginPath();
  ctx.moveTo(x - 74, y);
  ctx.bezierCurveTo(x - 92, y - 26, x - 66, y - 34, x - 52, y - 28);
  ctx.quadraticCurveTo(x - 46, y - 48, x - 32, y - 40);
  ctx.lineTo(x - 21, y - 36);
  ctx.lineTo(x - 33, y - 31);
  ctx.quadraticCurveTo(x - 34, y - 6, x - 52, y);
  ctx.fill();
}

function logs(ctx: Ctx) {
  const rng = new Rng(13);
  const { x, floor: fy } = HEARTH;
  const log = (x0: number, y0: number, len: number, r: number, angle: number) => {
    ctx.save();
    ctx.translate(x0, y0);
    ctx.rotate(angle);
    plank(ctx, rng, 0, -r, len, r * 2, '#2d1c1a', '#7c5237');
    verticalWash(ctx, 0, -r, len, r * 2, [[0, 'rgba(255,190,130,0.14)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(10,4,8,0.7)']]);
    ctx.fillStyle = '#c0935f';
    ctx.beginPath();
    ctx.ellipse(len, 0, r * 0.45, r, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = 'rgba(92,52,34,0.8)';
    for (const k of [0.35, 0.68]) {
      ctx.beginPath();
      ctx.ellipse(len, 0, r * 0.45 * k, r * k, 0, 0, 7);
      ctx.stroke();
    }
    ctx.restore();
  };
  log(x - 76, fy - 14, 146, 12, 0.02);
  log(x - 60, fy - 20, 126, 11, -0.22);
  log(x - 66, fy - 40, 128, 11, 0.24);
  // The grate.
  ctx.strokeStyle = '#19141c';
  ctx.lineWidth = 5;
  for (let i = -3; i <= 3; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 25, fy);
    ctx.lineTo(x + i * 25, fy - 20);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(x - 88, fy - 5);
  ctx.lineTo(x + 88, fy - 5);
  ctx.stroke();
}

function woodpile(ctx: Ctx) {
  const rng = new Rng(27);
  glow(ctx, 520, 838, 100, '#120816', 0.6, 0.18);
  const rows = [5, 4, 3, 1];
  rows.forEach((n, r) => {
    for (let i = 0; i < n; i++) {
      const cx = 470 + i * 29 + r * 14 + rng.range(-2, 2);
      const cy = 822 - r * 25;
      const s = rng.range(13, 15.5);
      ctx.fillStyle = '#3e2822';
      ctx.beginPath();
      ctx.arc(cx, cy, s, 0, 7);
      ctx.fill();
      ctx.fillStyle = blend('#a9784a', '#e0b57e', rng.next());
      ctx.beginPath();
      ctx.arc(cx, cy, s - 2.6, 0, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110,66,40,0.6)';
      ctx.lineWidth = 1;
      for (const k of [0.3, 0.6, 0.85]) {
        ctx.beginPath();
        ctx.arc(cx + 1, cy, (s - 3) * k, 0, 7);
        ctx.stroke();
      }
    }
  });
}

function armchair(ctx: Ctx) {
  const rng = new Rng(50);
  glow(ctx, 1262, 912, 240, '#120816', 0.75, 0.17);
  const cloth = { dark: '#3a2530', mid: '#7d3f3d', light: '#c9785c' };
  const shape = (pts: [number, number][], c: string) => {
    smoothPath(ctx, pts, true);
    ctx.fillStyle = c;
    ctx.fill();
  };
  ctx.fillStyle = '#4a2c20';
  for (const [x, y] of [[1138, 884], [1386, 884], [1170, 866]] as const) ctx.fillRect(x, y, 13, 34);
  // Wing back.
  ctx.save();
  shape([[1168, 850], [1150, 700], [1160, 566], [1210, 522], [1300, 516], [1380, 540], [1404, 620], [1398, 860]], cloth.mid);
  ctx.clip();
  horizontalWash(ctx, 1140, 500, 280, 400, [[0, fade(cloth.light, 0.75)], [0.4, 'rgba(0,0,0,0)'], [1, fade(cloth.dark, 0.95)]]);
  for (const [bx, by] of [[1212, 590], [1262, 584], [1312, 592], [1236, 638], [1288, 638], [1212, 688], [1262, 688], [1312, 690]] as const) {
    glow(ctx, bx, by, 26, '#2a1420', 0.65);
    ctx.fillStyle = cloth.light;
    ctx.beginPath();
    ctx.arc(bx, by, 3.4, 0, 7);
    ctx.fill();
  }
  ctx.restore();
  // Seat, then the two rolled arms.
  ctx.save();
  shape([[1150, 800], [1190, 762], [1330, 762], [1376, 800], [1376, 868], [1150, 868]], blend(cloth.mid, cloth.light, 0.25));
  ctx.clip();
  verticalWash(ctx, 1140, 750, 250, 130, [[0, 'rgba(255,190,150,0.22)'], [0.5, 'rgba(0,0,0,0)'], [1, fade(cloth.dark, 0.9)]]);
  ctx.restore();
  for (const [x0, w, lit] of [[1116, 62, 1], [1350, 72, 0]] as const) {
    ctx.save();
    shape([[x0, 742], [x0 + w * 0.5, 712], [x0 + w, 742], [x0 + w - 5, 896], [x0 + 5, 896]], cloth.mid);
    ctx.clip();
    horizontalWash(ctx, x0, 700, w, 210, lit ? [[0, fade(cloth.light, 0.9)], [1, fade(cloth.dark, 0.5)]] : [[0, fade(cloth.light, 0.25)], [1, fade(cloth.dark, 0.95)]]);
    ctx.restore();
    ctx.strokeStyle = fade(cloth.light, 0.5);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x0 + w * 0.5, 746, w * 0.3, 0, 7);
    ctx.stroke();
  }
  // A knitted blanket thrown over the back.
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(1246, 510);
  ctx.quadraticCurveTo(1310, 500, 1386, 530);
  ctx.quadraticCurveTo(1420, 640, 1410, 790);
  ctx.quadraticCurveTo(1356, 806, 1306, 784);
  ctx.quadraticCurveTo(1292, 640, 1246, 510);
  ctx.fillStyle = '#d9c8a8';
  ctx.fill();
  ctx.clip();
  for (let row = 0; row < 34; row++) {
    for (let col = 0; col < 24; col++) {
      const px = 1238 + col * 8 + row * 0.9;
      const py = 504 + row * 9 + Math.sin(col * 0.4) * 5;
      const stripe = row % 11 < 2 ? '#a8483c' : row % 11 === 5 ? '#4f6a78' : '#efe0c2';
      ctx.strokeStyle = blend(stripe, '#3a2530', rng.range(0.02, 0.24) + col * 0.013, 0.85);
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px + 4, py + 6);
      ctx.lineTo(px + 8, py);
      ctx.stroke();
    }
  }
  ctx.restore();
  for (let i = 0; i < 15; i++) {
    ctx.strokeStyle = '#d9c8a8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(1308 + i * 7, 785 + Math.sin(i / 4) * 9);
    ctx.lineTo(1307 + i * 7 + rng.range(-2, 2), 806 + Math.sin(i / 4) * 9);
    ctx.stroke();
  }
  // Side table: a stump, a book, something hot.
  glow(ctx, 1038, 890, 90, '#120816', 0.7, 0.18);
  plank(ctx, rng, 1000, 816, 78, 74, '#3f2a22', '#8f6a4a');
  ctx.fillStyle = '#d0a470';
  ctx.beginPath();
  ctx.ellipse(1039, 816, 43, 13, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,66,40,0.55)';
  ctx.lineWidth = 1.2;
  for (const k of [0.3, 0.55, 0.8]) {
    ctx.beginPath();
    ctx.ellipse(1039, 816, 43 * k, 13 * k, 0, 0, 7);
    ctx.stroke();
  }
  ctx.fillStyle = '#38566a';
  ctx.save();
  ctx.translate(1022, 808);
  ctx.rotate(-0.06);
  ctx.fillRect(-20, -7, 42, 10);
  ctx.fillStyle = '#efe3cb';
  ctx.fillRect(-18, -4.6, 39, 5);
  ctx.restore();
  horizontalWash(ctx, 1048, 784, 24, 27, [[0, '#f3e6d0'], [0.4, '#d8c3a4'], [1, '#8b6f62']]);
  ctx.strokeStyle = '#c9b292';
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.arc(1074, 797, 7, -1.3, 1.3);
  ctx.stroke();
  ctx.fillStyle = '#5b2f1e';
  ctx.beginPath();
  ctx.ellipse(1060, 785, 11, 3, 0, 0, 7);
  ctx.fill();
}

function lanternBody(ctx: Ctx) {
  const [x, y] = LANTERN;
  ctx.strokeStyle = '#2f2830';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(x, 300);
  ctx.lineTo(x, y - 34);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y - 26, 13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = '#3b323a';
  ctx.beginPath();
  ctx.moveTo(x - 25, y - 14);
  ctx.lineTo(x - 11, y - 31);
  ctx.lineTo(x + 11, y - 31);
  ctx.lineTo(x + 25, y - 14);
  ctx.fill();
  roundRect(ctx, x - 23, y + 32, 46, 9, 3);
  ctx.fill();
  verticalWash(ctx, x - 18, y - 14, 36, 47, [[0, '#ffe9b8'], [1, '#ffc26e']]);
  ctx.strokeStyle = '#3b323a';
  ctx.lineWidth = 3;
  ctx.strokeRect(x - 18, y - 14, 36, 47);
  ctx.beginPath();
  ctx.moveTo(x, y - 14);
  ctx.lineTo(x, y + 33);
  ctx.stroke();
}

function lanternGlow(ctx: Ctx) {
  const [x, y] = LANTERN;
  glow(ctx, x, y + 8, 200, '#ff9d45', 0.34);
  glow(ctx, x, y + 8, 44, '#ffe3a6', 0.75);
}

function fireGlow(ctx: Ctx) {
  const { x, floor: fy } = HEARTH;
  glow(ctx, x, fy - 40, 210, '#ff7a26', 0.55, 0.9);
  glow(ctx, x + 60, fy + 70, 460, '#ff8836', 0.42, 0.24);
}

function emberBed(ctx: Ctx) {
  const rng = new Rng(2);
  const { x, floor: fy } = HEARTH;
  for (let i = 0; i < 130; i++) {
    const px = x + rng.gauss() * 62;
    ctx.fillStyle = rng.pick(['#ff7b2e', '#ffb14e', '#e2431f', '#ffd68a']);
    ctx.beginPath();
    ctx.ellipse(px, fy - 6 - rng.range(0, 9), rng.range(1.5, 5), rng.range(1, 3), 0, 0, 7);
    ctx.fill();
  }
  glow(ctx, x, fy - 8, 86, '#ff5a1c', 0.6, 0.35);
}

const fireColor: RGB = [1, 0.52, 0.2];

export const cabin: SceneDef = {
  id: 'cabin',
  focusY: 0.62,
  palettes: {
    day: palette({
      ambient: '#b9b4ba', window: '#dfe9f7', windowPower: 0.55, fog: '#d9e4f1', rim: '#ffffff', ice: '#f4f9ff', aurora: 0,
      skyTop: '#8eabc8', skyMid: '#b9cddf', skyLow: '#e3e7ea', sun: '#fff8e6', sunPos: [930, 130], sunSize: 24, disc: 0.55, moon: 0, stars: 0,
      snow: '#ffffff', outside: '#e4edf8',
    }),
    sunset: palette({
      ambient: '#5f5570', window: '#9fa6e2', windowPower: 0.5, fog: '#8f8cc0', rim: '#ffd0b4', ice: '#dfe2ff', aurora: 0.05,
      skyTop: '#2c3a70', skyMid: '#7f74ae', skyLow: '#f2a99a', sun: '#ffe0c0', sunPos: [700, 420], sunSize: 24, disc: 0.55, moon: 0, stars: 0.35,
      snow: '#ece8ff', outside: '#9d9cd0',
    }),
    night: palette({
      ambient: '#33304a', window: '#6486cf', windowPower: 0.42, fog: '#1f3560', rim: '#a8c8f8', ice: '#b8d2f7', aurora: 0.6,
      skyTop: '#050c26', skyMid: '#0f2350', skyLow: '#2b5078', sun: '#e8f1ff', sunPos: [886, 118], sunSize: 24, disc: 1, moon: 1, stars: 1,
      snow: '#dbe7ff', outside: '#86a2e0',
    }),
  },
  overcast: (f) => storm(f) * 0.8,
  lights: (f) => {
    const fire = fireLevel(f) * flicker(f.t);
    return [
      { x: 800, y: 380, radius: 1000, color: f.color('window'), power: f.num('windowPower') },
      { x: LANTERN[0], y: LANTERN[1] + 20, radius: 780, color: [1, 0.68, 0.36], power: 0.85 + 0.05 * Math.sin(f.t * 1.9) },
      { x: HEARTH.x + 20, y: HEARTH.floor - 70, radius: 1250, color: fireColor, power: 0.12 + fire * 1.55 },
      { x: HEARTH.x, y: HEARTH.floor - 50, radius: 330, color: fireColor, power: 0.25 + fire * 1.3 },
    ];
  },
  drawables: [
    skyPass(560, { target: 'back' }, storm),
    pass([160, -60, 1280, 520], 0.02, AURORA, {
      target: 'back', additive: true, alpha: (f) => f.num('aurora') * (1 - 0.85 * storm(f)),
      uniforms: () => ({ uColorA: [0.25, 0.95, 0.62], uColorB: [0.42, 0.3, 0.95] }),
    }),
    sprite([160, 220, 1280, 420], 0.05, mountains, { target: 'back', fog: 0.34, lit: 0, tint: (f) => f.color('outside') }),
    sprite([150, 330, 1300, 430], 0.09, (c) => pines(c, 4, 590, 70, [70, 130], 40, '#2c4656', '#5f8388'), { target: 'back', fog: 0.42, lit: 0, tint: (f) => f.color('outside') }),
    {
      kind: 'particles', target: 'back', depth: 0.1, shader: SNOW, count: 420, amount: (f) => 0.22 + 0.78 * Math.max(f.power('cabin.snow'), storm(f) * 0.7),
      uniforms: (f) => ({ uBox: [150, -70, 1300, 800], uColor: f.color('snow'), uFall: 62, uDrift: 0.12, uSize: 2 }),
    },
    sprite([130, 200, 1340, 560], 0.13, (c) => pines(c, 9, 640, 30, [190, 330], 190, '#1f3a44', '#4f7a74'), {
      target: 'back', object: 'pines', fog: 0.12, lit: 0.15, rim: 0.12, tint: (f) => f.color('outside'),
      sway: { amount: 17, grip: 1.6, speed: 0.85, flutter: 3 },
    }),
    sprite([150, 600, 1300, 160], 0.16, snowfield, { target: 'back', object: 'snow', lit: 0.35, tint: (f) => f.color('outside') }),
    {
      kind: 'particles', target: 'back', depth: 0.2, shader: SNOW, count: 520, amount: (f) => 0.2 + 0.8 * f.power('cabin.snow'), alpha: (f) => 1 - 0.5 * f.on('cabin.storm'),
      uniforms: (f) => ({ uBox: [150, -70, 1300, 820], uColor: f.color('snow'), uFall: 105, uDrift: 0.16, uSize: 3 }),
    },
    {
      kind: 'particles', target: 'back', depth: 0.22, shader: SNOW, count: 900, amount: storm,
      uniforms: (f) => ({ uBox: [150, -70, 1300, 820], uColor: f.color('snow'), uFall: 330, uDrift: 1.7, uSize: 2.7 }),
    },
    pass([200, -80, 1200, 800], 0.3, FROST, { uniforms: (f) => ({ uFrost: 0.12 + 0.88 * storm(f), uIce: f.color('ice'), uHover: f.hover('window') }) }),
    sprite(FULL, 0.34, shell),
    sprite([-70, 760, 1740, 300], 0.42, floor, { object: 'floor' }),
    sprite([400, 820, 740, 210], 0.46, rug),
    sprite([740, 280, 120, 170], 0.4, lanternBody, { lit: 0.7, move: swing }),
    sprite([590, 200, 420, 420], 0.4, lanternGlow, { emissive: true, additive: true, detail: 0.5, alpha: (f) => 0.62 + 0.05 * Math.sin(f.t * 1.9), move: swing }),
    sprite([30, -70, 470, 930], 0.44, hearthStone, { object: 'fire' }),
    sprite([40, 450, 440, 120], 0.45, mantelThings),
    sprite([140, 740, 250, 80], 0.45, logs),
    sprite([140, 760, 250, 70], 0.45, emberBed, { emissive: true, additive: true, alpha: (f) => 0.22 + 0.8 * fireLevel(f) * flicker(f.t, 3) }),
    ...([[-34, 118, 0.85, 1], [30, 128, 1, 2], [0, 150, 1.2, 3]] as const).map(([dx, w, k, seed]) =>
      pass([HEARTH.x + dx - w / 2, HEARTH.floor - 186 * k, w, 180 * k], 0.45, FLAME, {
        alpha: (f) => Math.min(1, f.on('cabin.fire') * 1.5),
        uniforms: (f) => ({ uPower: 0.25 + 0.72 * f.power('cabin.fire'), uSeed: seed, uCore: [1, 0.93, 0.66], uBody: [1, 0.62, 0.2], uEdge: [0.88, 0.25, 0.07] }),
      })),
    sprite([-60, 560, 780, 420], 0.45, fireGlow, { emissive: true, additive: true, detail: 0.4, alpha: (f) => fireLevel(f) * flicker(f.t) * 0.85 }),
    {
      kind: 'particles', depth: 0.45, shader: EMBERS, count: 30, additive: true, amount: (f) => f.power('cabin.fire'),
      uniforms: (f) => {
        const pop = f.last('pop');
        return { uFrom: [HEARTH.x, HEARTH.floor - 30], uColor: [1, 0.72, 0.3], uSpread: 120, uHeight: 170, uBurst: pop.ago < 1.4 ? pop.strength * 1.3 * Math.exp(-pop.ago * 2.4) : 0 };
      },
    },
    sprite([410, 700, 220, 160], 0.5, woodpile),
    sprite([940, 490, 520, 450], 0.62, armchair),
    pass([1016, 672, 90, 116], 0.62, STEAM, { alpha: () => 0.3, uniforms: () => ({ uColor: [0.95, 0.88, 0.82], uSpeed: 0.16 }) }),
    {
      kind: 'particles', depth: 0.7, shader: DUST, count: 60, additive: true, amount: () => 1, alpha: (f) => 0.16 + 0.34 * fireLevel(f),
      uniforms: () => ({ uBox: [60, 380, 1300, 540], uColor: [1, 0.72, 0.42], uSize: 2.2, uRise: 7 }),
    },
  ],
  objects: [
    { id: 'fire', action: { sound: 'cabin.fire' }, anchor: [HEARTH.x, 586], depth: 0.44, areas: [{ rect: [HEARTH.x - 180, 520, 360, 312] }] },
    { id: 'pines', action: { sound: 'cabin.pines' }, anchor: [430, 440], depth: 0.13, areas: [{ poly: [[470, 330], [610, 360], [610, 610], [240, 660], [330, 520]] }, { poly: [[1130, 330], [990, 360], [990, 610], [1360, 660], [1270, 520]] }] },
    { id: 'snow', action: { sound: 'cabin.snow' }, anchor: [800, 640], depth: 0.16, areas: [{ rect: [226, 604, 1148, 96] }] },
    { id: 'window', action: { sound: 'cabin.storm' }, anchor: [800, 196], depth: 0.3, areas: [{ poly: [[AX, AY], [LX, LY], [GABLE.right[0], GABLE.right[1]]] }] },
    { id: 'floor', action: { sound: 'cabin.floor' }, anchor: [660, 838], depth: 0.42, areas: [{ rect: [-80, 772, 1760, 300] }] },
  ],
};

/** The lantern answers every creak of the house, and the draught in a gale. */
function swing(f: Frame) {
  const e = f.last('creak');
  const nudge = e.ago < 8 ? Math.sin(e.ago * 2.3) * Math.exp(-e.ago * 0.55) * 0.05 * e.strength : 0;
  const a = nudge + 0.012 * Math.sin(f.t * 1.1) * (0.5 + 2 * storm(f));
  // Sprites pivot at their foot, so slide the foot to keep the hook still.
  return { turn: -a, x: a * 118 };
}
