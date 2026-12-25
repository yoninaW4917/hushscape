import { blend, fade, type RGB } from '../core/color';
import { Rng } from '../core/random';
import { CANDLE, DUST, STEAM } from '../engine/shaders/small';
import { GLASS, RAIN } from '../engine/shaders/weather';
import { FULL, type Frame, type SceneDef } from '../engine/types';
import { blobPath, glow, horizontalWash, plank, roundRect, shadeAtop, smoothPath, texture, verticalWash, type Ctx } from '../paint/brush';
import { foliage, trunk } from '../paint/nature';
import { cloud, flicker, palette, pass, scaleColor, skyPass, sprite } from './helpers';

/** The opening in the wall, and the three bays that divide it. */
const WIN = { x: 372, y: 84, w: 856, h: 548 };
const BAR_Y = 246;
const LAMP: [number, number] = [1262, 520];
const CANDLES: [number, number, number][] = [[238, 742, 1], [292, 772, 0.78], [190, 778, 0.6]];
const CLOCK: [number, number, number] = [176, 218, 74];

const rainy = (f: Frame) => Math.max(f.power('room.rain'), f.on('room.thunder') * 0.55, f.power('room.glass') * 0.5);

// --- outside -------------------------------------------------------------------

/** One row of buildings. Windows are painted separately so they can glow. */
function skyline(ctx: Ctx, seed: number, base: number, lo: number, hi: number, width: [number, number], color: string, lights?: Ctx | 'only') {
  const rng = new Rng(seed);
  let x = 300;
  while (x < 1300) {
    const w = rng.range(...width);
    const h = rng.range(lo, hi) * (rng.chance(0.18) ? 1.4 : 1);
    const top = base - h;
    const kind = rng.int(0, 4);
    const paintBody = lights !== 'only';
    if (paintBody) {
      ctx.fillStyle = blend(color, '#ffffff', rng.range(0, 0.07));
      ctx.fillRect(x, top, w, h + 200);
      if (kind === 0) ctx.fillRect(x + w * 0.2, top - h * 0.09, w * 0.6, h * 0.1);
      if (kind === 1) {
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x + w / 2, top - w * 0.42);
        ctx.lineTo(x + w, top);
        ctx.fill();
      }
      if (kind === 2) {
        ctx.fillRect(x + w * 0.46, top - h * 0.24, 2.4, h * 0.25);
        ctx.fillRect(x + w * 0.3, top - h * 0.05, w * 0.4, h * 0.06);
      }
      if (kind === 3) {
        // A rooftop water tank on legs.
        ctx.fillRect(x + w * 0.55, top - 22, 18, 15);
        ctx.fillRect(x + w * 0.55 + 2, top - 8, 2, 9);
        ctx.fillRect(x + w * 0.55 + 14, top - 8, 2, 9);
      }
      horizontalWash(ctx, x, top, w, h + 200, [[0, 'rgba(255,255,255,0.05)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(0,0,20,0.16)']]);
    }
    const cw = rng.range(8, 13);
    const ch = cw * rng.range(1.25, 1.7);
    const warm = rng.pick(['#ffd08a', '#ffbf74', '#ffe2ad', '#ffb36b']);
    for (let wy = top + 12; wy < base + 30; wy += ch + 7) {
      for (let wx = x + 6; wx < x + w - cw; wx += cw + 6) {
        const r = rng.next();
        const lit = r < 0.27;
        if (lights === 'only' && lit) {
          ctx.fillStyle = r < 0.03 ? '#9fd2ff' : fade(warm, rng.range(0.45, 1));
          ctx.fillRect(wx, wy, cw - 2, ch - 3);
          if (rng.chance(0.3)) {
            ctx.fillStyle = 'rgba(60,20,20,0.5)';
            ctx.fillRect(wx, wy, cw - 2, (ch - 3) * rng.range(0.2, 0.6));
          }
        } else if (paintBody && !lit) {
          ctx.fillStyle = 'rgba(10,14,40,0.16)';
          ctx.fillRect(wx, wy, cw - 2, ch - 3);
        }
      }
    }
    x += w + (rng.chance(0.3) ? rng.range(2, 18) : 0);
  }
}

function streetGlow(ctx: Ctx) {
  const rng = new Rng(8);
  for (let i = 0; i < 46; i++) {
    const c = rng.pick(['#ffb45e', '#ffcf8f', '#ff8a5c', '#7fc7ff', '#ff6f6f', '#ffe3b0']);
    glow(ctx, rng.range(330, 1270), rng.range(560, 668), rng.range(9, 34), c, rng.range(0.25, 0.75));
  }
}

function windowTree(ctx: Ctx) {
  const rng = new Rng(31);
  trunk(ctx, rng, 486, 700, 380, 26, { dark: '#1e1a2b', mid: '#3a2f3d', light: '#6d5a5a', bend: 0.1 });
  ctx.strokeStyle = '#352b39';
  for (const [x, y, x2, y2, w] of [[500, 470, 428, 380, 9], [508, 440, 588, 356, 9], [512, 420, 506, 320, 8], [560, 385, 612, 392, 5]] as const) {
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo((x + x2) / 2 + 8, (y + y2) / 2 + 12, x2, y2);
    ctx.stroke();
  }
  const leaves = { dark: '#1f3230', mid: '#41604a', light: '#8fa56a', size: 6.2, density: 0.55 };
  for (const [x, y, rx, ry] of [[430, 372, 62, 44], [592, 352, 66, 46], [508, 312, 74, 48], [470, 430, 48, 28], [612, 400, 44, 28], [548, 390, 52, 34]] as const) foliage(ctx, rng, x, y, rx, ry, leaves);
}

// --- the room --------------------------------------------------------------------

function wall(ctx: Ctx) {
  const rng = new Rng(4);
  const { x, y, w, h } = WIN;
  verticalWash(ctx, -60, -50, 1720, 1100, [[0, '#5d7377'], [0.45, '#7d918b'], [1, '#6c7d7c']]);
  // Plaster: broad, barely-there trowel marks.
  for (let i = 0; i < 900; i++) {
    ctx.strokeStyle = rng.chance(0.5) ? 'rgba(235,240,220,0.035)' : 'rgba(20,30,50,0.04)';
    ctx.lineWidth = rng.range(5, 26);
    const px = rng.range(-60, 1660);
    const py = rng.range(-50, 760);
    ctx.beginPath();
    ctx.arc(px, py, rng.range(30, 110), rng.range(0, 6), rng.range(0.4, 1.3) + 6);
    ctx.stroke();
  }
  // A picture rail and darkness gathering in the corners of the ceiling.
  ctx.fillStyle = '#94a39a';
  ctx.fillRect(-60, 26, 1720, 9);
  ctx.fillStyle = 'rgba(18,22,40,0.35)';
  ctx.fillRect(-60, 35, 1720, 4);
  verticalWash(ctx, -60, -50, 1720, 240, [[0, 'rgba(16,18,40,0.5)'], [1, 'rgba(16,18,40,0)']]);
  horizontalWash(ctx, -60, -50, 380, 1100, [[0, 'rgba(16,18,40,0.45)'], [1, 'rgba(16,18,40,0)']]);
  horizontalWash(ctx, 1340, -50, 320, 1100, [[0, 'rgba(16,18,40,0)'], [1, 'rgba(16,18,40,0.45)']]);

  // Window casing, then the glass cut clean through.
  const wood: [string, string] = ['#a89c86', '#efe6d2'];
  ctx.fillStyle = 'rgba(14,16,34,0.35)';
  ctx.filter = 'blur(10px)';
  ctx.fillRect(x - 34, y - 26, w + 78, h + 46);
  ctx.filter = 'none';
  plank(ctx, rng, x - 38, y - 40, w + 76, 42, ...wood);
  plank(ctx, rng, x - 32, y, 34, h + 8, ...wood);
  plank(ctx, rng, x + w - 2, y, 34, h + 8, ...wood);
  ctx.clearRect(x, y, w, h);
  for (const bx of [x + w / 3 - 8, x + (2 * w) / 3 - 8]) plank(ctx, rng, bx, y, 16, h, ...wood);
  plank(ctx, rng, x, BAR_Y - 6, w, 13, ...wood);
  // Inner bevels give the frame its thickness.
  const third = w / 3;
  for (let i = 0; i < 3; i++) {
    const px = x + i * third + (i ? 8 : 0);
    const pw = third - (i === 1 ? 16 : 8);
    for (const [py, ph] of [[y, BAR_Y - 6 - y], [BAR_Y + 7, y + h - BAR_Y - 7]] as const) {
      ctx.fillStyle = 'rgba(20,18,40,0.5)';
      ctx.fillRect(px, py, pw, 5);
      ctx.fillRect(px, py, 4, ph);
      ctx.fillStyle = 'rgba(255,250,235,0.35)';
      ctx.fillRect(px, py + ph - 3, pw, 3);
      ctx.fillRect(px + pw - 3, py, 3, ph);
    }
  }
  texture(ctx, rng, -60, -50, 1720, 800, 0.05, 2.5);
}

function sill(ctx: Ctx) {
  const rng = new Rng(17);
  plank(ctx, rng, 318, 628, 964, 30, '#a3947c', '#f1e8d4');
  plank(ctx, rng, 330, 656, 940, 14, '#6d6257', '#b7aa95');
  verticalWash(ctx, 330, 668, 940, 40, [[0, 'rgba(14,14,34,0.5)'], [1, 'rgba(14,14,34,0)']]);
}

function shelfWithBooks(ctx: Ctx) {
  const rng = new Rng(23);
  const spines = ['#8a3f3a', '#c08a4a', '#3f5f6e', '#d9c9a6', '#5b6f4d', '#7a4f6d', '#c96f4a', '#2f4058', '#b3a07a', '#944f58'];
  const row = (x0: number, x1: number, y: number) => {
    let x = x0;
    while (x < x1 - 14) {
      const w = rng.range(11, 25);
      const h = rng.range(58, 92);
      const c = rng.pick(spines);
      const lean = rng.chance(0.1) ? 0.13 : 0;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(lean);
      horizontalWash(ctx, 0, -h, w, h, [[0, blend(c, '#ffffff', 0.12)], [0.35, c], [1, blend(c, '#120c20', 0.42)]]);
      ctx.fillStyle = fade('#f0dcae', 0.6);
      if (rng.chance(0.6)) {
        ctx.fillRect(1, -h + 9, w - 2, 1.6);
        ctx.fillRect(1, -h + 13, w - 2, 1);
        ctx.fillRect(1, -14, w - 2, 1.6);
      }
      if (rng.chance(0.5)) ctx.fillRect(w * 0.35, -h * 0.66, w * 0.3, h * 0.26);
      ctx.restore();
      x += w + 0.8 + lean * h;
    }
  };
  const board = (x: number, y: number, w: number) => {
    verticalWash(ctx, x + 6, y + 10, w - 12, 30, [[0, 'rgba(12,12,32,0.4)'], [1, 'rgba(12,12,32,0)']]);
    plank(ctx, rng, x, y, w, 13, '#4a2c22', '#a56f46');
    for (const bx of [x + 26, x + w - 34]) {
      ctx.fillStyle = '#3a3340';
      ctx.fillRect(bx, y + 13, 5, 26);
      ctx.fillRect(bx, y + 13, 20, 4);
    }
  };
  // Left wall, below the clock.
  board(-60, 478, 330);
  row(-46, 108, 478);
  // A little ceramic pot; its vine is a separate, moving layer.
  ctx.fillStyle = '#c7b29a';
  roundRect(ctx, 170, 436, 56, 42, 9);
  ctx.fill();
  horizontalWash(ctx, 170, 436, 56, 42, [[0, 'rgba(255,255,255,0.18)'], [0.5, 'rgba(0,0,0,0)'], [1, 'rgba(30,14,30,0.4)']]);
  // Right wall.
  board(1366, 300, 300);
  row(1452, 1650, 300);
  // A small globe and a framed moth print.
  ctx.fillStyle = '#4a7280';
  ctx.beginPath();
  ctx.arc(1410, 262, 27, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 9; i++) {
    ctx.fillStyle = blend('#b5a56a', '#6b7a4c', rng.next());
    blobPath(ctx, rng, 1410 + rng.range(-24, 24), 262 + rng.range(-22, 22), rng.range(5, 13), rng.range(4, 9), 0.35);
    ctx.fill();
  }
  glow(ctx, 1400, 250, 22, '#ffffff', 0.35);
  ctx.restore();
  ctx.strokeStyle = '#b98c4e';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(1410, 262, 31, -1.2, 2.2);
  ctx.stroke();
  ctx.fillStyle = '#6d4a30';
  ctx.fillRect(1398, 293, 25, 7);
  picture(ctx, 1430, 396, 104, 128);
  texture(ctx, rng, -60, 200, 1720, 320, 0.06, 2);
}

function picture(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.fillStyle = 'rgba(12,12,32,0.35)';
  ctx.fillRect(x + 5, y + 8, w, h);
  ctx.fillStyle = '#5f3e2a';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#a77a4e';
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
  ctx.fillStyle = '#e6dcc3';
  ctx.fillRect(x + 9, y + 9, w - 18, h - 18);
  // Hills and a low sun, in four strokes.
  const ix = x + 20;
  const iy = y + 24;
  const iw = w - 40;
  const ih = h - 48;
  verticalWash(ctx, ix, iy, iw, ih, [[0, '#d8b48c'], [1, '#e8d2ae']]);
  ctx.fillStyle = '#c96a4a';
  ctx.beginPath();
  ctx.arc(ix + iw * 0.62, iy + ih * 0.42, 9, 0, 7);
  ctx.fill();
  for (const [t, c] of [[0.5, '#8ea093'], [0.66, '#5f7a74'], [0.82, '#3c5558']] as const) {
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(ix, iy + ih);
    ctx.lineTo(ix, iy + ih * t);
    ctx.quadraticCurveTo(ix + iw * 0.3, iy + ih * (t - 0.14), ix + iw * 0.6, iy + ih * t);
    ctx.quadraticCurveTo(ix + iw * 0.8, iy + ih * (t + 0.05), ix + iw, iy + ih * (t - 0.05));
    ctx.lineTo(ix + iw, iy + ih);
    ctx.fill();
  }
}

function vine(ctx: Ctx) {
  const rng = new Rng(52);
  for (let s = 0; s < 6; s++) {
    let x = 180 + s * 8 + rng.range(-3, 3);
    let y = 438;
    const len = [150, 210, 96, 176, 120, 70][s]!;
    const out = (s - 2.5) * 0.34;
    ctx.strokeStyle = '#4c6a45';
    ctx.lineWidth = 1.7;
    const pts: [number, number][] = [[x, y]];
    for (let k = 0; k < len; k += 11) {
      const p = k / len;
      x += out * 8 * (1 - p) + rng.range(-2.4, 2.4);
      y += k < 16 ? -5 : 11;
      pts.push([x, y]);
    }
    smoothPath(ctx, pts);
    ctx.stroke();
    pts.forEach(([px, py], i) => {
      const side = i % 2 ? 1 : -1;
      const size = rng.range(6.5, 11) * (1 - (i / pts.length) * 0.35);
      ctx.fillStyle = blend('#33543c', '#a9bd78', rng.range(0.1, 0.9));
      ctx.save();
      ctx.translate(px + side * 5, py);
      ctx.rotate(side * rng.range(0.5, 1.1));
      ctx.beginPath();
      ctx.moveTo(0, -size * 0.5);
      ctx.bezierCurveTo(size, -size, size, size * 0.4, 0, size * 1.15);
      ctx.bezierCurveTo(-size, size * 0.4, -size, -size, 0, -size * 0.5);
      ctx.fill();
      ctx.restore();
    });
  }
}

function clockFace(ctx: Ctx) {
  const [x, y, r] = CLOCK;
  ctx.fillStyle = 'rgba(12,12,32,0.35)';
  ctx.beginPath();
  ctx.ellipse(x + 7, y + 11, r + 2, r + 2, 0, 0, 7);
  ctx.fill();
  const rim = ctx.createLinearGradient(x - r, y - r, x + r, y + r);
  rim.addColorStop(0, '#d9a765');
  rim.addColorStop(0.5, '#8a5a34');
  rim.addColorStop(1, '#4b2c20');
  ctx.fillStyle = rim;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  const face = ctx.createRadialGradient(x - 14, y - 16, 6, x, y, r - 9);
  face.addColorStop(0, '#fff6e0');
  face.addColorStop(1, '#dccaa6');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(x, y, r - 10, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(50,26,20,0.45)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(x, y + 1.5, r - 10, Math.PI * 1.05, Math.PI * 1.95);
  ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    ctx.strokeStyle = '#3d2a2a';
    ctx.lineWidth = major ? 3 : 1;
    ctx.beginPath();
    ctx.moveTo(x + Math.sin(a) * (r - 15), y - Math.cos(a) * (r - 15));
    ctx.lineTo(x + Math.sin(a) * (r - (major ? 25 : 18)), y - Math.cos(a) * (r - (major ? 25 : 18)));
    ctx.stroke();
  }
}

const hand = (len: number, w: number, color: string) => (ctx: Ctx) => {
  const [x, y] = CLOCK;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.lineTo(x - w * 0.45, y - len);
  ctx.lineTo(x + w * 0.45, y - len);
  ctx.lineTo(x + w, y);
  ctx.fill();
};

function curtain(side: -1 | 1) {
  return (ctx: Ctx) => {
    const rng = new Rng(side + 90);
    const inner = side < 0 ? 446 : 1154;
    const outer = side < 0 ? 300 : 1300;
    const x0 = Math.min(inner, outer);
    const x1 = Math.max(inner, outer);
    ctx.beginPath();
    ctx.moveTo(x0, 50);
    ctx.lineTo(x1, 50);
    if (side < 0) {
      ctx.bezierCurveTo(inner + 6, 300, inner - 60, 440, inner - 52, 706);
      ctx.lineTo(outer - 14, 712);
      ctx.bezierCurveTo(outer - 8, 440, outer + 4, 240, x0, 50);
    } else {
      ctx.bezierCurveTo(outer - 4, 240, outer + 8, 440, outer + 14, 712);
      ctx.lineTo(inner + 52, 706);
      ctx.bezierCurveTo(inner + 60, 440, inner - 6, 300, x0, 50);
    }
    ctx.closePath();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#c9b196';
    ctx.fillRect(x0 - 40, 40, 240, 700);
    // Folds: each a long soft pleat from highlight to shadow.
    const folds = 9;
    for (let i = 0; i < folds; i++) {
      const fx = x0 + ((i + 0.5) / folds) * (x1 - x0) + rng.range(-4, 4);
      const squeeze = side < 0 ? -0.36 : 0.36;
      for (const [dx, c, a, lw] of [[-5, '#fff3dc', 0.34, 7], [5, '#4a3148', 0.4, 9]] as const) {
        ctx.strokeStyle = fade(c, a);
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(fx + dx, 44);
        const sx = (fx - outer) * squeeze * side;
        ctx.bezierCurveTo(fx + dx + rng.range(-5, 5), 260, fx + dx + sx * 0.8, 450, fx + dx + sx, 720);
        ctx.stroke();
      }
    }
    for (let y = 60; y < 710; y += 3.4) {
      ctx.fillStyle = `rgba(80,50,60,${rng.range(0.01, 0.05)})`;
      ctx.fillRect(x0 - 40, y, 240, 1);
    }
    verticalWash(ctx, x0 - 40, 50, 240, 90, [[0, 'rgba(26,16,40,0.55)'], [1, 'rgba(26,16,40,0)']]);
    ctx.restore();
  };
}

function curtainRod(ctx: Ctx) {
  const g = ctx.createLinearGradient(0, 40, 0, 54);
  g.addColorStop(0, '#d8a765');
  g.addColorStop(1, '#5a3626');
  ctx.fillStyle = g;
  roundRect(ctx, 262, 41, 1076, 11, 5);
  ctx.fill();
  for (const x of [258, 1342]) {
    ctx.beginPath();
    ctx.arc(x, 46, 12, 0, 7);
    ctx.fill();
  }
}

const BULBS: [number, number][] = Array.from({ length: 19 }, (_, i) => {
  const p = i / 18;
  const swag = Math.abs(Math.sin(p * Math.PI * 3));
  return [330 + p * 940, 62 + swag * 34];
});

function fairyWire(ctx: Ctx) {
  ctx.strokeStyle = '#26302f';
  ctx.lineWidth = 1.6;
  smoothPath(ctx, BULBS);
  ctx.stroke();
  for (const [x, y] of BULBS) {
    ctx.fillStyle = '#2f3a34';
    ctx.fillRect(x - 2, y, 4, 6);
    ctx.fillStyle = '#e8d6b0';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 3.6, 5.4, 0, 0, 7);
    ctx.fill();
  }
}

function fairyGlow(ctx: Ctx) {
  for (const [x, y] of BULBS) {
    glow(ctx, x, y + 10, 30, '#ffb765', 0.5);
    ctx.fillStyle = '#fff0cf';
    ctx.beginPath();
    ctx.ellipse(x, y + 10, 3.6, 5.4, 0, 0, 7);
    ctx.fill();
  }
}

function cat(ctx: Ctx) {
  const rng = new Rng(9);
  const fur = { dark: '#6b3a28', mid: '#c47a42', light: '#f3c78a' };
  const cx = 968;
  const base = 632;
  // The cushion.
  ctx.fillStyle = '#4e5f7c';
  blobPath(ctx, rng, cx, base - 6, 122, 15, 0.05, 14);
  ctx.fill();
  horizontalWashAtop(ctx, cx - 122, base - 24, 244, 34, 'rgba(255,255,255,0.14)', 'rgba(10,8,30,0.4)');

  // Curled body, one continuous line from shoulder to haunch.
  ctx.beginPath();
  ctx.moveTo(cx - 92, base - 14);
  ctx.bezierCurveTo(cx - 100, base - 48, cx - 58, base - 78, cx - 6, base - 82);
  ctx.bezierCurveTo(cx + 58, base - 86, cx + 104, base - 58, cx + 100, base - 26);
  ctx.bezierCurveTo(cx + 98, base - 6, cx + 60, base - 4, cx, base - 4);
  ctx.bezierCurveTo(cx - 50, base - 4, cx - 88, base - 2, cx - 92, base - 14);
  ctx.fillStyle = fur.mid;
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 2600; i++) {
    const u = rng.range(-1, 1);
    const v = rng.range(-1, 1);
    const px = cx + u * 104;
    const py = base - 43 + v * 42;
    const stripe = Math.sin(u * 13 + v * 2.2 + Math.sin(v * 3) * 0.8) > 0.52 && v < 0.35;
    const lit = -v * 0.45 + 0.42 + rng.range(-0.2, 0.2);
    ctx.strokeStyle = stripe ? blend(fur.dark, fur.mid, 0.25 + lit * 0.4, 0.75) : blend(fur.mid, lit > 0.45 ? fur.light : fur.dark, Math.abs(lit - 0.45), 0.7);
    ctx.lineWidth = rng.range(0.8, 1.9);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(px + 5, py - 1 + v * 2, px + rng.range(6, 12), py + 2 + v * 5);
    ctx.stroke();
  }
  ctx.restore();

  // The fold of a haunch, which is most of what says 'cat' from behind.
  ctx.strokeStyle = fade(fur.dark, 0.42);
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx + 58, base - 18, 40, Math.PI * 1.02, Math.PI * 1.78);
  ctx.stroke();
  ctx.strokeStyle = fade(fur.light, 0.35);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx + 60, base - 16, 36, Math.PI * 1.08, Math.PI * 1.7);
  ctx.stroke();

  // Tail wrapped round to the nose.
  const tail: [number, number][] = [[cx + 96, base - 30], [cx + 104, base - 12], [cx + 58, base - 5], [cx, base - 7], [cx - 46, base - 10], [cx - 72, base - 16]];
  ctx.strokeStyle = blend(fur.mid, fur.dark, 0.2);
  ctx.lineWidth = 19;
  smoothPath(ctx, tail);
  ctx.stroke();
  ctx.strokeStyle = blend(fur.mid, fur.light, 0.35, 0.55);
  ctx.lineWidth = 7;
  ctx.save();
  ctx.translate(0, -4);
  smoothPath(ctx, tail);
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#f7dfb8';
  ctx.beginPath();
  ctx.ellipse(cx - 72, base - 16, 11, 8, 0.2, 0, 7);
  ctx.fill();

  // Head, tucked and dreaming.
  const hx = cx - 74;
  const hy = base - 36;
  ctx.fillStyle = fur.mid;
  for (const [ex, tilt] of [[-20, -0.32], [16, 0.26]] as const) {
    ctx.beginPath();
    ctx.moveTo(hx + ex - 11, hy - 14);
    ctx.quadraticCurveTo(hx + ex + tilt * 30, hy - 48, hx + ex + tilt * 24 + 2, hy - 42);
    ctx.quadraticCurveTo(hx + ex + 12, hy - 28, hx + ex + 13, hy - 12);
    ctx.fill();
  }
  ctx.fillStyle = '#e79c86';
  for (const [ex, tilt] of [[-20, -0.32], [16, 0.26]] as const) {
    ctx.beginPath();
    ctx.moveTo(hx + ex - 5, hy - 17);
    ctx.lineTo(hx + ex + tilt * 22 + 1, hy - 36);
    ctx.lineTo(hx + ex + 7, hy - 17);
    ctx.fill();
  }
  ctx.fillStyle = blend(fur.mid, fur.light, 0.18);
  ctx.beginPath();
  ctx.ellipse(hx, hy, 34, 27, 0.08, 0, 7);
  ctx.fill();
  ctx.save();
  ctx.clip();
  for (let i = 0; i < 520; i++) {
    const a = rng.range(0, 6.28);
    const r = Math.sqrt(rng.next());
    ctx.strokeStyle = blend(fur.light, fur.dark, 0.5 + Math.sin(a) * 0.32 * r + rng.range(-0.18, 0.12), 0.5);
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(hx + Math.cos(a) * r * 34, hy + Math.sin(a) * r * 27);
    ctx.lineTo(hx + Math.cos(a) * (r * 34 + 6), hy + Math.sin(a) * (r * 27 + 5));
    ctx.stroke();
  }
  ctx.strokeStyle = fade(fur.dark, 0.7);
  ctx.lineWidth = 3;
  for (const dx of [-9, 0, 9]) {
    ctx.beginPath();
    ctx.moveTo(hx + dx, hy - 27);
    ctx.lineTo(hx + dx * 0.7, hy - 14);
    ctx.stroke();
  }
  ctx.fillStyle = '#f9e6c6';
  ctx.beginPath();
  ctx.ellipse(hx - 4, hy + 13, 16, 10, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#3a1c1c';
  ctx.lineWidth = 2.1;
  for (const ex of [-17, 11]) {
    ctx.beginPath();
    ctx.arc(hx + ex, hy - 2, 7, 0.25, Math.PI - 0.25);
    ctx.stroke();
  }
  ctx.fillStyle = '#c8695e';
  ctx.beginPath();
  ctx.ellipse(hx - 4, hy + 7, 3.6, 2.4, 0, 0, 7);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,248,230,0.55)';
  ctx.lineWidth = 0.8;
  for (const s of [-1, 1]) for (const dy of [0, 4, 8]) {
    ctx.beginPath();
    ctx.moveTo(hx - 4 + s * 12, hy + 9 + dy * 0.4);
    ctx.lineTo(hx - 4 + s * 40, hy + 5 + dy);
    ctx.stroke();
  }
}

function horizontalWashAtop(ctx: Ctx, x: number, y: number, w: number, h: number, a: string, b: string) {
  shadeAtop(ctx, () => horizontalWash(ctx, x, y, w, h, [[0, a], [0.5, 'rgba(0,0,0,0)'], [1, b]]));
}

function desk(ctx: Ctx) {
  const rng = new Rng(66);
  const top = 742;
  const edge = 962;
  // Boards running away from you, wider as they come nearer.
  const vanish = 800;
  const spread = (x: number, y: number) => vanish + (x - vanish) * (0.86 + 0.24 * ((y - top) / (edge - top)));
  ctx.save();
  ctx.beginPath();
  ctx.rect(-60, top, 1720, edge - top);
  ctx.clip();
  const boards = 11;
  for (let i = 0; i < boards; i++) {
    const x0 = -190 + (i / boards) * 1980;
    const x1 = -190 + ((i + 1) / boards) * 1980;
    const tone = rng.range(0.28, 0.62);
    ctx.beginPath();
    ctx.moveTo(spread(x0, top), top);
    ctx.lineTo(spread(x1, top), top);
    ctx.lineTo(spread(x1, edge), edge);
    ctx.lineTo(spread(x0, edge), edge);
    ctx.fillStyle = blend('#4f2c20', '#b9774a', tone);
    ctx.fill();
    ctx.save();
    ctx.clip();
    for (let k = 0; k < 46; k++) {
      const gx = rng.range(x0, x1);
      ctx.strokeStyle = blend('#3a1e19', '#dc9c66', rng.next(), rng.range(0.1, 0.38));
      ctx.lineWidth = rng.range(0.7, 2.8);
      ctx.beginPath();
      ctx.moveTo(spread(gx, top), top);
      const wob = rng.range(-9, 9);
      ctx.bezierCurveTo(spread(gx, top) + wob, top + 70, spread(gx, edge) - wob, edge - 80, spread(gx, edge), edge);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(28,12,16,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(spread(x1, top), top);
    ctx.lineTo(spread(x1, edge), edge);
    ctx.stroke();
  }
  verticalWash(ctx, -60, top, 1720, 54, [[0, 'rgba(16,8,24,0.55)'], [1, 'rgba(16,8,24,0)']]);
  ctx.restore();
  ctx.fillStyle = '#e0a873';
  ctx.fillRect(-60, edge - 3, 1720, 4);
  verticalWash(ctx, -60, edge, 1720, 100, [[0, '#6e402c'], [0.35, '#44261f'], [1, '#2a171a']]);
  texture(ctx, rng, -60, top, 1720, 320, 0.06, 2.4);
}

const shadowUnder = (ctx: Ctx, x: number, y: number, rx: number, ry: number, a = 0.5) => glow(ctx, x, y, rx, '#140a16', a, ry / rx);

function deskThings(ctx: Ctx) {
  const rng = new Rng(71);
  // A stack of books at the far left with the candles on and around it.
  shadowUnder(ctx, 96, 868, 150, 30);
  const stack: [number, number, number, number, string][] = [[-20, 836, 214, 30, '#3f5f6e'], [-6, 810, 190, 27, '#b0563f'], [8, 788, 160, 23, '#d3b983']];
  for (const [x, y, w, h, c] of stack) {
    ctx.fillStyle = '#eadfc6';
    ctx.fillRect(x + 6, y + 4, w - 8, h - 7);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = 'rgba(90,60,50,0.22)';
      ctx.fillRect(x + 6, y + 6 + i * ((h - 9) / 6), w - 8, 1);
    }
    ctx.fillStyle = c;
    roundRect(ctx, x, y, w, 5, 2);
    ctx.fill();
    roundRect(ctx, x, y + h - 5, w, 5, 2);
    ctx.fill();
    horizontalWash(ctx, x - 2, y, 15, h, [[0, blend(c, '#ffffff', 0.18)], [1, blend(c, '#140a20', 0.3)]]);
  }

  // Candles in stoneware saucers.
  for (const [x, y, k] of CANDLES) {
    const h = 96 * k;
    const r = 23 * (0.7 + 0.3 * k);
    shadowUnder(ctx, x + 6, y + h + 5, r * 2.4, 12);
    ctx.fillStyle = '#8b98a0';
    ctx.beginPath();
    ctx.ellipse(x, y + h, r * 1.65, 9, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#5c6a76';
    ctx.beginPath();
    ctx.ellipse(x, y + h - 2.5, r * 1.35, 6.4, 0, 0, 7);
    ctx.fill();
    const wax = ctx.createLinearGradient(x - r, 0, x + r, 0);
    wax.addColorStop(0, '#d8c3a2');
    wax.addColorStop(0.35, '#fff3da');
    wax.addColorStop(1, '#a98a78');
    ctx.fillStyle = wax;
    ctx.beginPath();
    ctx.moveTo(x - r, y);
    ctx.lineTo(x - r, y + h - 3);
    ctx.quadraticCurveTo(x, y + h + 6, x + r, y + h - 3);
    ctx.lineTo(x + r, y);
    ctx.fill();
    // A run of wax down one side.
    ctx.beginPath();
    ctx.moveTo(x - r * 0.5, y);
    ctx.quadraticCurveTo(x - r * 0.6, y + h * 0.4, x - r * 0.42, y + h * 0.46);
    ctx.quadraticCurveTo(x - r * 0.2, y + h * 0.42, x - r * 0.22, y);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.fillStyle = '#f4dfbb';
    ctx.beginPath();
    ctx.ellipse(x, y, r, 5.6, 0, 0, 7);
    ctx.fill();
    ctx.fillStyle = '#d9a86b';
    ctx.beginPath();
    ctx.ellipse(x, y + 1, r * 0.72, 3.6, 0, 0, 7);
    ctx.fill();
    ctx.strokeStyle = '#2a1a1a';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y + 1);
    ctx.quadraticCurveTo(x + 1, y - 6, x + 2.5, y - 10);
    ctx.stroke();
  }

  // Mug.
  shadowUnder(ctx, 552, 872, 76, 17);
  ctx.strokeStyle = '#7f9aa0';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.ellipse(506, 834, 19, 21, 0.1, 1.1, 5.3);
  ctx.stroke();
  const mug = ctx.createLinearGradient(512, 0, 592, 0);
  mug.addColorStop(0, '#6c8b93');
  mug.addColorStop(0.35, '#b7ced0');
  mug.addColorStop(1, '#486069');
  ctx.fillStyle = mug;
  ctx.beginPath();
  ctx.moveTo(512, 802);
  ctx.lineTo(516, 858);
  ctx.quadraticCurveTo(552, 882, 588, 858);
  ctx.lineTo(592, 802);
  ctx.fill();
  ctx.fillStyle = '#d6e4e2';
  ctx.beginPath();
  ctx.ellipse(552, 802, 40, 10.5, 0, 0, 7);
  ctx.fill();
  ctx.fillStyle = '#4a2519';
  ctx.beginPath();
  ctx.ellipse(552, 804, 34, 7.6, 0, 0, 7);
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = 'rgba(240,250,245,0.35)';
    ctx.beginPath();
    ctx.arc(rng.range(518, 588), rng.range(818, 862), rng.range(0.7, 1.7), 0, 7);
    ctx.fill();
  }

  // An open notebook, half filled.
  shadowUnder(ctx, 852, 892, 230, 34, 0.5);
  const page = (pts: [number, number][], from: string, to: string) => {
    const g = ctx.createLinearGradient(pts[0]![0], 0, pts[1]![0], 0);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(...p) : ctx.moveTo(...p)));
    ctx.fill();
  };
  ctx.fillStyle = '#5c2f35';
  ctx.beginPath();
  ctx.moveTo(694, 796);
  ctx.lineTo(1006, 796);
  ctx.lineTo(1046, 902);
  ctx.lineTo(654, 902);
  ctx.fill();
  page([[700, 794], [849, 798], [847, 896], [664, 894]], '#efe4ca', '#cdbb9c');
  page([[851, 798], [1000, 794], [1036, 894], [851, 896]], '#cbb999', '#f6ecd5');
  ctx.lineCap = 'round';
  for (let i = 0; i < 9; i++) {
    const y = 812 + i * 9;
    const inset = (y - 794) * 0.36;
    let x = 712 - inset + 6;
    const end = 836 - rng.range(0, i === 5 ? 80 : 18);
    ctx.strokeStyle = 'rgba(52,44,84,0.7)';
    ctx.lineWidth = 1.5;
    while (x < end) {
      const w = rng.range(7, 22);
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let q = 3; q < w; q += 3) ctx.lineTo(x + q, y + rng.range(-1.9, 1.9));
      ctx.stroke();
      x += w + 5;
    }
  }
  // The other page: a small drawing of the cat.
  ctx.strokeStyle = 'rgba(52,44,84,0.65)';
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(900, 852);
  ctx.bezierCurveTo(904, 822, 966, 816, 976, 850);
  ctx.bezierCurveTo(978, 864, 912, 866, 900, 852);
  ctx.moveTo(902, 846);
  ctx.lineTo(900, 830);
  ctx.lineTo(910, 838);
  ctx.moveTo(918, 836);
  ctx.lineTo(924, 826);
  ctx.lineTo(927, 838);
  ctx.stroke();
  // A pen, resting where it was put down.
  ctx.save();
  ctx.translate(1010, 858);
  ctx.rotate(-0.5);
  ctx.fillStyle = '#23304a';
  roundRect(ctx, -4, -4, 104, 8, 4);
  ctx.fill();
  ctx.fillStyle = '#d9a765';
  ctx.fillRect(28, -4.4, 5, 8.8);
  ctx.beginPath();
  ctx.moveTo(-4, -3.4);
  ctx.lineTo(-17, 0);
  ctx.lineTo(-4, 3.4);
  ctx.fill();
  ctx.restore();

  // Pencils in a tin.
  shadowUnder(ctx, 1496, 858, 66, 15);
  const pencils: [number, number, string][] = [[-15, -0.16, '#c96a4a'], [-4, -0.04, '#d9b25c'], [7, 0.09, '#5f8a7c'], [16, 0.2, '#7d5a86']];
  for (const [dx, a, c] of pencils) {
    ctx.save();
    ctx.translate(1494 + dx, 800);
    ctx.rotate(a);
    ctx.fillStyle = c;
    ctx.fillRect(-3.6, -62, 7.2, 70);
    ctx.fillStyle = '#ecd2a4';
    ctx.beginPath();
    ctx.moveTo(-3.6, -62);
    ctx.lineTo(0, -75);
    ctx.lineTo(3.6, -62);
    ctx.fill();
    ctx.restore();
  }
  const tin = ctx.createLinearGradient(1464, 0, 1526, 0);
  tin.addColorStop(0, '#a4683f');
  tin.addColorStop(0.3, '#e9b071');
  tin.addColorStop(1, '#6a3a28');
  ctx.fillStyle = tin;
  roundRect(ctx, 1464, 792, 62, 66, 5);
  ctx.fill();
}

function lampBody(ctx: Ctx) {
  shadowUnder(ctx, 1384, 846, 120, 20, 0.6);
  const metal = (x0: number, x1: number) => {
    const g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#3f6a63');
    g.addColorStop(0.35, '#86b3a4');
    g.addColorStop(1, '#1f3b3d');
    return g;
  };
  ctx.fillStyle = metal(1322, 1444);
  ctx.beginPath();
  ctx.ellipse(1384, 838, 62, 15, 0, 0, 7);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(1384, 830, 55, 11, 0, 0, 7);
  ctx.fill();
  // The arm: two rods and a brass elbow.
  ctx.strokeStyle = metal(1376, 1420);
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.moveTo(1384, 828);
  ctx.lineTo(1440, 598);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(1440, 598);
  ctx.lineTo(1292, 468);
  ctx.stroke();
  ctx.fillStyle = '#d9a765';
  for (const [x, y, r] of [[1440, 598, 11], [1384, 826, 9], [1294, 470, 9]] as const) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 7);
    ctx.fill();
  }
}

function shadePath(ctx: Ctx) {
  ctx.beginPath();
  ctx.moveTo(1276, 446);
  ctx.bezierCurveTo(1222, 436, 1184, 474, 1166, 536);
  ctx.quadraticCurveTo(1236, 582, 1334, 566);
  ctx.bezierCurveTo(1344, 508, 1330, 462, 1300, 450);
  ctx.closePath();
}

function lampShade(ctx: Ctx) {
  shadePath(ctx);
  const g = ctx.createLinearGradient(1180, 460, 1340, 540);
  g.addColorStop(0, '#5c9082');
  g.addColorStop(0.35, '#a4cbb8');
  g.addColorStop(1, '#2b504d');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.save();
  ctx.clip();
  glow(ctx, 1222, 484, 46, '#ffffff', 0.35, 1.2);
  ctx.restore();
  ctx.fillStyle = '#e7d8b8';
  ctx.save();
  ctx.translate(1250, 556);
  ctx.rotate(0.17);
  ctx.beginPath();
  ctx.ellipse(0, 0, 86, 15, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#d9a765';
  roundRect(ctx, 1272, 434, 30, 17, 6);
  ctx.fill();
}

function lampLit(ctx: Ctx) {
  ctx.save();
  ctx.translate(1250, 556);
  ctx.rotate(0.17);
  const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 86);
  g.addColorStop(0, '#fffbe9');
  g.addColorStop(0.55, '#ffe3a4');
  g.addColorStop(1, '#ffb65c');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.ellipse(0, 0, 85, 14, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.globalCompositeOperation = 'lighter';
  glow(ctx, 1250, 562, 150, '#ff9f46', 0.4, 0.75);
}

function lampPool(ctx: Ctx) {
  // The cone in the air, then the ellipse it makes on the desk.
  const g = ctx.createLinearGradient(0, 560, 0, 880);
  g.addColorStop(0, 'rgba(255,190,110,0.30)');
  g.addColorStop(1, 'rgba(255,170,90,0.02)');
  ctx.filter = 'blur(16px)';
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(1172, 556);
  ctx.lineTo(1330, 574);
  ctx.lineTo(1500, 880);
  ctx.lineTo(930, 880);
  ctx.fill();
  ctx.filter = 'none';
  glow(ctx, 1210, 850, 400, '#ffab55', 0.42, 0.24);
}

function rainShimmer(ctx: Ctx) {
  const rng = new Rng(3);
  for (let i = 0; i < 60; i++) glow(ctx, rng.range(420, 1180), rng.range(752, 900), rng.range(30, 120), rng.pick(['#7fa3e0', '#93b4ea', '#ffc48a']), 0.07, 0.16);
}

function foregroundPlant(ctx: Ctx) {
  const rng = new Rng(12);
  for (let i = 0; i < 9; i++) {
    const a = -2.5 + i * 0.24;
    const len = rng.range(230, 390);
    const x0 = 1610;
    const y0 = 1040;
    const x1 = x0 + Math.cos(a) * len;
    const y1 = y0 + Math.sin(a) * len;
    const w = rng.range(26, 44);
    const nx = -Math.sin(a) * w;
    const ny = Math.cos(a) * w;
    const g = ctx.createLinearGradient(x0, y0, x1, y1);
    g.addColorStop(0, '#132523');
    g.addColorStop(1, blend('#2f5347', '#5f8a63', rng.next()));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo((x0 + x1) / 2 + nx, (y0 + y1) / 2 + ny, x1, y1);
    ctx.quadraticCurveTo((x0 + x1) / 2 - nx, (y0 + y1) / 2 - ny, x0, y0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,220,170,0.25)';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
}

const warm: RGB = [1, 0.66, 0.34];
const candleLight: RGB = [1, 0.58, 0.26];

export const room: SceneDef = {
  id: 'room',
  focusY: 0.52,
  palettes: {
    day: palette({
      ambient: '#a9b4c0', window: '#c5d3e2', windowPower: 0.5, fog: '#a3b2c1', city: 0.35, rim: '#dfe8f2',
      skyTop: '#6f879f', skyMid: '#93a7b8', skyLow: '#bfc3c0', sun: '#fff4dc', sunPos: [1010, 60], sunSize: 24, disc: 0.5, moon: 0, stars: 0,
      cloudLight: '#d3d7da', cloudShade: '#6f8094', rain: '#e6eef6',
    }),
    sunset: palette({
      ambient: '#6a5a72', window: '#f2a27c', windowPower: 0.5, fog: '#c58a86', city: 0.8, rim: '#ffc79a',
      skyTop: '#4c4a7c', skyMid: '#c47a83', skyLow: '#ffc08a', sun: '#ffd9a0', sunPos: [720, 520], sunSize: 30, disc: 0.9, moon: 0, stars: 0.12,
      cloudLight: '#ffcfa8', cloudShade: '#6b5480', rain: '#ffe0cc',
    }),
    night: palette({
      ambient: '#2c3557', window: '#5f7fc6', windowPower: 0.42, fog: '#28365f', city: 1, rim: '#8fb0ee',
      skyTop: '#0b1230', skyMid: '#1b2a55', skyLow: '#4a4a78', sun: '#dfe8ff', sunPos: [806, 150], sunSize: 25, disc: 1, moon: 1, stars: 1,
      cloudLight: '#7288bd', cloudShade: '#1a2347', rain: '#a9c1ee',
    }),
  },
  overcast: (f) => rainy(f) * 0.9,
  lights: (f) => {
    const lamp = f.light('room.lamp');
    const flame = f.on('room.candle') * flicker(f.t) * (0.8 + 0.3 * f.power('room.candle'));
    return [
      { x: 800, y: 420, radius: 980, color: f.color('window'), power: f.num('windowPower') + f.flash * 1.3 },
      { x: LAMP[0], y: LAMP[1] + 90, radius: 620, color: warm, power: lamp * 1.5 },
      { x: LAMP[0] - 30, y: LAMP[1] + 260, radius: 420, color: warm, power: lamp * 0.8 },
      { x: 800, y: 40, radius: 720, color: warm, power: lamp * 0.42 },
      { x: 240, y: 730, radius: 520, color: candleLight, power: flame * 1.5 },
    ];
  },
  drawables: [
    skyPass(640, { target: 'back' }, rainy),
    cloud({ rect: [620, 60, 420, 190], seed: 6, target: 'back', soft: 0.6, alpha: () => 0.6 }),
    cloud({ rect: [360, 70, 470, 230], seed: 2, target: 'back', depth: 0.08, object: 'rain', heavy: (f) => f.on('room.rain') }),
    cloud({ rect: [800, 56, 500, 250], seed: 5, target: 'back', depth: 0.1, object: 'thunder', heavy: (f) => 0.35 + 0.6 * f.on('room.thunder'), flash: (f) => f.flash }),
    sprite([280, 330, 1040, 380], 0.09, (c) => skyline(c, 5, 600, 90, 190, [36, 84], '#5b6a92'), { target: 'back', fog: 0.68, blur: 0.8 }),
    sprite([280, 330, 1040, 380], 0.09, (c) => skyline(c, 5, 600, 90, 190, [36, 84], '#5b6a92', 'only'), { target: 'back', emissive: true, fog: 0.4, blur: 1, alpha: (f) => f.num('city') * 0.7 }),
    sprite([280, 300, 1040, 400], 0.12, (c) => skyline(c, 21, 640, 90, 190, [58, 120], '#47527c'), { target: 'back', fog: 0.36, blur: 0.6 }),
    sprite([280, 300, 1040, 400], 0.12, (c) => skyline(c, 21, 640, 90, 190, [58, 120], '#47527c', 'only'), { target: 'back', emissive: true, fog: 0.15, blur: 0.8, alpha: (f) => f.num('city') * 0.85 }),
    sprite([280, 380, 1040, 330], 0.16, (c) => skyline(c, 44, 690, 60, 170, [86, 170], '#333b62'), { target: 'back', fog: 0.12 }),
    sprite([280, 380, 1040, 330], 0.16, (c) => skyline(c, 44, 690, 60, 170, [86, 170], '#333b62', 'only'), { target: 'back', emissive: true, alpha: (f) => f.num('city') }),
    sprite([280, 500, 1040, 200], 0.17, streetGlow, { target: 'back', emissive: true, additive: true, detail: 0.5, alpha: (f) => f.num('city') * 0.75 }),
    sprite([350, 240, 320, 480], 0.21, windowTree, {
      target: 'back', object: 'wind', rim: 0.25, lit: 0.5,
      sway: { amount: 15, grip: 1.3, speed: 1.25, flutter: 7 },
    }),
    {
      kind: 'particles', depth: 0.2, target: 'back', shader: RAIN, count: 620, amount: (f) => f.power('room.rain'),
      uniforms: (f) => ({ uBox: [300, 40, 1000, 680], uColor: f.color('rain'), uSlant: 0.08 + 0.3 * f.gust * f.on('room.wind'), uLength: 58, uSpeed: 1150, uWidth: 2.3 }),
    },

    pass([330, 60, 940, 600], 0.3, GLASS, {
      uniforms: (f) => ({ uWet: f.power('room.glass'), uFlash: f.flash, uSheen: f.color('rim'), uHover: f.hover('glass') }),
    }),
    sprite(FULL, 0.35, wall),
    sprite([-70, 200, 1740, 340], 0.37, shelfWithBooks),
    sprite([CLOCK[0] - 100, CLOCK[1] - 96, 200, 200], 0.38, clockFace, { object: 'clock' }),
    ...(['hour', 'minute', 'second'] as const).map((which) => {
      const [len, w, color] = { hour: [36, 3.4, '#2b1c22'], minute: [51, 2.5, '#2b1c22'], second: [54, 1.1, '#b1442f'] }[which] as [number, number, string];
      return sprite([CLOCK[0] - 6, CLOCK[1] - 60, 12, 60], 0.38, hand(len, w, color), {
        move: (f) => {
          const now = new Date();
          const s = now.getSeconds() + now.getMinutes() * 60 + (now.getHours() % 12) * 3600;
          // A small overshoot as the second hand lands on its mark.
          const beat = now.getMilliseconds() / 1000;
          const settle = Math.sin(beat * 34) * Math.exp(-beat * 11) * 0.05 * f.on('room.clock');
          const turn = { hour: s / 43200, minute: s / 3600, second: s / 60 }[which] * Math.PI * 2;
          return { turn: turn + (which === 'second' ? settle : 0) };
        },
      });
    }),
    sprite([150, 380, 120, 320], 0.41, vine, { sway: { amount: 9, grip: 1.2, speed: 0.8, flutter: 2, from: 'top' } }),
    sprite([300, 600, 1000, 120], 0.4, sill),
    sprite([280, 40, 1040, 90], 0.42, fairyWire),
    sprite([280, 20, 1040, 130], 0.42, fairyGlow, { emissive: true, additive: true, alpha: (f) => f.light('room.lamp') * (0.72 + 0.12 * Math.sin(f.t * 0.7)) }),
    sprite([240, 36, 260, 690], 0.45, curtain(-1), { sway: { amount: 26, grip: 2.2, speed: 0.75, flutter: 5, from: 'top' } }),
    sprite([1100, 36, 260, 690], 0.45, curtain(1), { sway: { amount: 26, grip: 2.2, speed: 0.67, flutter: 5, from: 'top' } }),
    sprite([240, 30, 1120, 34], 0.45, curtainRod),
    sprite([820, 520, 290, 130], 0.44, cat, {
      object: 'cat', rim: 0.35,
      move: (f) => ({ stretch: 1 + 0.022 * Math.sin((f.t * Math.PI * 2) / 2.9) }),
    }),

    sprite([-70, 730, 1740, 330], 0.6, desk),
    sprite([-70, 730, 1740, 220], 0.6, rainShimmer, { emissive: true, additive: true, detail: 0.4, alpha: (f) => 0.45 + 0.35 * f.power('room.glass') + 0.15 * Math.sin(f.t * 0.5) }),
    sprite([-70, 700, 1740, 240], 0.63, deskThings),
    pass([500, 660, 110, 150], 0.63, STEAM, { alpha: () => 0.36, uniforms: () => ({ uColor: [0.86, 0.88, 0.95], uSpeed: 0.17 }) }),
    ...CANDLES.map(([x, y, k], i) =>
      pass([x - 58, y - 116, 120, 132], 0.63, CANDLE, {
        alpha: (f) => f.on('room.candle'),
        uniforms: (f) => ({ uPower: (0.72 + 0.35 * k) * (0.82 + 0.3 * f.power('room.candle')) * Math.min(1, f.on('room.candle') * 1.4), uSeed: i + 1, uHover: 0 }),
      })),
    sprite([100, 720, 260, 170], 0.63, () => {}, { object: 'candle' }),
    sprite([1300, 440, 170, 420], 0.68, lampBody, { object: 'lamp' }),
    sprite([1130, 410, 240, 190], 0.68, lampShade, { object: 'lamp' }),
    sprite([1060, 420, 380, 280], 0.68, lampLit, { emissive: true, detail: 0.7, alpha: (f) => f.light('room.lamp') }),
    sprite([760, 520, 900, 460], 0.66, lampPool, { emissive: true, additive: true, detail: 0.4, alpha: (f) => f.light('room.lamp') * 0.75 }),
    {
      kind: 'particles', depth: 0.7, shader: DUST, count: 46, additive: true, amount: () => 1, alpha: (f) => 0.14 + 0.5 * f.light('room.lamp'),
      uniforms: (f) => ({ uBox: [960, 540, 520, 320], uColor: scaleColor(warm, 0.35 + 0.65 * f.light('room.lamp')), uSize: 2.1, uRise: 5 }),
    },
    sprite([1240, 600, 420, 460], 1, foregroundPlant, { blur: 2.2, lit: 0.5, sway: { amount: 6, grip: 1.4, speed: 0.6 } }),
  ],
  objects: [
    { id: 'lamp', action: { light: 'room.lamp' }, anchor: [1250, 440], depth: 0.68, areas: [{ poly: [[1276, 440], [1200, 450], [1160, 540], [1250, 580], [1340, 570], [1320, 450]] }, { poly: [[1290, 455], [1455, 590], [1405, 830], [1450, 850], [1320, 850], [1370, 820], [1425, 605], [1280, 480]] }] },
    { id: 'candle', action: { sound: 'room.candle' }, anchor: [238, 686], depth: 0.63, areas: [{ poly: [[160, 890], [160, 720], [200, 670], [280, 660], [330, 730], [330, 890]] }] },
    { id: 'cat', action: { sound: 'room.cat' }, anchor: [968, 548], depth: 0.44, areas: [{ ellipse: [968, 592, 120, 52] }] },
    { id: 'clock', action: { sound: 'room.clock' }, anchor: [CLOCK[0], CLOCK[1] - 82], depth: 0.38, areas: [{ ellipse: [CLOCK[0], CLOCK[1], 82, 82] }] },
    { id: 'thunder', action: { sound: 'room.thunder' }, anchor: [1040, 160], depth: 0.1, areas: [{ ellipse: [1050, 178, 172, 82] }] },
    { id: 'rain', action: { sound: 'room.rain' }, anchor: [590, 158], depth: 0.08, areas: [{ ellipse: [595, 182, 178, 78] }] },
    { id: 'wind', action: { sound: 'room.wind' }, anchor: [520, 296], depth: 0.21, areas: [{ ellipse: [522, 362, 122, 84] }, { rect: [460, 400, 70, 230] }] },
    { id: 'glass', action: { sound: 'room.glass' }, anchor: [790, 408], depth: 0.35, areas: [{ rect: [WIN.x, WIN.y, WIN.w, WIN.h] }] },
  ],
};
