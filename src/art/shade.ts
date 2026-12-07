/**
 * Pixel-art drawing toolkit: material ramps, bevelled solids, dithering and seeded texture.
 * Every room, prop and lightmap is painted with these so the whole game shares one finish:
 * coloured (never pure black) outlines, a five-step ramp per material, and texture noise.
 */

/** outline, shadow, base, light, highlight */
export type Ramp = readonly [string, string, string, string, string];

export const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);

export function bayer(x: number, y: number): number {
  return BAYER4[(y & 3) * 4 + (x & 3)];
}

/** Small deterministic RNG so rooms look hand-placed but identical every boot. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fill(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string): void {
  if (w <= 0 || h <= 0) return;
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

export function px(ctx: CanvasRenderingContext2D, x: number, y: number, color: string): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
}

/** Flat bevelled panel. The outline sits inside the given bounds. */
export function slab(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: Ramp): void {
  fill(ctx, x, y, w, h, r[0]);
  fill(ctx, x + 1, y + 1, w - 2, h - 2, r[2]);
  fill(ctx, x + 1, y + 1, w - 2, 1, r[4]);
  fill(ctx, x + 1, y + 2, 1, h - 3, r[3]);
  fill(ctx, x + 1, y + h - 2, w - 2, 1, r[1]);
  fill(ctx, x + w - 2, y + 2, 1, h - 4, r[1]);
}

/** Inset panel (recessed), used for drawers, wainscot panels and cabinet doors. */
export function inset(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: Ramp): void {
  fill(ctx, x, y, w, h, r[1]);
  fill(ctx, x + 1, y + 1, w - 1, h - 1, r[3]);
  fill(ctx, x + 1, y + 1, w - 2, h - 2, r[2]);
  fill(ctx, x + 1, y + 1, w - 2, 1, r[1]);
}

/**
 * Three-quarter view solid: a lit top surface over a front face, like a desk or counter.
 * topH is the depth of the visible top surface.
 */
export function solid(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  topH: number,
  top: Ramp,
  front: Ramp = top,
): void {
  fill(ctx, x, y, w, h, top[0]);
  fill(ctx, x + 1, y + 1, w - 2, topH - 1, top[2]);
  fill(ctx, x + 1, y + 1, w - 2, 1, top[3]);
  fill(ctx, x + 1, y + topH - 2, w - 2, 1, top[3]);
  fill(ctx, x + 1, y + topH - 1, w - 2, 1, top[4]);
  fill(ctx, x + 1, y + topH, w - 2, h - topH - 1, front[2]);
  fill(ctx, x + 1, y + topH, w - 2, 2, front[1]);
  fill(ctx, x + 1, y + h - 2, w - 2, 1, front[1]);
  fill(ctx, x + 1, y + topH + 2, 1, h - topH - 4, front[3]);
}

/** Scatters single pixels from a palette, for wear, dust, plaster and fabric texture. */
export function speckle(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  colors: string[],
  density: number,
  rand: () => number,
): void {
  const count = Math.round(w * h * density);
  for (let i = 0; i < count; i += 1) {
    px(ctx, x + Math.floor(rand() * w), y + Math.floor(rand() * h), colors[Math.floor(rand() * colors.length)]);
  }
}

/** Short horizontal streaks, the grain in planks and table tops. */
export function grain(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  count: number,
  rand: () => number,
): void {
  for (let i = 0; i < count; i += 1) {
    const len = 3 + Math.floor(rand() * Math.max(4, w * 0.4));
    const gx = x + Math.floor(rand() * Math.max(1, w - len));
    fill(ctx, gx, y + Math.floor(rand() * h), len, 1, color);
  }
}

/** Ordered-dither fill: pixels light up where the Bayer threshold is under `level` (0..1). */
export function dither(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, level: number): void {
  ctx.fillStyle = color;
  for (let yy = 0; yy < h; yy += 1) {
    for (let xx = 0; xx < w; xx += 1) {
      if (bayer(x + xx, y + yy) < level) ctx.fillRect(x + xx, y + yy, 1, 1);
    }
  }
}

/** Vertical dithered gradient from level `a` at the top to `b` at the bottom. */
export function ditherV(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, color: string, a: number, b: number): void {
  ctx.fillStyle = color;
  for (let yy = 0; yy < h; yy += 1) {
    const level = a + (b - a) * (h <= 1 ? 0 : yy / (h - 1));
    for (let xx = 0; xx < w; xx += 1) {
      if (bayer(x + xx, y + yy) < level) ctx.fillRect(x + xx, y + yy, 1, 1);
    }
  }
}

/** Pixel-perfect filled ellipse (no anti-aliasing). */
export function oval(ctx: CanvasRenderingContext2D, cx: number, cy: number, rx: number, ry: number, color: string): void {
  ctx.fillStyle = color;
  for (let yy = -ry; yy <= ry; yy += 1) {
    const span = Math.floor(rx * Math.sqrt(Math.max(0, 1 - (yy * yy) / (ry * ry + 0.0001))));
    ctx.fillRect(Math.round(cx - span), Math.round(cy + yy), span * 2 + 1, 1);
  }
}

export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

/* ------------------------------------------------------------------ ramps */

export const WOOD_WARM: Ramp = ['#3b2014', '#6e3f24', '#91562f', '#b0703d', '#cf9257'];
export const WOOD_RED: Ramp = ['#2e1610', '#5c2a1c', '#7c3b26', '#9a5233', '#b96d45'];
export const WOOD_DARK: Ramp = ['#1e110c', '#3b2318', '#523222', '#6c432c', '#8a5a3a'];
export const WOOD_PALE: Ramp = ['#4a3020', '#9c7650', '#b98f63', '#d2aa7a', '#e8c895'];
export const TEAL: Ramp = ['#14262a', '#28474a', '#386260', '#4f8079', '#74a596'];
export const SAGE: Ramp = ['#22302a', '#4a6152', '#647d68', '#839c80', '#a8bf9c'];
export const CREAM: Ramp = ['#4a3628', '#c4ad8c', '#e2cfae', '#f2e3c6', '#fff6e4'];
export const LINEN: Ramp = ['#3d3530', '#bdb3a6', '#d9d0c2', '#ece5d8', '#fbf7ef'];
export const BRICK: Ramp = ['#2e1612', '#7a3a2a', '#9c4c35', '#b8664a', '#d48a68'];
export const CORAL: Ramp = ['#3a1614', '#a3443a', '#c95d4c', '#e27d64', '#f4a283'];
export const MUSTARD: Ramp = ['#3a2a10', '#a9781f', '#d19a2c', '#e8b948', '#f6d77a'];
export const NAVY: Ramp = ['#121a2c', '#26355a', '#344b7a', '#4a6599', '#6f8cbd'];
export const FOREST: Ramp = ['#0f1f17', '#1e3d2b', '#2b5a3c', '#3f7a4e', '#5f9e66'];
export const LEAF: Ramp = ['#122216', '#244a2a', '#33693a', '#4c8c48', '#79b65f'];
export const STEEL: Ramp = ['#1e2226', '#525a62', '#727c85', '#97a1a9', '#c6cdd2'];
export const CHERRY: Ramp = ['#2b0f12', '#6e2028', '#922e33', '#b44542', '#d4685a'];
export const PLUM: Ramp = ['#1f1220', '#4c2a4c', '#663d63', '#82567c', '#a87ca0'];
export const PAPER: Ramp = ['#4a3e34', '#d8ccb6', '#ece2cf', '#f7f0e2', '#fffdf6'];
export const TERRACOTTA: Ramp = ['#3a1a10', '#8f4429', '#b45a36', '#cf7647', '#e89a66'];
export const BRASS: Ramp = ['#3a2a10', '#8a6424', '#b48a36', '#d6b052', '#f2d98a'];
export const SKYBLUE: Ramp = ['#1d2f40', '#5d8fb0', '#7fb2cf', '#a6d0e4', '#d4ecf5'];
export const CHALK: Ramp = ['#0f1a16', '#1d3329', '#264236', '#315443', '#3f6853'];
