import { foliage } from './paintRoom';
import { makeCanvas } from './pixel';
import { BRASS, CREAM, LEAF, STEEL, WOOD_DARK, WOOD_WARM, bayer, dither, fill, grain, hexToRgb, oval, px, rng, slab, speckle, type Ramp } from './shade';

type Ctx = CanvasRenderingContext2D;

/** Title art is painted at the game's native resolution. */
export const TITLE_W = 512;
export const TITLE_H = 384;

const A_RED: Ramp = ['#3a1410', '#8f2f22', '#c0442f', '#e0683a', '#f59a4e'];
const A_ORG: Ramp = ['#3f1e0c', '#a8521f', '#d9762b', '#f29a3a', '#ffc45e'];
const A_GLD: Ramp = ['#40280c', '#b0781e', '#dea02c', '#f5c44a', '#ffe58a'];
const BRICKS: Ramp = ['#3a1a1c', '#7c3530', '#a34a3c', '#c2644a', '#e58a5c'];
const STONE: Ramp = ['#4a3a44', '#b09a94', '#d6c4b4', '#efe0c8', '#fff3d8'];

function sheet(w: number, h: number): [HTMLCanvasElement, Ctx] {
  const canvas = makeCanvas(w, h);
  return [canvas, canvas.getContext('2d')!];
}

function lerpHex(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',')})`;
}

/** Vertical gradient through colour stops, quantised and dithered so it bands like pixel art. */
function ditherGradient(ctx: Ctx, x: number, y: number, w: number, h: number, stops: string[], steps = 4): void {
  const palette: string[] = [];
  for (let i = 0; i < stops.length - 1; i += 1) for (let k = 0; k < steps; k += 1) palette.push(lerpHex(stops[i], stops[i + 1], k / steps));
  palette.push(stops[stops.length - 1]);
  for (let yy = 0; yy < h; yy += 1) {
    const f = (yy / (h - 1)) * (palette.length - 1);
    const lo = Math.floor(f);
    const frac = f - lo;
    for (let xx = 0; xx < w; xx += 1) {
      ctx.fillStyle = palette[Math.min(palette.length - 1, bayer(x + xx, y + yy) < frac ? lo + 1 : lo)];
      ctx.fillRect(x + xx, y + yy, 1, 1);
    }
  }
}

/** Dithered radial glow. */
function halo(ctx: Ctx, cx: number, cy: number, r: number, color: string, power = 1): void {
  ctx.fillStyle = color;
  for (let y = Math.floor(cy - r); y <= cy + r; y += 1) {
    for (let x = Math.floor(cx - r); x <= cx + r; x += 1) {
      const d = Math.hypot(x - cx, y - cy) / r;
      if (d < 1 && bayer(x, y) < (1 - d) ** 1.6 * power) ctx.fillRect(x, y, 1, 1);
    }
  }
}

function brickHall(ctx: Ctx, x: number, y: number, w: number, h: number, rand: () => number, floors = 2): void {
  fill(ctx, x, y, w, h, BRICKS[2]);
  for (let yy = y; yy < y + h; yy += 3) {
    fill(ctx, x, yy + 2, w, 1, BRICKS[1]);
    for (let xx = x + ((yy / 3) % 2) * 4; xx < x + w; xx += 8) px(ctx, xx, yy + 1, BRICKS[1]);
  }
  speckle(ctx, x, y, w, h, [BRICKS[3], BRICKS[1]], 0.06, rand);
  // sun rakes in from the right; the left side falls into violet shade
  dither(ctx, x + w - 10, y, 10, h, BRICKS[4], 0.5);
  dither(ctx, x + w - 22, y, 12, h, BRICKS[3], 0.4);
  dither(ctx, x, y, Math.floor(w * 0.35), h, '#4a2a44', 0.45);
  // roof and cornice
  fill(ctx, x - 3, y - 7, w + 6, 7, '#2e2030');
  fill(ctx, x - 3, y - 7, w + 6, 1, '#6a4a5a');
  fill(ctx, x - 2, y - 1, w + 4, 2, STONE[2]);
  fill(ctx, x - 2, y + 1, w + 4, 1, STONE[0]);
  fill(ctx, x + w - 12, y - 7, 15, 1, '#f5a06a');
  // chimney
  fill(ctx, x + 8, y - 15, 8, 9, BRICKS[1]);
  fill(ctx, x + 7, y - 16, 10, 2, '#2e2030');
  // windows
  const rows = floors;
  const cols = Math.max(2, Math.floor((w - 10) / 16));
  const gap = (w - cols * 9) / (cols + 1);
  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const wx = Math.round(x + gap + c * (9 + gap));
      const wy = y + 8 + r * Math.floor((h - 10) / rows);
      const lit = rand() > 0.4;
      fill(ctx, wx - 1, wy - 1, 11, 15, STONE[0]);
      fill(ctx, wx, wy, 9, 13, lit ? '#ffcf6e' : '#2c3458');
      if (lit) {
        fill(ctx, wx, wy, 9, 4, '#fff0b8');
        if (rand() > 0.5) fill(ctx, wx + 2, wy + 7, 3, 6, '#b8742e');
      } else {
        fill(ctx, wx, wy, 9, 3, '#48548a');
        px(ctx, wx + 6, wy + 2, '#f5a06a');
      }
      fill(ctx, wx + 4, wy, 1, 13, STONE[0]);
      fill(ctx, wx, wy + 6, 9, 1, STONE[0]);
      fill(ctx, wx - 2, wy + 13, 13, 2, STONE[2]);
      fill(ctx, wx - 2, wy + 15, 13, 1, STONE[0]);
    }
  }
}

function library(ctx: Ctx, rand: () => number): void {
  const x = 184;
  const y = 204;
  const w = 144;
  const h = 64;
  brickHall(ctx, x, y, w, h, rand, 2);
  // attic: the stone base the dome's drum stands on, rising from the hall's roof behind the pediment
  fill(ctx, 220, 178, 72, 28, STONE[0]);
  fill(ctx, 221, 179, 70, 27, STONE[1]);
  fill(ctx, 221, 179, 70, 2, STONE[3]);
  dither(ctx, 270, 181, 21, 24, STONE[3], 0.45);
  for (let ax = 228; ax < 288; ax += 12) fill(ctx, ax, 182, 2, 22, STONE[0]);
  fill(ctx, 216, 202, 80, 3, STONE[0]);
  fill(ctx, 217, 202, 78, 1, STONE[3]);
  // portico: pediment, entablature, columns, steps
  fill(ctx, 208, 196, 96, 72, '#33222e');
  for (let i = 0; i < 14; i += 1) fill(ctx, 256 - 52 + i * 3.7, 190 - i, 104 - i * 7.4, 1, i === 0 ? STONE[0] : STONE[2]);
  for (let i = 1; i < 13; i += 1) px(ctx, 256 + 51 - i * 3.7, 190 - i, STONE[4]);
  oval(ctx, 256, 185, 4, 3, STONE[0]);
  oval(ctx, 256, 185, 3, 2, '#ffcf6e');
  fill(ctx, 204, 191, 104, 6, STONE[2]);
  fill(ctx, 204, 191, 104, 1, STONE[4]);
  fill(ctx, 204, 196, 104, 1, STONE[0]);
  for (let i = 0; i < 6; i += 1) {
    const cx = 210 + i * 17;
    fill(ctx, cx, 198, 8, 62, STONE[0]);
    fill(ctx, cx + 1, 198, 6, 62, STONE[2]);
    fill(ctx, cx + 1, 198, 1, 62, STONE[1]);
    fill(ctx, cx + 5, 198, 2, 62, STONE[4]);
    fill(ctx, cx + 3, 200, 1, 58, STONE[1]);
    fill(ctx, cx - 1, 197, 10, 3, STONE[3]);
    fill(ctx, cx - 1, 258, 10, 3, STONE[3]);
  }
  // doorway glowing between the columns
  fill(ctx, 246, 226, 20, 34, '#2a1a20');
  fill(ctx, 248, 228, 16, 32, '#ffcf6e');
  fill(ctx, 248, 228, 16, 8, '#fff0b8');
  fill(ctx, 255, 228, 2, 32, '#8a5a2a');
  for (let i = 0; i < 4; i += 1) {
    fill(ctx, 200 - i * 4, 260 + i * 2, 112 + i * 8, 2, i % 2 ? STONE[1] : STONE[3]);
  }
  // dome on a drum
  fill(ctx, 226, 164, 60, 14, STONE[0]);
  fill(ctx, 227, 165, 58, 12, STONE[2]);
  for (let cx = 231; cx < 284; cx += 8) {
    fill(ctx, cx, 167, 4, 9, '#2c3458');
    fill(ctx, cx, 167, 4, 2, '#ffcf6e');
  }
  dither(ctx, 266, 165, 19, 12, STONE[4], 0.6);
  dither(ctx, 227, 165, 16, 12, '#7a6a8a', 0.5);
  // cornice where the drum meets the attic
  fill(ctx, 222, 176, 68, 3, STONE[0]);
  fill(ctx, 223, 176, 66, 1, STONE[4]);
  for (let i = 0; i < 26; i += 1) {
    const half = Math.round(30 * Math.sqrt(1 - (i / 26) ** 2));
    const yy = 163 - i;
    fill(ctx, 256 - half, yy, half * 2, 1, '#5a8a86');
    fill(ctx, 256 - half, yy, Math.max(1, Math.floor(half * 0.5)), 1, '#3c5f6c');
    fill(ctx, 256 + Math.floor(half * 0.45), yy, Math.ceil(half * 0.55), 1, '#8fc0a8');
    fill(ctx, 256 + Math.floor(half * 0.8), yy, Math.ceil(half * 0.2), 1, '#f0d8a0');
    px(ctx, 256 - half, yy, '#22323c');
    px(ctx, 256 + half - 1, yy, '#22323c');
    for (const rib of [-0.55, -0.15, 0.3, 0.7]) px(ctx, Math.round(256 + half * rib), yy, '#2f4c58');
  }
  fill(ctx, 250, 128, 12, 10, STONE[0]);
  fill(ctx, 251, 129, 10, 8, STONE[2]);
  fill(ctx, 253, 131, 2, 6, '#ffcf6e');
  fill(ctx, 257, 131, 2, 6, '#ffcf6e');
  fill(ctx, 252, 124, 8, 4, '#5a8a86');
  fill(ctx, 255, 112, 2, 12, STEEL[1]);
  fill(ctx, 257, 113, 9, 6, '#c0442f');
  fill(ctx, 257, 113, 9, 2, '#f5c44a');
}

function tree(ctx: Ctx, x: number, baseY: number, h: number, crown: number, ramps: Ramp[], rand: () => number): void {
  const tw = Math.max(5, Math.round(crown / 4.5));
  // trunk with bark, flaring at the roots
  for (let i = 0; i < h; i += 1) {
    const flare = i > h - 10 ? Math.round((i - (h - 10)) / 3) : 0;
    const yy = baseY - h + i;
    fill(ctx, x - tw / 2 - flare, yy, tw + flare * 2, 1, WOOD_DARK[1]);
    fill(ctx, x + tw / 2 - 2 + flare, yy, 2, 1, '#c07a46');
    fill(ctx, x - tw / 2 - flare, yy, 2, 1, WOOD_DARK[0]);
  }
  grain(ctx, x - tw / 2, baseY - h, tw, h, WOOD_DARK[0], Math.round(h / 3), rand);
  // boughs
  for (let i = 0; i < crown * 0.5; i += 1) {
    px(ctx, x - tw / 2 - i, baseY - h + 10 - Math.floor(i * 0.7), WOOD_DARK[1]);
    px(ctx, x + tw / 2 + i, baseY - h + 14 - Math.floor(i * 0.8), WOOD_DARK[1]);
  }
  // crown: overlapping clumps, darkest low and left, brightest toward the sun
  const cy = baseY - h - crown * 0.25;
  const clumps: Array<[number, number, number, Ramp]> = [];
  const n = Math.round(crown / 3.2);
  for (let i = 0; i < n; i += 1) {
    const a = rand() * Math.PI * 2;
    const d = Math.sqrt(rand());
    clumps.push([x + Math.cos(a) * crown * d, cy + Math.sin(a) * crown * 0.62 * d, crown * (0.26 + rand() * 0.16), ramps[Math.floor(rand() * ramps.length)]]);
  }
  clumps.sort((p, q) => q[1] - p[1] || p[0] - q[0]);
  for (const [cx, ccy, r, ramp] of clumps) {
    oval(ctx, Math.round(cx), Math.round(ccy + 2), Math.round(r + 1), Math.round(r * 0.8 + 1), ramp[0]);
    foliage(ctx, Math.round(cx), Math.round(ccy), r, r * 0.78, rand, Math.round(r * 3.2), ramp);
  }
}

function titleBackground(): HTMLCanvasElement {
  const [c, x] = sheet(TITLE_W, TITLE_H);
  const rand = rng(1107);
  const horizon = 268;

  // Golden-hour sky
  ditherGradient(x, 0, 0, 512, horizon, ['#1f2a66', '#3a3f8c', '#6e4f9c', '#b0608e', '#e8826e', '#f7a85c', '#ffd27a'], 4);
  for (let i = 0; i < 46; i += 1) {
    const sx = Math.floor(rand() * 512);
    const sy = Math.floor(rand() * 84);
    px(x, sx, sy, sy < 40 ? '#f4f0ff' : '#b8b0e0');
    if (i % 9 === 0) {
      px(x, sx - 1, sy, '#8a86c8');
      px(x, sx + 1, sy, '#8a86c8');
      px(x, sx, sy - 1, '#8a86c8');
      px(x, sx, sy + 1, '#8a86c8');
    }
  }
  // Sun, haloed, low on the right
  halo(x, 372, 206, 120, '#ffc37a', 0.5);
  halo(x, 372, 206, 70, '#ffe0a0', 0.8);
  oval(x, 372, 206, 30, 30, '#ffe9b0');
  oval(x, 372, 206, 24, 24, '#fff6da');
  // Painted cloud banks with lit undersides
  const bank = (cx: number, cy: number, w: number, top: string, mid: string, under: string) => {
    for (let i = 0; i < w / 9; i += 1) {
      const bx = cx - w / 2 + i * 9 + rand() * 5;
      const r = 5 + rand() * 7 * (1 - Math.abs(i / (w / 9) - 0.5) * 1.4);
      oval(x, Math.round(bx), Math.round(cy - r * 0.5), Math.round(r + 2), Math.round(r), top);
      oval(x, Math.round(bx), Math.round(cy - r * 0.3), Math.round(r + 1), Math.round(r * 0.7), mid);
    }
    fill(x, cx - w / 2, cy, w, 3, mid);
    fill(x, cx - w / 2 + 4, cy + 3, w - 8, 2, under);
    dither(x, cx - w / 2 + 8, cy + 5, w - 16, 2, under, 0.5);
  };
  bank(96, 150, 150, '#8a6aa6', '#b47a9a', '#f29a6e');
  bank(420, 120, 120, '#7a62a4', '#a8709c', '#f5a86a');
  bank(250, 96, 90, '#5e5598', '#8a66a0', '#e8826e');
  bank(470, 176, 100, '#c07a8e', '#e8947a', '#ffd27a');

  // Far ridge and a distant skyline in atmospheric violet
  for (let xx = 0; xx < 512; xx += 1) {
    const ridge = 236 + Math.sin(xx / 46) * 9 + Math.sin(xx / 17 + 2) * 4;
    fill(x, xx, ridge, 1, horizon - ridge, '#8a6a9c');
    px(x, xx, ridge, '#c08aa0');
  }
  for (let i = 0; i < 16; i += 1) {
    const bx = i * 34 + Math.floor(rand() * 12);
    const bh = 14 + Math.floor(rand() * 22);
    const bw = 16 + Math.floor(rand() * 14);
    fill(x, bx, horizon - bh, bw, bh, '#6a5088');
    fill(x, bx + bw - 2, horizon - bh, 2, bh, '#a8709c');
    for (let wy = horizon - bh + 3; wy < horizon - 3; wy += 5) for (let wx = bx + 2; wx < bx + bw - 3; wx += 4) if (rand() > 0.55) px(x, wx, wy, '#ffd27a');
  }

  // Campus: brick halls flanking the domed library
  brickHall(x, 20, 212, 96, 56, rand, 2);
  brickHall(x, 396, 208, 100, 60, rand, 2);
  brickHall(x, 118, 226, 62, 42, rand, 1);
  brickHall(x, 332, 226, 62, 42, rand, 1);
  library(x, rand);

  // Hedge and tree line at the foot of the buildings
  for (let hx = -6; hx < 520; hx += 13) {
    if (hx > 196 && hx < 316) continue;
    const ramp = [LEAF, A_ORG, LEAF, A_GLD, LEAF, A_RED][Math.floor(rand() * 6)];
    oval(x, hx, 266, 9, 8, ramp[0]);
    foliage(x, hx, 264, 9, 7, rand, 16, ramp);
  }

  // Lawn: dithered depth, mowing bands, long evening shadows
  ditherGradient(x, 0, horizon, 512, TITLE_H - horizon, ['#7fae52', '#5f9a4c', '#447e46', '#2f6240'], 3);
  for (let yy = horizon; yy < TITLE_H; yy += 1) {
    const band = Math.floor(Math.pow((yy - horizon) / 116, 0.7) * 9);
    if (band % 2 === 0) dither(x, 0, yy, 512, 1, 'rgba(210,230,120,0.5)', 0.35);
  }
  for (let i = 0; i < 520; i += 1) {
    const gx = Math.floor(rand() * 512);
    const gy = horizon + 4 + Math.floor(rand() * 110);
    px(x, gx, gy, '#2c5a3a');
    px(x, gx, gy - 1, rand() > 0.5 ? '#a8cf6a' : '#3f7a44');
  }

  // Brick path converging on the steps
  for (let yy = horizon; yy < TITLE_H; yy += 1) {
    const t = (yy - horizon) / (TITLE_H - horizon);
    const half = 20 + t * 112;
    const row = Math.floor(Math.pow(t, 0.72) * 22);
    const base = row % 2 ? '#d9b48a' : '#cfa67c';
    fill(x, 256 - half, yy, half * 2, 1, base);
    dither(x, 256 + half * 0.2, yy, half * 0.8, 1, '#f5d49a', 0.5);
    dither(x, 256 - half, yy, half * 0.5, 1, '#a8806a', 0.4);
    const bricks = 6 + row;
    for (let b = 0; b <= bricks; b += 1) {
      const bx = 256 - half + ((b + (row % 2) * 0.5) / bricks) * half * 2;
      if (bx > 256 - half && bx < 256 + half) px(x, bx, yy, '#a47a5c');
    }
    fill(x, 256 - half - 3, yy, 3, 1, '#8f7a72');
    fill(x, 256 + half, yy, 3, 1, '#e8d2b0');
    px(x, 256 - half - 4, yy, '#3a4a34');
  }
  for (let r = 1; r < 22; r += 1) {
    const t = Math.pow(r / 22, 1 / 0.72);
    const yy = Math.round(horizon + t * (TITLE_H - horizon));
    const half = 20 + t * 112;
    fill(x, 256 - half, yy, half * 2, 1, '#a47a5c');
  }

  // Lamp posts, lit, with pooled light
  for (const [lx, ly, h] of [[196, 300, 40], [316, 300, 40], [150, 352, 62], [362, 352, 62]] as Array<[number, number, number]>) {
    halo(x, lx + 1, ly - h - 4, 30, 'rgba(255,224,150,0.9)', 0.55);
    oval(x, lx + 1, ly + 1, 9, 3, 'rgba(255,224,150,0.35)');
    fill(x, lx - 12, ly, 12, 2, 'rgba(20,40,30,0.4)');
    fill(x, lx, ly - h, 3, h, STEEL[0]);
    fill(x, lx + 2, ly - h, 1, h, '#f5a86a');
    fill(x, lx - 2, ly - 2, 7, 3, STEEL[0]);
    fill(x, lx - 3, ly - h - 10, 9, 10, STEEL[0]);
    fill(x, lx - 2, ly - h - 9, 7, 8, '#fff0b8');
    fill(x, lx - 2, ly - h - 9, 7, 3, '#ffffff');
    fill(x, lx - 4, ly - h - 12, 11, 2, STEEL[0]);
    fill(x, lx, ly - h - 14, 3, 2, STEEL[0]);
  }

  // Benches and flower beds
  for (const bx of [58, 420]) {
    fill(x, bx - 26, 330, 30, 3, 'rgba(20,40,30,0.4)');
    slab(x, bx, 312, 36, 6, WOOD_WARM);
    slab(x, bx, 320, 36, 5, WOOD_WARM);
    fill(x, bx + 3, 325, 3, 7, STEEL[0]);
    fill(x, bx + 30, 325, 3, 7, STEEL[0]);
    fill(x, bx + 2, 310, 2, 12, STEEL[0]);
    fill(x, bx + 32, 310, 2, 12, STEEL[0]);
  }
  for (const [fx, fy] of [[86, 292], [430, 290], [40, 368], [474, 366]]) {
    oval(x, fx, fy + 3, 30, 8, '#2c5a3a');
    foliage(x, fx, fy, 28, 6, rand, 34);
    for (let i = 0; i < 20; i += 1) {
      const px0 = fx - 24 + Math.floor(rand() * 48);
      const py0 = fy - 5 + Math.floor(rand() * 9);
      const col = ['#f29bb5', '#ffd152', '#fff8eb', '#e85a48', '#c9a0f0'][i % 5];
      px(x, px0, py0, col);
      px(x, px0 + 1, py0, col);
      px(x, px0, py0 - 1, '#ffffff');
    }
  }

  // Long shadows from the framing trees, then the trees themselves
  for (let i = 0; i < 70; i += 1) {
    dither(x, 0, 366 - i * 0.4, 70 - i * 0.6, 1, 'rgba(18,40,36,0.7)', 0.5);
    dither(x, 300 + i * 2, 376 - i * 0.5, 200 - i * 2.4, 1, 'rgba(18,40,36,0.7)', 0.45);
  }
  tree(x, 132, 290, 44, 26, [A_GLD, A_ORG, A_GLD], rand);
  tree(x, 384, 288, 40, 24, [A_RED, A_ORG, A_RED], rand);
  tree(x, 26, 378, 150, 62, [A_RED, A_ORG, A_RED, A_GLD], rand);
  tree(x, 492, 380, 140, 58, [A_ORG, A_GLD, A_ORG, A_RED], rand);

  // Fallen leaves
  for (let i = 0; i < 150; i += 1) {
    const lx = Math.floor(rand() * 512);
    const ly = 286 + Math.floor(rand() * 94);
    const r = [A_RED, A_ORG, A_GLD][i % 3];
    px(x, lx, ly, r[3]);
    px(x, lx + 1, ly, r[2]);
    if (i % 3 === 0) px(x, lx, ly - 1, r[4]);
  }

  // Bloom on everything bright, then a dithered vignette
  if (typeof x.filter === 'string') {
    const [glowC, g] = sheet(TITLE_W, TITLE_H);
    g.drawImage(c, 0, 0);
    const img = g.getImageData(0, 0, TITLE_W, TITLE_H);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
      const k = Math.max(0, (lum - 0.72) / 0.28);
      d[i] *= k;
      d[i + 1] *= k * 0.9;
      d[i + 2] *= k * 0.7;
    }
    g.putImageData(img, 0, 0);
    x.save();
    x.globalCompositeOperation = 'lighter';
    x.globalAlpha = 0.55;
    x.filter = 'blur(8px)';
    x.drawImage(glowC, 0, 0);
    x.restore();
  }
  x.fillStyle = 'rgba(24,14,40,0.55)';
  for (let yy = 0; yy < TITLE_H; yy += 1) {
    for (let xx = 0; xx < TITLE_W; xx += 1) {
      const dx = (xx - 256) / 256;
      const dy = (yy - 192) / 192;
      const v = dx * dx * 0.9 + dy * dy * 0.7 - 0.55;
      if (v > 0 && bayer(xx, yy) < v * 1.3) x.fillRect(xx, yy, 1, 1);
    }
  }
  return c;
}

function cloud(width: number): HTMLCanvasElement {
  // The end puffs reach a pixel or two past x = 0, so the art is shifted in and the canvas widened.
  const [c, x] = sheet(width + 12, 40);
  x.translate(2, 0);
  const rand = rng(width * 31);
  const puffs = Math.max(4, Math.floor(width / 12));
  const shapes: Array<[number, number, number]> = [];
  for (let i = 0; i < puffs; i += 1) {
    const t = i / (puffs - 1);
    shapes.push([8 + t * (width - 12), 22 - Math.sin(t * Math.PI) * 6 - rand() * 3, 6 + Math.sin(t * Math.PI) * 6 + rand() * 2]);
  }
  for (const [cx, cy, r] of shapes) oval(x, Math.round(cx), Math.round(cy), Math.round(r + 1), Math.round(r * 0.85 + 1), '#b07a9c');
  fill(x, 6, 22, width - 6, 8, '#b07a9c');
  for (const [cx, cy, r] of shapes) oval(x, Math.round(cx), Math.round(cy - 1), Math.round(r), Math.round(r * 0.8), '#f6d4c0');
  fill(x, 7, 20, width - 8, 7, '#f6d4c0');
  for (const [cx, cy, r] of shapes) oval(x, Math.round(cx - 1), Math.round(cy - 3), Math.round(r * 0.6), Math.round(r * 0.45), '#fff4e4');
  dither(x, 7, 24, width - 8, 4, '#f2a888', 0.5);
  fill(x, 9, 28, width - 12, 2, '#e88a78');
  x.setTransform(1, 0, 0, 1, 0, 0);
  return c;
}

function sign(): HTMLCanvasElement {
  const W = 328;
  const H = 108;
  const [c, x] = sheet(W, H);
  const rand = rng(77);
  const r = WOOD_WARM;
  fill(x, 6, 10, W - 12, H - 20, r[0]);
  for (let i = 0; i < 3; i += 1) {
    const py = 14 + i * 27;
    const tone = [r[2], '#84502c', r[2]][i];
    fill(x, 10, py, W - 20, 25, tone);
    fill(x, 10, py, W - 20, 2, r[4]);
    fill(x, 10, py + 2, W - 20, 1, r[3]);
    fill(x, 10, py + 22, W - 20, 3, r[1]);
    grain(x, 14, py + 4, W - 28, 17, r[1], 22, rand);
    grain(x, 14, py + 4, W - 28, 17, r[3], 9, rand);
    for (let k = 0; k < 2; k += 1) {
      const kx = 30 + Math.floor(rand() * (W - 70));
      oval(x, kx, py + 12, 5, 3, r[1]);
      oval(x, kx, py + 12, 2, 1, r[0]);
    }
  }
  dither(x, 10, 14, W - 20, 12, 'rgba(255,220,150,0.5)', 0.3);
  dither(x, 10, 80, W - 20, 14, 'rgba(40,16,30,0.6)', 0.35);
  // iron straps and bolts
  for (const sx of [22, W - 34]) {
    fill(x, sx, 8, 12, H - 16, STEEL[0]);
    fill(x, sx + 1, 9, 10, H - 18, '#4a4650');
    fill(x, sx + 1, 9, 2, H - 18, '#7a7480');
    for (const by of [18, 46, 74]) {
      oval(x, sx + 6, by + 6, 3, 3, STEEL[0]);
      oval(x, sx + 6, by + 6, 2, 2, BRASS[3]);
      px(x, sx + 5, by + 5, BRASS[4]);
    }
  }
  // frame edge
  fill(x, 6, 10, W - 12, 3, r[0]);
  fill(x, 6, H - 13, W - 12, 3, r[0]);
  fill(x, 6, 10, 3, H - 20, r[0]);
  fill(x, W - 9, 10, 3, H - 20, r[0]);
  // garlands of autumn leaves on two corners
  for (let i = 0; i < 46; i += 1) {
    const ramp = [A_RED, A_ORG, A_GLD, LEAF][i % 4];
    const left = i % 2 === 0;
    const lx = left ? 4 + Math.floor(rand() * 54) : W - 60 + Math.floor(rand() * 54);
    const ly = left ? 4 + Math.floor(rand() * (22 - (lx - 4) * 0.3)) : H - 26 + Math.floor(rand() * 20);
    oval(x, lx, ly, 3, 2, ramp[0]);
    oval(x, lx, ly, 2, 1, ramp[2 + (i % 2)]);
    px(x, lx - 1, ly - 1, ramp[4]);
  }
  return c;
}

function ribbon(): HTMLCanvasElement {
  const W = 264;
  const H = 36;
  const [c, x] = sheet(W, H);
  const R0 = '#3a1414';
  // forked tails, folded behind the band
  for (const left of [true, false]) {
    const tx = left ? 2 : W - 30;
    fill(x, tx, 12, 28, 20, R0);
    fill(x, tx + 1, 13, 26, 18, '#9a3028');
    fill(x, tx + 1, 13, 26, 3, '#b84236');
    dither(x, tx + 1, 24, 26, 7, '#6e2020', 0.5);
    for (let i = 0; i < 8; i += 1) x.clearRect(left ? tx : tx + 28 - (8 - i), 22 - i, 8 - i, 1);
    for (let i = 0; i < 8; i += 1) x.clearRect(left ? tx : tx + 28 - (8 - i), 22 + i, 8 - i, 1);
    fill(x, left ? 24 : W - 32, 8, 8, 24, R0);
    fill(x, left ? 25 : W - 31, 9, 6, 22, '#5a1818');
  }
  fill(x, 28, 4, W - 56, 26, R0);
  fill(x, 29, 5, W - 58, 24, '#d24a40');
  fill(x, 29, 5, W - 58, 3, '#f58a70');
  fill(x, 29, 8, W - 58, 1, '#e86a56');
  fill(x, 29, 25, W - 58, 4, '#a8342e');
  dither(x, 29, 20, W - 58, 5, '#b83c34', 0.5);
  for (let sx = 34; sx < W - 34; sx += 4) {
    px(x, sx, 10, '#ffd27a');
    px(x, sx + 2, 24, '#ffd27a');
  }
  speckle(x, 29, 9, W - 58, 16, ['#e05a4c', '#c8443a'], 0.04, rng(9));
  void CREAM;
  return c;
}

export const TITLE_ART: Record<string, () => HTMLCanvasElement> = {
  'title-bg': titleBackground,
  'title-cloud-0': () => cloud(68),
  'title-cloud-1': () => cloud(44),
  'title-cloud-2': () => cloud(96),
  'title-sign': sign,
  'title-ribbon': ribbon,
};
